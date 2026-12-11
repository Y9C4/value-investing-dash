"""drift.refresh, drift.check and the pipeline's isolation of a drift failure."""

import json
from datetime import date, datetime, timezone
from types import SimpleNamespace

import numpy as np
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

    def cursor(self, **kw):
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
    "p.date < x.nxt": [(0,)],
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
        ("array_length", [(2,)], "window's end"),
        ("p.date < x.nxt", [(4,)], "runs into the next report"),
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
    monkeypatch.setattr(pipeline.drift, "refresh_calibration", lambda c: None)
    monkeypatch.setattr(pipeline.anomaly_signals, "run", lambda c: {})
    monkeypatch.setattr(jobs, "record", lambda job, res: None)


def test_pipeline_refresh_includes_drift(monkeypatch):
    _stub_pipeline(monkeypatch, lambda c: {"events": 5})
    out = pipeline._refresh_warehouse()
    assert out["drift"] == {"events": 5}
    assert out["errors"] == []


def test_the_calibration_refreshes_after_the_snapshot_writes_iv_history(monkeypatch):
    order = []
    _stub_pipeline(monkeypatch, lambda c: order.append("refresh") or {})
    monkeypatch.setattr(pipeline.drift, "snapshot_setups", lambda c: order.append("snapshot") or {})
    monkeypatch.setattr(pipeline.drift, "refresh_calibration", lambda c: order.append("calibration"))
    pipeline._refresh_warehouse()
    assert order == ["refresh", "snapshot", "calibration"]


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
    """A drift.setups table in a dict: `delete` drops keys outside the candidates, the upsert stamps `NEW` on what it writes."""

    def __init__(self, answers, table=None):
        super().__init__(answers)
        self.table = dict(table or {})
        self.inserted = []
        self.iv_rows = []
        self.rollbacks = 0

    def execute(self, query, params=None):
        self.queries.append(query)
        if "delete from drift.setups" in query:
            keep = set(zip(*params))
            self.table = {k: v for k, v in self.table.items() if k in keep}
        self.rows = next((v for k, v in self.answers.items() if k in query), [])

    def executemany(self, query, rows):
        if "drift.iv_history" in query:
            self.iv_rows = list(rows)
        elif "drift.se_cache" in query:
            self.se_rows = list(rows)
        else:
            assert "fetched_at = now()" in query
            self.query, self.inserted = query, list(rows)
            self.table |= {(r[0], r[1]): {"fetched_at": "NEW", "row": r} for r in rows}

    def rollback(self):
        self.rollbacks += 1


def _snapshot(latest, client=FakeTicker, table=None):
    conn = WriteConn({
        "from public.drift_latest": latest,
        "from raw.daily_prices": [(date(2026, 12, 4),)],
        "from warehouse.market": [(0.04,)],
    }, table)
    tickers = {}

    def ticker_client(name):
        return tickers.setdefault(name, client(name))

    out = drift.snapshot_setups(conn, ticker_client=ticker_client)
    return out, conn, tickers, {r[0]: dict(zip(drift.SETUP_COLUMNS, r)) for r in conn.inserted}


def test_only_expiries_from_a_week_after_entry_to_sixty_days_past_the_next_report_are_fetched():
    # entry is Mon 2026-12-07, so the floor is 12-14; next report 2027-02-10 puts the ceiling at 2027-04-11
    _, _, tickers, _ = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)])
    assert tickers["GOOD"].fetched == ["2026-12-24", "2027-03-19"]


def test_a_setup_keeps_calls_and_puts_near_the_money_with_a_bid_as_tuples():
    out, conn, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 10, 0.03, 20, 0.05, None, 1.2)])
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
    assert conn.commits == 1 and any("delete from drift.setups" in q for q in conn.queries)
    assert any("decile in (1, 2, 9, 10)" in q and "in_window" in q for q in conn.queries)


def test_a_bear_setup_also_keeps_both_types_and_drops_strikes_outside_the_band():
    _, _, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 1, -0.03, 20, -0.05, None, 1.2)])
    chain = json.loads(rows["GOOD"]["chain"])
    assert rows["GOOD"]["side"] == "bear"
    assert [(q[1], q[2]) for q in chain if q[0] == "2026-12-24"] == [("C", 100.0), ("C", 120.0), ("P", 80.0), ("P", 100.0)]


OLD = {"fetched_at": "OLD", "row": None}


def test_a_failing_ticker_keeps_its_old_row_and_the_others_are_replaced():
    cands = [
        ("BAD", date(2026, 11, 2), 9, 0.03, 20, 0.05, None, 1.2),
        ("DOWN", date(2026, 11, 2), 9, 0.03, 20, 0.05, None, 1.2),
        ("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2),
        ("NOLIST", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2),
    ]
    table = {(c[0], c[1]): OLD for c in cands} | {("GONE", date(2026, 10, 1)): OLD}
    out, conn, _, rows = _snapshot(cands, table=table)
    assert (out["candidates"], out["written"], out["with_chain"], out["errors"]) == (4, 2, 1, 2)
    assert conn.commits == 1 and set(rows) == {"GOOD", "NOLIST"}
    assert conn.table[("BAD", date(2026, 11, 2))] is OLD and conn.table[("DOWN", date(2026, 11, 2))] is OLD
    assert conn.table[("GOOD", date(2026, 11, 1))]["fetched_at"] == "NEW"
    assert ("GONE", date(2026, 10, 1)) not in conn.table
    assert rows["NOLIST"]["note"] == "no listed expiry in range" and rows["NOLIST"]["chain"] is None
    assert {r[0] for r in conn.iv_rows} == {"GOOD"}


def test_one_failing_expiry_fails_the_whole_ticker():
    class Flaky(FakeTicker):
        expiries = ("2026-12-24", "2027-01-15")

        def option_chain(self, expiry):
            if self.ticker == "HALF" and expiry != "2026-12-24":
                raise ConnectionError("yahoo down")
            return super().option_chain(expiry)

    cands = [("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2), ("HALF", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)]
    out, conn, _, rows = _snapshot(cands, client=Flaky, table={("HALF", date(2026, 11, 1)): OLD})
    assert set(rows) == {"GOOD"} and out["errors"] == 1
    assert conn.table[("HALF", date(2026, 11, 1))] is OLD


def test_when_every_ticker_fails_non_candidates_go_and_candidates_keep_their_rows_then_it_raises():
    cands = [("BAD", date(2026, 11, 2), 9, 0.03, 20, 0.05, None, 1.2), ("DOWN", date(2026, 11, 2), 9, 0.03, 20, 0.05, None, 1.2)]
    table = {(c[0], c[1]): OLD for c in cands} | {("GONE", date(2026, 10, 1)): OLD}
    conn = WriteConn({"from public.drift_latest": cands, "from raw.daily_prices": [(date(2026, 12, 4),)],
                      "from warehouse.market": [(0.04,)]}, table)
    with pytest.raises(RuntimeError, match="all 2 setups failed"):
        drift.snapshot_setups(conn, ticker_client=FakeTicker)
    assert set(conn.table) == {(c[0], c[1]) for c in cands} and conn.commits == 1 and conn.iv_rows == []


def test_the_calibration_and_the_vol_ratio_are_refreshed_on_their_own_and_committed():
    conn = FakeConn({"refresh materialized view concurrently": []})
    drift.refresh_calibration(conn)
    assert conn.commits == 1
    assert conn.queries == ["refresh materialized view concurrently drift.calibration",
                            "refresh materialized view concurrently drift.vol_ratio"]


@pytest.mark.parametrize("ticker, timing", [
    ("GOOD", "bmo"), ("GAP", "bmo"), ("AMC", "amc"), ("CLOSE", "amc"), ("OPEN", "during"), ("DURING", "during"),
    ("OTHERDAY", "unknown"), ("NOTIMING", "unknown"),
])
def test_report_timing_is_classified_in_new_york_time_and_never_fails_the_setup(ticker, timing):
    _, _, _, rows = _snapshot([(ticker, date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)])
    assert rows[ticker]["timing"] == timing and rows[ticker]["chain"] is not None
    assert (rows[ticker]["announced_at"] is None) == (timing == "unknown")


def test_a_ticker_without_an_earnings_dates_method_is_unknown():
    class Bare(FakeTicker):
        get_earnings_dates = None

    _, _, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)], client=Bare)
    assert rows["GOOD"]["timing"] == "unknown"


def test_the_path_check_compares_each_path_with_its_own_window_not_a_fixed_62_days():
    conn = FakeConn(GOOD)
    drift.check(conn)
    q = next(q for q in conn.queries if "array_length" in q)
    assert "window_days + 2" in q and "<> 62" not in q


def test_a_setup_whose_next_report_leaves_no_session_to_hold_is_dropped_and_its_old_row_deleted():
    class Soon(FakeTicker):
        # entry is Mon 2026-12-07; a report on Tue 12-08 means exiting on Mon 12-07, the entry day itself
        calendar = {"Earnings Date": [date(2026, 12, 8)]}

    cands = [("SOON", date(2026, 9, 20), 9, 0.02, 55, 0.04, None, 1.2)]
    out, conn, _, rows = _snapshot(cands, client=Soon, table={(c[0], c[1]): OLD for c in cands})
    assert rows == {} and conn.table == {} and conn.iv_rows == []
    assert (out["candidates"], out["written"], out["window_closed"], out["errors"]) == (1, 0, 1, 0)


def test_a_setup_with_one_session_before_the_session_ahead_of_its_report_is_kept():
    class Later(FakeTicker):
        calendar = {"Earnings Date": [date(2026, 12, 9)]}

    _, _, _, rows = _snapshot([("LATER", date(2026, 9, 20), 9, 0.02, 55, 0.04, None, 1.2)], client=Later)
    assert set(rows) == {"LATER"} and rows["LATER"]["next_report"] == date(2026, 12, 9)


def test_clustered_se_is_the_plain_standard_error_when_every_event_is_its_own_cluster():
    x = np.array([[0.01], [0.03], [-0.02], [0.04]])
    se = drift.clustered_se(x, np.arange(4))
    assert se[0] == pytest.approx(x.std(ddof=1) / 2)


def test_a_duplicated_event_in_the_same_cluster_adds_no_confidence():
    a = np.array([[0.01], [0.03], [-0.02]])
    twice = np.repeat(a, 2, axis=0)
    assert drift.clustered_se(twice, np.repeat(np.arange(3), 2))[0] == pytest.approx(drift.clustered_se(a, np.arange(3))[0])
    assert drift.clustered_se(twice, np.arange(6))[0] < drift.clustered_se(a, np.arange(3))[0]


def test_missing_days_are_left_out_of_each_days_standard_error():
    x = np.array([[0.01, 0.02], [0.03, np.nan], [-0.02, 0.0]])
    se = drift.clustered_se(x, np.arange(3))
    assert se[1] == pytest.approx(np.std([0.02, 0.0], ddof=1) / np.sqrt(2))


def _slope_path(slope, shock=0.0):
    """Day 0..60 at `slope` a day, the 62-long path from day -1; `shock` is a common move from day 25 on."""
    return [0.0] + [slope * d + (shock if d >= 25 else 0.0) for d in range(61)]


def test_each_setup_stores_its_sides_drift_se_from_its_days_elapsed():
    events = [(9, date(2025, 1, 6), _slope_path(0.001)), (9, date(2025, 4, 7), _slope_path(0.002)),
              (9, date(2025, 7, 7), _slope_path(0.0)), (10, date(2025, 7, 14), _slope_path(0.002)),
              (1, date(2025, 1, 6), _slope_path(-0.001)), (2, date(2025, 4, 14), _slope_path(0.0))]
    conn = WriteConn({
        "from public.drift_latest": [("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)],
        "from raw.daily_prices": [(date(2026, 12, 4),)],
        "from warehouse.market": [(0.04,)],
        "from drift.events": events,
    })
    drift.snapshot_setups(conn, ticker_client=FakeTicker)
    se = dict(zip(drift.SETUP_COLUMNS, conn.inserted[0]))["drift_se"]
    assert len(se) == 61 and se[:21] == [None] * 21
    # day 40 minus day 20 is 20 x slope less the quarter's mean over every event: 0.02 and 0.02, then -0.02 and 0.02 in one quarter
    assert se[40] == pytest.approx(np.sqrt((0.01**2 + 0.01**2 + 0.02**2) * 3 / 2) / 4)
    assert "%s::float8[]" in conn.query


_MIXED = [(9, date(2025, 1, 6), 0.001), (5, date(2025, 1, 13), 0.0005), (1, date(2025, 1, 20), -0.001),
          (10, date(2025, 4, 7), 0.002), (5, date(2025, 4, 14), 0.0), (2, date(2025, 4, 21), 0.001),
          (9, date(2025, 7, 7), 0.0), (6, date(2025, 7, 14), 0.001), (1, date(2025, 7, 21), -0.002)]


def _se(events, pair):
    return drift.drift_se(WriteConn({"from drift.events": events}), {pair})[pair]


def test_a_move_every_event_in_a_quarter_shares_does_not_change_the_standard_error():
    shock = {1: 0.05, 2: -0.03, 3: 0.02}
    plain = [(d, day0, _slope_path(slope)) for d, day0, slope in _MIXED]
    shocked = [(d, day0, _slope_path(slope, shock[(day0.month - 1) // 3 + 1])) for d, day0, slope in _MIXED]
    for side in ("bull", "bear"):
        base = _se(plain, (side, 20))
        assert [v for v in base if v is not None] and all(v > 0 for v in base[21:])
        assert _se(shocked, (side, 20)) == pytest.approx(base, abs=1e-12)


def test_an_average_event_has_no_drift_to_be_uncertain_about():
    same = [(d, day0, _slope_path(0.001, {1: 0.05, 2: -0.03, 3: 0.02}[(day0.month - 1) // 3 + 1])) for d, day0, _ in _MIXED]
    assert _se(same, ("bull", 20))[21:] == pytest.approx([0.0] * 40, abs=1e-12)


def test_the_side_is_measured_against_the_mean_of_every_event_in_its_quarter(monkeypatch):
    # identical bull events in each quarter; the other deciles differ, so the benchmark moves from quarter to quarter
    slopes = [(9, 1, 0.002), (10, 1, 0.002), (3, 1, 0.0), (5, 1, 0.0),
              (9, 4, 0.002), (10, 4, 0.002), (6, 4, 0.005),
              (9, 7, 0.002), (10, 7, 0.002), (4, 7, 0.002)]
    events = [(d, date(2025, m, 6), _slope_path(s)) for d, m, s in slopes]
    seen = []
    real = drift.clustered_se
    monkeypatch.setattr(drift, "clustered_se", lambda x, g: (seen.append(x.copy()), real(x, g))[1])
    se = _se(events, ("bull", 20))
    x = seen[20]  # no bear events here, so one call for each days_elapsed
    # day 40 less day 20 is 20 x slope; the quarter means are 0.001, 0.003 and 0.002 a day
    assert x[:, 40] == pytest.approx([0.02, 0.02, -0.02, -0.02, 0.0, 0.0])
    assert x[:, 20] == pytest.approx(0.0)
    assert se[40] == pytest.approx(np.sqrt((0.04**2 + 0.04**2) * 3 / 2) / 6)


def test_the_events_are_read_only_when_the_cached_standard_errors_lack_a_pair():
    cached = [("bull", 20, [0.5])]
    events = [(d, day0, _slope_path(s)) for d, day0, s in _MIXED]
    conn = WriteConn({"from drift.se_cache": cached, "from drift.events": events})
    assert drift.drift_se(conn, {("bull", 20)}) == {("bull", 20): [0.5]}
    assert not any("from drift.events" in q for q in conn.queries)
    assert set(drift.drift_se(conn, {("bull", 20), ("bear", 3)})) == {("bull", 20), ("bear", 3)}
    assert {r[:2] for r in conn.se_rows} == {(side, da) for side in ("bull", "bear") for da in range(61)}


_LAST = date(2026, 12, 4)
_REPORT = date(2026, 11, 1)


def _ticker(*dates):
    return SimpleNamespace(calendar={"Earnings Date": list(dates)} if dates else None)


def test_the_yahoo_calendar_wins_over_the_estimates():
    got = drift._next_report(_ticker(date(2027, 2, 9)), _LAST, _REPORT, date(2026, 2, 3))
    assert got == (date(2027, 2, 9), False)


def test_without_a_calendar_the_next_report_is_the_report_a_year_earlier_plus_364_days():
    got = drift._next_report(_ticker(), _LAST, _REPORT, date(2026, 2, 3))
    assert got == (date(2027, 2, 2), True)


def test_without_a_calendar_or_a_report_a_year_earlier_the_next_report_is_91_days_on():
    assert drift._next_report(_ticker(), _LAST, _REPORT, None) == (date(2027, 1, 31), True)


def test_a_year_earlier_estimate_not_after_the_last_session_falls_back_to_91_days():
    for last_year in (date(2025, 12, 4), date(2025, 12, 1)):  # +364 days is the last session, or before it
        assert drift._next_report(_ticker(), _LAST, _REPORT, last_year) == (date(2027, 1, 31), True)


def test_the_candidate_query_looks_up_the_third_earlier_report_in_raw_earnings():
    conn = WriteConn({"from public.drift_latest": [], "from raw.daily_prices": [(_LAST,)], "from warehouse.market": [(0.04,)]})
    drift.snapshot_setups(conn, ticker_client=FakeTicker)
    q = next(q for q in conn.queries if "from public.drift_latest" in q)
    assert "from raw.earnings" in q and "offset 2 limit 1" in q and "between 250 and 300" in q


def test_a_report_whose_reaction_is_not_in_the_prices_yet_is_not_a_candidate():
    conn = WriteConn({"from public.drift_latest": [], "from raw.daily_prices": [(_LAST,)], "from warehouse.market": [(0.04,)]})
    drift.snapshot_setups(conn, ticker_client=FakeTicker)
    q = next(q for q in conn.queries if "from public.drift_latest" in q)
    assert "in_window and reaction is not null" in q


def test_a_candidates_year_earlier_report_sets_its_estimated_next_report():
    class NoCalendar(FakeTicker):
        calendar = None

    _, _, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, date(2026, 2, 3), 1.2)], client=NoCalendar)
    assert (rows["GOOD"]["next_report"], rows["GOOD"]["next_report_estimated"]) == (date(2027, 2, 2), True)


def test_the_candidate_query_computes_beta_on_the_index_and_the_row_carries_it():
    out, conn, _, rows = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.3)])
    q = next(q for q in conn.queries if "from public.drift_latest" in q)
    assert "0.67 * regr_slope" in q and "+ 0.33" in q and "'^GSPC'" in q and "limit 253" in q and ">= 120" in q
    assert rows["GOOD"]["beta"] == 1.3 and "beta" in drift.SETUP_COLUMNS


def _ratio_snapshot(ratios):
    conn = WriteConn({
        "from public.drift_latest": [("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2),
                                     ("NEW", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)],
        "from raw.daily_prices": [(date(2026, 12, 4),)],
        "from warehouse.market": [(0.04,)],
        "from drift.vol_ratio": ratios,
    })
    drift.snapshot_setups(conn, ticker_client=FakeTicker)
    return {r[0]: dict(zip(drift.SETUP_COLUMNS, r)) for r in conn.inserted}, conn


def test_each_setup_stores_the_stocks_vol_ratio_from_the_view_and_null_when_it_has_no_row():
    rows, conn = _ratio_snapshot([("GOOD", 0.82)])
    assert rows["GOOD"]["rv_ratio"] == 0.82 and rows["NEW"]["rv_ratio"] is None
    assert "rv_ratio" in drift.SETUP_COLUMNS
    q = next(q for q in conn.queries if "from drift.vol_ratio" in q)
    assert "ticker = any" in q


def test_every_setup_has_a_null_vol_ratio_while_the_view_is_empty():
    rows, _ = _ratio_snapshot([])
    assert [r["rv_ratio"] for r in rows.values()] == [None, None]
