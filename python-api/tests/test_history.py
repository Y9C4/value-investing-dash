"""history.py on synthetic data: price stitch and drops, same-filing EPS pairs, derived Q4, split rescale, 2.02 join, deciles. No network."""

import numpy as np
import pandas as pd

import history as h

T = pd.Timestamp


def yf_frame(dates, adj, vol=1000, close=None):
    idx = pd.DatetimeIndex(dates)
    return pd.DataFrame({"Close": close if close is not None else adj, "Adj Close": adj, "Volume": vol,
                         "Dividends": 0.0}, index=idx)


def db_frame(dates, close, adj):
    return pd.DataFrame({"close": close, "adj_close": adj}, index=pd.DatetimeIndex(dates))


DATES = ["2014-12-30", "2014-12-31", "2015-01-02", "2015-01-05", "2015-01-06"]


def test_stitch_rescales_to_db_on_first_overlap_date():
    f = yf_frame(DATES, [10, 10.5, 11, 11.55, 12.1])
    c, info = h.stitch("A", f, db_frame(DATES[2:], [22, 23.1, 24.2], [22, 23.1, 24.2]), 2)
    assert c == "partial" and info["fa"] == 2 and info["fc"] == 2 and len(info["pre"]) == 2


def test_stitch_drops_zero_volume_empty_and_overlap_mismatch():
    db = db_frame(DATES[2:], [11, 11.55, 12.1], [11, 11.55, 12.1])
    assert h.stitch("A", yf_frame(DATES, [10, 10.5, 11, 11.55, 12.1], vol=0), db, 2)[0] == "zero_volume"
    assert h.stitch("A", yf_frame(DATES[2:], [11, 11.55, 12.1]), db, 2)[0] == "empty"
    assert h.stitch("A", yf_frame(DATES, [10, 10.5, 11, 12, 13]), db, 2)[0] == "overlap_mismatch"
    assert h.stitch("A", yf_frame(DATES[:2], [10, 10.5]), db, 2)[0] == "no_overlap"


def facts(rows):
    df = pd.DataFrame(rows, columns=["tag", "form", "start", "end", "val", "filed", "accn"]).assign(cik=1, fy=0, fp="")
    for c in ("start", "end", "filed"):
        df[c] = pd.to_datetime(df[c])
    return df


D = "EarningsPerShareDiluted"


def test_pair_comes_from_one_filing_so_a_later_split_does_not_leak():
    # AAPL: Jun-2013 is 7.47 in its own 10-Q, 1.07 in the next year's after the 7:1 split
    f = facts([(D, "10-Q", "2013-03-31", "2013-06-30", 7.47, "2013-07-24", "a13"),
               (D, "10-Q", "2012-03-31", "2012-06-30", 9.32, "2013-07-24", "a13"),
               (D, "10-Q", "2014-03-31", "2014-06-30", 1.28, "2014-07-24", "a14"),
               (D, "10-Q", "2013-03-31", "2013-06-30", 1.07, "2014-07-24", "a14")])
    q = h.quarter_pairs(f).set_index("end")
    assert q.loc["2013-06-30", ["eps", "eps_py"]].tolist() == [7.47, 9.32]
    assert q.loc["2014-06-30", ["eps", "eps_py"]].tolist() == [1.28, 1.07]


def test_diluted_beats_basic_for_one_period():
    f = facts([("EarningsPerShareBasic", "10-Q", "2013-01-01", "2013-03-31", 1.0, "2013-05-01", "b"),
               ("EarningsPerShareBasic", "10-Q", "2012-01-01", "2012-03-31", 0.5, "2013-05-01", "b"),
               (D, "10-Q", "2013-01-01", "2013-03-31", 0.9, "2013-05-01", "b"),
               (D, "10-Q", "2012-01-01", "2012-03-31", 0.4, "2013-05-01", "b")])
    q = h.quarter_pairs(f)
    assert len(q) == 1 and q.tag[0] == D and q.eps[0] == 0.9


def test_q4_derived_from_fy_minus_nine_months_same_tag():
    f = facts([(D, "10-K", "2013-01-01", "2013-12-31", 4.0, "2014-02-20", "k"),
               (D, "10-K", "2012-01-01", "2012-12-31", 3.0, "2014-02-20", "k"),
               (D, "10-Q", "2013-01-01", "2013-09-30", 2.9, "2013-11-01", "q3"),
               (D, "10-Q", "2012-01-01", "2012-09-30", 2.2, "2013-11-01", "q3")])
    q = h.quarter_pairs(f)
    r = q.iloc[0]
    assert len(q) == 1 and r.derived and round(r.eps, 6) == 1.1 and round(r.eps_py, 6) == 0.8
    assert r.basis_from == T("2013-11-01") and r.filed == T("2014-02-20")
    empty = h.quarter_pairs(f[f.tag != D])
    assert empty.empty and str(empty.end.dtype) == "datetime64[us]"


def quarters(diffs, start="2012-03-31"):
    ends = pd.date_range(start, periods=len(diffs), freq="QE")
    return pd.DataFrame({"end": ends, "eps": diffs, "eps_py": 0.0, "filed": ends + pd.Timedelta(days=40)})


NOSPLIT = pd.DataFrame({"date": pd.to_datetime([]), "ratio": []})


def test_sue_needs_six_prior_differences_and_uses_sample_std():
    diffs = [0.1, 0.2, 0.1, 0.3, 0.2, 0.1, 0.4, 0.2, 0.5]
    q = h.srw_sue(quarters(diffs), NOSPLIT)
    assert q.n_prior.tolist() == [0, 1, 2, 3, 4, 5, 6, 7, 8] and q.sue[:6].isna().all()
    assert np.isclose(q.sue[6], 0.4 / np.std(diffs[:6], ddof=1))
    assert np.isclose(q.sue[8], 0.5 / np.std(diffs[0:8], ddof=1))  # window is the 8 quarters before
    assert np.isclose(h.srw_sue(quarters(diffs + [0.3]), NOSPLIT).n_prior.iloc[-1], 8)


def test_sue_rescales_old_differences_across_a_split():
    diffs = np.array([0.4, 0.8, 0.4, 1.2, 0.8, 0.4, 0.8, 0.8])
    q = quarters(diffs)
    split = pd.DataFrame({"date": [T("2013-06-15")], "ratio": [2.0]})
    q["eps"] = np.where(q.filed > T("2013-06-15"), diffs / 2, diffs)  # post-split filings: new basis
    assert np.allclose(h.srw_sue(q, split).sue.dropna(), h.srw_sue(quarters(diffs), NOSPLIT).sue.dropna())


def test_join_takes_period_ending_10_to_75_days_before_and_the_earliest_release():
    q = pd.DataFrame({"end": pd.to_datetime(["2013-03-31", "2013-06-30"]), "x": [1, 2]})
    rep = pd.DataFrame({"filing_date": pd.to_datetime(["2013-04-25", "2013-05-10", "2013-07-03", "2013-09-30", "2013-04-02"])})
    m = h.join_reports(rep, q).sort_values("filing_date")
    assert m.filing_date.tolist() == [T("2013-04-25")] and m.x.tolist() == [1]  # 04-02, 07-03: under 10 days


def test_dedupe_reports_keeps_earliest_accepted_per_day():
    df = pd.DataFrame({"ticker": ["A", "A", "A"], "filing_date": ["2013-04-25"] * 2 + ["2013-07-25"],
                       "acceptance_raw": ["2013-04-25T16:30", "2013-04-25T07:00", "x"], "accession": ["b", "a", "c"]})
    out = h.dedupe_reports(df)
    assert out.accession.tolist() == ["a", "c"]


def test_deciles_use_previous_quarter_breakpoints_and_own_quarter():
    rng = np.random.default_rng(0)
    ev = pd.DataFrame({"quarter": np.repeat(pd.to_datetime(["2013-01-01", "2013-04-01"]), 200), "sue": rng.normal(size=400)})
    out = h.add_deciles(ev)
    assert out.decile_prev[:200].isna().all() and out.decile_prev[200:].between(1, 10).all()
    assert out.decile.between(1, 10).all() and out.decile[:200].value_counts().min() == 20


def test_extract_eps_keeps_per_share_unit_and_filings_only():
    js = {"facts": {"us-gaap": {D: {"units": {"USD/shares": [
        {"start": "2013-01-01", "end": "2013-03-31", "val": 1.0, "accn": "a", "fy": 2013, "fp": "Q1", "form": "10-Q", "filed": "2013-05-01"},
        {"start": "2013-01-01", "end": "2013-03-31", "val": 1.0, "accn": "a", "fy": 2013, "fp": "Q1", "form": "8-K", "filed": "2013-05-01"}]},
        }, "Other": {"units": {"USD/shares": [{"val": 1}]}}}}}
    assert len(h.extract_eps(js, 5)) == 1 and h.extract_eps({}, 5).empty


def test_spinoff_ratios_are_not_splits():
    assert all(h.round_ratio(r) for r in (2.0, 3.0, 1.5, 0.5, 1 / 3, 0.1, 20.0, 1.05, 7.0, 0.0625))
    assert not any(h.round_ratio(r) for r in (2.084202, 1.2345, 0.8731))  # ABT 2013 spin-off of AbbVie
