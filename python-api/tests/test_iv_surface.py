import sqlite3
from datetime import date
from types import SimpleNamespace

import pandas as pd
import pytest

import drift
import iv_surface as iv

DAY, EXPIRY, SPOT, RATE = date(2026, 12, 4), "2027-01-03", 100.0, 0.04  # 30 days out
TAU = 30 / 365


def mid_quote(kind, strike, vol, oi=10, volume=5):
    """A tight quote around the Black-Scholes price at `vol`."""
    p = drift._bs_price(kind, SPOT, strike, RATE, vol, TAU)
    return {"strike": strike, "bid": p * 0.99, "ask": p * 1.01, "openInterest": oi, "volume": volume}


def chain():
    strikes = [90, 95, 100, 105, 110]
    calls = [mid_quote("C", k, 0.30) for k in strikes]
    puts = [mid_quote("P", k, {95: 0.40, 100: 0.32}.get(k, 0.35)) for k in strikes]
    return calls, puts


def test_nearest_strike_picks_closest_and_rejects_far():
    qs = [{"strike": k} for k in (90, 94, 100, 106)]
    assert iv.nearest_strike(qs, 100, 0.95)["strike"] == 94
    assert iv.nearest_strike(qs, 100, 1.05)["strike"] == 106
    assert iv.nearest_strike(qs, 100, 1.0)["strike"] == 100
    assert iv.nearest_strike([{"strike": 80}, {"strike": 120}], 100, 0.95) is None
    assert iv.nearest_strike([], 100, 1.0) is None


def test_nearest_expiry_to_30_dte_ignores_past():
    exp = ["2026-12-03", "2026-12-11", "2026-12-18", "2027-01-08", "2027-02-19"]  # -1, 7, 14, 35, 77 days
    assert iv.nearest_expiry(exp, DAY) == "2027-01-08"
    assert iv.nearest_expiry(["2026-12-04", "2026-12-01"], DAY) is None
    assert iv.nearest_expiry(["2026-12-18", "2027-02-19"], DAY) == "2026-12-18"  # 14 vs 77 days


def test_build_row_recovers_ivs_and_sums_interest():
    calls, puts = chain()
    row = iv.build_row("AAA", DAY, EXPIRY, SPOT, RATE, calls, puts)
    assert row["atm_call_iv"] == pytest.approx(0.30, abs=0.01)
    assert row["atm_put_iv"] == pytest.approx(0.32, abs=0.01)
    assert row["otm_put_iv"] == pytest.approx(0.40, abs=0.01)
    assert row["otm_call_iv"] == pytest.approx(0.30, abs=0.01)
    assert (row["call_oi"], row["put_oi"], row["call_vol"], row["put_vol"]) == (50, 50, 25, 25)
    assert row["expiry"] == date(2027, 1, 3) and row["date"] == DAY and row["spot"] == SPOT


def test_build_row_unquoted_side_is_null_and_nan_interest_skipped():
    calls, puts = chain()
    calls = [c | {"bid": 0.0} for c in calls]
    puts[0]["openInterest"] = float("nan")
    row = iv.build_row("AAA", DAY, EXPIRY, SPOT, RATE, calls, puts)
    assert row["atm_call_iv"] is None and row["otm_call_iv"] is None and row["otm_put_iv"] is not None
    assert row["atm_put_iv"] is None  # no strike is live on both sides
    assert row["put_oi"] == 40
    assert iv.build_row("AAA", DAY, EXPIRY, SPOT, RATE, calls, [p | {"bid": 0.0} for p in puts]) is None


def test_atm_call_and_put_share_one_strike():
    strikes = [97, 99, 100, 103]
    calls = [mid_quote("C", k, 0.30) for k in strikes if k != 100]  # the call at 100 is unquoted
    puts = [mid_quote("P", k, {99: 0.31, 100: 0.50}.get(k, 0.35)) for k in strikes]
    row = iv.build_row("AAA", DAY, EXPIRY, SPOT, RATE, calls, puts)
    assert row["atm_call_iv"] == pytest.approx(0.30, abs=0.01)
    assert row["atm_put_iv"] == pytest.approx(0.31, abs=0.01)  # the put at 99, not the closer put at 100


def test_skew_and_spread_formulas():
    row = {"otm_put_iv": 0.40, "atm_call_iv": 0.30, "atm_put_iv": 0.33}
    assert iv.skew(row) == pytest.approx(0.10)
    assert iv.iv_spread(row) == pytest.approx(-0.03)
    assert iv.skew(row | {"otm_put_iv": None}) is None
    assert iv.iv_spread(row | {"atm_put_iv": None}) is None


def fake_client(bad=(), spot=SPOT):
    calls, puts = chain()

    def client(ticker):
        if ticker in bad:
            raise RuntimeError("yahoo down")
        oc = SimpleNamespace(calls=pd.DataFrame(calls), puts=pd.DataFrame(puts),
                             underlying={"regularMarketPrice": spot, "regularMarketTime": 1796400000})  # 2026-12-04 16:00 UTC-ish
        return SimpleNamespace(options=("2026-12-11", EXPIRY), option_chain=lambda e: oc)

    return client


def test_collect_counts_failures_and_picks_expiry(monkeypatch):
    monkeypatch.setattr(iv.time, "sleep", lambda s: None)
    rows, failed = iv.collect(["A", "B", "C"], RATE, fake_client(bad={"B"}))
    assert failed == ["B"] and [r["ticker"] for r in rows] == ["A", "C"]
    assert all(r["expiry"] == date(2027, 1, 3) for r in rows)


def test_spot_comes_from_the_chain_used():
    near = SimpleNamespace(calls=pd.DataFrame(chain()[0]), puts=pd.DataFrame(chain()[1]),
                           underlying={"regularMarketPrice": 90.0, "regularMarketTime": 1796400000})
    used = SimpleNamespace(calls=near.calls, puts=near.puts,
                           underlying={"regularMarketPrice": SPOT, "regularMarketTime": 1796400000})
    tk = SimpleNamespace(options=("2026-12-11", EXPIRY), option_chain=lambda e: near if e == "2026-12-11" else used)
    assert iv.fetch_row("A", RATE, lambda t: tk)["spot"] == SPOT


def test_yahoo_calls_retry_with_backoff_then_fail(monkeypatch):
    sleeps, tries = [], []
    monkeypatch.setattr(iv.time, "sleep", sleeps.append)
    inner = fake_client()("A")

    def flaky(e):
        tries.append(e)
        if len(tries) < 3:
            raise ConnectionError("429")
        return inner.option_chain(e)

    tk = SimpleNamespace(options=inner.options, option_chain=flaky)
    assert iv.fetch_row("A", RATE, lambda t: tk)["ticker"] == "A"
    assert len(tries) == 4 and sleeps == [1, 2]  # three tries on the first chain, then the expiry chain
    tries.clear()
    always = SimpleNamespace(options=inner.options, option_chain=lambda e: tries.append(e) or 1 / 0)
    assert iv.collect(["A"], RATE, lambda t: always) == ([], ["A"]) and len(tries) == 3


def test_exit_code_partial_over_ten_percent():
    assert iv.exit_code(0, 20) == 0
    assert iv.exit_code(2, 20) == 0  # exactly 10%
    assert iv.exit_code(3, 20) == 1
    assert iv.exit_code(0, 0) == 1


def test_main_partial_exit_writes_good_rows_on_a_fresh_connection(monkeypatch):
    events, written = [], []

    def connect():
        events.append("open")
        return SimpleNamespace(close=lambda: events.append("close"))

    monkeypatch.setattr(iv.dw, "connect", connect)
    monkeypatch.setattr(iv.drift, "_short_rate", lambda conn: RATE)
    monkeypatch.setattr(iv, "write", lambda conn, rows: written.append(rows))
    orig = iv.collect
    monkeypatch.setattr(iv, "collect", lambda *a: events.append("collect") or orig(*a))
    assert iv.main(["--tickers", "A,B,C,D,E,F,G,H,I,J"], fake_client()) == 0
    assert events == ["open", "close", "collect", "open", "close"]  # rate read is closed before collect; the write reconnects
    assert len(written[0]) == 10
    assert iv.main(["--tickers", "A,B,C"], fake_client(bad={"B"})) == 1  # 1 of 3 failed
    assert len(written) == 2 and len(written[1]) == 2  # the good rows still land
    assert iv.main(["--dry-run", "--tickers", "A"], fake_client()) == 0
    assert len(written) == 2  # dry run writes nothing


class SqliteConn:
    """Runs iv.UPSERT on sqlite (same ON CONFLICT / coalesce semantics) with an attached schema `drift`."""

    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("attach ':memory:' as drift")
        self.db.execute("create table drift.iv_surface_daily (" + ", ".join(iv.COLUMNS) + ", primary key (ticker, date))")

    def cursor(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *a):
        pass

    def executemany(self, q, rows):
        self.db.executemany(q.replace("%s", "?"), rows)

    def commit(self):
        self.db.commit()


def test_thin_rerun_keeps_stored_values():
    conn = SqliteConn()
    full = {c: 0.3 for c in iv.COLUMNS[4:8]} | {c: 7 for c in iv.COLUMNS[8:]}
    row = {"ticker": "A", "date": "2026-12-04", "expiry": "2027-01-03", "spot": 100.0}
    iv.write(conn, [row | full])
    iv.write(conn, [row | {"spot": 101.0} | {c: None for c in full} | {"atm_call_iv": 0.35}])  # thin rerun
    got = conn.db.execute("select spot, atm_call_iv, atm_put_iv, otm_put_iv, call_oi, put_vol from drift.iv_surface_daily").fetchall()
    assert got == [(101.0, 0.35, 0.3, 0.3, 7, 7)]  # fresh values win, nulls keep the stored ones
