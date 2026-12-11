"""Five anomalies' matches and studies (drift.signals, study_results, study_curves); anomaly_local.py runs the two that need caches.
Curves are mean abnormal return vs the universe at days 0..H, from the study's entry close (0 before it): drift = curve[d] - curve[days_elapsed]."""

from __future__ import annotations

import json
import logging
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date
from typing import Callable

import numpy as np
import pandas as pd
import psycopg
import yfinance as yf

import calendar_drift as cd
import drift
import dw
import event_drift as ed

MAX_PRICED = 15  # option chains per anomaly and side
SHOCK_H, DIVIDEND_H = 20, 60
GO_T, GO_N = 3.0, 300  # event drift's pre-registered pass rule: reports/Event drift experiment results.md
NOTE = "Abnormal vs the equal-weighted universe mean."
SIGNAL_COLUMNS = (
    "anomaly", "ticker", "event_date", "side", "grp", "days_elapsed", "horizon", "entry_date", "next_report",
    "next_report_estimated", "detail", "strength", "curve", "drift_se", "beta", "rv_ratio", "spot", "spot_at", "rate",
    "chain", "note",
)
RESULT_COLUMNS = ("study", "hypothesis", "study_name", "claim", "metric", "value", "t_stat", "n", "quarters", "verdict",
                  "sample", "note", "sort")
CURVE_COLUMNS = ("study", "grp", "grp_label", "day", "car", "events", "drift_se")
STUDY_MAX_AGE_DAYS = 7  # the studies behind the matches are recomputed when older
# Calendar days of prices a run on stored studies reads. Shocks set it: an event up to 20 sessions old takes its decile
# from the previous quarter's shocks (up to 214 days back), each needing 61 earlier sessions for its z (90 days more).
# shortcut: the 10-session spacing between shocks starts at the window's first one, with 96 days to fall into step with
# the full history; widen if a daily run and a weekly one ever disagree.
WINDOW_DAYS = 400
log = logging.getLogger("uvicorn.error")


@dataclass
class Data:
    """What every anomaly reads, loaded once."""

    conn: psycopg.Connection
    client: Callable
    prices: pd.DataFrame
    divs: pd.DataFrame
    earnings: pd.DataFrame  # ticker, report_date, reported_eps
    px_index: pd.DataFrame  # abnormal vs ^GSPC: what shocks are detected on
    px: pd.DataFrame  # abnormal vs the universe mean
    sessions: np.ndarray  # ^GSPC sessions, then 60 business days ahead
    last: int  # index of the latest close
    rate: float
    chains: dict = field(default_factory=dict)  # ticker -> fetched chain, None when Yahoo failed
    stored: dict = field(default_factory=dict)  # study -> {grp: Stored}; a study in it is not recomputed

    def day(self, i: int) -> date:
        return pd.Timestamp(self.sessions[i]).date()

    def index(self, dates) -> np.ndarray:
        """Of the first session on or after each date."""
        return np.searchsorted(self.sessions, np.asarray(dates).astype(self.sessions.dtype))

    def elapsed(self, dates) -> np.ndarray:
        """Sessions from the event day to the latest close; 0 for an event day still ahead."""
        return np.maximum(self.last - self.index(dates), 0)

    @property
    def entry(self) -> date:
        return self.day(self.last + 1)

    def reports(self) -> dict:
        return {t: np.sort(g.report_date.to_numpy()) for t, g in self.earnings.groupby("ticker")}


def make_data(conn, prices: pd.DataFrame, earnings: pd.DataFrame, divs: pd.DataFrame, rate: float, client=yf.Ticker) -> Data:
    px_index = ed.abnormal_returns(prices)
    hist = np.sort(prices[prices.ticker == ed.BENCH].date.unique())
    end = pd.Timestamp(hist[-1]).date()
    ahead = np.array([np.datetime64(drift.add_sessions(end, k)) for k in range(1, 61)]).astype(hist.dtype)
    return Data(conn, client, prices, divs, earnings, px_index, cd.benchmark(px_index), np.concatenate([hist, ahead]),
                len(hist) - 1, rate)


def load(conn, client=yf.Ticker, stored: dict | None = None) -> Data:
    """With `stored` studies, only the prices the matches need."""
    prices, _, divs = ed.load(conn, days=WINDOW_DAYS if stored else None)
    earnings = pd.DataFrame(
        dw.query(conn, "select ticker, report_date, reported_eps from raw.earnings where ticker in"
                       " (select ticker from raw.company_profile where in_universe)"),
        columns=["ticker", "report_date", "reported_eps"])
    earnings["report_date"] = pd.to_datetime(earnings.report_date)
    data = make_data(conn, prices, earnings, divs, drift._short_rate(conn), client)
    data.stored = stored or {}
    conn.commit()
    return data


# ---------------------------------------------------------------------------- study paths


@dataclass
class Group:
    """One side group's study paths (events x days 0..H, NaN once a window has closed) and each event's quarter."""

    label: str
    x: np.ndarray
    quarters: np.ndarray

    def events(self) -> np.ndarray:
        return (~np.isnan(self.x)).sum(0)

    def curve(self) -> list[float]:
        """Per-day mean over the events still in their window; a day with none carries the previous value."""
        n = self.events()
        if not n.any():
            raise RuntimeError(f"no study events for {self.label}")
        mean = np.where(n > 0, np.nansum(self.x, 0) / np.maximum(n, 1), np.nan)
        return pd.Series(mean).ffill().fillna(0.0).tolist()

    def se(self, days_elapsed: int) -> list[float | None]:
        """Quarter-clustered standard error of path[d] - path[days_elapsed]; None up to days_elapsed."""
        with np.errstate(invalid="ignore", divide="ignore"):
            se = drift.clustered_se(self.x - self.x[:, [days_elapsed]], self.quarters)
        return [float(v) if d > days_elapsed and np.isfinite(v) else None for d, v in enumerate(se)]


@dataclass
class Stored:
    """A Group as drift.study_curves last had it: its curve and standard errors without the study's events."""

    car: list[float]
    ses: list[list[float | None]]

    def curve(self) -> list[float]:
        return self.car

    def se(self, days_elapsed: int) -> list[float | None]:
        return self.ses[days_elapsed]


def stored_studies(conn) -> dict[str, dict[str, Stored]]:
    """Every ANOMALIES study's groups from the database; {} when one is missing, too old or has no standard errors."""
    rows = dw.bulk(  # binary: the curves come back bit for bit
        conn, "select c.study, c.grp, c.day, c.car, c.drift_se from drift.study_curves c"
        " join (select study, max(as_of) as as_of from drift.study_results group by study) r using (study)"
        f" where c.study = any(%s) and r.as_of >= current_date - {STUDY_MAX_AGE_DAYS}", (list(ANOMALIES),))
    if {r[0] for r in rows} != set(ANOMALIES) or any(r[4] is None for r in rows):
        return {}
    days: dict = {}
    for study, grp, day, car, se in rows:
        days.setdefault((study, grp), {})[day] = (car, se)
    out: dict = {}
    for (study, grp), got in days.items():
        n = len(next(iter(got.values()))[1])  # horizon + 1
        car = pd.Series({d: c for d, (c, _) in got.items()}).reindex(range(n)).ffill().fillna(0.0).tolist()
        out.setdefault(study, {})[grp] = Stored(car, [got[d][1] if d in got else [None] * n for d in range(n)])
    return out


def group(label: str, quarter: pd.Series, x: np.ndarray) -> Group:
    return Group(label, x, pd.factorize(quarter)[0])


def rebase(ev: pd.DataFrame, horizon: int, entry: int) -> np.ndarray:
    """ed.attach_paths' path_nan (days -1..60) as days 0..horizon, measured from the close of day `entry`."""
    p = np.vstack(ev.path_nan)
    x = p[:, 1:horizon + 2] - p[:, [entry + 1]]
    x[:, :entry] = x[:, [entry]]  # nothing before the entry close is earned
    return x


def trade_paths(px: pd.DataFrame, w: pd.DataFrame) -> np.ndarray:
    """Per report of cd.windows with a `ret_trade`: days 0..BEFORE+LATE+1 from the entry close, held flat after the exit."""
    by = {t: (g.date.to_numpy(), g.car.to_numpy()) for t, g in px.groupby("ticker")}
    days = np.arange(cd.BEFORE + cd.LATE + 2)
    w = w.reset_index(drop=True)
    out = np.empty((len(w), len(days)))
    for tk, g in w.groupby("ticker"):
        dates, car = by[tk]
        entry, sold = np.searchsorted(dates, g.entry_date.to_numpy()), np.searchsorted(dates, g.exit_date.to_numpy())
        out[g.index] = car[np.minimum(entry[:, None] + days, sold[:, None])] - car[entry][:, None]
    return out


# ---------------------------------------------------------------------------- rows


def day_month(d) -> str:
    return f"{d.day} {d:%b}"


def verdict(text: str) -> str:
    """The study modules' PASS / FAIL / "descriptive only (...)" as the table spells them."""
    return text.split()[0].lower()


def go_rule(s: tuple, sign: int) -> str:
    mean, t, n, _ = s
    return "pass" if sign * mean > 0 and abs(t) >= GO_T and n >= GO_N else "fail"


def result_rows(study: str, name: str, claim: str, sample: str, sort: int, rows: list[tuple]) -> list[tuple]:
    """rows: (hypothesis, metric, (value, t, n, quarters), verdict)."""
    return [(study, h, name, claim, metric, drift._num(v), drift._num(t), int(n), int(q), vd, sample, NOTE, sort + i)
            for i, (h, metric, (v, t, n, q), vd) in enumerate(rows)]


def halves(hypothesis: str, metric: str, stat: Callable, ev: pd.DataFrame, when: pd.Series, first: str = "2015") -> list[tuple]:
    return [(f"{hypothesis} {name}", f"{metric}, {name}", stat(ev[m]), "descriptive")
            for name, m in ((f"{first}-2020", when < cd.SPLIT), ("2021-2026", when >= cd.SPLIT))]


def curve_rows(study: str, groups: dict[str, Group]) -> list[tuple]:
    out = []
    for grp, g in groups.items():
        out += [(study, grp, g.label, d, car, int(n), g.se(d)) for d, (car, n) in enumerate(zip(g.curve(), g.events())) if n]
    return out


def report_history(earnings: pd.DataFrame) -> dict[str, tuple[date, date | None]]:
    """ticker -> (latest report, the report a year before the next one), as drift.snapshot_setups reads them."""
    out = {}
    for t, g in earnings.sort_values("report_date").groupby("ticker"):
        r = list(g.report_date.dt.date)
        out[t] = (r[-1], r[-4] if len(r) >= 4 and 250 <= (r[-1] - r[-4]).days <= 300 else None)
    return out


def price(data: Data, tickers: set[str], history: dict) -> None:
    """Yahoo's next report and option chain into data.chains, once per ticker per run."""

    def one(t: str) -> dict | None:
        try:
            tk = data.client(t)
            nxt, estimated = drift._next_report(tk, data.day(data.last), *history[t])
            return {"next_report": nxt, "next_report_estimated": estimated} | drift.fetch_chain(tk, data.entry, nxt)
        except Exception as exc:  # noqa: BLE001 - a ticker Yahoo failed on is listed without quotes
            log.warning("chain for %s failed: %s", t, type(exc).__name__)
            return None

    todo = sorted(tickers - data.chains.keys())
    with ThreadPoolExecutor(drift.SETUP_WORKERS) as pool:
        data.chains.update(zip(todo, pool.map(one, todo)))


def signal_rows(data: Data, anomaly: str, matches: list[dict], groups: dict[str, Group], horizon: int,
                closed: Callable[[dict], bool] | None = None, shares_only: bool = False) -> list[dict]:
    """Completes `matches` (ticker, event_date, side, grp, days_elapsed, detail, strength) into drift.signals rows."""
    if not matches:
        return []
    tickers = sorted({m["ticker"] for m in matches})
    betas = dict(dw.query(data.conn, f"select l.ticker, {drift.BETA_SQL} from unnest(%s::text[]) as l(ticker)", (tickers,)))
    ratios = dict(dw.query(data.conn, "select ticker, ratio from drift.vol_ratio where ticker = any(%s)", (tickers,)))
    data.conn.commit()  # no open transaction while Yahoo is slow
    history = {m["ticker"]: (m["event_date"], None) for m in matches} | report_history(data.earnings)

    taken, quoted = Counter(), []
    if not shares_only:
        for m in sorted(matches, key=lambda m: (m["event_date"], m["strength"]), reverse=True):
            if taken[m["side"]] < MAX_PRICED:
                quoted.append(m)
            taken[m["side"]] += 1
        price(data, {m["ticker"] for m in quoted}, history)
        if quoted and all(data.chains[m["ticker"]] is None for m in quoted):
            raise RuntimeError(f"{anomaly}: every option chain failed to fetch")
    quoted = {id(m) for m in quoted}

    curves = {grp: g.curve() for grp, g in groups.items()}
    ses: dict = {}
    out = []
    for m in matches:
        grp, da = m["grp"], int(m["days_elapsed"])
        if (grp, da) not in ses:
            ses[grp, da] = groups[grp].se(da)
        row = {"spot": None, "spot_at": None, "chain": None, "note": "shares only" if shares_only else "not priced"} | m | {
            "anomaly": anomaly, "days_elapsed": da, "horizon": horizon, "entry_date": data.entry, "curve": curves[grp],
            "drift_se": ses[grp, da], "beta": drift._num(betas.get(m["ticker"])),
            "rv_ratio": drift._num(ratios.get(m["ticker"])), "rate": data.rate,
        }
        got = data.chains[m["ticker"]] if id(m) in quoted else None
        if got is not None:
            row |= got
        elif id(m) in quoted:
            row["note"] = "quotes unavailable"
        if row.get("next_report") is None:
            row["next_report"], row["next_report_estimated"] = drift._next_report(None, data.day(data.last), *history[m["ticker"]])
        if closed is None or not closed(row):
            out.append(row)
    return out


def unreported(ev: pd.DataFrame, reports: dict) -> pd.DataFrame:
    """Events with no report since: one would have ended the study's path."""
    later = [t in reports and reports[t][-1] > d for t, d in zip(ev.ticker, ev.date.to_numpy())]
    return ev[~np.array(later, dtype=bool)]


def window_closed(data: Data, row: dict) -> bool:
    """drift's rule: no session is left to hold before the next report's reaction."""
    return drift.add_sessions(row["next_report"], -1) <= data.entry


# ---------------------------------------------------------------------------- announcement premium


def announcement_premium(data: Data) -> tuple[list, list, list]:
    study = "announcement-premium"
    horizon = cd.BEFORE + cd.LATE + 1
    groups, results, curves = data.stored.get(study), None, None
    if groups is None:
        w = cd.windows(data.px, cd.calendar(data.earnings))
        traded = w[w.ret_trade.notna()].reset_index(drop=True)
        groups = {"scheduled report": group("Before a scheduled report", traded.quarter, trade_paths(data.px, traded))}

        tested, trade = cd.stat(w, "ret_a1"), cd.stat(w, "ret_trade")
        metric = "Mean abnormal return, expected date - 6 sessions to report day +1"
        rows = [
            ("H-A1", f"{metric}, on-time reporters only (as tested)", tested, verdict(cd.verdict(tested, 1))),
            ("H-A1 no hindsight", f"{metric}, late reporters kept and sold at expected date + 6 sessions", trade,
             verdict(cd.verdict(trade, 1))),
            ("bull", "Buying 6 sessions before the expected date, without hindsight", trade, "descriptive"),
            *halves("H-A1", f"{metric} (as tested)", lambda e: cd.stat(e, "ret_a1"), w, w.report_date),
        ]
        results = result_rows(study, "Announcement premium", "Stocks rise into scheduled earnings reports",
                              f"S&P 500 survivors, reports 2015-{data.day(data.last).year}", 100, rows)
        curves = curve_rows(study, groups)

    now = cd.upcoming(data.earnings, data.sessions, data.last)
    matches = []
    for r in now[now.ticker.isin(data.px.ticker.unique())].itertuples():
        expected = pd.Timestamp(r.expected).date()
        matches.append({"ticker": r.ticker, "event_date": data.day(r.entry), "side": "bull", "grp": "scheduled report",
                        "days_elapsed": max(data.last - r.entry, 0), "detail": f"Report expected about {day_month(expected)}",
                        "strength": None, "next_report": expected, "next_report_estimated": True})
    return signal_rows(data, study, matches, groups, horizon, shares_only=True), results, curves


# ---------------------------------------------------------------------------- price shocks


def decile_stat(ev: pd.DataFrame) -> tuple:
    """(top - bottom decile drift_20, t, events, quarters)."""
    if not {1, 10} <= set(ev.decile):
        return np.nan, np.nan, 0, 0
    (_, mean, t, quarters), = ed.decile_spread(ev, ["drift_20"])
    x = ev[ev.decile.isin([1, 10]) & ev.drift_20.notna()]
    both = x.groupby("quarter").decile.nunique()
    return mean, t, int(x.quarter.isin(both.index[both == 2]).sum()), quarters


def price_shocks(data: Data) -> tuple[list, list, list]:
    study = "price-shocks"
    reports = data.reports()
    found = ed.shock_events(data.px_index, data.earnings)
    ev = ed.attach_paths(data.px, found[["ticker", "date", "z", "earn_gap", "quarter", "decile"]], reports)
    sides = (("decile 1", 1, "bull", "After a large fall (decile 1)"), ("decile 10", 10, "bear", "After a large rise (decile 10)"))
    groups, results, curves = data.stored.get(study), None, None
    if groups is None:
        groups = {grp: group(label, ev[ev.decile == d].quarter, rebase(ev[ev.decile == d], SHOCK_H, 1))
                  for grp, d, _, label in sides}

        primary = decile_stat(ev)
        metric = "drift_20, top minus bottom shock decile"
        rows = [("H2", metric, primary, go_rule(primary, -1))]
        rows += [(side, f"{label}: drift_20 from the close of day +1", cd.stat(ev[ev.decile == d], "drift_20"), "descriptive")
                 for _, d, side, label in sides]
        rows += halves("H2", metric, decile_stat, ev, ev.date)
        results = result_rows(study, "Price shocks away from earnings", "Price shocks away from earnings reverse",
                              f"S&P 500 survivors, 2015-{data.day(data.last).year}", 110, rows)
        curves = curve_rows(study, groups)

    cur = unreported(ev[ev.decile.isin([1, 10]) & (data.elapsed(ev.day0) < SHOCK_H)], reports)
    prices = data.prices[data.prices.ticker.isin(cur.ticker)].sort_values(["ticker", "date"])
    moved = prices.assign(r=prices.groupby("ticker").adj_close.pct_change()).set_index(["ticker", "date"]).r
    vs_index = found.set_index(["ticker", "date"]).ar0
    matches = []
    for r, days_elapsed in zip(cur.itertuples(), data.elapsed(cur.day0)):
        raw, ar = moved[r.ticker, r.date], vs_index[r.ticker, r.date]
        if (raw < 0) == (r.z < 0):
            move = f"{'Fell' if raw < 0 else 'Rose'} {abs(raw):.1%}"
        else:  # the market moved further than the stock did
            move = f"{'Lagged' if ar < 0 else 'Beat'} the S&P 500 by {abs(ar):.1%}"
        grp, _, side, _ = sides[0 if r.decile == 1 else 1]
        matches.append({"ticker": r.ticker, "event_date": r.day0.date(), "side": side, "grp": grp, "days_elapsed": days_elapsed,
                        "detail": f"{move} on {day_month(r.day0)} with no earnings report", "strength": abs(float(r.z))})

    def closed(row):  # a report within SHOCK_GAP sessions would make it an earnings move, which the study leaves out
        return window_closed(data, row) or drift.add_sessions(row["event_date"], ed.SHOCK_GAP) >= row["next_report"]

    return signal_rows(data, study, matches, groups, SHOCK_H, closed), results, curves


# ---------------------------------------------------------------------------- dividend changes


def per_share(x: float) -> str:
    whole, frac = f"{x:.4f}".split(".")
    return f"${whole}.{frac.rstrip('0').ljust(2, '0')}"


def big_cut_stat(ev: pd.DataFrame) -> tuple:
    """(drift_60 of cuts over 50% vs the average event in the quarter, t, events, quarters)."""
    mine = ev[(ev.bucket == "cut >50%") & ev.drift_60.notna()]
    rows = ed.summarize(ev, "bucket", ["cut >50%"], ["drift_60"], True)
    mean, t = rows[0][2][0] if rows else (np.nan, np.nan)
    return mean, t, len(mine), mine.quarter.nunique()


def dividend_changes(data: Data) -> tuple[list, list, list]:
    study = "dividend-changes"
    ev = ed.dividend_events(data.px, data.divs)
    sides = (("raise top fifth", "bull", "Large raise (top fifth)"), ("cut >50%", "bear", "Cut of more than half"),
             ("cut 5-50%", "bear", "Cut of 5% to 50%"))
    groups, results, curves = data.stored.get(study), None, None
    if groups is None:
        groups = {b: group(label, ev[ev.bucket == b].quarter, rebase(ev[ev.bucket == b], DIVIDEND_H, 1)) for b, _, label in sides}

        primary = big_cut_stat(ev)
        metric = "drift_60 vs the average event, dividend cuts over 50%"
        rows = [("H1", metric, primary, go_rule(primary, -1))]
        rows += [(f"{side}: {b}", f"{label}: drift_60 from the close of day +1", cd.stat(ev[ev.bucket == b], "drift_60"), "descriptive")
                 for b, side, label in sides]
        rows += halves("H1", metric, big_cut_stat, ev, ev.date)
        results = result_rows(study, "Dividend changes", "Dividend cuts drift down, raises drift up",
                              f"S&P 500 survivors, ex-dates 2015-{data.day(data.last).year}", 120, rows)
        curves = curve_rows(study, groups)

    side_of = {b: side for b, side, _ in sides}
    cur = ev[ev.bucket.isin(side_of) & (data.elapsed(ev.day0) < DIVIDEND_H)]
    paid = data.divs.drop_duplicates(["ticker", "ex_date"]).set_index(["ticker", "ex_date"]).amount
    matches = []
    for r, days_elapsed in zip(cur.itertuples(), data.elapsed(cur.day0)):
        new = float(paid[r.ticker, r.date])
        word = "raised" if r.grade > 0 else "cut"
        matches.append({"ticker": r.ticker, "event_date": r.day0.date(), "side": side_of[r.bucket], "grp": r.bucket,
                        "days_elapsed": days_elapsed, "strength": abs(float(r.grade)),
                        "detail": f"Dividend {word} {abs(r.grade):.0%}, {per_share(new / (1 + r.grade))} to {per_share(new)}"})
    return signal_rows(data, study, matches, groups, DIVIDEND_H), results, curves


# ---------------------------------------------------------------------------- writing


ANOMALIES = {"announcement-premium": announcement_premium, "price-shocks": price_shocks, "dividend-changes": dividend_changes}


def write(conn, anomaly: str, signals: list[dict], results: list[tuple] | None, curves: list[tuple] | None) -> None:
    """Replace one anomaly's matches and study rows in one transaction; None leaves the stored study as it is."""
    casts = {"chain": "%s::jsonb", "curve": "%s::float8[]", "drift_se": "%s::float8[]"}
    rows = [tuple(json.dumps(r[c]) if c == "chain" and r[c] is not None else r[c] for c in SIGNAL_COLUMNS) for r in signals]
    try:
        with conn.cursor() as cur:
            for table, key, columns, values in (("drift.signals", "anomaly", SIGNAL_COLUMNS, rows),
                                                ("drift.study_results", "study", RESULT_COLUMNS, results),
                                                ("drift.study_curves", "study", CURVE_COLUMNS, curves)):
                if values is None:
                    continue
                cur.execute(f"delete from {table} where {key} = %s", (anomaly,))
                cur.executemany(f"insert into {table} ({', '.join(columns)}) values"
                                f" ({', '.join(casts.get(c, '%s') for c in columns)})", values)
        conn.commit()
    except Exception:
        conn.rollback()
        raise


def run(conn, anomalies: dict | None = None, client=yf.Ticker) -> dict:
    """Each anomaly is replaced as a whole; one that fails keeps its previous rows, and the failures raise at the end."""
    started = time.monotonic()
    # anomaly_local passes its own set, whose two extra studies need all the prices
    stored = stored_studies(conn) if anomalies is None else {}
    data = load(conn, client, stored)
    summary, failed = {}, []
    for name, compute in (anomalies or ANOMALIES).items():
        try:
            signals, results, curves = compute(data)
            write(conn, name, signals, results, curves)
            summary[name] = {"signals": len(signals), "with_chain": sum(r["chain"] is not None for r in signals)}
            log.info("%s: %s after %.0fs", name, summary[name], time.monotonic() - started)
        except Exception:  # noqa: BLE001 - the others still run
            log.exception("anomaly %s failed", name)
            conn.rollback()
            failed.append(name)
    if failed:
        raise RuntimeError(f"anomalies failed: {', '.join(failed)}")
    return summary | {"duration_seconds": round(time.monotonic() - started, 1)}


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with dw.connect() as conn:
        print(run(conn))
    return 0


if __name__ == "__main__":
    sys.exit(main())
