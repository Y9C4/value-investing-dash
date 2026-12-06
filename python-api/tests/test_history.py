"""history.py on synthetic data: price stitch and drops, same-filing EPS pairs, derived Q4, split rescale, 2.02 join, deciles. No network."""

import numpy as np
import pandas as pd
import pytest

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


def test_real_splits_are_not_mistaken_for_spinoffs():
    real = (2.0, 3.0, 1.5, 0.5, 1 / 3, 0.1, 20.0, 1.05, 7.0, 0.0625,
            2.002, 1.998, 2.0117,  # GOOG, GOOGL 2014 and JCI 2012
            1 / 30, 1 / 40, 200.0, 0.01, 0.004)
    assert all(h.round_ratio(r) for r in real)
    assert not any(h.round_ratio(r) for r in (2.084202, 1.2345, 0.8731, 1.3348, 0.0, -2.0))  # ABT 2013 spin-off of AbbVie


def frame(rows):
    cols = pd.MultiIndex.from_tuples([(t, c) for t in rows for c in ("Close", "Volume")])
    idx = pd.to_datetime(["2013-01-02", "2013-01-03"])
    return pd.DataFrame({(t, c): v for t, d in rows.items() for c, v in d.items()}, index=idx, columns=cols)


def test_fetch_prices_caches_atomically_and_never_caches_empties(tmp_path, monkeypatch, capsys):
    nan = [np.nan, np.nan]
    monkeypatch.setattr(h, "download", lambda tk, *a: frame({t: {"Close": [1.0, 2.0] if t == "A" else nan, "Volume": [5, 5]} for t in tk}))
    monkeypatch.setattr(h, "history_one", lambda t: pd.DataFrame(columns=["Close"]))
    monkeypatch.setattr(h.time, "sleep", lambda s: None)
    stale = tmp_path / "yf" / "B.parquet"
    stale.parent.mkdir()
    pd.DataFrame(columns=["Close"]).to_parquet(stale)  # an empty file from an older run
    assert h.fetch_prices(tmp_path, ["A", "B", "C"]) == ["B", "C"]
    assert [p.name for p in sorted((tmp_path / "yf").iterdir())] == ["A.parquet"]  # no empties, no .tmp
    assert "['B', 'C']" in capsys.readouterr().err
    # a later run asks again for the empties and takes what the single-ticker path returns
    monkeypatch.setattr(h, "history_one", lambda t: pd.DataFrame({"Close": [3.0]}, index=pd.to_datetime(["2013-01-02"])))
    assert h.fetch_prices(tmp_path, ["A", "B", "C"]) == [] and h.has_rows(tmp_path / "yf" / "C.parquet")


def test_atomic_writes_leave_no_tmp_and_replace_whole(tmp_path):
    h.atomic_text(tmp_path / "x" / "a.json", "1")
    h.atomic_text(tmp_path / "x" / "a.json", "2")
    h.manifest_update(tmp_path, "k", {"n": 1})
    h.atomic(pd.DataFrame({"a": [1]}), tmp_path / "x" / "b.parquet")
    assert (tmp_path / "x" / "a.json").read_text() == "2" and h.manifest_read(tmp_path)["k"]["n"] == 1
    assert not list(tmp_path.rglob("*.tmp"))


def test_eps_refuses_to_run_without_a_prices_manifest(tmp_path):
    with pytest.raises(RuntimeError, match="history.py prices"):
        h.eps(tmp_path, ["A"])
    h.manifest_update(tmp_path, "report_dates", {})
    with pytest.raises(RuntimeError, match="history.py prices"):
        h.eps(tmp_path, ["A"])
    h.manifest_update(tmp_path, "prices", {"dropped_tickers": {"B": "empty"}})
    assert h.kept_tickers(tmp_path, ["A", "B"]) == {"A"}


def test_thin_list_includes_tickers_with_no_release_in_the_span():
    ok = pd.DataFrame({"ticker": "A", "filing_date": pd.date_range("2007-02-01", periods=28, freq="QE")})
    ok = ok[ok.filing_date.dt.year.between(2007, 2013)]  # 4 a year
    other = pd.DataFrame({"ticker": ["B"] * 4, "filing_date": pd.to_datetime(["2015-02-01"] * 4)})  # releases, none in 2007-2013
    short = pd.DataFrame({"ticker": ["C"] * 20, "filing_date": pd.date_range("2007-02-01", periods=20, freq="QE")})
    assert h.thin_tickers(pd.concat([ok, other, short]), ["A", "B", "C", "D"]) == ["B", "C", "D"]


def test_load_splits_uses_every_cached_ticker(tmp_path, monkeypatch):
    idx = pd.to_datetime(["2013-06-03", "2013-06-04"])
    (tmp_path / "yf").mkdir()
    for t, v in (("AAA", 2.0), ("DROPPED", 3.0), (h.BENCH, 5.0)):
        pd.DataFrame({"Stock Splits": [v, 0.0]}, index=idx).to_parquet(tmp_path / "yf" / f"{t}.parquet")
    monkeypatch.setattr(h, "read_db", lambda *a: [("AAA", T("2016-01-04").date(), 2.0)])
    sp = h.load_splits(tmp_path)
    assert sorted(zip(sp.ticker, sp.ratio)) == [("AAA", 2.0), ("AAA", 2.0), ("DROPPED", 3.0)]


def test_ciks_of_looks_up_only_missing_tickers_and_reports_unmapped(tmp_path, monkeypatch, capsys):
    calls = []
    monkeypatch.setattr(h.edgar, "company_ciks", lambda c: calls.append(1) or {"AAA": 1, "BBB": 2})
    monkeypatch.setattr(h.edgar, "Client", lambda **k: None)
    assert h.ciks_of(tmp_path, ["AAA", "ZZZ"]) == {"AAA": [1]} and len(calls) == 1
    assert "unmapped ticker: ZZZ" in capsys.readouterr().err
    assert h.ciks_of(tmp_path, ["AAA", "ZZZ"]) == {"AAA": [1]} and len(calls) == 1  # all cached, ZZZ included
    assert "unmapped ticker: ZZZ" in capsys.readouterr().err  # reported every time
    assert h.ciks_of(tmp_path, ["AAA", "BBB"]) == {"AAA": [1], "BBB": [2]} and len(calls) == 2  # a new ticker triggers one lookup


def test_return_gap_compares_db_and_yfinance_returns_over_the_window():
    idx = pd.to_datetime([h.GAP_FROM, h.GAP_TO])
    db = pd.DataFrame({"A": [10.0, 11.0], "B": [10.0, 12.0]}, index=idx)
    yf = pd.DataFrame({"A": [20.0, 22.0], "B": [10.0, 11.0]}, index=idx)  # B's adjustment drifted
    g = h.return_gap(db, yf)
    assert np.isclose(g["A"], 0) and np.isclose(g["B"], 0.2 - 0.1)
