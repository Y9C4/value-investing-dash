"""Study B on synthetic frames: SURGE by hand, prior-8-quarter window, the filing cutoff, fifths on previous-quarter breakpoints."""

import numpy as np
import pandas as pd

import drift_revenue as dr

ENDS = pd.date_range("2018-03-31", periods=13, freq="QE")
SESSIONS = pd.bdate_range("2018-01-01", "2023-12-31").to_numpy()


def quarters(rev, filed_lag=40, ticker="T"):
    return pd.DataFrame({"ticker": ticker, "end": ENDS[:len(rev)], "rev": rev, "filed": ENDS[:len(rev)] + pd.Timedelta(days=filed_lag)})


def test_surge_by_hand():
    # rev_i = 100 + i^2: the change is 8i - 16, so changes 4..11 are 16, 24, ..., 72 (sd = sqrt(384)) and change 12 is 80
    q = dr.surge(quarters([100.0 + i * i for i in range(13)]))
    assert np.isclose(q.surge.iloc[12], 80 / np.sqrt(384)) and np.isclose(q.surge.iloc[12], 4.0825, atol=1e-4)
    assert q.surge.iloc[:12].isna().all()  # 12 quarters of history are needed


def test_surge_sd_uses_only_the_prior_eight_changes():
    base = [100.0 + i * i for i in range(13)]
    shocked = base[:12] + [base[12] + 1000]  # moves this quarter's change only
    a, b = dr.surge(quarters(base)).iloc[12], dr.surge(quarters(shocked)).iloc[12]
    assert np.isclose(b.surge, (80 + 1000) / np.sqrt(384)) and a.surge != b.surge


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
    r = dr.diff(a, b)
    d = np.array([0.02, 0.04, 0.02])
    assert np.isclose(r["diff"], d.mean()) and np.isclose(r["t"], d.mean() / (d.std(ddof=1) / np.sqrt(3)))
    assert (r["quarters"], r["n"], r["n_a"], r["n_b"]) == (3, 9, 6, 3)


def test_verdict_needs_t_sign_and_sample():
    big = {"diff": 0.01, "t": 3.5, "n": 400, "quarters": 40}
    assert dr.verdict(big) == "PASS" and dr.verdict({**big, "t": 2.9}) == "FAIL" and dr.verdict({**big, "diff": -0.01}) == "FAIL"
    assert dr.verdict({**big, "n": 299}) == "descriptive only" and dr.verdict({**big, "quarters": 29}) == "descriptive only"
    assert dr.verdict({**big, "diff": -0.01}, -1) == "PASS"
