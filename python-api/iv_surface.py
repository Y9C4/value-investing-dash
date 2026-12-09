"""Daily option-skew collector: one drift.iv_surface_daily row per universe ticker, from the Yahoo expiry nearest 30 DTE.

    python iv_surface.py                          # write to DATABASE_URL (upsert on ticker, date)
    python iv_surface.py --dry-run [--tickers A,B]  # compute and print, write nothing

Exits 1 (partial) when more than 10% of tickers fail; the rows that succeeded are still written.
"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

import yfinance as yf

import drift
import dw
import edgar

TARGET_DTE, MAX_FAIL, TOLERANCE = 30, 0.10, 0.03  # days; failed share of tickers; how far K/S may sit from its target
COLUMNS = ("ticker", "date", "expiry", "spot", "atm_call_iv", "atm_put_iv", "otm_put_iv", "otm_call_iv",
           "call_oi", "put_oi", "call_vol", "put_vol")
# thin reruns must not null good data: every IV, interest and volume column keeps its stored value when the new one is null
UPSERT = ("insert into drift.iv_surface_daily (" + ", ".join(COLUMNS) + ") values (" + ", ".join(["%s"] * len(COLUMNS)) + ")"
          " on conflict (ticker, date) do update set expiry = excluded.expiry, spot = excluded.spot, "
          + ", ".join(f"{c} = coalesce(excluded.{c}, drift.iv_surface_daily.{c})" for c in COLUMNS[4:]))
log = logging.getLogger(__name__)


def nearest_expiry(expiries: list[str], day: date) -> str | None:
    """The listed expiry whose days to expiry is closest to 30; expiries already past are ignored."""
    live = [e for e in expiries if (date.fromisoformat(e) - day).days > 0]
    return min(live, key=lambda e: abs((date.fromisoformat(e) - day).days - TARGET_DTE), default=None)


def nearest_strike(quotes: list[dict], spot: float, ratio: float) -> dict | None:
    """The quote whose strike is closest to ratio * spot, or None when even that is over 3% of spot away."""
    best = min(quotes, key=lambda q: abs(q["strike"] - ratio * spot), default=None)
    return best if best and abs(best["strike"] / spot - ratio) <= TOLERANCE else None


def _iv(kind: str, quote: dict | None, spot: float, rate: float, tau: float) -> float | None:
    return quote and drift.implied_vol(kind, spot, quote["strike"], rate, tau, (quote["bid"] + quote["ask"]) / 2)


def _total(quotes: list[dict], key: str) -> int | None:
    vals = [q[key] for q in quotes if q.get(key) == q.get(key) and q.get(key) is not None]  # NaN != NaN
    return int(sum(vals)) if vals else None


def build_row(ticker: str, day: date, expiry: str, spot: float, rate: float, calls: list[dict], puts: list[dict]) -> dict | None:
    """The table row from one expiry's call and put quotes (dicts of strike, bid, ask, openInterest, volume); None when no IV solves."""
    tau = (date.fromisoformat(expiry) - day).days / 365
    live = lambda qs: [q for q in qs if q["bid"] > 0 and q["ask"] >= q["bid"]]
    qc, qp = live(calls), live(puts)
    put_at = {q["strike"]: q for q in qp}
    atm = nearest_strike([q for q in qc if q["strike"] in put_at], spot, 1.0)  # one strike quoted on both sides
    row = {
        "ticker": ticker, "date": day, "expiry": date.fromisoformat(expiry), "spot": spot,
        "atm_call_iv": _iv("C", atm, spot, rate, tau),
        "atm_put_iv": _iv("P", atm and put_at[atm["strike"]], spot, rate, tau),
        "otm_put_iv": _iv("P", nearest_strike(qp, spot, 0.95), spot, rate, tau),
        "otm_call_iv": _iv("C", nearest_strike(qc, spot, 1.05), spot, rate, tau),
        "call_oi": _total(calls, "openInterest"), "put_oi": _total(puts, "openInterest"),
        "call_vol": _total(calls, "volume"), "put_vol": _total(puts, "volume"),
    }
    return row if any(row[k] is not None for k in COLUMNS[4:8]) else None


def skew(row: dict) -> float | None:
    """otm_put_iv - atm_call_iv (Xing, Zhang & Zhao)."""
    return None if row["otm_put_iv"] is None or row["atm_call_iv"] is None else row["otm_put_iv"] - row["atm_call_iv"]


def iv_spread(row: dict) -> float | None:
    """atm_call_iv - atm_put_iv (Cremers & Weinbaum)."""
    return None if row["atm_call_iv"] is None or row["atm_put_iv"] is None else row["atm_call_iv"] - row["atm_put_iv"]


def _retry(fn, *args):
    """fn(*args), retried with 1s then 2s backoff on any Yahoo failure (429, dropped connection); the third failure raises."""
    for attempt in range(3):
        try:
            return fn(*args)
        except Exception:  # noqa: BLE001 - yfinance raises requests, curl and its own rate-limit errors
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def fetch_row(ticker: str, rate: float, client=yf.Ticker) -> dict:
    """Fetch one ticker's expiry nearest 30 DTE and build its row; raises when Yahoo or the quotes give nothing."""
    tk = client(ticker)
    expiries = list(_retry(lambda: tk.options))
    # the chain's own quote time dates the row, as drift.atm_iv_rows does
    first = _retry(tk.option_chain, expiries[0]) if expiries else None
    if first is None:
        raise ValueError("no listed expiries")
    day = datetime.fromtimestamp(first.underlying["regularMarketTime"], tz=timezone.utc).astimezone(ZoneInfo(drift.NEW_YORK)).date()
    expiry = nearest_expiry(expiries, day)
    if expiry is None:
        raise ValueError("no live expiry")
    chain = first if expiry == expiries[0] else _retry(tk.option_chain, expiry)
    row = build_row(ticker, day, expiry, float(chain.underlying["regularMarketPrice"]), rate,
                    chain.calls.to_dict("records"), chain.puts.to_dict("records"))
    if row is None:
        raise ValueError(f"no usable quotes at {expiry}")
    return row


def collect(tickers: list[str], rate: float, client=yf.Ticker) -> tuple[list[dict], list[str]]:
    """(rows, failed tickers); a failing ticker is logged, never fatal."""
    def one(t):
        try:
            return fetch_row(t, rate, client)
        except Exception as e:  # noqa: BLE001 - one bad ticker must not stop the run
            log.warning("%s failed: %s", t, e)
            return None

    with ThreadPoolExecutor(max_workers=drift.SETUP_WORKERS) as pool:
        results = list(pool.map(one, tickers))
    rows = [r for r in results if r is not None]
    return rows, [t for t, r in zip(tickers, results) if r is None]


def write(conn, rows: list[dict]) -> None:
    with conn.cursor() as cur:
        cur.executemany(UPSERT, [tuple(r[c] for c in COLUMNS) for r in rows])
    conn.commit()


def exit_code(failed: int, total: int) -> int:
    """0, or 1 (partial) when more than 10% of tickers failed or there was nothing to collect."""
    return 1 if total == 0 or failed / total > MAX_FAIL else 0


def run(argv: list[str] | None = None, client=yf.Ticker) -> dict:
    """One collection. Shaped for jobs.record, plus exit_code (0, or 1 when partial)."""
    started = time.monotonic()
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--tickers")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    tickers = a.tickers.split(",") if a.tickers else edgar.universe()
    with closing(dw.connect()) as conn:  # closed before the minutes-long Yahoo fetch, which would outlive an idle connection
        rate = drift._short_rate(conn)
    rows, failed = collect(tickers, rate, client)
    if a.dry_run:
        for r in rows:
            print({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()}
                  | {"skew": skew(r), "iv_spread": iv_spread(r)})
    elif rows:
        with closing(dw.connect()) as conn:
            write(conn, rows)
    print(f"{len(rows)} rows, {len(failed)} failed of {len(tickers)}, rate {rate:.4f}", file=sys.stderr)
    return {
        "exit_code": exit_code(len(failed), len(tickers)),
        "tickers_requested": len(tickers),
        "tickers_failed": failed,
        "rows_fetched": len(rows),
        "rows_upserted": 0 if a.dry_run else len(rows),
        "duration_seconds": round(time.monotonic() - started, 1),
    }


def main(argv: list[str] | None = None, client=yf.Ticker) -> int:
    return run(argv, client)["exit_code"]


if __name__ == "__main__":
    sys.exit(main())
