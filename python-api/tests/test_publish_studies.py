"""Row building for the published study tables: verdict mapping, sort order, curve size guard, curve maths."""

import sys

import numpy as np
import pandas as pd
import pytest

import calendar_drift as cd
import event_drift as ed
import publish_studies as ps


def test_verdict_mapping():
    assert ps.verdict("PASS") == "pass"
    assert ps.verdict("FAIL") == "fail"
    assert ps.verdict("descriptive only (needs n >= 300 and 30 quarters)") == "descriptive"
    assert ps.call(3.5) == "pass" and ps.call(-3.5) == "pass" and ps.call(2.9) == "fail"
    assert ps.call(3.5, rule=False) == "fail" and ps.call(np.nan) == "fail"


def test_result_row_shape_and_nan_to_null():
    r = ps.result("H2", "m", np.float64(0.01), np.nan, np.int64(5), 3, "fail")
    assert r["study"] == "shocks" and r["sort"] == 20 and r["t_stat"] is None and type(r["n"]) is int
    with pytest.raises(AssertionError):
        ps.result("H2", "m", 0, 0, 1, 1, "PASS")


def test_every_hypothesis_has_a_known_study_and_unique_sort():
    assert {s for s, _, _ in ps.HYPOTHESES.values()} <= set(ps.STUDY_NAMES)
    assert len({o for _, o, _ in ps.HYPOTHESES.values()}) == len(ps.HYPOTHESES)


def _calendar_inputs(n_tickers=10, slots=40):
    """Constant AR of 0.001 a day; every report lands two sessions after its expected date."""
    dates = pd.bdate_range("2015-01-01", periods=slots * 60 + 80)
    rows, w = [], []
    for i in range(n_tickers):
        rows.append(pd.DataFrame({"ticker": f"T{i}", "date": dates, "ar": 0.001}))
        for k in range(slots):
            ne = 60 * k + 20
            w.append(dict(ticker=f"T{i}", expected=dates[ne], day0=dates[ne + 2], report_date=dates[ne + 2], kept=True,
                          late=False, ret_a1=0.001 * 9, ret_a3=np.nan, quint=1 + (i + k) % 5, quarter=dates[ne + 2].to_period("Q")))
    return pd.concat(rows, ignore_index=True), pd.DataFrame(w)


def test_ar_curve_accumulates_to_the_primary_window_and_ends_at_report_plus_one():
    px, w = _calendar_inputs()
    c = cd.ar_curve(px, w)
    assert c.day.min() == -cd.BEFORE and c.day.max() == 3  # expected + 2 is the report, +1 more session
    assert c.car.iloc[0] == 0 and np.isclose(c.car.iloc[-1], 0.009)  # days -5..3 earn nine ARs; the day -6 entry close earns none
    assert c.groupby("grp").day.nunique().max() <= ps.MAX_DAYS


def test_calendar_rows_sorted_and_verdicts_valid():
    px, w = _calendar_inputs()
    rows, curves = ps.calendar_rows(px, w)
    assert [r["hypothesis"] for r in rows] == ["H-A1", "H-A2", "H-A3"]
    assert [r["sort"] for r in rows] == sorted(r["sort"] for r in rows)
    assert {r["verdict"] for r in rows} <= {"pass", "fail", "descriptive"}
    assert rows[2]["verdict"] == "descriptive"  # no late reporters
    assert all(set(c) == set(ps.CURVE_COLS) for c in curves)


def test_curve_rows_refuses_an_overlong_group():
    frame = pd.DataFrame({"grp": "a", "grp_label": "A", "day": np.arange(ps.MAX_DAYS + 1), "car": 0.0, "events": 50})
    with pytest.raises(ValueError):
        ps.curve_rows("x", frame)
    assert len(ps.curve_rows("x", frame.iloc[:ps.MAX_DAYS])) == ps.MAX_DAYS


def test_mean_path_groups_vs_average_and_min_events():
    n = ed.MIN_CURVE_EVENTS
    path = np.r_[0.0, np.linspace(0, 0.1, ed.PATH_LEN - 1)]
    ev = pd.DataFrame({"g": ["a"] * n + ["b"] * n, "quarter": pd.Period("2020Q1"), "path_nan": [path] * n + [path * 3] * n})
    c = ed.mean_path(ev, "g", ["a", "b"])
    assert set(c.grp) == {"a", "b"} and c.groupby("grp").day.nunique().max() == ed.PATH_LEN
    assert np.isclose(c[(c.grp == "b") & (c.day == 60)].car.iloc[0], 0.3)
    v = ed.mean_path(ev, "g", ["a", "b"], vs_average=True)  # b and a are symmetric around their mean
    assert np.isclose(v[(v.grp == "b") & (v.day == 60)].car.iloc[0], 0.1) and np.isclose(v[(v.grp == "a") & (v.day == 60)].car.iloc[0], -0.1)
    thin = ev.iloc[: n - 1]
    assert ed.mean_path(thin, "g", ["a"]).empty  # under MIN_CURVE_EVENTS: no curve


def test_main_exits_nonzero_and_writes_nothing_when_no_results(monkeypatch, capsys):
    class Conn:
        def __enter__(self): return self
        def __exit__(self, *a): return False
    monkeypatch.setattr(ps.dw, "connect", lambda: Conn())
    monkeypatch.setattr(ps, "compute", lambda conn, only: ([], []))
    monkeypatch.setattr(ps, "write", lambda *a: pytest.fail("wrote with no results"))
    monkeypatch.setattr(sys, "argv", ["publish_studies"])
    assert ps.main() == 1
    assert "nothing written" in capsys.readouterr().err
