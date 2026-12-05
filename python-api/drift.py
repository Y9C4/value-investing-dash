"""Post-earnings announcement drift: refresh the drift.* views and sanity-check them.

`python drift.py` is read-only: it prints the decile table and spreads, then the checks.
"""

from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from datetime import time as time_of_day

import numpy as np
import pandas as pd
import psycopg
import yfinance as yf
from pandas.tseries.holiday import USFederalHolidayCalendar
from scipy.stats import spearmanr

import dw

SETUP_WORKERS = 4
MAX_EXPIRY_FAILURES = 3
STRIKE_BAND = 0.25
NEW_YORK = "America/New_York"
MARKET_OPEN, MARKET_CLOSE = time_of_day(9, 30), time_of_day(16, 0)
DEFAULT_RATE = 0.04
# shortcut: US federal holidays miss Good Friday and count Columbus/Veterans Day closed; use an exchange calendar if dates must be exact.
_HOLIDAYS = USFederalHolidayCalendar().holidays("2024-01-01", "2035-12-31").values.astype("datetime64[D]")


def refresh(conn: psycopg.Connection) -> dict:
    """Rebuild drift.events, curve and spread. See drift.refresh()."""
    with conn.cursor() as cur:
        cur.execute("select drift.refresh()")
        summary = cur.fetchone()[0]
    conn.commit()
    return summary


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
            " where path is not null and array_length(path, 1) <> 62"
        )
        n = cur.fetchone()[0]
        if n:
            failures.append(f"{n} events have a path that is not 62 days long")
    return failures


def add_sessions(d: date, n: int) -> date:
    # roll forward so "one session before" a weekend date is the Friday
    return np.busday_offset(np.datetime64(d), n, roll="forward", holidays=_HOLIDAYS).astype(date)


def _num(x):
    return None if x is None or pd.isna(x) else float(x)


def _next_report(tk, last_session: date, report_date: date) -> tuple[date, bool]:
    try:
        dates = (tk.calendar or {}).get("Earnings Date") or []
        return min(d for d in dates if d > last_session), False
    except Exception:  # noqa: BLE001 - a missing calendar falls back to the estimate
        return report_date + timedelta(days=91), True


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


def build_setup(cand: dict, last_session: date, rate: float, client) -> tuple[dict, int]:
    """A drift.setups row for one candidate and how many Yahoo fetches failed."""
    tk = client(cand["ticker"])
    next_report, estimated = _next_report(tk, last_session, cand["report_date"])
    entry = add_sessions(last_session, 1)
    bull = cand["decile"] >= 9
    announced_at, timing = _timing(tk, cand["report_date"])
    row = cand | {
        "announced_at": announced_at, "timing": timing,
        "side": "bull" if bull else "bear", "entry_date": entry, "next_report": next_report,
        "next_report_estimated": estimated, "rate": rate, "spot": None, "spot_at": None, "chain": None, "note": None,
    }
    try:
        expiries = [e for e in tk.options
                    if entry + timedelta(days=7) <= date.fromisoformat(e) <= next_report + timedelta(days=60)]
    except Exception as exc:  # noqa: BLE001 - Yahoo failures are recorded per ticker, not fatal
        return row | {"note": f"quote error: {type(exc).__name__}"}, 1
    if not expiries:
        return row | {"note": "no listed expiry in range"}, 0

    quotes: list[list] = []
    failed = 0
    for expiry in expiries:
        try:
            chain = tk.option_chain(expiry)
            if row["spot"] is None:
                row["spot"] = float(chain.underlying["regularMarketPrice"])
                row["spot_at"] = datetime.fromtimestamp(chain.underlying["regularMarketTime"], tz=timezone.utc)
            quotes += _quotes(chain.calls, expiry, "C", row["spot"]) + _quotes(chain.puts, expiry, "P", row["spot"])
        except Exception:  # noqa: BLE001 - one bad expiry should not lose the others
            failed += 1
    if failed > MAX_EXPIRY_FAILURES or (failed and not quotes):
        row["note"] = f"{failed} of {len(expiries)} expiries failed"
    elif not quotes:
        row["note"] = "no quoted strikes"
    row["chain"] = quotes or None
    return row, failed


SETUP_COLUMNS = (
    "ticker", "report_date", "decile", "side", "surprise", "days_elapsed", "drift_to_date", "entry_date",
    "next_report", "next_report_estimated", "spot", "spot_at", "rate", "chain", "note", "announced_at", "timing",
)


def snapshot_setups(conn: psycopg.Connection, ticker_client=yf.Ticker) -> dict:
    """Replace drift.setups with today's setups and their quotes in one transaction, so a failed run keeps yesterday's."""
    started = time.monotonic()
    cands = [
        {"ticker": t, "report_date": r, "decile": int(q), "surprise": _num(s), "days_elapsed": int(d),
         "drift_to_date": _num(dt)}
        for t, r, q, s, d, dt in dw.query(
            conn, "select ticker, report_date, decile, surprise, days_elapsed, drift_to_date"
            " from public.drift_latest where decile in (1, 2, 9, 10) and days_elapsed < 60 order by ticker"
        )
    ]
    last_session = dw.query(conn, "select max(date) from raw.daily_prices where ticker = '^GSPC'")[0][0]
    rate = dw.query(conn, "select short_rate from warehouse.market order by as_of desc limit 1")
    rate = float(rate[0][0]) if rate and rate[0][0] is not None else DEFAULT_RATE

    with ThreadPoolExecutor(max_workers=SETUP_WORKERS) as pool:
        built = list(pool.map(lambda c: build_setup(c, last_session, rate, ticker_client), cands))

    try:
        with conn.cursor() as cur:
            cur.execute("delete from drift.setups")
            cur.executemany(
                f"insert into drift.setups ({', '.join(SETUP_COLUMNS)})"
                f" values ({', '.join('%s::jsonb' if c == 'chain' else '%s' for c in SETUP_COLUMNS)})",
                [tuple(json.dumps(r[c]) if c == "chain" and r[c] is not None else r[c] for c in SETUP_COLUMNS)
                 for r, _ in built],
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    return {
        "candidates": len(cands),
        "written": len(built),
        "with_chain": sum(bool(r["chain"]) for r, _ in built),
        "quotes": sum(len(r["chain"] or []) for r, _ in built),
        "errors": sum(bool(f) for _, f in built),
        "duration_seconds": round(time.monotonic() - started, 1),
    }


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
