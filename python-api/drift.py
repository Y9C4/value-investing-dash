"""Post-earnings announcement drift: refresh the drift.* views and sanity-check them.

`python drift.py` is read-only: it prints the decile table and spreads, then the checks.
"""

from __future__ import annotations

import math
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

import numpy as np
import pandas as pd
import psycopg
import yfinance as yf
from pandas.tseries.holiday import USFederalHolidayCalendar
from scipy.stats import norm, spearmanr

import dw

TRADE_WORKERS = 4
DEFAULT_RATE = 0.04
# shortcut: US federal holidays miss Good Friday and count Columbus/Veterans Day closed; use an exchange calendar if dates must be exact.
_HOLIDAYS = USFederalHolidayCalendar().holidays("2024-01-01", "2035-12-31").values.astype("datetime64[D]")

TRADE_COLUMNS = (
    "ticker", "report_date", "decile", "surprise", "days_elapsed", "drift_to_date", "expected_drift",
    "entry_date", "exit_date", "exit_reason", "next_report", "next_report_estimated",
    "spot", "spot_at", "contract", "expiry", "strike", "bid", "ask", "mid", "iv", "delta",
    "open_interest", "volume", "last_trade_at", "breakeven_move", "modelled_return",
    "liquid", "note",
)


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


def exit_for(last_session: date, days_elapsed: int, next_report: date) -> tuple[date, str]:
    day60 = add_sessions(last_session, 60 - days_elapsed)
    before = add_sessions(next_report, -1)
    return (before, "next report") if before < day60 else (day60, "day 60")


def bs_call(spot: float, strike: float, t: float, rate: float, vol: float) -> float:
    if t <= 0 or vol <= 0:
        return max(spot - strike, 0.0)
    d1 = (math.log(spot / strike) + (rate + vol * vol / 2) * t) / (vol * math.sqrt(t))
    return spot * norm.cdf(d1) - strike * math.exp(-rate * t) * norm.cdf(d1 - vol * math.sqrt(t))


def bs_delta(spot: float, strike: float, t: float, rate: float, vol: float) -> float:
    if t <= 0 or vol <= 0:
        return float(spot > strike)
    return float(norm.cdf((math.log(spot / strike) + (rate + vol * vol / 2) * t) / (vol * math.sqrt(t))))


def choose_expiry(expiries, exit_date: date) -> str | None:
    """First listed expiry at least a week after exit, clear of final-week decay."""
    floor = exit_date + timedelta(days=7)
    return next((e for e in sorted(expiries) if date.fromisoformat(e) >= floor), None)


def choose_call(calls: pd.DataFrame, spot: float):
    """Quoted call nearest the money; a tie takes the lower strike."""
    quoted = calls[calls["bid"] > 0]
    if quoted.empty:
        return None
    return quoted.assign(gap=(quoted["strike"] - spot).abs()).sort_values(["gap", "strike"]).iloc[0]


def is_liquid(bid: float, ask: float, open_interest) -> bool:
    mid = (bid + ask) / 2
    return bool(bid > 0 and mid > 0 and open_interest is not None and open_interest >= 100
                and (ask - bid) / mid <= 0.10)


def top_fifth_path(rows) -> dict[int, float]:
    """Events-weighted mean car per day over (day, car, events) rows of deciles 9 and 10."""
    num: dict[int, float] = {}
    den: dict[int, int] = {}
    for day, car, events in rows:
        num[day] = num.get(day, 0.0) + float(car) * events
        den[day] = den.get(day, 0) + events
    return {d: num[d] / den[d] for d in num if den[d]}


def _num(x):
    return None if x is None or pd.isna(x) else float(x)


def _next_report(tk, last_session: date, report_date: date) -> tuple[date, bool]:
    try:
        dates = (tk.calendar or {}).get("Earnings Date") or []
        return min(d for d in dates if d > last_session), False
    except Exception:  # noqa: BLE001 - a missing calendar falls back to the estimate
        return report_date + timedelta(days=91), True


def build_row(cand: dict, last_session: date, rate: float, today: date, client) -> dict | None:
    """One trade row, or None when the exit is not after the entry."""
    tk = client(cand["ticker"])
    next_report, estimated = _next_report(tk, last_session, cand["report_date"])
    entry = add_sessions(last_session, 1)
    exit_date, reason = exit_for(last_session, cand["days_elapsed"], next_report)
    if exit_date <= entry:
        return None
    row = dict.fromkeys(TRADE_COLUMNS) | {
        "ticker": cand["ticker"], "report_date": cand["report_date"], "decile": cand["decile"],
        "surprise": cand["surprise"], "days_elapsed": cand["days_elapsed"],
        "drift_to_date": cand["drift_to_date"], "expected_drift": cand["expected_drift"],
        "entry_date": entry, "exit_date": exit_date, "exit_reason": reason,
        "next_report": next_report, "next_report_estimated": estimated,
    }
    try:
        expiries = tk.options
        if not expiries:
            return row | {"note": "no listed options"}
        expiry = choose_expiry(expiries, exit_date)
        if expiry is None:
            return row | {"note": "no expiry after exit"}
        chain = tk.option_chain(expiry)
        spot = float(chain.underlying["regularMarketPrice"])
        spot_at = datetime.fromtimestamp(chain.underlying["regularMarketTime"], tz=timezone.utc)
        row |= {"spot": spot, "spot_at": spot_at, "expiry": date.fromisoformat(expiry)}
        pick = choose_call(chain.calls, spot)
        if pick is None:
            return row | {"note": "no quoted calls"}
        bid, ask, iv = float(pick["bid"]), float(pick["ask"]), _num(pick["impliedVolatility"])
        strike = float(pick["strike"])
        oi = _num(pick["openInterest"])
        last_trade = pick["lastTradeDate"]
        row |= {
            "contract": pick["contractSymbol"], "strike": strike, "bid": bid, "ask": ask,
            "mid": (bid + ask) / 2, "iv": iv,
            "open_interest": None if oi is None else int(oi),
            "volume": None if _num(pick["volume"]) is None else int(pick["volume"]),
            "last_trade_at": None if pd.isna(last_trade) else pd.Timestamp(last_trade).to_pydatetime(),
            "liquid": is_liquid(bid, ask, None if oi is None else int(oi)),
        }
        if ask > 0:
            row["breakeven_move"] = (strike + ask) / spot - 1
        if iv and iv > 0:
            expiry_d = date.fromisoformat(expiry)
            row["delta"] = bs_delta(spot, strike, (expiry_d - today).days / 365, rate, iv)
            if ask > 0:
                value = bs_call(spot * (1 + cand["expected_drift"]), strike,
                                (expiry_d - exit_date).days / 365, rate, iv)
                row["modelled_return"] = value / ask - 1
        return row
    except Exception as exc:  # noqa: BLE001 - Yahoo failures are recorded per ticker, not fatal
        return row | {"note": f"quote error: {type(exc).__name__}"}


def snapshot_trades(conn: psycopg.Connection, ticker_client=yf.Ticker) -> dict:
    """Replace drift.trades with today's setups in one transaction, so a failed run keeps yesterday's."""
    started = time.monotonic()
    curve = top_fifth_path(dw.query(
        conn, "select day, car, events from drift.curve where decile in (9, 10)"))
    cands = [
        {"ticker": t, "report_date": r, "decile": int(q), "surprise": _num(s), "days_elapsed": int(d),
         "drift_to_date": _num(dt), "expected_drift": curve[60] - curve[int(d)]}
        for t, r, q, s, d, dt in dw.query(
            conn, "select ticker, report_date, decile, surprise, days_elapsed, drift_to_date"
            " from public.drift_latest where decile in (9, 10) and days_elapsed < 60 order by ticker")
        if 60 in curve and int(d) in curve
    ]
    last_session = dw.query(conn, "select max(date) from raw.daily_prices where ticker = '^GSPC'")[0][0]
    rate = dw.query(conn, "select short_rate from warehouse.market order by as_of desc limit 1")
    rate = float(rate[0][0]) if rate and rate[0][0] is not None else DEFAULT_RATE
    today = date.today()

    with ThreadPoolExecutor(max_workers=TRADE_WORKERS) as pool:
        rows = [r for r in pool.map(
            lambda c: build_row(c, last_session, rate, today, ticker_client), cands) if r]

    try:
        with conn.cursor() as cur:
            cur.execute("delete from drift.trades")
            cur.executemany(
                f"insert into drift.trades ({', '.join(TRADE_COLUMNS)})"
                f" values ({', '.join(['%s'] * len(TRADE_COLUMNS))})",
                [tuple(r[c] for c in TRADE_COLUMNS) for r in rows],
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    return {
        "candidates": len(cands),
        "written": len(rows),
        "liquid": sum(bool(r["liquid"]) for r in rows),
        "errors": sum(str(r["note"]).startswith("quote error") for r in rows),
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
