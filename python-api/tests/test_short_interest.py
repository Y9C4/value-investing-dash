"""Short-interest study: signal-date lag, DTC with split units, per-date quintiles, NW(1) t, resume skip, on synthetic frames."""

import email.utils

import numpy as np
import pandas as pd

import calendar_drift as cd
import event_drift as ed
import short_interest as si
from test_event_drift import prices

START = "2018-01-01"  # a Monday


def test_signal_date_is_the_eighth_session_after_settlement():
    s = pd.Series(pd.to_datetime(["2018-01-12", "2018-01-31"]))  # a Friday and a Wednesday
    bdays = pd.bdate_range("2018-01-01", "2018-03-01")
    assert list(si.signal_dates(s, bdays)) == [pd.Timestamp("2018-01-24"), pd.Timestamp("2018-02-12")]
    assert si.signal_dates(s, bdays.delete(bdays.get_loc("2018-01-15"))).iloc[0] == pd.Timestamp("2018-01-25")  # a holiday is not a session
    assert si.signal_dates(s, bdays[bdays <= "2018-02-09"]).isna().tolist() == [False, True]  # 8th session not loaded yet: not extrapolated


def test_retry_after_reads_seconds_or_an_http_date():
    assert si.retry_after("7") == 7 and si.retry_after(None) == 0 and si.retry_after("soon") == 0
    future = email.utils.format_datetime(pd.Timestamp.now(tz="UTC").to_pydatetime() + pd.Timedelta(seconds=60), usegmt=True)
    assert 50 < si.retry_after(future) <= 60
    assert si.retry_after("Wed, 21 Oct 2015 07:28:00 GMT") == 0  # in the past


def vol_frame(vol, start=START, ticker="A"):
    dates = pd.bdate_range(start, periods=len(vol))
    return pd.DataFrame({"ticker": ticker, "date": dates, "volume": np.asarray(vol, float)})


def one(settle, short, ticker="A"):
    return pd.DataFrame({"ticker": [ticker], "settlement_date": [pd.Timestamp(settle)], "short_shares": [short], "finra_adv": [1.0], "finra_dtc": [1.0]})


NO_SPLITS = pd.DataFrame({"ticker": [], "date": pd.to_datetime([]), "ratio": []})


def test_dtc_is_short_over_the_mean_of_the_20_sessions_ending_at_settlement():
    vol = np.r_[np.full(10, 1000.0), np.full(20, 100.0)]  # only the last 20 sessions count
    settle = pd.bdate_range(START, periods=30)[-1]
    out = si.dtc(one(settle, 500.0), vol_frame(vol), NO_SPLITS)
    assert out.dtc.iloc[0] == 500 / 100  # a later session's volume must not leak in
    assert si.dtc(one(settle, 500.0), vol_frame(np.r_[vol, np.full(5, 1e6)]), NO_SPLITS).dtc.iloc[0] == 5.0


def test_dtc_needs_20_sessions_of_volume():
    settle = pd.bdate_range(START, periods=19)[-1]
    assert np.isnan(si.dtc(one(settle, 500.0), vol_frame(np.full(19, 100.0)), NO_SPLITS).dtc.iloc[0])


def test_split_after_settlement_scales_short_shares_to_the_adjusted_volume_units():
    # volume is stored 4x (split-adjusted) for a 4:1 split after settlement; the short count is the as-reported one
    vol = np.full(30, 400.0)
    settle = pd.bdate_range(START, periods=30)[-1]
    sp = pd.DataFrame({"ticker": ["A"], "date": [settle + pd.Timedelta(days=3)], "ratio": [4.0]})
    assert si.dtc(one(settle, 500.0), vol_frame(vol), sp).dtc.iloc[0] == 5.0
    before = pd.DataFrame({"ticker": ["A"], "date": [settle - pd.Timedelta(days=3)], "ratio": [4.0]})  # already in the share count
    assert si.dtc(one(settle, 500.0), vol_frame(vol), before).dtc.iloc[0] == 500 / 400


def test_quintiles_use_one_date_only_and_split_evenly():
    q = si.quintile(pd.Series(np.arange(150.0)))
    assert q.value_counts().sort_index().tolist() == [30] * 5 and q.iloc[0] == 1 and q.iloc[-1] == 5
    assert si.quintile(pd.Series(np.arange(99.0))).empty  # too thin a cross-section
    d = pd.DataFrame({"ticker": [f"T{i}" for i in range(300)], "settlement_date": pd.to_datetime(["2018-01-12"] * 150 + ["2018-01-31"] * 150),
                      "dtc": np.r_[np.arange(150.0), np.arange(150.0) * 1000]})
    d["signal"] = si.signal_dates(d.settlement_date, pd.bdate_range(START, periods=60))
    d["quint"] = pd.concat([si.quintile(g.dtc) for _, g in d.groupby("settlement_date")]).reindex(d.index)
    assert d.groupby("settlement_date").quint.apply(lambda s: s.tolist()).apply(lambda x: x == q.tolist()).all()  # scale of the other date is irrelevant


def test_forward_return_starts_at_the_signal_close_and_spread_is_top_minus_bottom():
    n = 150
    tick = [f"T{i}" for i in range(n)]
    rets = {t: np.r_[np.zeros(30), np.full(1, 0.01 if i >= 120 else -0.01 if i < 30 else 0.0), np.zeros(30)] for i, t in enumerate(tick)}
    px = cd.benchmark(ed.abnormal_returns(prices(rets, START)))
    settle = pd.Timestamp("2018-01-12")  # signal 2018-01-24 is session 17; the shock hits session 31, outside 17..27
    d = pd.DataFrame({"ticker": tick, "settlement_date": settle, "dtc": np.arange(float(n))})
    sess = pd.bdate_range(START, periods=len(px.date.unique()) + 1)
    out = si.build(d, px, sess)
    assert (out.entry == pd.Timestamp("2018-01-24")).all() and out.ret.abs().max() < 1e-12
    late = si.build(d.assign(settlement_date=pd.Timestamp("2018-02-09")), px, sess)  # signal 2018-02-21 is after the shock
    assert (late.entry == pd.Timestamp("2018-02-21")).all()
    early = si.build(d.assign(settlement_date=pd.Timestamp("2018-01-31")), px, sess)  # signal 2018-02-12 is session 30; its window 30..40 holds the shock
    sp = si.per_date(early).spread.iloc[0]
    assert abs(sp - 0.02) < 1e-12  # top quintile (i >= 120) +1%, bottom (i < 30) -1%, the universe mean is 0


def test_newey_west_t_of_a_hand_example():
    # x = 1..4: mean 2.5; gamma0 = 1.25, gamma1 = 0.3125; v = 1.25 + 2 * (1/2) * 0.3125 = 1.5625; t = 2.5 / sqrt(1.5625 / 4) = 4
    m, t, n = si.stat(pd.Series([1.0, 2.0, 3.0, 4.0]))
    assert (m, n) == (2.5, 4) and abs(t - 4.0) < 1e-12


def test_verdict_needs_60_dates_the_sign_and_t_3():
    assert si.verdict((-0.01, -4.0, 59), -1).startswith("descriptive")
    assert si.verdict((-0.01, -4.0, 60), -1) == "PASS"
    assert si.verdict((0.01, 4.0, 60), -1) == "FAIL" and si.verdict((-0.01, -2.9, 60), -1) == "FAIL"


def test_check_flags_a_signal_not_after_settlement_a_non_session_and_bad_units():
    d = pd.DataFrame({"settlement_date": pd.to_datetime(["2018-01-12"]), "signal": pd.to_datetime(["2018-01-12"]), "entry": pd.NaT,
                      "dtc": [1.0], "quint": [np.nan]})
    sess = pd.bdate_range("2018-01-01", "2018-02-28").delete(10)  # 2018-01-15 is a holiday
    assert any("not after settlement" in f for f in si.check(d, 1.0, sess))
    assert any("not ^GSPC sessions" in f for f in si.check(d.assign(signal=pd.Timestamp("2018-01-15")), 1.0, sess))
    assert any("outside 0.5-2" in f for f in si.check(d.assign(signal=pd.Timestamp("2018-01-24")), 4.0, sess))
    assert si.check(d.assign(signal=pd.Timestamp("2018-01-24")), 1.0, sess) == []


def test_finra_symbol_drops_class_punctuation():
    assert (si.finra_symbol("BRK-B"), si.finra_symbol("BF.B"), si.finra_symbol("AAPL")) == ("BRKB", "BFB", "AAPL")


class FakeSession:
    def __init__(self):
        self.calls = []

    def post(self, url, json, headers, timeout):
        self.calls.append(json)

        class R:
            status_code, headers = 200, {}

            def raise_for_status(self):
                pass

            def json(self):
                if "fields" in json:
                    return [{"settlementDate": d} for d in ("2018-01-12", "2018-01-31")]
                return [{"symbolCode": "AAA", "currentShortPositionQuantity": 5, "averageDailyVolumeQuantity": 2,
                         "daysToCoverQuantity": 2.5}] 
        return R()


class Instant:
    def wait(self):
        pass


def test_fetch_skips_dates_already_cached(tmp_path):
    first = FakeSession()
    out = si.fetch(["AAA"], tmp_path, "2018-01-01", first, Instant())
    assert out.settlement_date.nunique() == 2 and len(first.calls) == 4  # two symbol lookups for the date list, one request per date
    again = FakeSession()
    si.fetch(["AAA"], tmp_path, "2018-01-01", again, Instant())
    assert len(again.calls) == 2 and all("fields" in c for c in again.calls)  # only the date list is requested
