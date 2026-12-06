"""8-K experiments: filing day 0, material-8-K tagging, merging, item exclusions, tone terciles, Fama-MacBeth, on synthetic frames."""

import numpy as np
import pandas as pd
import pytest

import event_drift as ed
import filing_drift as fd
import tone
from test_event_drift import prices

START = "2018-01-01"  # a Monday; sessions are business days


def px_for(*tickers, n=120):
    return ed.abnormal_returns(prices({t: np.zeros(n) for t in tickers}, START))


def filings(rows):
    """rows: (ticker, accession, accepted 'YYYY-MM-DD HH:MM', items); text.day0 is what E3 stores."""
    f = pd.DataFrame(rows, columns=["ticker", "accession", "accepted_et", "items"]).assign(status="ok")
    f["accepted_et"] = pd.to_datetime(f.accepted_et)
    t = pd.DataFrame({"accession": f.accession, "day0": f.accepted_et.map(tone.day0_date), "tone": 0.1, "tone_body": 0.2,
                      "exhibit_type": "EX-99.1"})
    return f, t


def test_filing_accepted_at_16_00_maps_to_the_next_session_and_never_before_acceptance():
    sess = fd.sessions_of(px_for("A"))
    f, t = filings([("A", "a1", "2018-01-12 15:59", ["5.02"]),  # Friday before the close
                    ("A", "a2", "2018-01-19 16:00", ["5.02"]),  # Friday at the close -> Monday
                    ("A", "a3", "2018-01-24 22:00", ["8.01"])])
    m = fd.merged_filings(f, t, sess).set_index("accession")
    assert m.loc["a1", "day0"] == pd.Timestamp("2018-01-12")
    assert m.loc["a2", "day0"] == pd.Timestamp("2018-01-22")
    assert m.loc["a3", "day0"] == pd.Timestamp("2018-01-25")
    assert fd.check_day0(m, "day0") == 0
    assert fd.check_day0(m.assign(day0=m.accepted_et.dt.normalize() - pd.Timedelta(days=1)), "day0") == 3


def test_same_firm_same_day_filings_merge_and_9_01_is_ignored():
    sess = fd.sessions_of(px_for("A", "B"))
    f, t = filings([("A", "a1", "2018-01-19 17:00", ["5.02", "9.01"]),  # after the close Friday: Monday
                    ("A", "a2", "2018-01-22 09:00", ["8.01"]),  # Monday morning: the same day 0
                    ("B", "b1", "2018-01-22 09:00", ["8.01"]),
                    ("A", "a3", "2018-02-01 09:00", ["9.01"])])
    m = fd.merged_filings(f, t, sess)
    assert len(m) == 3
    a = m[(m.ticker == "A") & (m.day0 == "2018-01-22")].iloc[0]
    assert a["items"] == ["5.02", "8.01"] and a.accession == "a1"
    assert m[m.accession == "a3"].iloc[0]["items"] == []  # 9.01-only is no event
    ev = fd.item_events(m, sess, {})
    assert sorted(zip(ev.ticker, ev.item)) == [("A", "5.02"), ("A", "8.01"), ("B", "8.01")]


def test_7_01_and_8_01_within_two_sessions_of_earnings_are_dropped_and_merged_2_02_filings_are_out():
    px = px_for("A")
    sess = fd.sessions_of(px)
    d = pd.bdate_range(START, periods=120)
    report = d[40]
    at = lambda k: f"{d[k]:%Y-%m-%d} 10:00"
    f, t = filings([("A", "x38", at(38), ["7.01"]), ("A", "x37", at(37), ["8.01"]),  # 2 and 3 sessions before
                    ("A", "x42", at(42), ["8.01"]), ("A", "x43", at(43), ["7.01"]),  # 2 and 3 sessions after
                    ("A", "y41", at(41), ["5.02"]),  # not voluntary: kept next to earnings
                    ("A", "z60", at(60), ["8.01"]), ("A", "z60b", at(60), ["2.02", "9.01"])])  # merged with an earnings filing
    reports = {"A": np.array([np.datetime64(report, "ns")])}
    ev = fd.item_events(fd.merged_filings(f, t, sess), sess, reports)
    assert sorted(ev.accession) == ["x37", "x43", "y41"]


def test_with_8k_window_uses_material_items_only_and_the_sensitivity_window():
    px = px_for("A", "B")
    sess = fd.sessions_of(px)
    d = pd.bdate_range(START, periods=120)
    at = lambda k: f"{d[k]:%Y-%m-%d} 10:00"
    f, t = filings([("A", "a-1", at(49), ["1.01"]),  # session before the shock: tagged
                    ("A", "a+2", at(52), ["5.02"]),  # only inside [0, +4]
                    ("B", "b0", at(50), ["5.07"]),  # routine item: not material
                    ("B", "b0e", at(50), ["2.02"]),  # earnings: not material
                    ("B", "b-2", at(48), ["1.01"])])  # too early for [-1, 0]
    ev = fd.item_events(fd.merged_filings(f, t, sess), sess, {})
    mat = fd.material_filings(ev)
    shocks = pd.DataFrame({"ticker": ["A", "B"], "date": [d[50], d[50]]})
    assert fd.tag_with_8k(shocks, mat, sess, -1, 0).tolist() == [True, False]
    assert fd.tag_with_8k(shocks, mat, sess, 0, 4).tolist() == [True, False]
    late = pd.DataFrame({"ticker": ["A"], "date": [d[50]]})
    assert not fd.tag_with_8k(late, mat[mat.accepted_et > "2018-03-01"], sess, 0, 0).any()


def test_signed_drift_flips_with_the_shock_direction():
    s = pd.DataFrame({"z": [3.0, -3.0, 3.0], "decile": [10, 1, 5], "drift_5": 0.01, "drift_20": 0.02, "drift_60": 0.03,
                      "reaction": 0.1, "ar0": 0.05, "path": [np.ones(3)] * 3})
    out = fd.signed(s)
    assert list(out.drift_20) == [0.02, -0.02] and list(out.path.map(lambda p: p[0])) == [1.0, -1.0]


def test_tone_terciles_use_only_the_previous_calendar_year():
    rng = np.random.default_rng(0)
    ev = pd.DataFrame({"date": pd.to_datetime(["2017-06-01"] * 120 + ["2018-06-01"] * 120 + ["2019-06-01"] * 5),
                       "tone": np.r_[rng.normal(0, 1, 120), rng.normal(5, 1, 120), rng.normal(0, 1, 5)]})
    terc, cuts = fd.tone_terciles(ev)
    y17, y18 = pd.Period("2017", "Y"), pd.Period("2018", "Y")
    assert y17 not in cuts and terc[:120].isna().all()  # nothing before 2017
    assert np.allclose(cuts[y18], np.quantile(ev.tone[:120], [1 / 3, 2 / 3]))  # 2018 is cut on 2017 alone
    assert np.allclose(cuts[pd.Period("2019", "Y")], np.quantile(ev.tone[120:240], [1 / 3, 2 / 3]))  # 2019 is cut on 2018 alone
    changed = ev.assign(tone=np.where(ev.date.dt.year == 2018, ev.tone + 100, ev.tone))
    assert np.allclose(fd.tone_terciles(changed)[1][y18], cuts[y18])  # shifting 2018's own tones moves nothing in 2018's cuts
    assert set(terc[120:240].unique()) == {3.0}  # the 2018 tones are all above 2017's top tercile


def test_newey_west_t_on_a_hand_computed_example():
    # e = [-2, -1, 0, 1, 2]: g0 = 2, g1 = 0.8, g2 = -0.2; v = 2 + 2(2/3)(0.8) + 2(1/3)(-0.2); t = 3 / sqrt(v / 5)
    assert fd.newey_west_t([1, 2, 3, 4, 5], 2) == pytest.approx(3 / np.sqrt((2 + 3.2 / 3 - 0.4 / 3) / 5))
    assert fd.newey_west_t([1, 2], 2) != fd.newey_west_t([1, 2], 2)  # too short: NaN


def test_fama_macbeth_recovers_quarterly_slopes_and_nw_t():
    rng = np.random.default_rng(1)
    rows = []
    for k, b in enumerate([1.0, 2.0, 3.0, 4.0, 5.0]):
        x1, x2 = rng.permutation(25) + 1.0, rng.normal(size=25)
        rows.append(pd.DataFrame({"quarter": pd.Timestamp("2018-01-01") + pd.DateOffset(months=3 * k),
                                  "x1": x1, "x2": x2, "y": 7 + b * x1 / 25}))  # y is linear in the 0-1 rank of x1
    (c1, m1, t1, n1, p1), (c2, m2, t2, n2, p2) = fd.fama_macbeth(pd.concat(rows), "y", ["x1", "x2"])
    assert (n1, p1) == (5, 1.0) and m1 == pytest.approx(3.0)
    assert t1 == pytest.approx(fd.newey_west_t([1, 2, 3, 4, 5]))
    assert m2 == pytest.approx(0, abs=1e-9)
    assert fd.fama_macbeth(pd.concat(rows), "y", ["x1"], min_obs=26)[0][3] == 0  # thin quarters are skipped


def releases(tones, start="2018-01-10", step=63, ticker="A"):
    days = pd.bdate_range(start, periods=len(tones) * step)[::step]
    rows = [(ticker, f"r{i}", f"{d:%Y-%m-%d} 17:00", ["2.02", "9.01"]) for i, d in enumerate(days)]
    f, t = filings(rows)
    return f, t.assign(tone=tones, tone_body=tones)


def test_delta_tone_uses_only_earlier_releases_and_matching_takes_the_after_close_release_one_session_later():
    px = px_for("A", n=420)
    sess = fd.sessions_of(px)
    tones = [0.0, 0.2, 0.4, 0.6, 1.0, 5.0]
    f, t = releases(tones)
    rel = fd.earnings_releases(f, t, sess)
    assert rel.dtone.iloc[4] == pytest.approx(1.0 - np.mean(tones[:4])) and rel.dtone.iloc[:4].isna().all()
    f2, t2 = releases(tones[:5] + [-9.0])  # rewriting the last release leaves every earlier delta alone
    assert fd.earnings_releases(f2, t2, sess).dtone.iloc[:5].dropna().tolist() == rel.dtone.iloc[:5].dropna().tolist()
    d = pd.bdate_range("2018-01-10", periods=400)[::63][:3]
    ev = pd.DataFrame({"ticker": "A", "day0": [d[0], d[1], d[2] + pd.offsets.BDay(3)]})
    m = fd.match_releases(ev, rel, sess)
    assert m["shift"].tolist()[:2] == [1.0, 1.0]  # filed at 17:00 on the report date: day 0 is the next session
    assert m["fpos"].isna().iloc[2]  # release day 0 is two sessions away: no match
