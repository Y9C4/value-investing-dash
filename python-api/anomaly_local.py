"""All five anomalies, with insider-trades and short-interest from local caches (FORM345_CACHE_DIR, SI_CACHE_DIR); not in the image.
Writes to DATABASE_URL (default: the local database). Against the live database it needs ALLOW_LIVE_BULK=1: it downloads
the whole price table."""

from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from dotenv import dotenv_values

import anomaly_signals as sig
import calendar_drift as cd
import dw
import edgar
import event_drift as ed
import insider_drift as idr
import insiders
import short_interest as si

INSIDER_H = 20


def dollars(x: float) -> str:
    for size, unit in ((1e9, "bn"), (1e6, "m"), (1e3, "k")):
        if x >= size:
            return f"${f'{x / size:.1f}'.removesuffix('.0')}{unit}"
    return f"${x:.0f}"


# ---------------------------------------------------------------------------- insider trades


def insider_trades(data: sig.Data) -> tuple[list, list, list]:
    root = insiders.cache_dir()
    cache = pd.read_parquet(root / "insider_trades.parquet")
    end = cache.filing_date.max()
    recent = insiders.fetch_recent(edgar.Client(), edgar.universe(), root, f"{end:%Y-%m-%d}")
    return insider_rows(data, pd.concat([cache, recent[recent.filing_date > end]], ignore_index=True))


def insider_rows(data: sig.Data, trades: pd.DataFrame) -> tuple[list, list, list]:
    study = "insider-trades"
    reports = data.reports()
    grades = idr.classify(trades)
    sides = (("opportunistic buys", "P", "bull", "bought"), ("opportunistic sales", "S", "bear", "sold"))
    merged = {code: idr.merge_events(idr.purchases(trades, grades, code), data.sessions) for _, code, _, _ in sides}
    opp = {code: idr.with_paths(data.px, m[m.grade == "opportunistic"], reports) for code, m in merged.items()}
    groups = {grp: sig.group(grp.capitalize(), opp[code].quarter, sig.rebase(opp[code], INSIDER_H, 1)) for grp, code, _, _ in sides}

    primary = cd.stat(opp["P"], "drift_20")
    metric = "drift_20, opportunistic insider purchases"
    rows = [("H-C1", metric, primary, sig.verdict(cd.verdict(primary, 1)))]
    rows += [(side, f"{grp.capitalize()}: drift_20 from the close of day +1", cd.stat(opp[code], "drift_20"), "descriptive")
             for grp, code, side, _ in sides]
    rows += sig.halves("H-C1", metric, lambda e: cd.stat(e, "drift_20"), opp["P"], opp["P"].filed)
    results = sig.result_rows(study, "Insider trades", "Opportunistic insider buys drift up",
                              f"S&P 500 survivors, Form 4s 2015-{data.day(data.last).year}", 130, rows)

    matches = []
    for grp, code, side, bought in sides:
        m = merged[code]
        recent = m[(m.grade == "opportunistic") & m.ticker.isin(data.px.ticker.unique()) & (data.elapsed(m.date) < INSIDER_H)]
        cur = sig.unreported(recent, reports)
        for r, i, days_elapsed in zip(cur.itertuples(), data.index(cur.date), data.elapsed(cur.date)):
            amount = dollars(r.dollars) if r.dollars > 0 else "shares"
            matches.append({"ticker": r.ticker, "event_date": data.day(i), "side": side, "grp": grp, "days_elapsed": days_elapsed,
                            "strength": float(r.dollars),
                            "detail": f"{r.n_insiders} insider{'' if r.n_insiders == 1 else 's'} {bought} {amount},"
                                      f" filed {sig.day_month(r.filed)}"})
    signals = sig.signal_rows(data, study, matches, groups, INSIDER_H, lambda row: sig.window_closed(data, row))
    return signals, results, sig.curve_rows(study, groups)


# ---------------------------------------------------------------------------- short interest


def short_interest(data: sig.Data) -> tuple[list, list, list]:
    held = si.fetch(edgar.universe(), si.cache_dir(), "2018-01-01")
    prices, splits, _ = si.load(data.conn)
    data.conn.commit()
    return short_interest_rows(data, si.dtc(held, prices, splits))


def short_interest_rows(data: sig.Data, held: pd.DataFrame) -> tuple[list, list, list]:
    """`held` is si.dtc's output."""
    study = "short-interest"
    d = si.build(held, data.px, data.sessions)  # with future sessions, so the newest settlement has its signal date
    d["quarter"] = d.signal.dt.to_period("Q")
    sides = (("bottom fifth", 1, "bull", "Fewest days to cover (bottom fifth)"), ("top fifth", 5, "bear", "Most days to cover (top fifth)"))
    ev = d[d.quint.isin([1, 5])]
    ev = ed.attach_paths(data.px, ev[["ticker", "quint", "quarter"]].assign(date=ev.signal), None)
    groups = {grp: sig.group(label, ev[ev.quint == q].quarter, sig.rebase(ev[ev.quint == q], si.FWD, 0))
              for grp, q, _, label in sides}

    def spread_stat(spread: pd.Series) -> tuple:
        mean, t, dates = si.stat(spread)
        return mean, t, dates, spread.dropna().index.to_period("Q").nunique()

    pdt = si.per_date(d)
    primary = spread_stat(pdt.spread)
    metric = "10-session return, top minus bottom days-to-cover fifth (Newey-West t over signal dates; n is dates)"
    rows = [("H-D1", metric, primary, sig.verdict(si.verdict((primary[0], primary[1], primary[2]), -1)))]
    rows += [(side, f"{label}: 10 sessions from the close of the signal date", cd.stat(d[d.quint == q], "ret"), "descriptive")
             for _, q, side, label in sides]
    first = d.signal.min().year
    rows += sig.halves("H-D1", metric, spread_stat, pdt.spread, pdt.index.to_series(), str(first))
    results = sig.result_rows(study, "Short interest", "Stocks with many days to cover drift down",
                              f"S&P 500 survivors, settlements {first}-{data.day(data.last).year}", 140, rows)

    # the latest settlement whose signal date has arrived, or is the next session
    seen = d[d.quint.notna() & (data.index(d.signal) <= data.last + 1)]
    latest = seen[seen.settlement_date == seen.settlement_date.max()]
    latest = latest[data.last - data.index(latest.signal) < si.FWD]
    rank = latest.dtc.rank(pct=True)
    matches = []
    for grp, q, side, _ in sides:
        cur = latest[latest.quint == q]
        for r, i, days_elapsed in zip(cur.itertuples(), data.index(cur.signal), data.elapsed(cur.signal)):
            pct = float(rank[r.Index])
            matches.append({"ticker": r.ticker, "event_date": data.day(i), "side": side, "grp": grp, "days_elapsed": days_elapsed,
                            "strength": pct if side == "bear" else 1 - pct, "detail": f"{r.dtc:.1f} days to cover ({grp})"})
    return sig.signal_rows(data, study, matches, groups, si.FWD), results, sig.curve_rows(study, groups)


ANOMALIES = sig.ANOMALIES | {"insider-trades": insider_trades, "short-interest": short_interest}


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    env = Path(__file__).parent / ".env"
    if not os.environ.get("SEC_USER_AGENT") and env.exists():
        # this key only: the file's DATABASE_URL is the live database
        os.environ["SEC_USER_AGENT"] = dotenv_values(env).get("SEC_USER_AGENT") or ""
    with dw.connect() as conn:
        print(sig.run(conn, ANOMALIES))
    return 0


if __name__ == "__main__":
    sys.exit(main())
