"""drift.refresh, drift.check and the pipeline's isolation of a drift failure."""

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
    monkeypatch.setattr(pipeline.dw, "connect", lambda: conn)
    monkeypatch.setattr(pipeline.dw, "refresh", lambda c: {"stocks": 7})
    monkeypatch.setattr(pipeline.drift, "refresh", drift_refresh)
    monkeypatch.setattr(pipeline.drift, "snapshot_trades", lambda c: {"written": 0})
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


def test_black_scholes_matches_the_textbook_value():
    assert drift.bs_call(100, 100, 1, 0.05, 0.2) == pytest.approx(10.4506, abs=1e-4)
    assert drift.bs_delta(100, 100, 1, 0.05, 0.2) == pytest.approx(0.6368, abs=1e-4)


def test_sessions_skip_holidays_and_weekends():
    # 5 sessions after Fri 11-20 with Thanksgiving (11-26) closed
    assert drift.add_sessions(date(2026, 11, 20), 5) == date(2026, 11, 30)
    assert drift.add_sessions(date(2026, 12, 5), -1) == date(2026, 12, 4)  # Saturday rolls forward first


def test_exit_is_the_session_before_the_next_report_when_earlier():
    last = date(2026, 12, 4)
    assert drift.exit_for(last, 59, date(2027, 3, 1)) == (date(2026, 12, 7), "day 60")
    assert drift.exit_for(last, 30, date(2027, 1, 12)) == (date(2027, 1, 11), "next report")


def test_expiry_is_the_first_one_a_week_past_exit():
    exp = ["2026-12-18", "2026-12-24", "2027-01-15", "2027-02-19"]
    assert drift.choose_expiry(exp, date(2026, 12, 17)) == "2026-12-24"
    assert drift.choose_expiry(exp, date(2027, 2, 12)) == "2027-02-19"
    assert drift.choose_expiry(exp, date(2027, 2, 13)) is None


def _calls(rows):
    return pd.DataFrame(rows, columns=["strike", "bid", "ask", "openInterest"])


def test_strike_is_nearest_with_a_bid_and_ties_go_lower():
    calls = _calls([(95, 6, 7, 1), (100, 0, 3, 1), (105, 2, 3, 1)])
    assert drift.choose_call(calls, 100)["strike"] == 95
    assert drift.choose_call(_calls([(100, 0, 1, 1)]), 100) is None


def test_liquid_needs_open_interest_and_a_tight_spread():
    assert drift.is_liquid(1.00, 1.05, 100)
    assert not drift.is_liquid(1.00, 1.05, 99)
    assert not drift.is_liquid(1.00, 1.30, 500)
    assert not drift.is_liquid(0, 0.05, 500)
    assert not drift.is_liquid(1.00, 1.05, None)


class FakeTicker:
    def __init__(self, ticker):
        self.ticker = ticker
        self.calendar = {"Earnings Date": [date(2026, 12, 1), date(2027, 2, 10)]}
        self.options = ("2027-03-19",)
        self.underlying = {"regularMarketPrice": 100.0, "regularMarketTime": 1796000000}

    def option_chain(self, expiry):
        if self.ticker == "BAD":
            raise ConnectionError("yahoo down")
        calls = pd.DataFrame({
            "contractSymbol": ["C100"], "lastTradeDate": [pd.Timestamp("2026-12-04", tz="UTC")],
            "strike": [100.0], "bid": [4.0], "ask": [4.1], "volume": [10.0],
            "openInterest": [500.0], "impliedVolatility": [0.3],
        })
        return SimpleNamespace(calls=calls, underlying=self.underlying)


def test_top_fifth_path_weights_deciles_by_events():
    path = drift.top_fifth_path([(1, 0.10, 1), (1, 0.20, 3), (2, 0.0, 5)])
    assert path == {1: pytest.approx(0.175), 2: 0.0}


class WriteConn(FakeConn):
    def __init__(self, answers):
        super().__init__(answers)
        self.inserted = []
        self.rollbacks = 0

    def execute(self, query, params=None):
        self.queries.append(query)
        self.rows = next((v for k, v in self.answers.items() if k in query), [])

    def executemany(self, query, rows):
        self.inserted = list(rows)

    def rollback(self):
        self.rollbacks += 1


def test_snapshot_writes_rows_and_records_a_quote_error_as_a_note():
    conn = WriteConn({
        "from drift.curve": [(d, d / 1000, 1) for d in range(1, 61)]
        + [(d, d / 500, 3) for d in range(1, 61)],
        "from public.drift_latest": [
            ("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04),
            ("BAD", date(2026, 11, 2), 10, 0.03, 20, 0.05),
        ],
        "from raw.daily_prices": [(date(2026, 12, 4),)],
        "from warehouse.market": [(0.04,)],
    })
    out = drift.snapshot_trades(conn, ticker_client=FakeTicker)
    assert (out["candidates"], out["written"], out["liquid"], out["errors"]) == (2, 2, 1, 1)
    assert conn.commits == 1 and "delete from drift.trades" in conn.queries
    cols = drift.TRADE_COLUMNS
    good, bad = (dict(zip(cols, r)) for r in conn.inserted)
    assert good["ticker"] == "GOOD" and good["contract"] == "C100" and good["liquid"] is True
    assert good["decile"] == 9 and bad["decile"] == 10
    assert any("decile in (9, 10)" in q for q in conn.queries)
    # weighted car at day d = (d/1000 + 3 * d/500) / 4 = 7d/4000
    assert good["expected_drift"] == pytest.approx(7 * 40 / 4000) and good["next_report"] == date(2027, 2, 10)
    assert good["spot_at"] == datetime.fromtimestamp(1796000000, tz=timezone.utc)
    assert good["breakeven_move"] == pytest.approx(0.041) and good["modelled_return"] is not None
    assert bad["note"] == "quote error: ConnectionError" and bad["contract"] is None
