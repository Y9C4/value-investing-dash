"""Alpaca news: pagination, resume, rate limiter, created_at to session, 2x2 tagging. No network."""

import json

import numpy as np
import pandas as pd
import pytest
import requests

import filing_drift as fd
import news


class Resp:
    def __init__(self, js, status=200, headers=None):
        self.js, self.status_code, self.headers = js, status, headers or {}

    def json(self):
        return self.js

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(str(self.status_code))


class FakeSession:
    """Two stories per page, `pages` pages per batch, with one 429 first; stories are created at `stamp`."""

    def __init__(self, stamp="2026-05-01T14:00:00Z", pages=3, fail_once=False):
        self.calls, self.fail_once, self.stamp, self.pages = [], fail_once, stamp, pages
        self.run = FakeSession.runs = getattr(FakeSession, "runs", 0) + 1  # ids differ between sessions

    def get(self, url, params, headers, timeout):
        if self.fail_once:
            self.fail_once = False
            return Resp({}, 429)
        self.calls.append(dict(params))
        page = int(params.get("page_token", 0))
        syms = params["symbols"].split(",")
        stories = [{"id": 1000 * len(self.calls) + 2 * page + k + 10**6 * self.run, "created_at": self.stamp, "headline": "h",
                    "summary": "s", "symbols": syms[:1], "source": "x", "url": "u"} for k in range(2)]
        return Resp({"news": stories, "next_page_token": str(page + 1) if page < self.pages - 1 else None})


def fetch(s, tickers, tmp, start="2026-04-29", end="2026-05-02T00:00:00Z"):
    return news.fetch(s, tickers, start, end, tmp, {}, sleep=lambda x: None)


def test_pagination_429_retry_and_per_symbol_state(tmp_path, monkeypatch):
    monkeypatch.setattr(news, "BATCH", 2)
    s = FakeSession(fail_once=True)
    df = fetch(s, ["A", "B", "BRK-B", "D"], tmp_path)
    assert len(s.calls) == 6 and len(df) == 12  # 2 batches x 3 pages x 2 stories
    assert s.calls[0]["symbols"] == "A,B" and s.calls[3]["symbols"] == "BRK.B,D"  # share class in Alpaca's form
    assert [c.get("page_token") for c in s.calls[:3]] == [None, "1", "2"]
    assert s.calls[0]["start"] == "2026-04-29T00:00:00Z"
    cover = {"start": "2026-04-29T00:00:00Z", "end": "2026-05-02T00:00:00Z"}
    assert json.loads((tmp_path / "batches.json").read_text()) == {t: cover for t in ["A", "B", "BRK.B", "D"]}
    assert not list(tmp_path.glob("*.tmp"))


def test_rerun_goes_forward_from_end_minus_a_day_and_backfills_an_earlier_start(tmp_path, monkeypatch):
    monkeypatch.setattr(news, "BATCH", 2)
    fetch(FakeSession(), ["A", "B", "C", "D"], tmp_path)
    s = FakeSession(pages=1)
    df = fetch(s, ["A", "B", "C", "D"], tmp_path, end="2026-05-04T00:00:00Z")
    assert [(c["start"], c["end"]) for c in s.calls] == [("2026-05-01T00:00:00Z", "2026-05-04T00:00:00Z")] * 2  # one request per batch
    assert len(df) == 12 + 4
    s = FakeSession(pages=1)  # --start moves earlier: [new start, old start) plus the usual day of overlap at the end
    fetch(s, ["A", "B"], tmp_path, start="2026-04-20", end="2026-05-04T00:00:00Z")
    assert [(c["start"], c["end"]) for c in s.calls] == [("2026-04-20T00:00:00Z", "2026-04-29T00:00:00Z"), ("2026-05-03T00:00:00Z", "2026-05-04T00:00:00Z")]
    cover = json.loads((tmp_path / "batches.json").read_text())
    assert cover["A"]["start"] == "2026-04-20T00:00:00Z" and cover["C"]["start"] == "2026-04-29T00:00:00Z"


def test_a_batch_requests_the_union_of_its_symbols_windows_and_never_start_after_end():
    state = {"A": {"start": "2026-05-01T00:00:00Z", "end": "2026-05-10T00:00:00Z"}}
    start, end = pd.Timestamp("2026-04-25", tz="UTC"), pd.Timestamp("2026-05-12", tz="UTC")
    # A needs [Apr 25, May 1) and [May 9, May 12]; new B needs everything, so the union is one window
    assert news._windows(state, ["A", "B"], start, end) == [(start, end)]
    assert news._windows(state, ["A"], start, end) == [(start, pd.Timestamp("2026-05-01", tz="UTC")), (pd.Timestamp("2026-05-09", tz="UTC"), end)]
    # an end before the covered end needs nothing
    assert news._windows(state, ["A"], pd.Timestamp("2026-05-02", tz="UTC"), pd.Timestamp("2026-05-05", tz="UTC")) == []
    # a start after the covered end: forward window begins at the covered end minus a day, and start is not before --start
    late = pd.Timestamp("2026-05-20", tz="UTC")
    assert news._windows(state, ["A"], late, pd.Timestamp("2026-05-25", tz="UTC")) == [(late, pd.Timestamp("2026-05-25", tz="UTC"))]


def test_old_states_convert_and_symbols_without_a_mark_are_refetched(tmp_path):
    df = pd.DataFrame({"symbols": [["A"], ["A", "B"]], "created_at": pd.to_datetime(["2026-05-01", "2026-05-03"], utc=True)})
    (tmp_path / "batches.json").write_text(json.dumps(["2026-04-29|2026-05-04|A,B,C"]))  # C has no stories
    state = news._load_state(tmp_path, df)
    assert state == {"A": {"start": "2026-04-29T00:00:00Z", "end": "2026-05-03T00:00:00Z"},
                     "B": {"start": "2026-04-29T00:00:00Z", "end": "2026-05-03T00:00:00Z"}}
    assert news._windows(state, ["C"], pd.Timestamp("2026-04-29", tz="UTC"), pd.Timestamp("2026-05-04", tz="UTC")) == [
        (pd.Timestamp("2026-04-29", tz="UTC"), pd.Timestamp("2026-05-04", tz="UTC"))]
    (tmp_path / "batches.json").write_text(json.dumps({"A,B": "2026-05-03T10:00:00Z", "C,D": None, "E": "NaT"}))
    assert news._load_state(tmp_path, df) == {s: {"start": "2026-04-29T00:00:00Z", "end": "2026-05-03T10:00:00Z"} for s in "AB"}


class Flaky:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)

    def get(self, url, params, headers, timeout):
        o = self.outcomes.pop(0)
        if isinstance(o, Exception):
            raise o
        return o


def test_get_page_retries_network_errors_honours_retry_after_and_does_not_sleep_after_the_last_try():
    slept = []
    ok = Resp({"news": []})
    s = Flaky([requests.ConnectionError(), Resp({}, 429, {"Retry-After": "7"}), Resp({}, 503), ok])
    assert news.get_page(s, news.Bucket(), {}, {}, slept.append) is ok.js
    assert slept == [1, 7.0, 4]  # backoff 2**attempt unless Retry-After is given
    slept.clear()
    with pytest.raises(requests.HTTPError):
        news.get_page(Flaky([Resp({}, 429)] * 5), news.Bucket(), {}, {}, slept.append)
    assert slept == [1, 2, 4, 8]  # five tries, four sleeps
    slept.clear()
    with pytest.raises(requests.ConnectionError):
        news.get_page(Flaky([requests.ConnectionError()] * 5), news.Bucket(), {}, {}, slept.append)
    assert slept == [1, 2, 4, 8]


def test_bucket_spaces_requests_after_the_burst():
    now, slept = [0.0], []
    b = news.Bucket(rate=120, burst=2, clock=lambda: now[0], sleep=lambda x: (slept.append(x), now.__setitem__(0, now[0] + x)))
    for _ in range(5):
        b.take()
    assert b.count == 5 and slept == [0.5, 0.5, 0.5]  # 2/s: burst of 2, then one every 0.5 s
    now[0] += 10
    b.take()
    assert len(slept) == 3  # refilled while idle


def test_created_at_maps_to_the_session_at_the_16_00_et_cutoff():
    df = pd.DataFrame({"id": [1, 2, 3], "symbols": [["X"]] * 3, "headline": "h", "summary": "s",
                       "created_at": pd.to_datetime(["2026-05-04 19:59:00", "2026-05-04 20:00:00", "2026-05-08 21:00:00"], utc=True)})
    # 19:59Z and 20:00Z are 15:59 and 16:00 EDT; Friday after close rolls to Saturday, which attach/match put on Monday
    assert list(news.explode(df).session) == [pd.Timestamp("2026-05-04"), pd.Timestamp("2026-05-05"), pd.Timestamp("2026-05-09")]


def test_two_by_two_tagging_uses_day_minus_1_and_0_and_filing_drifts_material_set():
    sess = {t: pd.bdate_range("2026-05-01", periods=10).to_numpy().astype("datetime64[ns]") for t in "ABCD"}
    shocks = pd.DataFrame({"ticker": list("ABCD"), "date": pd.Timestamp("2026-05-06"), "day0": pd.Timestamp("2026-05-06")})  # day -1 = May 5
    stories = pd.DataFrame({"ticker": ["A", "A", "C", "D"],
                            "session": pd.to_datetime(["2026-05-05", "2026-05-08", "2026-05-09", "2026-05-04"])}, index=[10, 11, 12, 13])
    f = pd.DataFrame({"ticker": list("ABBD"), "status": "ok", "accession": list("wxyz"),
                      "items": [["8.01", "9.01"], ["2.02", "9.01"], ["9.01"], ["3.02"]],
                      "accepted_et": pd.to_datetime(["2026-05-06 09:00", "2026-05-06 09:00", "2026-05-06 09:00", "2026-05-06 09:00"])})
    text = pd.DataFrame({"accession": list("wxyz"), "day0": pd.NaT, "tone": 0.0, "tone_body": 0.0})
    mat = fd.material_filings(fd.merged_filings(f, text, sess))
    s, hits = news.tag(shocks, sess, stories, mat)
    # B's 2.02 counts as H3's firm disclosure; C has a Saturday story (Monday May 11, past day 0); D's 3.02 is not on the list
    assert list(s.cell) == ["8-K / Alpaca", "8-K / no Alpaca", "no 8-K / no Alpaca", "no 8-K / no Alpaca"]
    assert list(hits[0]) == [10] and len(hits[1]) == 0


def test_sample_keeps_extreme_deciles_with_the_news_window_inside_the_fetched_range():
    sess = {"A": pd.bdate_range("2026-04-27", periods=20).to_numpy().astype("datetime64[ns]")}  # Apr 27 .. May 22
    cov = {"A": (pd.Timestamp("2026-04-29", tz="UTC"), pd.Timestamp("2026-05-15", tz="UTC"))}
    days = ["2026-04-30", "2026-05-01", "2026-05-05", "2026-05-14", "2026-05-15", "2026-05-05"]
    # Apr 30: day -2 is Apr 28, before the start; May 1: day -2 is Apr 29, the first covered day; May 14: day 0 + 1 day is the end
    shocks = pd.DataFrame({"ticker": "A", "day0": pd.to_datetime(days), "decile": [1, 10, 5, 2, 9, 9]})
    got = news.sample(shocks, sess, cov)
    assert list(zip(got.day0.astype(str), got.decile)) == [("2026-05-01", 10), ("2026-05-14", 2), ("2026-05-05", 9)]  # decile 5 dropped
    assert news.sample(shocks.assign(ticker="Z"), sess, cov).empty
