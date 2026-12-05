"""drift.refresh, drift.check and the pipeline's isolation of a drift failure."""

import json
from datetime import date, datetime, timezone
from types import SimpleNamespace

import pandas as pd
import pytest

import drift
import jobs
import pipeline


class FakeConn:
    """Answers each query by the first `answers` key found in its text."""

    def __init__(self, answers):
        self.answers = answers
        self.commits = 0
        self.queries = []

    def cursor(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, query):
        self.queries.append(query)
        self.rows = next(v for k, v in self.answers.items() if k in query)

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return self.rows

    def commit(self):
        self.commits += 1


GOOD = {
    "from drift.spread": [(0.02,)],
    "from drift.curve": [(d, d / 100) for d in range(1, 11)],
    "day0 < report_date": [(0,)],
    "array_length": [(0,)],
}


def test_refresh_returns_the_jsonb_and_commits():
    conn = FakeConn({"drift.refresh()": [({"events": 5},)]})
    assert drift.refresh(conn) == {"events": 5}
    assert conn.commits == 1


def test_check_passes_on_good_results():
    assert drift.check(FakeConn(GOOD)) == []


@pytest.mark.parametrize(
    "key, rows, expected",
    [
        ("from drift.spread", [(-0.01,)], "spread"),
        ("from drift.curve", [(d, -d / 100) for d in range(1, 11)], "Spearman"),
        ("day0 < report_date", [(3,)], "look-ahead"),
        ("array_length", [(2,)], "62 days"),
    ],
)
def test_check_flags_each_failure(key, rows, expected):
    failures = drift.check(FakeConn({**GOOD, key: rows}))
    assert len(failures) == 1 and expected in failures[0]


def _stub_pipeline(monkeypatch, drift_refresh):
    conn = FakeConn({})
    conn.rollback = lambda: None
    monkeypatch.setattr(pipeline.dw, "connect", lambda: conn)
    monkeypatch.setattr(pipeline.dw, "refresh", lambda c: {"stocks": 7})
    monkeypatch.setattr(pipeline.drift, "refresh", drift_refresh)
    monkeypatch.setattr(pipeline.drift, "snapshot_setups", lambda c: {"written": 0})
    monkeypatch.setattr(pipeline.drift, "journal_mark", lambda c: {"marked": 0})
    monkeypatch.setattr(pipeline.drift, "journal_open", lambda c, url: {"inserted": 0})
    monkeypatch.delenv("DRIFT_SITE_URL", raising=False)
    monkeypatch.setattr(jobs, "record", lambda job, res: None)


def test_pipeline_refresh_includes_drift(monkeypatch):
    _stub_pipeline(monkeypatch, lambda c: {"events": 5})
    out = pipeline._refresh_warehouse()
    assert out["drift"] == {"events": 5}
    assert out["errors"] == []


def test_a_drift_failure_keeps_the_warehouse_refresh_and_marks_it_partial(monkeypatch):
    def boom(c):
        raise RuntimeError("password=hunter2")

    _stub_pipeline(monkeypatch, boom)
    out = pipeline._refresh_warehouse()
    assert out["stocks"] == 7 and "drift" not in out
    assert out["errors"] == ["drift: RuntimeError"]
    assert jobs.status_of(out) == "partial"


def test_sessions_skip_holidays_and_weekends():
    # 5 sessions after Fri 11-20 with Thanksgiving (11-26) closed
    assert drift.add_sessions(date(2026, 11, 20), 5) == date(2026, 11, 30)
    assert drift.add_sessions(date(2026, 12, 5), -1) == date(2026, 12, 4)  # Saturday rolls forward first


class FakeTicker:
    """Quotes for a 100 spot; expiries 2026-12-11 (too soon), 2026-12-24, 2027-03-19, 2027-04-16 and 2027-07-16 (past next report + 60 days)."""

    expiries = ("2026-12-11", "2026-12-24", "2027-03-19", "2027-04-16", "2027-07-16")
    calendar = {"Earnings Date": [date(2026, 12, 1), date(2027, 2, 10)]}
    underlying = {"regularMarketPrice": 100.0, "regularMarketTime": 1796000000}

    def __init__(self, ticker):
        self.ticker = ticker
        self.fetched = []

    @property
    def options(self):
        if self.ticker == "NOLIST":
            return ()
        if self.ticker == "DOWN":
            raise ConnectionError("yahoo down")
        return self.expiries

    def get_earnings_dates(self, limit=12):
        if self.ticker == "NOTIMING":
            raise ConnectionError("yahoo down")
        stamps = {"AMC": "16:05", "CLOSE": "16:00", "OPEN": "09:30", "DURING": "12:00", "GAP": "09:00"}
        at = pd.Timestamp(f"2026-11-01 {stamps.get(self.ticker, '08:00')}", tz="America/New_York")
        if self.ticker == "OTHERDAY":
            at += pd.Timedelta(days=3)
        return pd.DataFrame({"EPS Estimate": [1.0]}, index=pd.DatetimeIndex([at], name="Earnings Date"))

    def option_chain(self, expiry):
        self.fetched.append(expiry)
        if self.ticker == "BAD":
            raise ConnectionError("yahoo down")

        def leg(rows):
            return pd.DataFrame(rows, columns=["strike", "bid", "ask", "impliedVolatility", "openInterest", "volume"])

        calls = leg([(100, 4.0, 4.1, 0.3, 500.0, 10.0), (120, 1.0, 1.1, 0.31, float("nan"), float("nan")),
                     (130, 0.2, 0.3, 0.3, 5.0, 1.0), (110, 0.0, 2.0, 0.3, 5.0, 1.0)])
        puts = leg([(80, 0.8, 0.9, 0.32, 500.0, 3.0), (100, 3.6, 3.7, 0.3, 500.0, 1.0), (70, 0.1, 0.2, 0.4, 5.0, 0.0)])
        return SimpleNamespace(calls=calls, puts=puts, underlying=self.underlying)


class WriteConn(FakeConn):
    def __init__(self, answers):
        super().__init__(answers)
        self.inserted = []
        self.iv_rows = []
        self.rollbacks = 0

    def execute(self, query, params=None):
        self.queries.append(query)
        self.rows = next((v for k, v in self.answers.items() if k in query), [])

    def executemany(self, query, rows):
        if "drift.iv_history" in query:
            self.iv_rows = list(rows)
        else:
            self.query, self.inserted = query, list(rows)

    def rollback(self):
        self.rollbacks += 1


def _snapshot(latest, client=FakeTicker):
    conn = WriteConn({
        "from public.drift_latest": latest,
        "from raw.daily_prices": [(date(2026, 12, 4),)],
        "from warehouse.market": [(0.04,)],
    })
    tickers = {}

    def ticker_client(name):
        return tickers.setdefault(name, client(name))

    out = drift.snapshot_setups(conn, ticker_client=ticker_client)
    return out, conn, tickers, {r[0]: dict(zip(drift.SETUP_COLUMNS, r)) for r in conn.inserted}


def test_only_expiries_from_a_week_after_entry_to_sixty_days_past_the_next_report_are_fetched():
    # entry is Mon 2026-12-07, so the floor is 12-14; next report 2027-02-10 puts the ceiling at 2027-04-11
    _, _, tickers, _ = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04)])
    assert tickers["GOOD"].fetched == ["2026-12-24", "2027-03-19"]


def test_a_setup_keeps_calls_and_puts_near_the_money_with_a_bid_as_tuples():
    out, conn, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 10, 0.03, 20, 0.05)])
    row = rows["GOOD"]
    chain = json.loads(row["chain"])
    # the 130 strike is outside 75%-125% of 100 and the 110 strike has no bid
    assert [(q[1], q[2]) for q in chain] == [("C", 100.0), ("C", 120.0), ("P", 80.0), ("P", 100.0)] * 2
    assert chain[0] == ["2026-12-24", "C", 100.0, 4.0, 4.1, 0.3, 500, 10]
    assert chain[1][6:] == [None, None]
    assert (row["side"], row["decile"], row["rate"], row["next_report"]) == ("bull", 10, 0.04, date(2027, 2, 10))
    assert row["entry_date"] == date(2026, 12, 7) and row["spot"] == 100.0 and row["note"] is None
    assert row["spot_at"] == datetime.fromtimestamp(1796000000, tz=timezone.utc)
    assert out["candidates"] == out["written"] == out["with_chain"] == 1
    assert (out["quotes"], out["errors"]) == (8, 0)
    assert conn.commits == 1 and "delete from drift.setups" in conn.queries
    assert any("decile in (1, 2, 9, 10)" in q and "days_elapsed < 60" in q for q in conn.queries)


def test_a_bear_setup_also_keeps_both_types_and_drops_strikes_outside_the_band():
    _, _, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 1, -0.03, 20, -0.05)])
    chain = json.loads(rows["GOOD"]["chain"])
    assert rows["GOOD"]["side"] == "bear"
    assert [(q[1], q[2]) for q in chain if q[0] == "2026-12-24"] == [("C", 100.0), ("C", 120.0), ("P", 80.0), ("P", 100.0)]


def test_a_failing_ticker_does_not_abort_the_run():
    out, conn, _, rows = _snapshot([
        ("BAD", date(2026, 11, 2), 9, 0.03, 20, 0.05),
        ("DOWN", date(2026, 11, 2), 9, 0.03, 20, 0.05),
        ("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04),
        ("NOLIST", date(2026, 11, 1), 9, 0.02, 20, 0.04),
    ])
    assert (out["candidates"], out["written"], out["with_chain"], out["errors"]) == (4, 4, 1, 2)
    assert conn.commits == 1
    assert rows["BAD"]["chain"] is None and rows["BAD"]["note"] == "2 of 2 expiries failed" and rows["BAD"]["spot"] is None
    assert rows["DOWN"]["note"] == "quote error: ConnectionError"
    assert rows["NOLIST"]["note"] == "no listed expiry in range"
    assert rows["GOOD"]["chain"] is not None


def test_more_than_three_failed_expiries_are_noted_but_the_rest_are_kept():
    class Flaky(FakeTicker):
        expiries = ("2026-12-24", "2027-01-15", "2027-02-19", "2027-03-19", "2027-04-09")

        def option_chain(self, expiry):
            if expiry != "2026-12-24":
                raise ConnectionError("yahoo down")
            return super().option_chain(expiry)

    _, _, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04)], client=Flaky)
    assert rows["GOOD"]["note"] == "4 of 5 expiries failed" and len(json.loads(rows["GOOD"]["chain"])) == 4


@pytest.mark.parametrize("ticker, timing", [
    ("GOOD", "bmo"), ("GAP", "bmo"), ("AMC", "amc"), ("CLOSE", "amc"), ("OPEN", "during"), ("DURING", "during"),
    ("OTHERDAY", "unknown"), ("NOTIMING", "unknown"),
])
def test_report_timing_is_classified_in_new_york_time_and_never_fails_the_setup(ticker, timing):
    _, _, _, rows = _snapshot([(ticker, date(2026, 11, 1), 9, 0.02, 20, 0.04)])
    assert rows[ticker]["timing"] == timing and rows[ticker]["chain"] is not None
    assert (rows[ticker]["announced_at"] is None) == (timing == "unknown")


def test_a_ticker_without_an_earnings_dates_method_is_unknown():
    class Bare(FakeTicker):
        get_earnings_dates = None

    _, _, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04)], client=Bare)
    assert rows["GOOD"]["timing"] == "unknown"
