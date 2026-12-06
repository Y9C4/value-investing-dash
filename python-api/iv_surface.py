"""Daily option-skew collector: one drift.iv_surface_daily row per universe ticker, from the Yahoo expiry nearest 30 DTE.

    python iv_surface.py                          # write to DATABASE_URL (upsert on ticker, date)
    python iv_surface.py --dry-run [--tickers A,B]  # compute and print, write nothing

Exits 1 (partial) when more than 10% of tickers fail; the rows that succeeded are still written.
"""

from __future__ import annotations

import argparse
import logging
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

import yfinance as yf

import drift
import dw
import edgar

TARGET_DTE, MAX_FAIL, TOLERANCE = 30, 0.10, 0.03  # days; failed share of tickers; how far K/S may sit from its target
COLUMNS = ("ticker", "date", "expiry", "spot", "atm_call_iv", "atm_put_iv", "otm_put_iv", "otm_call_iv",
           "call_oi", "put_oi", "call_vol", "put_vol")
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
    row = {
        "ticker": ticker, "date": day, "expiry": date.fromisoformat(expiry), "spot": spot,
        "atm_call_iv": _iv("C", nearest_strike(qc, spot, 1.0), spot, rate, tau),
        "atm_put_iv": _iv("P", nearest_strike(qp, spot, 1.0), spot, rate, tau),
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


def fetch_row(ticker: str, rate: float, client=yf.Ticker) -> dict:
    """Fetch one ticker's expiry nearest 30 DTE and build its row; raises when Yahoo or the quotes give nothing."""
    tk = client(ticker)
    expiries = list(tk.options)
    # the chain's own quote time dates the row, as drift.atm_iv_rows does
    first = tk.option_chain(expiries[0]) if expiries else None
    if first is None:
        raise ValueError("no listed expiries")
    under = first.underlying
    day = datetime.fromtimestamp(under["regularMarketTime"], tz=timezone.utc).astimezone(ZoneInfo(drift.NEW_YORK)).date()
    expiry = nearest_expiry(expiries, day)
    if expiry is None:
        raise ValueError("no live expiry")
    chain = first if expiry == expiries[0] else tk.option_chain(expiry)
    row = build_row(ticker, day, expiry, float(under["regularMarketPrice"]), rate,
                    chain.calls.to_dict("records"), chain.puts.to_dict("records"))
    if row is None:
        raise ValueError(f"no usable quotes at {expiry}")
    return row


def collect(tickers: list[str], rate: float, client=yf.Ticker) -> tuple[list[dict], int]:
    """(rows, failed ticker count); a failing ticker is logged, never fatal."""
    def one(t):
        try:
            return fetch_row(t, rate, client)
        except Exception as e:  # noqa: BLE001 - one bad ticker must not stop the run
            log.warning("%s failed: %s", t, e)
            return None

    with ThreadPoolExecutor(max_workers=drift.SETUP_WORKERS) as pool:
        results = list(pool.map(one, tickers))
    rows = [r for r in results if r is not None]
    return rows, len(results) - len(rows)


def exit_code(failed: int, total: int) -> int:
    """0, or 1 (partial) when more than 10% of tickers failed or there was nothing to collect."""
    return 1 if total == 0 or failed / total > MAX_FAIL else 0


def main(argv: list[str] | None = None, client=yf.Ticker) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--tickers")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    tickers = a.tickers.split(",") if a.tickers else edgar.universe()
    conn = dw.connect()
    rate = drift._short_rate(conn)
    rows, failed = collect(tickers, rate, client)
    if a.dry_run:
        for r in rows:
            print({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()}
                  | {"skew": skew(r), "iv_spread": iv_spread(r)})
    elif rows:
        dw.upsert(conn, "drift.iv_surface_daily", COLUMNS, ("ticker", "date"), [tuple(r[c] for c in COLUMNS) for r in rows])
    conn.close()
    print(f"{len(rows)} rows, {failed} failed of {len(tickers)}, rate {rate:.4f}", file=sys.stderr)
    return exit_code(failed, len(tickers))


if __name__ == "__main__":
    sys.exit(main())
