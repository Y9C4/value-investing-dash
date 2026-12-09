"""The figures that say how far to trust the max-Sharpe portfolio: the 1/N
benchmark, the Sharpe standard error, the shrinkage weight and the holdout."""

from contextlib import contextmanager

import numpy as np
import pandas as pd
import pytest
from fastapi import HTTPException

import config
import frontier

RF = 0.04
INDEX = config.SP500_INDEX_TICKER


def synthetic_prices(n_stocks=30, days=760, drift=0.0005, seed=0, late=None):
    """One market factor plus noise, with an index column. `late` blanks the
    first share of one stock's history, as a recent listing would be."""
    rng = np.random.default_rng(seed)
    market = rng.normal(0.0004, 0.01, days)
    betas = rng.uniform(0.5, 1.5, n_stocks)
    returns = (
        market[:, None] * betas
        + rng.normal(drift, 0.012, (days, n_stocks))
    )
    tickers = [f"T{i:02d}" for i in range(n_stocks)]
    frame = pd.DataFrame(
        100 * np.cumprod(1 + returns, axis=0),
        index=pd.bdate_range(end="2026-11-20", periods=days),
        columns=tickers,
    )
    frame[INDEX] = 100 * np.cumprod(1 + market)
    if late is not None:
        frame.iloc[: int(days * late), 0] = np.nan
    return frame


@pytest.fixture
def serve(monkeypatch):
    frontier.clear_solve_cache()

    def install(prices, rf=RF):
        members = [c for c in prices.columns if c != INDEX]
        monkeypatch.setattr(frontier.membership, "tickers", lambda: members)
        monkeypatch.setattr(frontier.market, "prices_df", lambda t: prices[list(t)])
        monkeypatch.setattr(frontier.market, "average_risk_free_rate", lambda: rf)
        monkeypatch.setattr(frontier, "sector_map", lambda: {})
        return members

    return install


def test_sharpe_se_matches_simulation_of_daily_returns():
    days, sigma = 741, 0.01
    rng = np.random.default_rng(1)
    for sharpe in (0.0, 2.26):
        daily = rng.normal(sharpe / np.sqrt(252) * sigma, sigma, (2000, days))
        estimated = daily.mean(1) / daily.std(1, ddof=1) * np.sqrt(252)
        formula = frontier.sharpe_standard_error(sharpe, days / 252)
        assert estimated.std() == pytest.approx(formula, rel=0.15)

    # Lo's per-period form fed the annual Sharpe is not the same thing.
    assert np.sqrt((1 + 2.26**2 / 2) / (days / 252)) > 1.5 * estimated.std()


def test_sharpe_se_is_null_for_degenerate_input():
    assert frontier.sharpe_standard_error(float("nan"), 3.0) is None
    assert frontier.sharpe_standard_error(1.0, 0.0) is None


def test_build_reports_the_trust_figures(serve):
    serve(synthetic_prices())
    out = frontier.build(False, scheduled=True)

    assert 0 < out["shrinkage_weight"] < 1
    assert out["window_years"] == pytest.approx(759 / 252)
    assert out["sharpe_se"] == pytest.approx(
        frontier.sharpe_standard_error(out["max_sharpe"]["sharpe"], out["window_years"])
    )

    equal = out["equal_weight"]
    assert equal["sharpe"] == pytest.approx(
        (equal["return"] - RF) / equal["volatility"]
    )
    assert out["max_sharpe"]["sharpe"] >= equal["sharpe"] - 1e-6

    holdout = out["holdout"]
    assert holdout["fit_years"] + holdout["test_years"] == pytest.approx(
        out["window_years"], abs=2 / 252
    )
    assert holdout["test_start"] < holdout["test_end"]
    for key in ("max_sharpe", "equal_weight", "market"):
        assert np.isfinite(holdout[key]["sharpe"])
    assert holdout["sharpe_se"] > 0


def test_holdout_scores_the_last_third_including_the_boundary_day(serve):
    prices = synthetic_prices(seed=3)
    serve(prices)
    out = frontier.build(False, scheduled=True)["holdout"]
    split = round(len(prices) * frontier.HOLDOUT_FIT_FRACTION)
    members = [c for c in prices.columns if c != INDEX]
    test = prices[members].pct_change().iloc[split:]
    expected = frontier._realised(test.mean(axis=1), RF)
    assert out["equal_weight"]["sharpe"] == pytest.approx(expected["sharpe"])


def test_five_stocks_still_get_every_field(serve):
    serve(synthetic_prices(n_stocks=5))
    out = frontier.build(False, scheduled=True)
    assert out["n_assets"] == 5
    assert out["max_stock_weight"] == 1.0
    assert out["equal_weight"]["sharpe"] is not None
    assert out["holdout"] is None or np.isfinite(out["holdout"]["max_sharpe"]["sharpe"])


def test_two_stocks_are_refused_as_before(serve):
    serve(synthetic_prices())
    with pytest.raises(HTTPException) as err:
        frontier.build(False, tickers=["T00", "T01"], scheduled=True)
    assert err.value.status_code == 422


def test_short_history_stock_is_excluded_and_fields_survive(serve):
    serve(synthetic_prices(late=0.5))
    out = frontier.build(False, scheduled=True)
    assert out["excluded_short_history"] == ["T00"]
    assert out["n_assets"] == 29
    assert out["holdout"] is not None


def test_short_selling_gets_a_holdout(serve):
    serve(synthetic_prices())
    out = frontier.build(True, scheduled=True)
    assert out["min_stock_weight"] < 0
    assert out["holdout"] is not None
    assert np.isfinite(out["holdout"]["max_sharpe"]["sharpe"])


def test_min_weight_bounds_reach_the_holdout_solve(serve):
    serve(synthetic_prices())
    out = frontier.build(False, min_weight=0.02, max_weight=0.06, scheduled=True)
    assert out["holdout"] is not None
    assert out["max_sharpe"]["weights"]
    assert min(out["max_sharpe"]["weights"].values()) >= 0.02 - 1e-3


def test_infeasible_min_weight_keeps_its_message(serve):
    serve(synthetic_prices())
    with pytest.raises(HTTPException) as err:
        frontier.build(False, min_weight=0.5, max_weight=1.0, scheduled=True)
    assert err.value.status_code == 422
    assert "already commits" in err.value.detail


def test_too_few_days_withholds_only_the_holdout(serve):
    serve(synthetic_prices(days=300))
    out = frontier.build(False, scheduled=True)
    assert out["holdout"] is None
    assert out["sharpe_se"] is not None
    assert out["equal_weight"] is not None


def test_l2_regularisation_withholds_the_holdout(serve):
    serve(synthetic_prices())
    out = frontier.build(False, gamma=1.0, scheduled=True)
    assert out["holdout"] is None
    assert out["max_sharpe"]["sharpe"] is not None


def test_nothing_beating_the_risk_free_rate_gives_null_holdout(serve):
    serve(synthetic_prices(drift=-0.002), rf=0.04)
    out = frontier.build(False, scheduled=True)
    assert out["tangency_beats_risk_free"] is False
    assert out["holdout"] is None
    assert out["sharpe_se"] is not None


def test_precompute_stores_the_new_fields(serve, monkeypatch):
    serve(synthetic_prices())
    stored = []

    class Conn:
        def execute(self, sql, params):
            stored.append(params)

    @contextmanager
    def connect():
        yield Conn()

    monkeypatch.setattr(frontier.dw, "connect", connect)
    result = frontier.precompute_default()

    assert "failed" not in result
    payload = stored[0][1].obj
    for key in ("equal_weight", "sharpe_se", "holdout", "shrinkage_weight", "window_years"):
        assert payload[key] is not None
    assert stored[0][4].obj == payload
