"""The value signal's aggregation rule: one definition for the backtest, the warehouse and the site.

Mirrored by warehouse.aggregate_alphas (supabase/migrations/20261209000000_median_value_signal.sql)
and aggregateAlphas in lib/aggregate.ts. The thresholds are practitioner choices, not literature
values (research_notes/Valuation demonstrator methodology fixes/q1_aggregation.md).
"""

from __future__ import annotations

import warnings

import numpy as np
import pandas as pd

CLIP_LOW, CLIP_HIGH = -0.20, 0.50  # implied return bounds, applied before the hurdle is subtracted
MIN_MODELS = 3  # capped at the models that apply to the stock
MAX_RANGE = 0.15  # widest allowed gap between the highest and lowest implied return
MIN_RELATIVE_RANGE = 0.05  # below this gap the median-relative test is not applied
MAX_RELATIVE_RANGE = 1.0  # ... as a multiple of the median implied return


def aggregate(returns: pd.DataFrame, hurdles: pd.DataFrame) -> pd.DataFrame:
    """Median clipped alpha, model count and low-confidence flag per row.

    `returns` and `hurdles` have one column per model, in the same order; NaN is no reading.
    A model is valid when both its return and its hurdle exist; it applies when its hurdle exists.
    The flag is NA with no valid model.
    """
    r = returns.to_numpy(float)
    k = hurdles.to_numpy(float)
    valid = ~np.isnan(r) & ~np.isnan(k)
    r = np.where(valid, r, np.nan)
    clipped = np.clip(r, CLIP_LOW, CLIP_HIGH)
    n = valid.sum(axis=1)
    applicable = (~np.isnan(k)).sum(axis=1)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN rows
        value = np.nanmedian(clipped - k, axis=1)
        median = np.nanmedian(clipped, axis=1)
        spread = np.nanmax(clipped, axis=1) - np.nanmin(clipped, axis=1)
    low = (
        (n < np.minimum(MIN_MODELS, applicable))
        | (spread > MAX_RANGE)
        | ((spread > MIN_RELATIVE_RANGE) & (spread > MAX_RELATIVE_RANGE * np.abs(median)))
        | (valid & (clipped != r)).any(axis=1)
    )
    flag = pd.array(low, dtype="boolean")
    flag[n == 0] = pd.NA
    return pd.DataFrame({"value": value, "models": n, "low_confidence": flag}, index=returns.index)
