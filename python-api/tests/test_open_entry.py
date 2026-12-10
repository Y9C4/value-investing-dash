"""Open entry: which open the announcement allows, and the cumulative path from it."""

from datetime import date

import numpy as np
import pandas as pd
import pytest

import open_entry as oe

THU, FRI, SAT, MON = date(2026, 3, 5), date(2026, 3, 6), date(2026, 3, 7), date(2026, 3, 9)


def at(day: date, hour: int) -> pd.Timestamp:
    return pd.Timestamp(day, tz="America/New_York") + pd.Timedelta(hours=hour)


@pytest.mark.parametrize("report, day0, hour, offset", [
    (THU, THU, 7, 0),      # before the open: that day's open
    (THU, THU, 16, 1),     # after the close: the next open
    (THU, THU, 11, 1),     # during the session: the next open
    (THU, THU, 9, 1),      # hour only, so 9 may be after 09:30
    (THU, THU, None, 1),   # no time: the session after day0
    (SAT, MON, 8, 0),      # weekend: Monday is the first open after either way
    (SAT, MON, 17, 0),
    (SAT, MON, None, 1),
])
def test_entry_is_the_first_open_after_the_announcement(report, day0, hour, offset):
    announced = None if hour is None else at(report, hour)
    assert oe.entry_offset(report, day0, announced) == offset
    if announced is not None:
        entry = day0 if offset == 0 else FRI
        assert at(entry, 9) + pd.Timedelta(minutes=30) > announced


def test_times_are_new_york_days_the_latest_of_a_repeated_day_and_never_midnight():
    index = pd.DatetimeIndex([at(THU, 16), at(THU, 8), at(FRI, 0), at(MON, 7)]).tz_convert("UTC")
    times = oe.announcement_times(pd.DataFrame(index=index))
    assert times == {THU: at(THU, 16), MON: at(MON, 7)}


# drift.events' path: element i is day i - 1, cumulative from the close of day -2
PATH = [0.01, 0.05, 0.07, 0.10, 0.06]  # window_days = 3


def test_car_starts_at_the_open_then_adds_the_studys_daily_returns_to_the_windows_end():
    before = oe.car_path(0.02, PATH, 0, 3)  # entry on day 0: days 0..3
    np.testing.assert_allclose(before[:5], [0, 0.02, 0.04, 0.07, 0.03])
    assert np.isnan(before[5:]).all() and len(before) == 61
    after = oe.car_path(0.02, PATH, 1, 3)  # entry on day +1: days 1..3
    np.testing.assert_allclose(after[:4], [0, 0.02, 0.05, 0.01])
    assert np.isnan(after[4:]).all()


def test_car_is_capped_at_60_sessions():
    path = list(np.arange(62) / 1000)  # window_days = 60
    car = oe.car_path(0.0, path, 0, 60)
    assert np.isfinite(car).all() and car[60] == pytest.approx(0.059)


def test_excess_is_against_the_same_quarter_over_events_still_in_their_window():
    x = np.array([[1.0, 4.0], [3.0, np.nan], [10.0, 20.0]])
    np.testing.assert_allclose(oe.demean(x, np.array([0, 0, 1])), [[-1, 0], [1, np.nan], [0, 0]])


def test_the_entry_session_is_open_to_close_less_spy_and_a_missing_open_is_nan():
    events = pd.DataFrame({"ticker": ["A", "B"], "report_date": [THU, THU], "day0": [THU, THU], "day1": [FRI, FRI]})
    bars = pd.DataFrame({"ticker": ["A", "A", "SPY", "SPY"], "date": pd.to_datetime([THU, FRI] * 2),
                         "open": [10.0, 20.0, 100.0, 200.0], "close": [11.0, 21.0, 102.0, 202.0]})
    out = oe.attach_entry(events, {"A": {THU: at(THU, 16)}}, bars)
    assert list(out.offset) == [1, 1] and list(out.hour) == [16, -1]
    assert out.entry_ar[0] == pytest.approx(21 / 20 - 202 / 200) and np.isnan(out.entry_ar[1])
