"""Event drift: dividend grading, shock selection, previous-quarter breakpoints and path alignment, on synthetic frames."""

import numpy as np
import pandas as pd

import event_drift as ed


def prices(returns: dict[str, np.ndarray], start="2018-01-01") -> pd.DataFrame:
    """Daily bars on business days; ^GSPC is flat, so a stock's abnormal return is its own return."""
    n = len(next(iter(returns.values()))) + 1
    dates = pd.bdate_range(start, periods=n)
    rows = [pd.DataFrame({"ticker": ed.BENCH, "date": dates, "close": 100.0, "adj_close": 100.0})]
    for t, r in returns.items():
        close = 100 * np.cumprod(np.r_[1, 1 + r])
        rows.append(pd.DataFrame({"ticker": t, "date": dates, "close": close, "adj_close": close}))
    return pd.concat(rows, ignore_index=True)


def divs(ticker, amounts, start="2018-01-10", step=90):
    dates = pd.Timestamp(start) + pd.to_timedelta(np.arange(len(amounts)) * step, unit="D")
    return pd.DataFrame({"ticker": ticker, "ex_date": dates, "amount": amounts})


def test_special_and_the_payment_after_it_are_dropped_and_buckets_assigned():
    # special 2.0, the 0.5 after it, then 0.2 (cut >50%), 0.17 (cut 5-50%), 0.17 (flat)
    d = divs("A", [0.5, 0.5, 0.5, 2.0, 0.5, 0.2, 0.17, 0.17], start="2015-02-01")
    ev = ed.bucket_dividends(ed.grade_dividends(d, pd.Series({"A": pd.Timestamp("2015-01-02")})))
    assert list(ev.date) == list(d.ex_date.iloc[[1, 2, 5, 6, 7]])
    assert list(ev.bucket) == ["other", "other", "cut >50%", "cut 5-50%", "other"]


def test_initiation_and_resumption():
    first = pd.Series({"A": pd.Timestamp("2015-01-02"), "B": pd.Timestamp("2015-01-02"), "C": pd.Timestamp("2015-01-02")})
    a = divs("A", [0.1, 0.1], start="2018-03-01")  # first payment after 2016 with earlier prices
    b = pd.concat([divs("B", [0.1, 0.1], start="2015-03-01"), divs("B", [0.1], start="2017-06-01")])  # 400+ day gap
    c = divs("C", [0.1, 0.1], start="2015-03-01")  # data starts in 2015: nothing to compare
    ev = ed.grade_dividends(pd.concat([a, b, c]), first)
    assert list(ev[ev.init].ticker) == ["A", "B"] and list(ev[ev.init].date.dt.year) == [2018, 2017]
    assert list(ev[ev.ticker == "C"].date) == [pd.Timestamp("2015-05-30")]


def test_raise_breakpoint_uses_the_previous_quarter_only():
    q1 = pd.DataFrame({"grade": np.linspace(0.05, 0.5, 40), "quarter": pd.Period("2018Q1")})
    q2 = pd.DataFrame({"grade": np.linspace(0.5, 5.0, 40), "quarter": pd.Period("2018Q2")})
    both = pd.concat([q1, q2], ignore_index=True)
    cuts = ed.breakpoints(both, "grade", [pd.Period("2018Q1"), pd.Period("2018Q2")], [0.8], 30)
    assert list(cuts) == [pd.Period("2018Q2")] and np.isclose(cuts[pd.Period("2018Q2")][0], np.quantile(q1.grade, 0.8))
    # too few in the quarter: none, but the trailing year can fill in
    thin = both[both.quarter == "2018Q1"].head(10)
    assert ed.breakpoints(thin, "grade", [pd.Period("2018Q2")], [0.8], 30) == {}
    assert pd.Period("2018Q2") in ed.breakpoints(both, "grade", [pd.Period("2018Q2")], [0.8], 30, lookback=4)


def test_top_fifth_raise_is_unbucketed_without_breakpoints_and_placed_with_them():
    ev = pd.DataFrame({"grade": [0.4] * 40 + [0.06, 0.5], "init": False,
                       "quarter": [pd.Period("2018Q1")] * 40 + [pd.Period("2018Q2")] * 2})
    b = ed.bucket_dividends(ev).bucket
    assert b.iloc[:40].isna().all() and list(b.iloc[40:]) == ["other", "raise top fifth"]


def shock_prices():
    r = np.tile([0.01, -0.01], 150)  # constant vol: |z| = 1 on every ordinary day
    for n, v in {100: 0.10, 105: -0.10, 111: 0.10, 155: 0.10, 204: 0.10}.items():
        r[n - 1] = v  # returns[n - 1] is session n's
    return prices({"A": r})


def test_shocks_skip_earnings_windows_and_respect_spacing():
    px = ed.abnormal_returns(shock_prices())
    sessions = px[px.ticker == "A"].date.reset_index(drop=True)
    # a shock on 155 is 3 sessions from the report on 152 (dropped); 204 is 4 from 200 (kept)
    earnings = pd.DataFrame({"ticker": "A", "report_date": sessions.iloc[[152, 200]].to_numpy()})
    ev = ed.shock_events(px, earnings)
    assert list(ev.date) == list(sessions.iloc[[100, 111, 204]])
    assert (ev.earn_gap > 3).all() and ev.decile.isna().all()


def test_shock_drift_stops_at_the_next_reports_day_minus_2_close():
    px = ed.abnormal_returns(prices({"A": np.full(200, 0.001)}))
    d = px[px.ticker == "A"].date.reset_index(drop=True)
    ev = pd.DataFrame({"ticker": "A", "date": [d[50]], "quarter": pd.Period("2018Q1")})
    # report on session 65: the window ends at session 63 = day +13, so drift_5 stays and drift_20/60 go
    row = ed.attach_paths(px, ev, {"A": d.iloc[[65]].to_numpy()}).iloc[0]
    assert row.drift_5 == row.drift_5 and np.isnan([row.drift_20, row.drift_60]).all() and row.path is None
    # day +13 is the last that counts: a report one session later lets drift reach day +14 only, still no drift_20
    assert np.isnan(ed.attach_paths(px, ev, {"A": d.iloc[[66]].to_numpy()}).drift_20.iloc[0])
    # a report 22 sessions out keeps drift_20 (day +20 = session 70 = day -2 of session 72), not drift_60
    row = ed.attach_paths(px, ev, {"A": d.iloc[[72]].to_numpy()}).iloc[0]
    assert np.isclose(row.drift_20, 0.001 * 19) and np.isnan(row.drift_60)
    # no later report: uncapped
    assert ed.attach_paths(px, ev, {"A": d.iloc[[10]].to_numpy()}).path.iloc[0] is not None


def test_path_is_62_long_from_day_minus_one_and_day_zero_is_the_next_session():
    r = 0.001 * np.arange(1, 121)
    px = ed.abnormal_returns(prices({"A": r}))
    sat = px[px.ticker == "A"].date.iloc[9] + pd.Timedelta(days=1)  # session 9 is a Friday
    ev = ed.attach_paths(px, pd.DataFrame({"ticker": ["A"], "date": [sat], "quarter": pd.Period("2018Q1")}))
    row = ev.iloc[0]
    assert row.day0 == px[px.ticker == "A"].date.iloc[10] and len(row.path) == ed.PATH_LEN
    # returns[k - 1] is session k's, so days -1, 0, +1 are sessions 9, 10, 11
    assert np.isclose(row.path[0], 0.001 * 9) and np.isclose(row.reaction, 0.001 * (9 + 10 + 11))
    assert np.isclose(row.drift_5, 0.001 * sum(range(12, 16)))
    assert np.isclose(row.drift_60, row.path[61] - row.path[2])


def test_short_history_has_partial_drift_and_no_path():
    px = ed.abnormal_returns(prices({"A": np.full(40, 0.001)}))
    d = px[px.ticker == "A"].date
    ev = ed.attach_paths(px, pd.DataFrame({"ticker": "A", "date": [d.iloc[20], d.iloc[1]], "quarter": pd.Period("2018Q1")}))
    assert len(ev) == 1 and ev.path.iloc[0] is None and ev.drift_5.notna().all() and ev.drift_60.isna().all()


def test_average_stock_subtracts_the_quarter_mean_and_check_flags_problems():
    q = [pd.Period("2018Q1")] * 4 + [pd.Period("2018Q2")] * 4
    ev = pd.DataFrame({"quarter": q, "g": ["a", "b"] * 4, "x": [1.0, 0.0, 3.0, 2.0, 1.0, 0.0, 3.0, 2.0]})
    (_, n, [(mean, _)]), _ = ed.summarize(ev, "g", ["a", "b"], ["x"], True)
    assert n == 4 and np.isclose(mean, 0.5)
    good = pd.DataFrame({"date": pd.Timestamp("2018-01-02"), "day0": pd.Timestamp("2018-01-02"), "path": [np.zeros(62)] * 20,
                         "decile": np.arange(1, 11).repeat(2), "ar0": np.arange(1, 11).repeat(2) / 100.0, "earn_gap": 9,
                         "bucket": (ed.BUCKETS * 4)[:20]})
    assert ed.check(good, good) == []
    bad = good.assign(ar0=-good.ar0, earn_gap=2, day0=pd.Timestamp("2017-12-01"), path=[np.zeros(61)] * 20)
    assert len(ed.check(bad, bad)) == 6


def test_attach_paths_keeps_the_path_columns_when_nothing_attaches():
    px = ed.abnormal_returns(prices({"A": np.full(200, 0.001)}))
    d = px[px.ticker == "A"].date.reset_index(drop=True)
    full = ed.attach_paths(px, pd.DataFrame({"ticker": ["A"], "date": [d[50]], "quarter": pd.Period("2018Q1")}))
    empty = pd.DataFrame({"ticker": pd.Series(dtype=object), "date": pd.Series(dtype="datetime64[ns]"), "quarter": pd.Series(dtype="period[Q-DEC]")})
    unknown = pd.DataFrame({"ticker": ["Z"], "date": [d[50]], "quarter": pd.Period("2018Q1")})
    for ev in (empty, unknown):
        out = ed.attach_paths(px, ev)
        new = [c for c in full.columns if c not in ev.columns]
        assert out.empty and list(out.columns) == list(ev.columns) + new and (out[new].dtypes == full[new].dtypes).all()
        # what filing_drift does with no matched releases
        pp = out[["ticker", "date", "path_nan"]]
        assert ev.iloc[:0].merge(pp, on=["ticker", "date"], how="left").path_nan.empty
