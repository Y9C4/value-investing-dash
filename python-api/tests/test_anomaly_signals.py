"""Anomaly matches: the no-hindsight announcement trade, curve indexing, sides, the chain cap and the writer, on synthetic frames."""

import re
from datetime import date
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

import anomaly_local as local
import anomaly_signals as sig
import calendar_drift as cd
import event_drift as ed
import short_interest as si
from test_calendar_drift import cal, px
from test_drift import FakeTicker
from test_event_drift import prices

DATES = pd.bdate_range(end="2026-12-09", periods=200)
NEXT = date(2026, 12, 10)


class Conn:
    """No betas, no vol ratios; counts transactions."""

    def __init__(self):
        self.executed, self.commits, self.rollbacks = [], 0, 0

    def cursor(self, **kw):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, query, params=None):
        self.executed.append(query)

    def executemany(self, query, rows):
        self.executed.append(query)

    def fetchall(self):
        return []

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1


def market(returns: dict[str, np.ndarray]) -> pd.DataFrame:
    return prices(returns, start=DATES[0])


def earnings(rows=()) -> pd.DataFrame:
    out = pd.DataFrame(list(rows), columns=["ticker", "report_date", "reported_eps"])
    return out.assign(report_date=pd.to_datetime(out.report_date), reported_eps=out.reported_eps.astype(float))


NO_DIVS = pd.DataFrame({"ticker": pd.Series(dtype=str), "ex_date": pd.to_datetime([]), "amount": pd.Series(dtype=float)})


def data(p, er=None, divs=NO_DIVS, client=FakeTicker) -> sig.Data:
    return sig.make_data(Conn(), p, earnings() if er is None else er, divs, 0.04, client)


def flat(*tickers) -> dict[str, np.ndarray]:
    return {t: np.where(np.arange(len(DATES) - 1) % 2, 0.004, -0.004) for t in tickers}


# ---------------------------------------------------------------------------- announcement premium


def test_the_tradeable_premium_keeps_late_reporters_and_does_not_depend_on_when_they_report():
    a = np.arange(1, 60) / 1000  # every session earns something different
    p = px({"A": a, "B": np.zeros(59)})
    car = p[p.ticker == "A"].car.to_numpy()
    # expected session 30: entry 24, last exit 36; reports on time, late, later, already out
    w = cd.windows(p, pd.concat([cal(33, 30), cal(38, 30), cal(45, 30), cal(25, 30)], ignore_index=True))
    by = w.set_index(w.day0.map(list(p[p.ticker == "A"].date).index)).ret_trade
    assert np.isclose(by[33], car[34] - car[24])
    assert np.isclose(by[38], car[36] - car[24]) and by[38] == by[45]
    assert np.isnan(by[25])

    later = a.copy()
    later[36:] = -0.5  # sessions 37 on: after every exit
    again = cd.windows(px({"A": later, "B": np.zeros(59)}), pd.concat([cal(45, 30)], ignore_index=True))
    assert np.isclose(again.ret_trade[0], px({"A": later, "B": np.zeros(59)}).query("ticker == 'A'").car.to_numpy()[[36, 24]] @ [1, -1])

    traded = w[w.ret_trade.notna()].reset_index(drop=True)
    x = sig.trade_paths(p, traded)
    assert x.shape == (3, cd.BEFORE + cd.LATE + 2) and (x[:, 0] == 0).all()
    assert np.allclose(x[:, -1], traded.ret_trade)  # the last point is the tradeable return
    on_time = x[list(traded.day0).index(p[p.ticker == "A"].date.iloc[33])]
    assert np.allclose(on_time[10:], on_time[10])  # sold at session 34, then flat


def test_upcoming_reports_are_unmade_ones_whose_entry_is_at_most_the_next_session():
    sessions = pd.bdate_range("2018-01-01", periods=400).to_numpy()
    made = earnings([("A", sessions[i], 1.0) for i in (20, 83, 146, 209)])  # expected: 364 days after session 20 = session 280

    def entries(last, er=made):
        return list(cd.upcoming(er, sessions, last).entry)

    assert entries(272) == [] and entries(273) == [274]  # entry is the next session
    assert entries(285) == [274] and entries(286) == []  # expected + 6 has closed
    assert entries(280, pd.concat([made, earnings([("A", sessions[277], 1.0)])])) == []
    assert entries(280, pd.concat([made, earnings([("A", sessions[277], np.nan)])])) == []  # made, EPS not in yet


def test_announcement_rows_are_shares_only_with_the_expected_date_as_next_report():
    reports = [("A", pd.Timestamp("2025-12-15") + pd.Timedelta(days=91 * i), 1.0) for i in range(-3, 4)]
    d = data(market(flat("A", "B")), earnings(reports))
    rows, results, curves = sig.announcement_premium(d)
    row, = rows
    assert (row["ticker"], row["side"], row["note"], row["chain"]) == ("A", "bull", "shares only", None)
    assert row["next_report"] == date(2025, 12, 15) + pd.Timedelta(days=364) and row["next_report_estimated"]
    assert row["entry_date"] == NEXT and row["detail"] == "Report expected about 14 Dec"
    assert row["horizon"] == 12 and len(row["curve"]) == len(row["drift_se"]) == 13
    assert row["days_elapsed"] == len(DATES) - 1 - d.index([row["event_date"]])[0]
    assert [r[1] for r in results][:3] == ["H-A1", "H-A1 no hindsight", "bull"]


# ---------------------------------------------------------------------------- curves


def test_curve_and_se_are_indexed_from_the_event_day_and_measured_from_the_entry_close():
    a = np.zeros(len(DATES) - 1)
    a[99], a[100], a[101] = 0.1, 0.2, 0.01  # days 0, 1, 2 of an event on session 100
    p = ed.abnormal_returns(market({"A": a}))
    ev = ed.attach_paths(p, pd.DataFrame({"ticker": ["A"], "date": [DATES[100]]}))
    assert np.allclose(sig.rebase(ev, 3, 1)[0], [0, 0, 0.01, 0.01])  # entry at the close of day 1
    assert np.allclose(sig.rebase(ev, 3, 0)[0], [0, 0.2, 0.21, 0.21])

    g = sig.Group("g", np.array([[0, 0.1, 0.2, np.nan], [0, 0.3, np.nan, np.nan]]), np.array([0, 1]))
    assert np.allclose(g.curve(), [0, 0.2, 0.2, 0.2])  # a day with no event left carries on
    se = g.se(0)
    assert se[0] is None and np.isclose(se[1], 0.1) and se[2:] == [None, None]  # one quarter has no SE
    assert g.se(1) == [None] * 4


def test_a_day_0_match_does_not_earn_the_session_before_the_studys_entry():
    def path(*days):  # days -1, 0, 1, ... then closed
        return np.r_[days, np.full(62 - len(days), np.nan)]

    ev = pd.DataFrame({"path_nan": [path(0, 0.05, 0.10, 0.12), path(0, 0.05, -0.20, -0.17), path(0, 0.05)]})
    x = sig.rebase(ev, 2, 1)  # the study enters at the day 1 close
    assert (x[:2, :2] == 0).all() and np.isnan(x[2]).all()  # a window closed before the entry stays out
    g = sig.Group("g", x[:2], np.array([0, 1]))
    assert np.isclose(g.curve()[2] - g.curve()[0], 0.025) and g.se(0)[2] == g.se(1)[2]


# ---------------------------------------------------------------------------- sides


def test_price_shocks_buy_the_big_drop_and_sell_the_big_rise(monkeypatch):
    monkeypatch.setattr(ed, "MIN_DECILE_EVENTS", 10)
    old = [f"T{i:02d}" for i in range(20)]
    returns = flat(*old, "DROP", "RISE", "SEEN")
    for i, t in enumerate(old):  # last quarter's shocks: the breakpoints
        returns[t][110] = (i - 9.5) / 100
    returns["DROP"][195], returns["RISE"][190], returns["SEEN"][180] = -0.3, 0.3, -0.3
    d = data(market(returns), earnings([("SEEN", DATES[190], 1.0)]))  # SEEN has reported since its shock
    rows, results, curves = sig.price_shocks(d)
    got = {r["ticker"]: r for r in rows if r["ticker"] in ("DROP", "RISE", "SEEN")}
    assert set(got) == {"DROP", "RISE"}
    assert (got["DROP"]["side"], got["DROP"]["grp"], got["DROP"]["detail"]) == ("bull", "decile 1", f"Fell 30.0% on {sig.day_month(DATES[196])} with no earnings report")
    assert (got["RISE"]["side"], got["RISE"]["grp"]) == ("bear", "decile 10")
    assert got["DROP"]["days_elapsed"] == 3 and got["DROP"]["entry_date"] == NEXT and got["DROP"]["chain"]
    assert len(got["DROP"]["curve"]) == 21 and got["DROP"]["curve"][:2] == [0, 0]
    assert got["DROP"]["next_report"] == date(2027, 2, 10) and not got["DROP"]["next_report_estimated"]
    assert [r[1] for r in results] == ["H2", "bull", "bear", "H2 2015-2020", "H2 2021-2026"]
    assert {c[1] for c in curves} == {"decile 1", "decile 10"}
    returns["DROP"], returns["RISE"], returns["SEEN"] = (r.copy() for r in flat("DROP", "RISE", "SEEN").values())
    returns["DROP"][160], returns["RISE"][160] = -0.3, 0.3  # this quarter, but over 20 sessions ago
    quiet, _, _ = sig.price_shocks(data(market(returns)))
    assert quiet == []  # a spell with no current event is an empty list, not a failure


def test_dividend_raises_are_bought_and_cuts_sold_each_size_on_its_own_curve(monkeypatch):
    monkeypatch.setattr(ed, "MIN_RAISES", 3)
    tickers = ["R1", "R2", "R3", "R4", "UP", "HALF", "TRIM"]
    q3, q4, early = DATES[110], DATES[190], DATES[20]
    paid = {t: [0.5, 0.5, 0.5] for t in tickers}
    paid |= {f"R{i}": [0.5, 0.5 * (1 + i / 20), 0.5 * (1 + i / 20)] for i in range(1, 5)}  # last quarter's raises
    paid["UP"], paid["HALF"], paid["TRIM"] = [0.5, 0.5, 0.75], [0.5, 0.5, 0.2], [0.5, 0.5, 0.35]
    divs = pd.DataFrame([(t, day, amt) for t, amounts in paid.items() for day, amt in zip((early, q3, q4), amounts)],
                        columns=["ticker", "ex_date", "amount"])
    divs.loc[divs.ticker.isin(["R1", "R2"]) & (divs.ex_date == q3), "ex_date"] = DATES[111]
    # each bucket needs a study event old enough to have a path
    divs = pd.concat([divs, pd.DataFrame([("OLD1", DATES[10], 1.0), ("OLD1", DATES[70], 0.3), ("OLD2", DATES[10], 1.0), ("OLD2", DATES[70], 0.8)],
                                         columns=divs.columns)], ignore_index=True)
    d = data(market(flat(*tickers, "OLD1", "OLD2")), divs=divs)
    rows, results, _ = sig.dividend_changes(d)
    got = {r["ticker"]: (r["side"], r["grp"], r["detail"]) for r in rows if r["ticker"] in ("UP", "HALF", "TRIM")}
    assert got == {"UP": ("bull", "raise top fifth", "Dividend raised 50%, $0.50 to $0.75"),
                   "HALF": ("bear", "cut >50%", "Dividend cut 60%, $0.50 to $0.20"),
                   "TRIM": ("bear", "cut 5-50%", "Dividend cut 30%, $0.50 to $0.35")}
    assert [r[1] for r in results][:4] == ["H1", "bull: raise top fifth", "bear: cut >50%", "bear: cut 5-50%"]
    assert all(r["horizon"] == 60 and len(r["curve"]) == 61 for r in rows)


def test_insider_buys_are_bought_and_sales_sold_and_a_filing_today_counts():
    def trade(owner, day, code, filed=None):
        return {"ticker": "A" if code == "P" else "B", "issuer_cik": 1, "accession": f"{owner}-{day}-{code}", "trans_sk": "0",
                "doc_type": "4", "filing_date": pd.Timestamp(filed or day), "owner_cik": owner, "is_director": True,
                "is_officer": False, "trans_date": pd.Timestamp(day), "code": code, "shares": 1000.0, "price": 1200.0,
                "acquired_disposed": "A" if code == "P" else "D"}

    rows = []
    for owner, code in ((1, "P"), (2, "S")):  # three years of trades in different months: opportunistic
        rows += [trade(owner, day, code) for day in ("2023-02-01", "2024-05-01", "2025-08-01")]
    rows += [trade(1, str(DATES[-20].date()), "P"), trade(1, str(DATES[-1].date()), "P"), trade(2, str(DATES[-5].date()), "S")]
    d = data(market(flat("A", "B")))
    signals, results, curves = local.insider_rows(d, pd.DataFrame(rows))
    assert [(r["ticker"], r["side"], r["days_elapsed"]) for r in signals] == [("A", "bull", 18), ("A", "bull", 0), ("B", "bear", 3)]
    assert signals[1]["event_date"] == NEXT  # filed on the last close: day 0 is the next session
    assert signals[1]["detail"] == f"1 insider bought $1.2m, filed {sig.day_month(DATES[-1])}"
    assert [r[1] for r in results][:3] == ["H-C1", "bull", "bear"]


def test_short_interest_buys_the_least_and_sells_the_most_shorted_and_takes_tomorrows_signal(monkeypatch):
    monkeypatch.setattr(si, "MIN_XS", 5)
    tickers = [f"T{i}" for i in range(10)]
    before_signal = len(DATES) - si.LAG  # signal = 8th session after settlement = the next session
    held = pd.DataFrame([(t, DATES[i], float(k + 1)) for i in (100, 120, before_signal) for k, t in enumerate(tickers)],
                        columns=["ticker", "settlement_date", "dtc"])
    signals, results, curves = local.short_interest_rows(data(market(flat(*tickers))), held)
    assert {(r["ticker"], r["side"]) for r in signals} == {("T0", "bull"), ("T1", "bull"), ("T8", "bear"), ("T9", "bear")}
    assert {r["event_date"] for r in signals} == {NEXT} and {r["days_elapsed"] for r in signals} == {0}
    top = next(r for r in signals if r["ticker"] == "T9")
    assert top["detail"] == "10.0 days to cover (top fifth)" and top["horizon"] == 10 and len(top["curve"]) == 11
    assert top["strength"] > next(r for r in signals if r["ticker"] == "T8")["strength"]
    assert [r[1] for r in results][:3] == ["H-D1", "bull", "bear"]


# ---------------------------------------------------------------------------- pricing and writing


def test_at_most_15_chains_per_side_newest_then_strongest_and_each_ticker_once():
    fetched = []

    def client(t):
        fetched.append(t)
        return FakeTicker(t)

    matches = [{"ticker": f"{side}{i}", "event_date": DATES[-1 - i % 2].date(), "side": side, "grp": side, "days_elapsed": i % 2,
                "detail": "x", "strength": float(i)} for side in ("bull", "bear") for i in range(20)]
    matches.append(dict(matches[0], ticker="BAD", strength=100.0))
    groups = {s: sig.Group(s, np.zeros((2, 3)), np.array([0, 1])) for s in ("bull", "bear")}
    d = data(market(flat("A")), client=client)
    rows = sig.signal_rows(d, "x", matches, groups, 2)
    assert len(rows) == 41 and all(r["next_report"] is not None for r in rows)
    quoted = {r["ticker"] for r in rows if r["chain"]}
    # bull: BAD (a slot, no quotes) and the 10 newest, then the 4 strongest of the older
    assert quoted == ({f"bull{i}" for i in range(0, 20, 2)} | {f"bull{i}" for i in (19, 17, 15, 13)}
                      | {f"bear{i}" for i in range(0, 20, 2)} | {f"bear{i}" for i in (19, 17, 15, 13, 11)})
    note = {r["ticker"]: r["note"] for r in rows}
    assert note["bull1"] == "not priced" and note["BAD"] == "quotes unavailable"
    assert len(fetched) == len(set(fetched)) == 30
    sig.signal_rows(d, "y", [matches[0], matches[2]], groups, 2)  # already fetched
    assert len(fetched) == 30

    with pytest.raises(RuntimeError):
        sig.signal_rows(data(market(flat("A")), client=client), "x", [matches[-1]], groups, 2)


def test_a_failing_anomaly_writes_nothing_and_does_not_stop_the_others(monkeypatch):
    conn = Conn()
    monkeypatch.setattr(sig, "load", lambda c, client, stored: None)

    def boom(_):
        raise ValueError("bad")

    with pytest.raises(RuntimeError, match="anomalies failed: one"):
        sig.run(conn, {"one": boom, "two": lambda _: ([], [], [])})
    assert conn.rollbacks == 1 and conn.commits == 1
    assert sum("delete from drift.signals" in q for q in conn.executed) == 1


# ---------------------------------------------------------------------------- stored studies


# early in a quarter: a shock 19 sessions old is in the previous one, so its decile comes from the one before that
YEARS = pd.bdate_range(end="2026-10-27", periods=1300)


class Db(Conn):
    """The tables behind sig.run, in memory: what write() puts in is what stored_studies() reads next."""

    info = SimpleNamespace(host="127.0.0.1")

    def __init__(self, raw: dict[str, pd.DataFrame]):
        super().__init__()
        self.raw, self.price_rows = raw, []
        self.tables = {"drift.signals": [], "drift.study_results": [], "drift.study_curves": []}

    def execute(self, query, params=None):
        table = query.split()[2]
        self.tables[table] = [r for r in self.tables[table] if r[0] != params[0]]

    def executemany(self, query, rows):
        self.tables[query.split()[2]] += list(rows)

    def answer(self, conn, query, params=None):
        if "from drift.study_curves" in query:
            return [(r[0], r[1], r[3], r[4], r[6]) for r in self.tables["drift.study_curves"]]
        table = next((t for t in self.raw if f"from {t}" in query), None)
        if table is None or "unnest" in query:  # rate, betas, vol ratios
            return []
        frame = self.raw[table]
        if table == "raw.daily_prices":
            if cut := re.search(r"\) - (\d+)$", query):
                frame = frame[frame.date > frame.date.max() - pd.Timedelta(days=int(cut[1]))]
            self.price_rows.append(len(frame))
        if table == "raw.earnings" and "reported_eps" not in query:
            frame = frame[["ticker", "report_date"]]
        return list(frame.itertuples(index=False, name=None))


def several_years() -> Db:
    rng = np.random.default_rng(1)
    tickers = [f"T{i:02d}" for i in range(40)]
    returns = {t: rng.normal(0, 0.01, len(YEARS) - 1) for t in tickers}
    returns["T00"][-4], returns["T01"][-9], returns["T02"][-20] = -0.2, 0.2, -0.2
    reports, paid = [], []
    for i, t in enumerate(tickers):
        reports += [(t, day, float(rng.normal(1, 0.2))) for day in YEARS[-66 + i % 13 - 6::-65]]  # 364 days apart
        amount = 1.0
        for day in YEARS[-1 - i % 45::-63]:  # walking back in time
            paid.append((t, day, amount))
            amount /= rng.choice([1.0, 1.1, 1.25, 0.7, 0.4])
    return Db({"raw.daily_prices": prices(returns, start=YEARS[0]), "raw.earnings": earnings(reports),
               "raw.dividends": pd.DataFrame(paid, columns=["ticker", "ex_date", "amount"])})


def run_signals(db: Db) -> dict:
    sig.run(db, client=FakeTicker)
    rows = (dict(zip(sig.SIGNAL_COLUMNS, r)) for r in db.tables["drift.signals"])
    return {(r["anomaly"], r["ticker"], r["event_date"], r["side"]): r for r in rows}


def test_a_run_on_stored_studies_writes_the_signals_a_run_on_all_history_does(monkeypatch):
    monkeypatch.setattr(ed, "MIN_DECILE_EVENTS", 10)
    monkeypatch.setattr(ed, "MIN_RAISES", 3)
    db = several_years()
    monkeypatch.setattr(sig.dw, "query", db.answer)
    monkeypatch.setattr(sig.dw, "bulk", db.answer)

    full = run_signals(db)
    studies = [list(db.tables[t]) for t in ("drift.study_results", "drift.study_curves")]
    assert {k[0] for k in full} == set(sig.ANOMALIES)
    assert ("price-shocks", "T02", YEARS[-20].date(), "bull") in full

    stored = run_signals(db)
    all_rows, recent_rows = db.price_rows
    assert all_rows == 41 * len(YEARS) and recent_rows < all_rows / 4
    assert [db.tables[t] for t in ("drift.study_results", "drift.study_curves")] == studies  # not rewritten
    assert stored.keys() == full.keys()
    for key, row in full.items():
        # a rolling standard deviation's last bits depend on where it started
        assert stored[key] == row | {"strength": row["strength"] and pytest.approx(row["strength"])}, key

    monkeypatch.setattr(sig, "WINDOW_DAYS", 200)  # too short for the quarter the oldest shock's decile comes from
    assert run_signals(db).keys() != full.keys()
