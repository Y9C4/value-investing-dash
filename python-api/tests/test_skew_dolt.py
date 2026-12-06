"""Dolt skew study: week selection, expiry and strike choice, aliases, per-date quintiles, forward returns, on synthetic frames (no Dolt)."""

import numpy as np
import pandas as pd
import pytest

import event_drift as ed
import skew_dolt as sk


def ts(*s):
    return [pd.Timestamp(x) for x in s]


def test_week_signals_keep_the_last_session_of_each_week():
    sessions = pd.bdate_range("2019-04-08", "2019-04-26").delete([pd.bdate_range("2019-04-08", "2019-04-26").get_loc("2019-04-19")])  # Good Friday
    dates = ts("2019-04-13", "2019-04-20", "2019-04-27", "2019-04-17")  # Saturdays (Friday close), and a Wednesday
    got = sk.week_signals(dates, sessions)
    assert list(got.signal) == ts("2019-04-12", "2019-04-18", "2019-04-26")  # holiday week uses Thursday; Saturday maps to its Friday
    assert list(got.dolt_date) == ts("2019-04-13", "2019-04-20", "2019-04-27")
    daily = sk.week_signals(pd.bdate_range("2025-06-02", "2025-06-13"), pd.bdate_range("2025-06-02", "2025-06-13"))
    assert list(daily.signal) == ts("2025-06-06", "2025-06-13")  # session-dated rows: only the Fridays survive
    assert sk.week_signals(ts("2025-06-04"), pd.bdate_range("2025-06-02", "2025-06-13")).empty  # a Wednesday is not the week's last session


def test_pick_expiry_is_nearest_30_dte_with_at_least_14():
    day = pd.Timestamp("2025-06-13")
    exps = ["2025-06-20", "2025-07-11", "2025-07-18", "2025-08-15"]  # 7, 28, 35, 63 DTE
    c = pd.DataFrame({"ticker": "A", "expiration": exps, "strike": 100.0})
    assert list(sk.pick_expiry(c, day).expiration) == ["2025-07-11"]
    c2 = pd.DataFrame({"ticker": ["A", "A", "B"], "expiration": ["2025-06-20", "2025-06-27", "2025-06-20"], "strike": 1.0})  # 7 and 14 DTE; B only 7
    got = sk.pick_expiry(c2, day)
    assert list(got.ticker) == ["A"] and list(got.dte) == [14]


def quotes(strikes, call_iv, put_iv, bid=1.0, ask=1.1):
    rows = [(k, "Call", bid, ask, call_iv(k)) for k in strikes] + [(k, "Put", bid, ask, put_iv(k)) for k in strikes]
    return pd.DataFrame(rows, columns=["strike", "call_put", "bid", "ask", "vol"])


def test_build_row_picks_atm_both_sides_and_otm_wings():
    ch = quotes([90, 95, 100, 105, 110], lambda k: 0.30, lambda k: {95: 0.40}.get(k, 0.32))
    r = sk.build_row(ch, 100.0)
    assert (r["atm_strike"], r["atm_call_iv"], r["atm_put_iv"], r["otm_put_iv"], r["otm_call_iv"]) == (100, 0.30, 0.32, 0.40, 0.30)
    assert abs(r["skew"] - 0.10) < 1e-12 and abs(r["iv_spread"] + 0.02) < 1e-12
    assert r["parity_spot"] == 100.0


def test_build_row_skips_dead_quotes_and_distant_strikes():
    ch = quotes([95, 100, 105], lambda k: 0.30, lambda k: 0.32)
    ch.loc[(ch.strike == 100) & (ch.call_put == "Put"), "bid"] = 0.0  # zero bid: the ATM strike no longer has both sides
    ch.loc[(ch.strike == 95) & (ch.call_put == "Call"), ["bid", "ask"]] = [2.0, 1.0]  # crossed
    r = sk.build_row(ch, 100.0)
    assert r["atm_strike"] is None  # only 105 is quoted both sides, 5% away: no ATM
    assert r["atm_call_iv"] is None and r["otm_put_iv"] == 0.32 and r["otm_call_iv"] == 0.30
    assert sk.build_row(quotes([200], lambda k: 0.3, lambda k: 0.3), 100.0) is None  # nothing within 3% of any target
    assert sk.build_row(quotes([100], lambda k: 0.0, lambda k: 0.0), 100.0) is None  # vendor IV of 0 is missing, not a quote


def test_symbol_for_follows_each_rename_window():
    d = pd.Timestamp
    assert sk.symbol_for("META", d("2019-03-01")) == "FB" and sk.symbol_for("META", d("2023-01-06")) == "META"
    assert [sk.symbol_for("FISV", d(x)) for x in ("2019-03-01", "2024-01-05", "2026-01-02")] == ["FISV", "FI", "FISV"]
    assert sk.symbol_for("IR", d("2019-03-01")) is None and sk.symbol_for("IR", d("2021-01-08")) == "IR"  # IR was Trane before March 2020
    assert sk.symbol_for("AAPL", d("2019-03-01")) == "AAPL" and sk.symbol_for("BRK-B", d("2025-01-03")) == "BRK.B"


def test_unadjusted_multiplies_closes_before_a_split():
    px = pd.DataFrame({"ticker": "A", "date": pd.to_datetime(["2020-01-01", "2020-01-03"]), "close": [10.0, 10.0], "adj_close": 1.0})
    sp = pd.DataFrame({"ticker": ["A"], "date": pd.to_datetime(["2020-01-02"]), "ratio": [4.0]})
    assert list(sk.unadjusted(px, sp).close) == [40.0, 10.0]


def test_quintile_needs_min_xs_and_uses_one_cross_section():
    x = pd.Series(np.arange(sk.MIN_XS, dtype=float))
    assert sk.quintile(x.iloc[:-1]).empty
    q = sk.quintile(x)
    assert list(q.value_counts().sort_index()) == [sk.MIN_XS // 5] * 5 and q.iloc[0] == 1 and q.iloc[-1] == 5


N = sk.MIN_XS


def world(weeks=8, seed=0):
    """N tickers, daily prices over `weeks` weeks plus ^GSPC; a weekly frame whose skew is the ticker index."""
    rng = np.random.default_rng(seed)
    days = pd.bdate_range("2024-01-01", periods=weeks * 5 + 12)
    rows = [("^GSPC", d, 100.0, 100.0) for d in days]
    for i in range(N):
        p = 50 * np.cumprod(1 + rng.normal(0, 0.01, len(days)))
        rows += [(f"T{i:03d}", d, x, x) for d, x in zip(days, p)]
    px = pd.DataFrame(rows, columns=["ticker", "date", "close", "adj_close"])
    fridays = [d for d in days if d.day_of_week == 4][:weeks]
    w = pd.DataFrame([(f"T{i:03d}", f, f, i * 0.001 + (f.day % 3) * 0.0001, 0.01 * (N - i)) for f in fridays for i in range(N)],
                     columns=["ticker", "signal", "dolt_date", "skew", "iv_spread"])
    return px, w


def test_forward_return_starts_at_the_next_session_close_and_is_market_adjusted():
    px, w = world()
    f = sk.forward(px, w.signal.unique())
    s = w.signal.iloc[0]
    assert (f.entry > f.signal).all() and (f.entry - f.signal == pd.Timedelta(days=3)).all()  # Friday -> Monday
    a = px[(px.ticker == "T003")].set_index("date").adj_close
    i = a.index.get_loc(s) + 1
    r = f[(f.ticker == "T003") & (f.signal == s)].ret.iloc[0]
    assert abs(r - (a.iloc[i + sk.HOLD] / a.iloc[i] - 1)) < 1e-12
    assert abs(f.groupby("signal").ar.mean()).max() < 1e-12


def test_build_per_week_and_check_pass_on_clean_data_and_catch_lookahead():
    px, w = world()
    d = sk.build(w, px)
    assert d.groupby("signal").q.nunique().eq(5).all() and sk.check(d, px) == []
    p = sk.per_week(d, "q")
    assert p.lo_hi.notna().sum() >= 1 and np.allclose(p.lo_hi, p[1] - p[5], equal_nan=True)
    assert any("look-ahead" in x for x in sk.check(d.assign(entry=d.signal), px))
    assert any("Dolt date" in x for x in sk.check(d.assign(dolt_date=d.entry + pd.Timedelta(days=1)), px))  # quotes stamped after the entry
    shifted = d.assign(q=d.q.where(d.signal != d.signal.iloc[0], 3))  # one week's quintiles not from its own ranks
    assert any("recomputed" in x for x in sk.check(shifted, px))


def test_stat_and_verdict():
    s = (0.01, 4.0, 60)
    assert sk.verdict(s, 1) == "PASS" and sk.verdict(s, -1) == "FAIL" and sk.verdict((0.01, 2.9, 60), 1) == "FAIL"
    assert sk.verdict((0.01, 4.0, 49), 1).startswith("descriptive")
    m, t, n = sk.stat(pd.Series([0.01, 0.02, np.nan, 0.015, 0.012]))
    assert n == 4 and abs(m - 0.01425) < 1e-12 and t > 0


def test_clean_drops_parity_mismatches_but_keeps_rows_with_no_atm():
    w = pd.DataFrame({"spot": [100.0, 100.0, 100.0], "parity_spot": [101.0, 130.0, np.nan]})
    assert list(sk.clean(w).parity_spot.fillna(-1)) == [101.0, -1.0]


def test_alignment_is_smallest_on_the_signal_date_close():
    px, w = world(weeks=3)
    w = w.iloc[:N]
    close = px[px.ticker != ed.BENCH].set_index(["ticker", "date"]).close
    w = w.assign(spot=[close[(t, s)] for t, s in zip(w.ticker, w.signal)], parity_spot=lambda x: x.spot)
    a = sk.alignment(w, px)
    assert a["signal date"].iloc[0] == 0 and a["session before"].iloc[0] > 0 and a["entry"].iloc[0] > 0


def test_dolt_returns_an_empty_frame_when_the_query_prints_nothing(monkeypatch):
    monkeypatch.setattr(sk.subprocess, "run", lambda *a, **k: type("R", (), {"returncode": 0, "stdout": "", "stderr": ""})())
    assert sk.dolt("select 1 where false").empty


def test_empty_month_keeps_datetime_dtypes_and_writes_atomically(tmp_path):
    (tmp_path / "months").mkdir()
    sk.write_month([], tmp_path / "months" / "2019-01.parquet")
    row = {c: 1.0 for c in sk.COLUMNS} | {"ticker": "A", "signal": pd.Timestamp("2019-02-08"), "dolt_date": pd.Timestamp("2019-02-09"),
                                         "expiry": pd.Timestamp("2019-03-08")}
    sk.write_month([row], tmp_path / "months" / "2019-02.parquet")
    assert not list((tmp_path / "months").glob("*.tmp"))
    out = sk.combine(tmp_path, pd.Timestamp("2019-01-01"))
    assert len(out) == 1 and str(out.dolt_date.dtype).startswith("datetime64") and out.dolt_date.dt.day_of_week.iloc[0] == 5
    assert sk.combine(tmp_path, pd.Timestamp("2019-03-01")).empty  # --since filters older month files too


def test_combine_without_month_files_says_so(tmp_path):
    (tmp_path / "months").mkdir()
    with pytest.raises(SystemExit, match="nothing extracted"):
        sk.combine(tmp_path, pd.Timestamp("2019-01-01"))


def test_forward_with_no_room_for_the_hold_raises_clearly():
    px, w = world(weeks=1)
    with pytest.raises(ValueError, match="no signal date"):
        sk.forward(px, [px.date.max()])


def test_check_flags_a_non_finite_return_and_alignment_skips_unmatched_rows():
    px, w = world(weeks=3)
    d = sk.build(w, px)
    assert any("not finite" in x for x in sk.check(d.assign(ret=d.ret.where(d.index != 0, np.inf)), px))
    w2 = w.iloc[:N].assign(spot=100.0, parity_spot=100.0)
    extra = w2.iloc[:1].assign(ticker="ZZZ")  # no price series
    assert len(sk.alignment(pd.concat([w2, extra]), px)) == 1
