"""Post-earnings announcement drift: refresh the drift.* views and sanity-check them.

`python drift.py` is read-only: it prints the decile table and spreads, then the checks.
"""

from __future__ import annotations

import json
import logging
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from datetime import time as time_of_day
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import psycopg
import requests
import yfinance as yf
from pandas.tseries.holiday import USFederalHolidayCalendar
from psycopg.rows import dict_row
from scipy.optimize import brentq
from scipy.stats import norm, spearmanr

import dw

SETUP_WORKERS = 4
STRIKE_BAND = 0.25
NEW_YORK = "America/New_York"
MARKET_OPEN, MARKET_CLOSE = time_of_day(9, 30), time_of_day(16, 0)
DEFAULT_RATE = 0.04
log = logging.getLogger(__name__)
# shortcut: US federal holidays miss Good Friday and count Columbus/Veterans Day closed; use an exchange calendar if dates must be exact.
_HOLIDAYS = USFederalHolidayCalendar().holidays("2024-01-01", "2035-12-31").values.astype("datetime64[D]")


def refresh(conn: psycopg.Connection) -> dict:
    """Rebuild drift.events, curve and spread. See drift.refresh()."""
    with conn.cursor() as cur:
        cur.execute("select drift.refresh()")
        summary = cur.fetchone()[0]
    conn.commit()
    return summary


def refresh_calibration(conn: psycopg.Connection) -> None:
    """Rebuild drift.calibration and drift.vol_ratio; drift.refresh() runs before the snapshot writes today's IV history."""
    with conn.cursor() as cur:
        cur.execute("refresh materialized view concurrently drift.calibration")
        cur.execute("refresh materialized view concurrently drift.vol_ratio")
    conn.commit()


def check(conn: psycopg.Connection) -> list[str]:
    """Failures of the materialised results, human-readable; empty means pass."""
    failures: list[str] = []
    with conn.cursor() as cur:
        cur.execute("select spread from drift.spread where horizon = 60")
        row = cur.fetchone()
        if row is None or row[0] is None or row[0] <= 0:
            failures.append(f"60-day top-minus-bottom spread is not positive: {row[0] if row else None}")

        cur.execute("select decile, car from drift.curve where day = 1 order by decile")
        day1 = cur.fetchall()
        rho = spearmanr([d for d, _ in day1], [float(c) for _, c in day1])[0] if len(day1) > 2 else None
        if rho is None or not rho >= 0.9:
            failures.append(f"day-1 reaction does not rise with decile: Spearman {rho} < 0.9")

        cur.execute("select count(*) from drift.events where day0 < report_date")
        n = cur.fetchone()[0]
        if n:
            failures.append(f"look-ahead: {n} events have day0 before report_date")

        cur.execute(
            "select count(*) from drift.events"
            " where path is not null and (array_length(path, 1) <> window_days + 2 or window_days > 60)"
        )
        n = cur.fetchone()[0]
        if n:
            failures.append(f"{n} events have a path that does not run from day -1 to their window's end (at most day 60)")

        # The next report's day -1 return is its reaction, so a clean window needs window_days + 1 sessions before it.
        cur.execute(
            "select count(*) from drift.events e"
            " cross join lateral (select min(r.report_date) as nxt from raw.earnings r"
            "   where r.ticker = e.ticker and r.report_date > e.report_date) x"
            " where e.path is not null and x.nxt is not null"
            " and (select count(*) from raw.daily_prices p where p.ticker = e.ticker and p.adj_close > 0"
            "      and p.date > e.day0 and p.date < x.nxt) < e.window_days + 1"
        )
        n = cur.fetchone()[0]
        if n:
            failures.append(f"look-ahead: {n} events have a path that runs into the next report's reaction")
    return failures


def add_sessions(d: date, n: int) -> date:
    # roll forward so "one session before" a weekend date is the Friday
    return np.busday_offset(np.datetime64(d), n, roll="forward", holidays=_HOLIDAYS).astype(date)


def _num(x):
    return None if x is None or pd.isna(x) else float(x)


def _next_report(tk, last_session: date, report_date: date, last_year: date | None) -> tuple[date, bool]:
    """Yahoo's next report, else the same quarter a year on (+364 days keeps the weekday), else a quarter on."""
    try:
        dates = (tk.calendar or {}).get("Earnings Date") or []
        return min(d for d in dates if d > last_session), False
    except Exception:  # noqa: BLE001 - a missing calendar falls back to the estimate
        pass
    if last_year is not None and last_year + timedelta(days=364) > last_session:
        return last_year + timedelta(days=364), True
    return report_date + timedelta(days=91), True


def _short_rate(conn: psycopg.Connection) -> float:
    rate = dw.query(conn, "select short_rate from warehouse.market order by as_of desc limit 1")
    return float(rate[0][0]) if rate and rate[0][0] is not None else DEFAULT_RATE


def _bs_price(kind: str, spot: float, strike: float, rate: float, vol: float, tau: float) -> float:
    d1 = (np.log(spot / strike) + (rate + vol * vol / 2) * tau) / (vol * np.sqrt(tau))
    d2 = d1 - vol * np.sqrt(tau)
    disc = strike * np.exp(-rate * tau)
    if kind == "C":
        return float(spot * norm.cdf(d1) - disc * norm.cdf(d2))
    return float(disc * norm.cdf(-d2) - spot * norm.cdf(-d1))


def implied_vol(kind: str, spot: float, strike: float, rate: float, tau: float, price: float) -> float | None:
    """Volatility at which Black-Scholes gives `price`, or None when the price is outside no-arbitrage bounds.

    Yahoo's own IV disagrees with the quoted mid, so every IV here is solved from the mid.
    """
    if not (tau > 0 and price > 0):
        return None
    try:
        return float(brentq(lambda v: _bs_price(kind, spot, strike, rate, v, tau) - price, 1e-3, 5.0))
    except ValueError:  # no sign change: the price is not reachable with a volatility in range
        return None


def _quotes(frame: pd.DataFrame, expiry: str, kind: str, spot: float) -> list[list]:
    """[expiry, type, strike, bid, ask, iv, open_interest, volume] for quoted strikes within the band of spot."""
    out = []
    for r in frame.to_dict("records"):
        if not (r["bid"] > 0 and abs(r["strike"] / spot - 1) <= STRIKE_BAND):
            continue
        oi, vol = _num(r["openInterest"]), _num(r["volume"])
        out.append([expiry, kind, float(r["strike"]), float(r["bid"]), float(r["ask"]), _num(r["impliedVolatility"]),
                    None if oi is None else int(oi), None if vol is None else int(vol)])
    return out


def _timing(tk, report_date: date) -> tuple[datetime | None, str]:
    """When Yahoo says the report came out and whether that was before the open, after the close or in between."""
    try:
        for ts in tk.get_earnings_dates(limit=8).index:
            local = ts.tz_convert(NEW_YORK)
            if local.date() == report_date:
                t = local.time()
                return ts.to_pydatetime(), "bmo" if t < MARKET_OPEN else "amc" if t >= MARKET_CLOSE else "during"
    except Exception:  # noqa: BLE001 - timing is decoration; a Yahoo failure must not fail the setup
        pass
    return None, "unknown"


def build_setup(cand: dict, last_session: date, rate: float, client) -> dict:
    """A drift.setups row for one candidate; any Yahoo option fetch failure raises, so a ticker is whole or absent."""
    tk = client(cand["ticker"])
    next_report, estimated = _next_report(tk, last_session, cand["report_date"], cand["last_year"])
    entry = add_sessions(last_session, 1)
    bull = cand["decile"] >= 9
    announced_at, timing = _timing(tk, cand["report_date"])
    row = cand | {
        "announced_at": announced_at, "timing": timing,
        "side": "bull" if bull else "bear", "entry_date": entry, "next_report": next_report,
        "next_report_estimated": estimated, "rate": rate, "spot": None, "spot_at": None, "chain": None, "note": None,
    }
    expiries = [e for e in tk.options
                if entry + timedelta(days=7) <= date.fromisoformat(e) <= next_report + timedelta(days=60)]
    if not expiries:
        return row | {"note": "no listed expiry in range"}

    quotes: list[list] = []
    for expiry in expiries:
        chain = tk.option_chain(expiry)
        if row["spot"] is None:
            row["spot"] = float(chain.underlying["regularMarketPrice"])
            row["spot_at"] = datetime.fromtimestamp(chain.underlying["regularMarketTime"], tz=timezone.utc)
        quotes += _quotes(chain.calls, expiry, "C", row["spot"]) + _quotes(chain.puts, expiry, "P", row["spot"])
    if not quotes:
        row["note"] = "no quoted strikes"
    row["chain"] = quotes or None
    return row


SETUP_COLUMNS = (
    "ticker", "report_date", "decile", "side", "surprise", "days_elapsed", "drift_to_date", "entry_date",
    "next_report", "next_report_estimated", "spot", "spot_at", "rate", "chain", "note", "announced_at", "timing",
    "drift_se", "beta", "rv_ratio",
)


def atm_iv_rows(row: dict) -> list[tuple]:
    """(ticker, date, expiry, days_to_expiry, atm_iv, spot) per expiry: the call and the put nearest spot, averaged."""
    if not (row["chain"] and row["spot"] and row["spot_at"]):
        return []
    day = row["spot_at"].astimezone(ZoneInfo(NEW_YORK)).date()
    by_expiry: dict[str, list[list]] = {}
    for q in row["chain"]:
        by_expiry.setdefault(q[0], []).append(q)
    out = []
    for expiry, qs in by_expiry.items():
        days = (date.fromisoformat(expiry) - day).days
        ivs = []
        for kind in ("C", "P"):
            side = [q for q in qs if q[1] == kind]
            if side:
                _, _, strike, bid, ask, *_ = min(side, key=lambda q: abs(q[2] - row["spot"]))
                ivs.append(implied_vol(kind, row["spot"], strike, row["rate"], days / 365, (bid + ask) / 2))
        ivs = [v for v in ivs if v is not None]
        if ivs:
            out.append((row["ticker"], day, date.fromisoformat(expiry), days, sum(ivs) / len(ivs), row["spot"]))
    return out


def clustered_se(x: np.ndarray, groups: np.ndarray) -> np.ndarray:
    """Per column, the standard error of the mean of x (NaN is missing), clustered by group, with the G/(G-1) correction."""
    valid = ~np.isnan(x)
    n = valid.sum(0)
    with np.errstate(invalid="ignore", divide="ignore"):
        resid = np.where(valid, x - np.nansum(x, 0) / n, 0.0)
        sums = np.zeros((groups.max() + 1, x.shape[1]))
        np.add.at(sums, groups, resid)
        hit = np.zeros_like(sums, dtype=bool)
        np.logical_or.at(hit, groups, valid)
        g = hit.sum(0)
        return np.sqrt((sums**2).sum(0) * g / (g - 1)) / n


def drift_se(conn: psycopg.Connection, pairs: set[tuple[str, int]]) -> dict[tuple[str, int], list[float | None]]:
    """Per (side, days_elapsed): by day 0..60, the standard error of the side's mean drift from days_elapsed to that day.

    Clustered by calendar quarter, since reports in a quarter share market news; None up to days_elapsed.
    """
    if not pairs:
        return {}
    rows = dw.query(conn, "select decile >= 9, day0, path from drift.events"
                          " where decile in (1, 2, 9, 10) and path is not null")
    out = {}
    for side in {s for s, _ in pairs}:
        mine = [(day0, path) for bull, day0, path in rows if bull == (side == "bull")]
        if not mine:
            continue
        quarters = pd.factorize(pd.DatetimeIndex([d for d, _ in mine]).to_period("Q"))[0]
        paths = np.full((len(mine), 62), np.nan)  # column d + 1 is day d
        for i, (_, path) in enumerate(mine):
            paths[i, :len(path)] = path
        for _, da in (p for p in pairs if p[0] == side):
            se = clustered_se(paths[:, 1:] - paths[:, [da + 1]], quarters)
            out[(side, da)] = [None if d <= da or not np.isfinite(v) else float(v) for d, v in enumerate(se)]
    return out


def _try_build(cand: dict, last_session: date, rate: float, client) -> dict | None:
    try:
        return build_setup(cand, last_session, rate, client)
    except Exception as exc:  # noqa: BLE001 - a failed ticker keeps its previous row
        log.warning("setup for %s failed: %s", cand["ticker"], type(exc).__name__)
        return None


def snapshot_setups(conn: psycopg.Connection, ticker_client=yf.Ticker) -> dict:
    """Bring drift.setups to today's candidates in one transaction; a ticker Yahoo failed on keeps its old row and fetched_at."""
    started = time.monotonic()
    cands = [
        {"ticker": t, "report_date": r, "decile": int(q), "surprise": _num(s), "days_elapsed": int(d),
         "drift_to_date": _num(dt), "last_year": ly, "beta": _num(b)}
        for t, r, q, s, d, dt, ly, b in dw.query(
            conn, "select ticker, report_date, decile, surprise, days_elapsed, drift_to_date,"
            # the third report back is the same quarter a year before the next report
            " (select q.d from (select e.report_date d from raw.earnings e"
            "  where e.ticker = l.ticker and e.report_date < l.report_date"
            "  order by e.report_date desc offset 2 limit 1) q where l.report_date - q.d between 250 and 300)"
            # adjusted beta (Blume) on ^GSPC over the latest 252 returns; the study is against ^GSPC
            ", (select case when count(*) >= 120 then 0.67 * regr_slope(x.s, x.m) + 0.33 end from ("
            "  select ln(y.adj_close / lag(y.adj_close) over w) s, ln(y.mc / lag(y.mc) over w) m,"
            "         row_number() over (order by y.date desc) rn"
            "  from (select p.date, p.adj_close, g.close mc from raw.daily_prices p"
            "   join raw.daily_prices g on g.ticker = '^GSPC' and g.date = p.date"
            "   where p.ticker = l.ticker and p.adj_close > 0 and g.close > 0"
            "   order by p.date desc limit 253) y window w as (order by y.date)) x"
            " where x.rn <= 252 and x.s is not null)"
            # no reaction yet means day +1 is not in raw.daily_prices: the setup would be priced before it
            " from public.drift_latest l where decile in (1, 2, 9, 10) and in_window and reaction is not null order by ticker"
        )
    ]
    last_session = dw.query(conn, "select max(date) from raw.daily_prices where ticker = '^GSPC'")[0][0]
    rate = _short_rate(conn)

    with ThreadPoolExecutor(max_workers=SETUP_WORKERS) as pool:
        attempts = list(pool.map(lambda c: _try_build(c, last_session, rate, ticker_client), cands))
    built = [r for r in attempts if r is not None]
    failed = len(attempts) - len(built)
    # Yahoo's next report is known today: no session left before it closes the window, as the journal exits then.
    closed = {(r["ticker"], r["report_date"]) for r in built if add_sessions(r["next_report"], -1) <= r["entry_date"]}
    kept = [c for c in cands if (c["ticker"], c["report_date"]) not in closed]
    written = [r for r in built if (r["ticker"], r["report_date"]) not in closed]
    # Yesterday's refresh, so known on the day; no row means too little implied-vol history.
    ratios = dict(dw.query(conn, "select ticker, ratio from drift.vol_ratio where ticker = any(%s)",
                           ([c["ticker"] for c in cands],)))
    for r in written:
        r["rv_ratio"] = ratios.get(r["ticker"])
    se = drift_se(conn, {(r["side"], r["days_elapsed"]) for r in written})
    for r in written:
        r["drift_se"] = se.get((r["side"], r["days_elapsed"]))

    updates = ", ".join(f"{c} = excluded.{c}" for c in SETUP_COLUMNS if c not in ("ticker", "report_date"))
    try:
        with conn.cursor() as cur:
            cur.execute(
                "delete from drift.setups where (ticker, report_date) not in"
                " (select t, r from unnest(%s::text[], %s::date[]) as c(t, r))",
                ([c["ticker"] for c in kept], [c["report_date"] for c in kept]),
            )
            cur.executemany(
                f"insert into drift.setups ({', '.join(SETUP_COLUMNS)}) values"
                f" ({', '.join({'chain': '%s::jsonb', 'drift_se': '%s::float8[]'}.get(c, '%s') for c in SETUP_COLUMNS)})"
                f" on conflict (ticker, report_date) do update set {updates}, fetched_at = now()",
                [tuple(json.dumps(r[c]) if c == "chain" and r[c] is not None else r[c] for c in SETUP_COLUMNS)
                 for r in written],
            )
            cur.executemany(
                "insert into drift.iv_history (ticker, date, expiry, days_to_expiry, atm_iv, spot)"
                " values (%s, %s, %s, %s, %s, %s)"
                " on conflict (ticker, date, expiry) do update set"
                " days_to_expiry = excluded.days_to_expiry, atm_iv = excluded.atm_iv, spot = excluded.spot",
                [t for r in written for t in atm_iv_rows(r)],
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    if failed and not built:
        raise RuntimeError(f"all {failed} setups failed to fetch")
    return {
        "candidates": len(cands),
        "written": len(written),
        "window_closed": len(closed),
        "with_chain": sum(bool(r["chain"]) for r in written),
        "quotes": sum(len(r["chain"] or []) for r in written),
        "errors": failed,
        "duration_seconds": round(time.monotonic() - started, 1),
    }


def _quote_leg(frame: pd.DataFrame, leg: dict, spot: float, rate: float, tau: float) -> dict | None:
    """{bid, ask, mid, iv} for the leg's contract, or None when it is not listed or has no ask."""
    hit = frame[(frame["strike"] - leg["strike"]).abs() < 1e-6]
    if hit.empty:
        return None
    bid, ask = float(hit.iloc[0]["bid"]), float(hit.iloc[0]["ask"])
    if not (ask > 0 and bid >= 0):
        return None
    mid = (bid + ask) / 2
    return {"bid": bid, "ask": ask, "mid": mid, "iv": implied_vol(leg["type"], spot, leg["strike"], rate, tau, mid)}


def _note_once(conn: psycopg.Connection, jid: int, notes: str | None, today: date, problem: str) -> None:
    """Append `problem` to the row's notes unless an earlier day already did."""
    if problem in (notes or ""):
        return
    with conn.cursor() as cur:
        cur.execute("update drift.journal set notes = %s where id = %s",
                    ("; ".join(x for x in (notes, f"{today}: {problem}") if x), jid))
    conn.commit()


def _settle(cur, jid: int, closed_on: date, spot: float, legs: list[dict], exit_legs: list[dict], reason: str) -> None:
    pnl = 100 * sum(l["qty"] * (q["exit_price"] - l["entry_price"]) for l, q in zip(legs, exit_legs))
    cur.execute(
        "update drift.journal set status = 'closed', closed_on = %s, exit_spot = %s, exit_legs = %s::jsonb,"
        " realized_pnl = %s, close_reason = %s where id = %s",
        (closed_on, spot, json.dumps(exit_legs), pnl, reason, jid),
    )


def journal_mark(conn: psycopg.Connection, ticker_client=yf.Ticker, today: date | None = None) -> dict:
    """Record today's quote of every open journal row and close the ones that reached their exit."""
    today = today or datetime.now(ZoneInfo(NEW_YORK)).date()
    rate = _short_rate(conn)
    rows = dw.query(
        conn,
        "select j.id, j.ticker, j.expiry, j.legs, j.planned_exit, j.notes, j.next_report"
        " from drift.journal j where j.status = 'open' order by j.ticker, j.id",
    )
    tickers: dict = {}
    chains: dict = {}
    counts = {"open": len(rows), "marked": 0, "closed": 0, "missing": 0, "errors": 0}
    for jid, ticker, expiry, legs, planned_exit, notes, next_report in rows:
        try:
            if today >= expiry:
                # The run is after the close, so on and after expiry the position settles at intrinsic value on the expiry-day close.
                found = dw.query(conn, "select close from raw.daily_prices where ticker = %s and date = %s", (ticker, expiry))
                if not found:
                    counts["missing"] += 1
                    _note_once(conn, jid, notes, today, f"waiting for the {expiry} close of {ticker}")
                    continue
                close = float(found[0][0])
                exits = []
                for l in legs:
                    x = max(close - l["strike"], 0) if l["type"] == "C" else max(l["strike"] - close, 0)
                    exits.append({"bid": x, "ask": x, "mid": x, "iv": None, "exit_price": x})
                with conn.cursor() as cur:
                    _settle(cur, jid, expiry, close, legs, exits, "expiry")
                conn.commit()
                counts["closed"] += 1
                continue

            if (ticker, expiry) not in chains:
                try:
                    tk = tickers.setdefault(ticker, ticker_client(ticker))
                    chains[ticker, expiry] = tk.option_chain(expiry.isoformat())
                except Exception:  # noqa: BLE001 - an unfetchable chain leaves its rows open, it does not fail the run
                    chains[ticker, expiry] = None
            chain = chains[ticker, expiry]
            quotes = None
            if chain is not None:
                spot = float(chain.underlying["regularMarketPrice"])
                tau = (expiry - today).days / 365
                quotes = [_quote_leg(chain.calls if l["type"] == "C" else chain.puts, l, spot, rate, tau) for l in legs]
            if quotes is None or None in quotes:
                counts["missing"] += 1
                _note_once(conn, jid, notes, today, f"no quote for {ticker} {expiry}")
                continue

            with conn.cursor() as cur:
                cur.execute(
                    "insert into drift.journal_marks (journal_id, date, spot, legs, value) values (%s, %s, %s, %s::jsonb, %s)"
                    " on conflict (journal_id, date) do update set spot = excluded.spot, legs = excluded.legs, value = excluded.value",
                    (jid, today, spot, json.dumps(quotes), sum(l["qty"] * q["mid"] for l, q in zip(legs, quotes))),
                )
                reason = ("planned_exit" if today >= planned_exit
                          else "next_report" if next_report and today >= add_sessions(next_report, -1) else None)
                if reason:
                    # Closing sells what was bought at the bid and buys back what was sold at the ask.
                    exits = [q | {"exit_price": q["bid"] if l["qty"] > 0 else q["ask"]} for l, q in zip(legs, quotes)]
                    _settle(cur, jid, today, spot, legs, exits, reason)
                    counts["closed"] += 1
            conn.commit()
            counts["marked"] += 1
        except Exception:  # noqa: BLE001 - one bad row must not stop the rest
            log.exception("journal row %s failed", jid)
            conn.rollback()
            counts["errors"] += 1
    return counts


def _insert_journal(cur, source: str, t: dict) -> int | None:
    """The new row's id, or None when a paper row for the same ticker, report, structure, expiry and day exists."""
    cur.execute(
        "insert into drift.journal (source, ticker, report_date, side, structure, expiry, legs, contracts, opened_on,"
        " entry_spot, planned_exit, expected_return, expected, entry_greeks, notes, anomaly, next_report)"
        " values (%s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s, %s, %s)"
        + (" on conflict (ticker, report_date, structure, expiry, opened_on) where source = 'paper' do nothing"
           if source == "paper" else "")
        + " returning id",
        (source, t["ticker"], t["report_date"], t["side"], t["structure"], t["expiry"], json.dumps(t["legs"]),
         t.get("contracts", 1), t["opened_on"], t["entry_spot"], t["planned_exit"], t.get("expected_return"),
         json.dumps(t["expected"]) if t.get("expected") else None,
         json.dumps(t["entry_greeks"]) if t.get("entry_greeks") else None, t.get("notes"),
         t.get("anomaly", "earnings-drift"), t.get("next_report")),
    )
    row = cur.fetchone()
    return row[0] if row else None


def journal_open(conn: psycopg.Connection, url: str) -> dict:
    """Log the site's current recommendations as paper trades, once per ticker, structure, expiry and day."""
    resp = requests.get(f"{url.rstrip('/')}/api/drift/recommendations", timeout=60)
    resp.raise_for_status()
    body = resp.json()
    received = len(body["recommendations"])
    if not body["fetched_at"]:
        return {"received": received, "inserted": 0}
    fetched = datetime.fromisoformat(body["fetched_at"])
    latest = dw.query(conn, "select max(fetched_at) from drift.setups")[0][0]
    if latest and fetched < latest:
        # Guards against a snapshot older than the database's, whose prices would be logged as today's.
        return {"received": received, "inserted": 0, "stale": True}
    opened_on = fetched.astimezone(ZoneInfo(NEW_YORK)).date()
    inserted = 0
    with conn.cursor() as cur:
        for r in body["recommendations"]:
            inserted += _insert_journal(cur, "paper", r | {
                "opened_on": opened_on,
                "report_date": date.fromisoformat(r["report_date"]),
                "expiry": date.fromisoformat(r["expiry"]),
                "planned_exit": date.fromisoformat(r["planned_exit"]),
                "next_report": date.fromisoformat(r["next_report"]),
            }) is not None
    conn.commit()
    return {"received": received, "inserted": inserted}


def journal_add(conn: psycopg.Connection, trade: dict) -> int:
    """Insert a hand-entered trade and return its id; every real fill is its own trade."""
    with conn.cursor() as cur:
        cur.execute("select next_report from drift.setups where ticker = %s and report_date = %s",
                    (trade["ticker"], trade["report_date"]))
        found = cur.fetchone()
        jid = _insert_journal(cur, "manual", trade | {"next_report": found[0] if found else None})
    conn.commit()
    return jid


JOURNAL_COLUMNS = (
    "id, source, ticker, report_date, side, structure, expiry, legs, contracts, opened_on, entry_spot, planned_exit,"
    " expected_return, expected, entry_greeks, status, closed_on, exit_spot, exit_legs, realized_pnl, close_reason, notes,"
    " anomaly"
)


def journal_rows(conn: psycopg.Connection, source: str) -> list[dict]:
    """The journal rows of one source, newest first, in the columns of the public view."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"select {JOURNAL_COLUMNS} from drift.journal where source = %s order by opened_on desc, id desc", (source,))
        return cur.fetchall()


def journal_marks_of(conn: psycopg.Connection, journal_id: int) -> list[dict]:
    """One row's daily marks, oldest first."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("select journal_id, date, spot, legs, value from drift.journal_marks where journal_id = %s order by date", (journal_id,))
        return cur.fetchall()


def _pct(x) -> str:
    return "     -" if x is None else f"{float(x) * 100:6.2f}"


def main() -> int:
    with dw.connect() as conn, conn.cursor() as cur:
        cur.execute(
            "select decile, day, car from drift.curve where day in (1, 5, 20, 60) order by decile, day"
        )
        table: dict[int, dict[int, object]] = {}
        for decile, day, car in cur.fetchall():
            table.setdefault(decile, {})[day] = car
        print("decile   day1%   day5%  day20%  day60%")
        for decile, days in table.items():
            print(f"{decile:6d}  " + "  ".join(_pct(days.get(d)) for d in (1, 5, 20, 60)))

        cur.execute(
            "select horizon, spread, t_stat, quarters, events from drift.spread order by horizon"
        )
        print("\nhorizon  spread%  t_stat  quarters  events")
        for horizon, spread, t, quarters, events in cur.fetchall():
            tt = "     -" if t is None else f"{float(t):6.2f}"
            print(f"{horizon:7d}  {_pct(spread)}  {tt}  {quarters:8d}  {events:6d}")

        failures = check(conn)
    print()
    for f in failures:
        print(f"FAIL {f}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
