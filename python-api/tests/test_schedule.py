"""The earnings calendar: which of Yahoo's rows are kept, and that raw.earnings still gets only the past."""

from datetime import date, timedelta
from types import SimpleNamespace

import numpy as np
import pandas as pd

import ingest

TODAY = date.today()


def stamp(days: int, hour: int) -> pd.Timestamp:
    return pd.Timestamp(TODAY, tz="America/New_York") + pd.Timedelta(days=days, hours=hour)


def frame(rows) -> pd.DataFrame:
    return pd.DataFrame({"EPS Estimate": [r[1] for r in rows], "Reported EPS": [r[2] for r in rows]},
                        index=pd.DatetimeIndex([r[0] for r in rows]))


def test_keeps_the_future_and_the_last_week_one_row_a_day_with_the_latest_time():
    rows = ingest._schedule_rows("A", frame([
        (stamp(30, 0), np.nan, np.nan), (stamp(2, 8), 1.0, np.nan), (stamp(2, 16), 1.0, np.nan),
        (stamp(-7, 7), 2.0, 2.1), (stamp(-8, 7), 3.0, 3.1)]), TODAY)
    assert [(r[1] - TODAY).days for r in rows] == [30, 2, -7]
    assert rows[0][2:] == (None, None) and rows[1][2].hour == 16 and rows[2][3] == 2.0


def test_fetching_a_company_leaves_raw_earnings_to_the_past(monkeypatch):
    dates = frame([(stamp(30, 16), 1.0, np.nan), (stamp(-30, 16), 2.0, 2.1)])
    statement = pd.DataFrame({TODAY - timedelta(days=100): [1.0]}, index=["Total Revenue"])
    names = ("income_stmt", "balance_sheet", "cashflow")
    ticker = SimpleNamespace(info={}, get_shares_full=lambda start: None, get_earnings_dates=lambda limit: dates,
                             **{f"{p}{n}": statement for p in ("", "quarterly_") for n in names})
    monkeypatch.setattr(ingest.yf, "Ticker", lambda symbol: ticker)
    res = ingest._fetch_company("A")
    assert res["earnings"] == [("A", TODAY - timedelta(days=30), 2.0, 2.1)]
    assert [r[1] for r in res["schedule"]] == [TODAY + timedelta(days=30)]


def test_only_fetched_tickers_are_replaced(monkeypatch):
    written = {}
    monkeypatch.setattr(ingest, "_write_schedule", lambda by: written.update(by) or sum(map(len, by.values())))
    out = ingest.schedule(["A", "B", "C"], fetch=lambda t: {
        "ticker": t, "schedule": None if t == "B" else [] if t == "C" else [("A", TODAY, None, 1.0)],
        "error": "no earnings dates" if t == "B" else None, "warnings": []})
    assert set(written) == {"A", "C"} and out["tickers_failed"] == ["B"] and out["rows_upserted"] == 1
