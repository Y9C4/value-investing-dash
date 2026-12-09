"""The value signal's aggregation rule, in memory and against warehouse.aggregate_alphas.

    cd python-api && python -m pytest backtest/test_aggregate.py -q

The database tests skip when the local database is down or the median migration
(20261209000000) has not been applied.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from backtest import db
from backtest.aggregate import aggregate

NAN = np.nan
KE, WACC = 0.087, 0.14
HURDLES = [WACC, KE, WACC, KE]  # fcff, rim, revenue, shareholder yield
FINANCIAL = [NAN, KE, NAN, KE]  # no WACC: only the equity-level models apply

# name: (implied returns, hurdles)
CASES = {
    "cnc_like": ([NAN, 0.063, 0.585, 0.043], HURDLES),
    "all_agree": ([0.070, 0.072, 0.068, 0.071], HURDLES),
    "two_of_four": ([0.07, 0.07, NAN, NAN], HURDLES),
    "one_model": ([NAN, 0.07, NAN, NAN], HURDLES),
    "no_models": ([NAN, NAN, NAN, NAN], HURDLES),
    "financial_agree": ([NAN, 0.070, NAN, 0.071], FINANCIAL),
    "financial_one": ([NAN, 0.07, NAN, NAN], FINANCIAL),
    "clipped_high": ([0.55, 0.52, 0.50, 0.51], HURDLES),
    "clipped_low": ([-0.25, -0.22, -0.20, -0.21], HURDLES),
    "relative_spread": ([0.01, 0.02, 0.07, NAN], HURDLES),
    "near_zero_median": ([-0.015, 0.0, 0.015, NAN], HURDLES),
    "tight_relative": ([0.05, 0.06, 0.07, NAN], HURDLES),
    "wide_unclipped": ([0.05, 0.06, 0.25, 0.07], HURDLES),
}


def run(r, h=HURDLES):
    out = aggregate(pd.DataFrame([r]), pd.DataFrame([h])).iloc[0]
    return out["value"], out["models"], out["low_confidence"]


def case(name):
    return run(*CASES[name])


def test_cnc_like_is_negative_and_low_confidence():
    value, models, low = case("cnc_like")
    assert models == 3 and low == True  # noqa: E712
    assert value == pytest.approx(0.063 - KE) and value < 0  # median, not the +13 pp mean


def test_models_agreeing_is_confident():
    value, models, low = case("all_agree")
    assert models == 4 and low == False  # noqa: E712
    assert value == pytest.approx(np.median([0.070 - WACC, 0.072 - KE, 0.068 - WACC, 0.071 - KE]))


def test_two_of_four_applicable_models_is_low_confidence():
    _, n, low = case("two_of_four")
    assert n == 2 and low == True  # noqa: E712
    assert case("one_model")[2] == True  # noqa: E712


def test_a_financial_is_judged_on_its_two_models():
    assert case("financial_agree")[1:] == (2, False)
    assert case("financial_one")[1:] == (1, True)


def test_no_models_has_no_value_and_no_flag():
    value, n, low = case("no_models")
    assert n == 0 and np.isnan(value) and pd.isna(low)


def test_clipping_flags_and_bounds_the_return():
    value, _, low = case("clipped_high")
    assert low == True and value == pytest.approx(np.median([0.5 - WACC, 0.5 - KE, 0.5 - WACC, 0.5 - KE]))  # noqa: E712
    value, _, low = case("clipped_low")
    assert low == True and value == pytest.approx(np.median([-0.2 - WACC, -0.2 - KE, -0.2 - WACC, -0.2 - KE]))  # noqa: E712


def test_a_return_at_the_bound_is_not_clipped():
    assert run([0.5, 0.48, 0.49, 0.5])[2] == False  # noqa: E712
    assert run([0.5, 0.48, 0.49, 0.501])[2] == True  # noqa: E712


def test_spread_rules():
    assert case("wide_unclipped")[2] == True  # 20 pp range  # noqa: E712
    assert case("relative_spread")[2] == True  # 6 pp range on a 2% median  # noqa: E712
    assert case("tight_relative")[2] == False  # noqa: E712
    assert case("near_zero_median")[2] == False  # 3 pp range on a median of 0: under the 5 pp floor  # noqa: E712


def test_a_missing_hurdle_drops_the_model():
    value, n, _ = run([0.07, 0.07, 0.07, 0.07], FINANCIAL)
    assert n == 2 and value == pytest.approx(0.07 - KE)


@pytest.fixture(scope="module")
def conn():
    try:
        connection = db.connect()
        with connection.cursor() as cur:
            cur.execute("select 'warehouse.aggregate_alphas(double precision[],double precision[])'::regprocedure")
            cur.execute("select count(*) from warehouse.signals where value_models is not null")
    except Exception as exc:  # noqa: BLE001
        pytest.skip(f"database or median migration unavailable: {exc}")
    yield connection
    connection.close()


def sql_rule(conn, r, h):
    with conn.cursor() as cur:
        cur.execute(
            "select value, models, low_confidence from warehouse.aggregate_alphas(%s::float8[], %s::float8[])",
            ([None if np.isnan(x) else x for x in r], [None if np.isnan(x) else x for x in h]),
        )
        return cur.fetchone()


@pytest.mark.parametrize("name", CASES)
def test_sql_function_matches_python(conn, name):
    py_value, py_n, py_low = case(name)
    value, n, low = sql_rule(conn, *CASES[name])
    assert n == py_n
    assert (value is None and np.isnan(py_value)) or value == pytest.approx(py_value)
    assert (low is None and pd.isna(py_low)) or low == bool(py_low)


def test_warehouse_signals_match_python(conn):
    frame = db.query_df(conn, """
        select ticker, r_fcff, r_rim, r_rev, r_shy, ke, wacc, value, value_models, low_confidence
        from warehouse.signals""").astype({c: float for c in ["r_fcff", "r_rim", "r_rev", "r_shy", "ke", "wacc", "value"]})
    returns = frame[["r_fcff", "r_rim", "r_rev", "r_shy"]]
    hurdles = pd.DataFrame({"a": frame["wacc"], "b": frame["ke"], "c": frame["wacc"], "d": frame["ke"]})
    py = aggregate(returns, hurdles)
    assert len(frame) > 0
    assert (py["models"].to_numpy() == frame["value_models"].to_numpy()).all()
    np.testing.assert_allclose(py["value"].to_numpy(), frame["value"].to_numpy(), equal_nan=True, atol=1e-12)
    sql_low = frame["low_confidence"].astype("boolean")
    assert (py["low_confidence"].isna().to_numpy() == sql_low.isna().to_numpy()).all()
    assert (py["low_confidence"].fillna(False).to_numpy() == sql_low.fillna(False).to_numpy()).all()
