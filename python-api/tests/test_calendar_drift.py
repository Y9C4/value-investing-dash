"""Calendar drift: expected-date rule, entry/drop rule, seasonality rank, late-reporter trigger and one hand-computed return."""

import numpy as np
import pandas as pd

import calendar_drift as cd
import event_drift as ed

DATES = pd.bdate_range("2018-01-01", periods=60)


def px(returns: dict[str, np.ndarray]) -> pd.DataFrame:
    """Flat ^GSPC, so ed.abnormal_returns is the stock's own return; cd.benchmark then removes the stocks' mean."""
    rows = [pd.DataFrame({"ticker": ed.BENCH, "date": DATES, "close": 100.0, "adj_close": 100.0})]
    for t, r in returns.items():
        c = 100 * np.cumprod(np.r_[1, 1 + np.asarray(r)])
        rows.append(pd.DataFrame({"ticker": t, "date": DATES, "close": c, "adj_close": c}))
    return cd.benchmark(ed.abnormal_returns(pd.concat(rows, ignore_index=True)))


def cal(report_session: int, expected_session: int, ticker="A") -> pd.DataFrame:
    return pd.DataFrame({"ticker": ticker, "report_date": [DATES[report_session]], "expected": [DATES[expected_session]],
                         "quarter": [DATES[report_session].to_period("Q")]})


def quarterly(eps, start="2015-01-15", step=91):
    return pd.DataFrame({"ticker": "A", "report_date": pd.Timestamp(start) + pd.to_timedelta(np.arange(len(eps)) * step, unit="D"),
                         "reported_eps": eps})


def test_expected_is_the_report_four_back_plus_364_days_only_in_the_300_430_day_window():
    c = cd.calendar(quarterly(np.arange(6.0)))
    assert c.expected.isna().iloc[:4].all()
    assert list(c.expected.iloc[4:]) == [c.report_date[0] + pd.Timedelta(days=364), c.report_date[1] + pd.Timedelta(days=364)]
    g = cd.calendar(quarterly(np.arange(6.0)).drop(index=2))  # a missing report: the row four back is now 455 days earlier
    assert g.expected.isna().all()


def test_a_report_on_or_before_entry_day_plus_one_is_dropped_and_the_next_is_kept():
    p = px({"A": np.zeros(59), "B": np.zeros(59)})
    ne = 30  # entry = session 24
    w = cd.windows(p, pd.concat([cal(25, ne), cal(26, ne), cal(24, ne)], ignore_index=True))
    assert list(w.kept) == [False, True, False] and list(w.ret_a1.isna()) == [True, False, True]
    assert (w.entry_date[w.kept] < w.day0[w.kept]).all()


def test_rank_uses_only_the_previous_20_quarters():
    eps = np.arange(26.0)
    r = cd.calendar(quarterly(eps))["rank"]
    assert r.iloc[:20].isna().all()
    assert np.isclose(r.iloc[20], 16 / 19)  # year-ago EPS 16 beats 16 of the 20 in rows 0-19
    changed = eps.copy()
    changed[20:] = 1e6  # later quarters, including the report itself, change nothing for row 20
    assert np.isclose(cd.calendar(quarterly(changed))["rank"].iloc[20], r.iloc[20])
    ties = cd.calendar(quarterly(np.ones(21)))["rank"].iloc[20]
    assert np.isclose(ties, 0.5)


def test_late_reporter_needs_the_report_after_expected_plus_five_sessions():
    p = px({"A": np.zeros(59), "B": np.zeros(59)})
    w = cd.windows(p, pd.concat([cal(35, 30), cal(36, 30), cal(33, 30)], ignore_index=True))
    assert list(w.late) == [False, True, False] and list(w.ret_a3.isna()) == [True, False, True]


def test_a_missing_report_in_the_20_quarter_window_blocks_the_rank():
    assert cd.calendar(quarterly(np.arange(31.0)))["rank"].iloc[20:].notna().all()
    gapped = cd.calendar(quarterly(np.arange(31.0)).drop(index=10))  # one 182-day gap inside every later window
    assert gapped["rank"].isna().all()


def test_windows_is_empty_with_its_columns_when_nothing_joins_and_late_is_not_in_h_a1():
    p = px({"A": np.zeros(59), "B": np.zeros(59)})
    none = cd.windows(p, cal(58, 57))  # no session after the report: no day +1
    assert none.empty and {"kept", "late", "ret_a1", "ret_a3", "entry_date", "day0"} <= set(none.columns)
    w = cd.windows(p, pd.concat([cal(35, 30), cal(36, 30)], ignore_index=True))
    assert list(w.kept) == [True, False] and not (w.kept & w.late).any()


def test_verdict_is_descriptive_when_the_sample_rule_fails():
    assert cd.verdict((1.0, 9.0, 299, 40), 1).startswith("descriptive")
    assert cd.verdict((1.0, 9.0, 5000, 29), 1).startswith("descriptive")
    assert cd.verdict((1.0, 9.0, 5000, 29), 1, True).startswith("descriptive")
    assert cd.verdict((1.0, 3.0, 300, 30), 1) == "PASS" and cd.verdict((-1.0, 9.0, 300, 30), 1) == "FAIL"


def test_hand_computed_returns():
    # A gains 2%, 4% and 6% on sessions 26, 32 and 38; B is flat, so A's AR is half of each.
    a = np.zeros(59)
    a[25], a[31], a[37] = 0.02, 0.04, 0.06
    p = px({"A": a, "B": np.zeros(59)})
    w = cd.windows(p, pd.concat([cal(33, 30), cal(40, 30)], ignore_index=True))
    # report 33: entry session 24, ends at 34, so it holds sessions 26 and 32; it is not late (33 < 35)
    # report 40: ends at 41; it is late, so H-A3 only: it enters at session 35 and holds 38 only
    assert np.isclose(w.ret_a1[0], 0.01 + 0.02) and np.isnan(w.ret_a1[1])  # a late report is H-A3's, not H-A1's
    assert np.isnan(w.ret_a3[0]) and np.isclose(w.ret_a3[1], 0.03)
