"""The paper journal: opening, marking, closing, the ATM IV history and the manual endpoint."""

import json
from datetime import date, datetime, timezone
from types import SimpleNamespace

import pandas as pd
import pytest

import drift
import pipeline
from test_drift import FakeTicker, _snapshot, _stub_pipeline

TODAY = date(2026, 12, 9)
EXPIRY = date(2027, 1, 15)
RATE = 0.04


def bs_call(S, K, r, v, tau):
    return drift._bs_price("C", S, K, r, v, tau)


class JournalConn:
    """Open rows in, writes out. `rows` are (id, ticker, expiry, legs, planned_exit, notes, next_report)."""

    def __init__(self, rows=(), latest=None, prices=None, setup_next_report=None):
        self.rows, self.latest, self.prices, self.setup_next_report = list(rows), latest, prices or {}, setup_next_report
        self.marks, self.closes, self.notes, self.opened, self.queries, self.inserts = [], [], [], set(), [], []
        self.rowcount = 0
        self.commits = self.rollbacks = 0

    def cursor(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, query, params=None):
        self.queries.append(query)
        if "insert into drift.journal_marks" in query:
            self.marks.append(params)
        elif "set status = 'closed'" in query:
            self.closes.append(params)
        elif "set notes" in query:
            self.notes.append(params)
        elif "insert into drift.journal " in query:
            key = (params[0], params[1], params[2], params[4], params[5], params[8])
            dup = "on conflict" in query and key in self.opened
            self.opened.add(key)
            self.inserts.append(params)
            self.out = [] if dup else [(len(self.inserts),)]
        elif "select next_report from drift.setups" in query:
            self.out = [(self.setup_next_report,)]
        elif "from raw.daily_prices" in query:
            self.out = [(self.prices[params],)] if params in self.prices else []
        elif "from drift.journal j" in query:
            self.out = self.rows
        elif "warehouse.market" in query:
            self.out = [(RATE,)]
        elif "max(fetched_at)" in query:
            self.out = [(self.latest,)]

    def fetchall(self):
        return self.out

    def fetchone(self):
        return self.out[0] if self.out else None

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1


class ChainTicker:
    """Quotes for a 100 spot: the 100 call is 4.9/5.1 and the 110 call 1.9/2.1, unless `chains` says otherwise."""

    chains = {}

    def __init__(self, ticker):
        self.ticker = ticker
        self.fetched = []

    def option_chain(self, expiry):
        self.fetched.append(expiry)
        calls = self.chains.get(self.ticker, [(100.0, 4.9, 5.1), (110.0, 1.9, 2.1)])
        return SimpleNamespace(
            calls=pd.DataFrame(calls, columns=["strike", "bid", "ask"]),
            puts=pd.DataFrame([(90.0, 1.0, 1.2)], columns=["strike", "bid", "ask"]),
            underlying={"regularMarketPrice": 102.0},
        )


def debit_spread(**over):
    legs = [{"type": "C", "strike": 100.0, "qty": 1, "entry_price": 4.0, "entry_iv": 0.3},
            {"type": "C", "strike": 110.0, "qty": -1, "entry_price": 1.5, "entry_iv": 0.3}]
    return (1, "AAA", EXPIRY, legs, over.get("planned_exit", date(2026, 12, 20)), None, over.get("next_report"))


def credit_spread():
    legs = [{"type": "C", "strike": 100.0, "qty": -1, "entry_price": 5.0, "entry_iv": 0.3},
            {"type": "C", "strike": 110.0, "qty": 1, "entry_price": 2.2, "entry_iv": 0.3}]
    return (2, "BBB", EXPIRY, legs, date(2026, 12, 9), None, None)


def mark(conn, client=ChainTicker):
    tickers = {}
    return drift.journal_mark(conn, ticker_client=lambda t: tickers.setdefault(t, client(t)), today=TODAY), tickers


def test_marking_records_bid_ask_mid_iv_and_value_and_fetches_each_chain_once():
    conn = JournalConn([debit_spread(), (3, "AAA", EXPIRY, debit_spread()[3][:1], date(2026, 12, 20), None, None)])
    counts, tickers = mark(conn)
    assert tickers["AAA"].fetched == ["2027-01-15"]
    assert counts == {"open": 2, "marked": 2, "closed": 0, "missing": 0, "errors": 0}
    jid, day, spot, legs, value = conn.marks[0]
    legs = json.loads(legs)
    assert (jid, day, spot) == (1, TODAY, 102.0)
    assert legs[0] | {"iv": None} == {"bid": 4.9, "ask": 5.1, "mid": 5.0, "iv": None}
    tau = (EXPIRY - TODAY).days / 365
    assert bs_call(102.0, 100.0, RATE, legs[0]["iv"], tau) == pytest.approx(5.0, abs=1e-6)
    assert value == pytest.approx(5.0 - 2.0) and conn.closes == []


def test_a_debit_spread_closes_at_its_planned_exit_at_the_bid_for_longs_and_ask_for_shorts():
    conn = JournalConn([debit_spread(planned_exit=TODAY)])
    counts, _ = mark(conn)
    assert counts["closed"] == 1
    closed_on, exit_spot, exit_legs, pnl, reason, jid = conn.closes[0]
    # long 100 call: sold at bid 4.9 vs paid 4.0; short 110 call: bought back at ask 2.1 vs sold 1.5
    assert pnl == pytest.approx(100 * ((4.9 - 4.0) - (2.1 - 1.5)))
    assert (closed_on, exit_spot, reason, jid) == (TODAY, 102.0, "planned_exit", 1)
    assert [l["exit_price"] for l in json.loads(exit_legs)] == [4.9, 2.1]


def test_a_credit_spread_closes_at_the_right_prices_and_signs():
    conn = JournalConn([credit_spread()])
    mark(conn)
    # short 100 call: sold 5.0, bought back at ask 5.1 (-0.1); long 110 call: paid 2.2, sold at bid 1.9 (-0.3)
    assert conn.closes[0][3] == pytest.approx(-40.0)
    cheaper = {"BBB": [(100.0, 3.9, 4.1), (110.0, 1.9, 2.1)]}
    conn = JournalConn([credit_spread()])
    mark(conn, client=type("T", (ChainTicker,), {"chains": cheaper}))
    # short 100 call: bought back at 4.1 (+0.9); long 110 call: sold at 1.9 (-0.3)
    assert conn.closes[0][3] == pytest.approx(60.0)


def test_the_row_closes_when_the_next_report_is_within_a_session():
    conn = JournalConn([debit_spread(planned_exit=date(2027, 1, 5), next_report=date(2026, 12, 10))])
    mark(conn)
    assert conn.closes[0][4] == "next_report"
    assert not any("drift.setups" in q for q in conn.queries)
    conn = JournalConn([debit_spread(planned_exit=date(2027, 1, 5), next_report=date(2026, 12, 14))])
    mark(conn)
    assert conn.closes == []


def test_a_row_on_its_expiry_day_settles_at_intrinsic_value_on_the_close():
    conn = JournalConn([debit_spread()], prices={("AAA", EXPIRY): 106.0})
    counts = drift.journal_mark(conn, ticker_client=lambda t: pytest.fail("no chain on expiry day"), today=EXPIRY)
    assert (counts["closed"], counts["marked"], counts["missing"]) == (1, 0, 0)
    closed_on, exit_spot, exit_legs, pnl, reason, jid = conn.closes[0]
    assert (closed_on, exit_spot, reason) == (EXPIRY, 106.0, "expiry")
    assert [l["exit_price"] for l in json.loads(exit_legs)] == [6.0, 0.0]


def test_a_row_on_its_expiry_day_without_the_close_stays_open_and_notes_it_once():
    conn = JournalConn([debit_spread()])
    counts = drift.journal_mark(conn, ticker_client=lambda t: pytest.fail("no chain on expiry day"), today=EXPIRY)
    assert counts["missing"] == 1 and counts["closed"] == 0 and conn.closes == [] and len(conn.notes) == 1


def test_a_row_past_its_expiry_settles_at_intrinsic_value_on_the_expiry_day_close():
    conn = JournalConn([debit_spread(), credit_spread()], prices={("AAA", EXPIRY): 106.0, ("BBB", EXPIRY): 98.0})
    counts = drift.journal_mark(conn, ticker_client=lambda t: pytest.fail("no chain after expiry"), today=date(2027, 1, 19))
    assert (counts["closed"], counts["marked"], counts["missing"]) == (2, 0, 0)
    aaa, bbb = conn.closes
    # long 100 call worth 6.0 vs paid 4.0; short 110 call worth 0 vs sold 1.5
    assert aaa[0] == EXPIRY and aaa[1] == 106.0 and aaa[4] == "expiry"
    assert aaa[3] == pytest.approx(100 * ((6.0 - 4.0) + (1.5 - 0.0)))
    assert [l["exit_price"] for l in json.loads(aaa[2])] == [6.0, 0.0]
    # both calls of the credit spread finish worthless: keep the 5.0 credit, lose the 2.2 paid
    assert bbb[3] == pytest.approx(100 * ((5.0 - 0.0) + (0.0 - 2.2)))


def test_a_row_past_its_expiry_waits_for_the_close_and_notes_it_once():
    conn = JournalConn([debit_spread()])
    late = date(2027, 1, 19)
    counts = drift.journal_mark(conn, ticker_client=ChainTicker, today=late)
    assert counts["missing"] == 1 and conn.closes == [] and len(conn.notes) == 1
    notes = conn.notes[0][0]
    again = JournalConn([debit_spread()[:5] + (notes,) + debit_spread()[6:]])
    drift.journal_mark(again, ticker_client=ChainTicker, today=date(2027, 1, 20))
    assert again.notes == []


def test_a_missing_contract_notes_the_problem_and_the_row_stays_open():
    conn = JournalConn([debit_spread(planned_exit=TODAY)])
    counts, _ = mark(conn, client=type("T", (ChainTicker,), {"chains": {"AAA": [(100.0, 4.9, 5.1)]}}))
    assert counts["missing"] == 1 and counts["marked"] == 0
    assert conn.marks == [] and conn.closes == [] and "no quote" in conn.notes[0][0]


def test_one_failing_row_does_not_stop_the_others():
    class Flaky(ChainTicker):
        def option_chain(self, expiry):
            if self.ticker == "BBB":
                raise ConnectionError("down")
            return super().option_chain(expiry)

    conn = JournalConn([credit_spread(), debit_spread()])
    counts, _ = mark(conn, client=Flaky)
    assert (counts["marked"], counts["missing"], counts["errors"]) == (1, 1, 0)


def test_implied_vol_recovers_a_known_black_scholes_price():
    tau = 30 / 365
    for kind in ("C", "P"):
        price = drift._bs_price(kind, 100.0, 105.0, RATE, 0.37, tau)
        assert drift.implied_vol(kind, 100.0, 105.0, RATE, tau, price) == pytest.approx(0.37, abs=1e-6)
    assert drift.implied_vol("C", 100.0, 105.0, RATE, tau, 150.0) is None


def test_the_snapshot_writes_atm_iv_per_expiry_in_the_same_transaction():
    _, conn, _, _ = _snapshot([("GOOD", date(2026, 11, 1), 9, 0.02, 20, 0.04, None, 1.2)])
    day = datetime.fromtimestamp(1796000000, tz=timezone.utc).astimezone(drift.ZoneInfo("America/New_York")).date()
    days = (date(2026, 12, 24) - day).days
    assert [(r[0], r[1], r[2]) for r in conn.iv_rows] == [
        ("GOOD", day, date(2026, 12, 24)), ("GOOD", day, date(2027, 3, 19))]
    assert conn.iv_rows[0][3] == days
    # the 100 call (4.0/4.1) and 100 put (3.6/3.7) are both nearest spot
    tau = days / 365
    expect = (drift.implied_vol("C", 100.0, 100.0, 0.04, tau, 4.05) + drift.implied_vol("P", 100.0, 100.0, 0.04, tau, 3.65)) / 2
    assert conn.iv_rows[0][4] == pytest.approx(expect) and conn.iv_rows[0][5] == 100.0
    assert conn.commits == 1


RECS = {
    "fetched_at": "2026-12-05T22:10:00+00:00",
    "recommendations": [{
        "ticker": "AAA", "report_date": "2026-11-01", "side": "bull", "structure": "bull call spread",
        "expiry": "2027-01-15", "legs": [{"type": "C", "strike": 100, "qty": 1, "entry_price": 4.1, "entry_iv": 0.3}],
        "entry_spot": 101.0, "planned_exit": "2026-12-20", "next_report": "2027-02-10", "expected_return": 0.2,
        "expected": {"probProfit": 0.6}, "entry_greeks": {"delta": 0.5},
    }],
}


def _serve(monkeypatch, body):
    monkeypatch.setattr(drift.requests, "get", lambda url, timeout: SimpleNamespace(
        raise_for_status=lambda: None, json=lambda: body, url=url))


def test_opening_is_idempotent(monkeypatch):
    _serve(monkeypatch, RECS)
    conn = JournalConn()
    assert drift.journal_open(conn, "https://site.example/") == {"received": 1, "inserted": 1}
    assert drift.journal_open(conn, "https://site.example") == {"received": 1, "inserted": 0}


def test_opening_stores_the_next_report_the_site_sent(monkeypatch):
    _serve(monkeypatch, RECS)
    conn = JournalConn()
    drift.journal_open(conn, "https://site.example")
    assert conn.inserts[0][-1] == date(2027, 2, 10) and "where source = 'paper' do nothing" in conn.queries[-1]


def test_manual_fills_are_never_deduplicated_and_look_up_the_next_report():
    trade = {"ticker": "AAA", "report_date": date(2026, 11, 1), "side": "bull", "structure": "call", "expiry": EXPIRY,
             "legs": [], "opened_on": TODAY, "entry_spot": 101.0, "planned_exit": date(2026, 12, 20)}
    conn = JournalConn(setup_next_report=date(2027, 2, 10))
    assert [drift.journal_add(conn, trade), drift.journal_add(conn, trade)] == [1, 2]
    assert conn.inserts[0][-1] == date(2027, 2, 10) and "on conflict" not in conn.queries[-1]


def test_opening_refuses_a_snapshot_older_than_the_database_s(monkeypatch):
    _serve(monkeypatch, RECS)
    out = drift.journal_open(JournalConn(latest=datetime(2026, 12, 6, tzinfo=timezone.utc)), "https://site.example")
    assert out["inserted"] == 0 and out["stale"]


def test_the_pipeline_skips_the_journal_open_without_the_site_url(monkeypatch):
    _stub_pipeline(monkeypatch, lambda c: {"events": 5})
    out = pipeline._refresh_warehouse()
    assert out["journal_mark"] == {"marked": 0} and "skipped" in out["journal_open"] and out["errors"] == []


def test_the_pipeline_labels_each_journal_failure_separately(monkeypatch):
    def boom(*a):
        raise RuntimeError("x")

    _stub_pipeline(monkeypatch, lambda c: {"events": 5})
    monkeypatch.setenv("DRIFT_SITE_URL", "https://site.example")
    monkeypatch.setattr(pipeline.drift, "journal_mark", boom)
    monkeypatch.setattr(pipeline.drift, "journal_open", boom)
    out = pipeline._refresh_warehouse()
    assert out["errors"] == ["drift journal mark: RuntimeError", "drift journal open: RuntimeError"]


def test_reading_the_journal_needs_the_backfill_token(monkeypatch):
    from fastapi.testclient import TestClient

    import config
    import dw
    import main

    class Conn:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

    monkeypatch.setattr(config, "BACKFILL_TOKEN", "s3cret")
    monkeypatch.setattr(dw, "connect", Conn)
    monkeypatch.setattr(drift, "journal_rows", lambda conn, source: [{"source": source}])
    monkeypatch.setattr(drift, "journal_marks_of", lambda conn, jid: [])
    client = TestClient(main.app)
    for path in ("/drift/journal?source=manual", "/drift/journal/1/marks"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers={"X-Backfill-Token": "wrong"}).status_code == 401
        assert client.get(path, headers={"X-Backfill-Token": "s3cret"}).status_code == 200
    assert client.get("/drift/journal?source=manual", headers={"X-Backfill-Token": "s3cret"}).json() == [{"source": "manual"}]
    monkeypatch.setattr(config, "BACKFILL_TOKEN", None)
    assert client.get("/drift/journal").status_code == 503


def _trade(**over):
    legs = [{"type": "C", "strike": 100, "qty": 1, "entry_price": 4.0}, {"type": "C", "strike": 110, "qty": -1, "entry_price": 1.5}]
    return {"ticker": "AAA", "report_date": "2026-11-01", "side": "bull", "structure": "bull call spread", "expiry": "2027-01-15",
            "legs": legs, "opened_on": "2026-12-07", "entry_spot": 101.0, "planned_exit": "2026-12-20"} | over


def test_the_manual_trade_model_checks_legs_against_the_structure_and_dates():
    from pydantic import ValidationError

    import main

    main.JournalTrade(**_trade())
    flipped = [{"type": "C", "strike": 110, "qty": 1, "entry_price": 4.0}, {"type": "C", "strike": 100, "qty": -1, "entry_price": 1.5}]
    puts = [{"type": "P", "strike": 100, "qty": 1, "entry_price": 4.0}, {"type": "P", "strike": 110, "qty": -1, "entry_price": 1.5}]
    for bad in (
        {"legs": flipped}, {"legs": puts}, {"legs": _trade()["legs"][:1]}, {"side": "bear"},
        {"planned_exit": "2027-02-01"}, {"planned_exit": "2026-12-01"}, {"planned_exit": None},
        {"structure": "bear put spread", "side": "bear"},
    ):
        with pytest.raises(ValidationError):
            main.JournalTrade(**_trade(**bad))
    bear_put = [{"type": "P", "strike": 110, "qty": 1, "entry_price": 4.0}, {"type": "P", "strike": 100, "qty": -1, "entry_price": 1.5}]
    main.JournalTrade(**_trade(structure="bear put spread", side="bear", legs=bear_put))
