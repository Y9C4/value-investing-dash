"""Study B on synthetic frames: SURGE by hand, prior-8-quarter window, the filing cutoff, fifths on previous-quarter breakpoints."""

import numpy as np
import pandas as pd

import drift_revenue as dr

ENDS = pd.date_range("2018-03-31", periods=13, freq="QE")
SESSIONS = pd.bdate_range("2018-01-01", "2023-12-31").to_numpy()


def quarters(rev, filed_lag=40, ticker="T"):
    return pd.DataFrame({"ticker": ticker, "end": ENDS[:len(rev)], "rev": rev, "filed": ENDS[:len(rev)] + pd.Timedelta(days=filed_lag)})


def test_surge_by_hand():
    # rev_i = 100 + i^2: the change is 8i - 16, so changes 4..11 are 16, 24, ..., 72 (mean 44, sd sqrt(384)) and change 12 is 80
    q = dr.surge(quarters([100.0 + i * i for i in range(13)]))
    assert np.isclose(q.surge.iloc[12], (80 - 44) / np.sqrt(384)) and np.isclose(q.surge.iloc[12], 1.8371, atol=1e-4)
    assert q.surge.iloc[:12].isna().all()  # 12 quarters of history are needed


def test_surge_sd_uses_only_the_prior_eight_changes():
    base = [100.0 + i * i for i in range(13)]
    shocked = base[:12] + [base[12] + 1000]  # moves this quarter's change only
    a, b = dr.surge(quarters(base)).iloc[12], dr.surge(quarters(shocked)).iloc[12]
    assert np.isclose(b.surge, (80 + 1000 - 44) / np.sqrt(384)) and a.surge != b.surge


def test_flat_history_has_no_surge_and_a_missing_quarter_breaks_it():
    assert dr.surge(quarters([100.0] * 13)).surge.isna().all()
    q = quarters([100.0 + i * i for i in range(13)]).drop(index=7)
    assert dr.surge(q).surge.isna().all()


def test_known_is_the_latest_filing_among_the_quarters_used():
    q = quarters([100.0 + i * i for i in range(13)])
    q.loc[3, "filed"] = pd.Timestamp("2022-01-01")  # an early quarter filed after the newest
    assert dr.surge(q).known.iloc[12] == max(q.filed) > q.filed.iloc[12]


def events(day0s, reports=None):
    d = pd.to_datetime(day0s)
    return pd.DataFrame({"ticker": "T", "report_date": d if reports is None else pd.to_datetime(reports), "day0": d})


def sessions_after(d, k):
    return pd.Timestamp(SESSIONS[np.searchsorted(SESSIONS, np.datetime64(d)) + k])


def test_join_needs_the_filing_by_day0_plus_three_sessions():
    qs = dr.surge(quarters([100.0 + i * i for i in range(13)]))
    last = qs.iloc[12]  # quarter ended 2021-03-31
    report = last.end + pd.Timedelta(days=30)
    day0 = pd.Timestamp(SESSIONS[np.searchsorted(SESSIONS, np.datetime64(report))])
    on_time = qs.assign(known=sessions_after(day0, 3), filed=sessions_after(day0, 3))
    late = qs.assign(known=sessions_after(day0, 4), filed=sessions_after(day0, 4))
    ev = events([day0])
    assert dr.join_surge(ev, on_time, SESSIONS).reason.iloc[0] == "ok"
    out = dr.join_surge(ev, late, SESSIONS)
    assert out.reason.iloc[0] == "filed late" and np.isnan(out.surge.iloc[0])


def test_join_matches_the_latest_quarter_before_the_report_and_not_one_a_year_old():
    qs = dr.surge(quarters([100.0 + i * i for i in range(13)]))
    ok = dr.join_surge(events(["2021-05-12"]), qs, SESSIONS)  # reports the quarter ended 2021-03-31
    assert ok.qend.iloc[0] == pd.Timestamp("2021-03-31") and ok.reason.iloc[0] == "ok"
    assert dr.join_surge(events(["2021-11-10"]), qs, SESSIONS).reason.iloc[0] == "no quarter"  # newest quarter is 4 months old
    assert dr.join_surge(events(["2021-03-31"]), qs, SESSIONS).qend.iloc[0] == pd.Timestamp("2020-12-31")  # a quarter ending that day is not yet known
    other = dr.join_surge(events(["2021-05-12"]).assign(ticker="U"), qs, SESSIONS)
    assert other.reason.iloc[0] == "no xbrl"


def test_fifths_use_the_previous_quarter_breakpoints_only():
    q1, q2, q3 = pd.Period("2018Q1"), pd.Period("2018Q2"), pd.Period("2018Q3")
    ev = pd.DataFrame({"quarter": [q1] * 100 + [q2] * 100 + [q3] * 2,
                       "surge": list(np.arange(100.0)) + list(np.arange(1000.0, 1100.0)) + [50.0, 5000.0], "decile": 10})
    out = dr.add_fifths(ev)
    assert out.surge_q[:100].isna().all()  # no earlier quarter: no breakpoints
    assert (out.surge_q[100:200] == 5).all()  # all above quarter 1's 80th percentile
    assert list(out.surge_q[200:]) == [1, 5]  # 50 is far below quarter 2's cuts
    assert (out.sue_q == 5).all()


def test_diff_is_the_mean_of_quarterly_differences_and_t_uses_their_spread():
    qs = [pd.Period("2018Q1"), pd.Period("2018Q2"), pd.Period("2018Q3")]
    a = pd.DataFrame({"quarter": qs * 2, "drift_60": [0.03, 0.05, 0.04] * 2})
    b = pd.DataFrame({"quarter": qs + [pd.Period("2018Q4")], "drift_60": [0.01, 0.01, 0.02, 0.5]})  # Q4 has no a: dropped
    r = dr.diff(a, b, "drift_60")
    d = np.array([0.02, 0.04, 0.02])
    assert np.isclose(r["diff"], d.mean()) and np.isclose(r["t"], d.mean() / (d.std(ddof=1) / np.sqrt(3)))
    assert (r["quarters"], r["n"], r["n_a"], r["n_b"]) == (3, 9, 6, 3)


def test_verdict_needs_t_sign_and_sample():
    big = {"diff": 0.01, "t": 3.5, "n": 400, "quarters": 40}
    assert dr.verdict(big) == "PASS" and dr.verdict({**big, "t": 2.9}) == "FAIL" and dr.verdict({**big, "diff": -0.01}) == "FAIL"
    assert dr.verdict({**big, "n": 299}) == "descriptive only" and dr.verdict({**big, "quarters": 29}) == "descriptive only"
    assert dr.verdict({**big, "diff": -0.01}, -1) == "PASS"


def test_quarter_slots_do_not_depend_on_where_ends_fall_in_the_calendar():
    # mid-quarter-month ends (Feb 15, May 15, ...) sit on the boundary of an absolute 91-day grid
    mid = quarters([100.0 + i * i for i in range(13)]).assign(end=[pd.Timestamp("2018-02-15") + pd.DateOffset(months=3 * i) for i in range(13)])
    assert np.isclose(dr.surge(mid).surge.iloc[12], 36 / np.sqrt(384))


def test_surge_of_nothing_is_an_empty_frame_with_columns():
    out = dr.surge(xbrl_empty())
    assert out.empty and {"surge", "known", "rev", "end"} <= set(out.columns)


def xbrl_empty():
    return pd.DataFrame({"ticker": [], "end": pd.to_datetime([]), "rev": [], "filed": pd.to_datetime([])})


def test_join_keeps_the_callers_index_and_row_order():
    qs = dr.surge(quarters([100.0 + i * i for i in range(13)]))
    ev = events(["2021-11-10", "2021-05-12"]).set_index(pd.Index([7, 3]))  # later report first
    out = dr.join_surge(ev, qs, SESSIONS)
    assert list(out.index) == [3, 7] and out.loc[3, "reason"] == "ok" and out.loc[7, "reason"] == "no quarter"
    assert out.loc[3, "report_date"] == pd.Timestamp("2021-05-12")


def paths(n, k=62):
    p = np.arange(k, dtype=float)  # path[j + 1] is day j, so day j holds j
    return [p.copy() for _ in range(n)]


def test_entry_is_the_close_the_surge_is_known_and_never_before_day_plus_1():
    day0 = pd.Timestamp(SESSIONS[np.searchsorted(SESSIONS, np.datetime64("2021-05-12"))])  # a Wednesday
    known = [sessions_after(day0, 3), sessions_after(day0, 2), day0, day0 - pd.Timedelta(days=20), day0 + pd.Timedelta(days=2),
             sessions_after(day0, 9)]
    ev = pd.DataFrame({"day0": [day0] * 6, "reason": ["ok"] * 5 + ["filed late"], "path_nan": paths(6), "known": known})
    out = dr.add_entry(ev, SESSIONS)
    # Friday (+2) is day +2; a known date before day +1 still enters at day +1; the weekend after Friday waits for Monday (+3)
    assert list(out.entry) == [3, 2, 1, 1, 2, 1]
    assert list(out.drift_e[:5]) == [57, 58, 59, 59, 58] and np.isnan(out.drift_e.iloc[5])


def test_entry_drift_is_nan_when_the_next_report_caps_the_path():
    day0 = pd.Timestamp(SESSIONS[np.searchsorted(SESSIONS, np.datetime64("2021-05-12"))])
    p = np.arange(62, dtype=float)
    p[40:] = np.nan
    ev = pd.DataFrame({"day0": [day0], "reason": ["ok"], "path_nan": [p], "known": [sessions_after(day0, 2)]})
    assert np.isnan(dr.add_entry(ev, SESSIONS).drift_e.iloc[0])
