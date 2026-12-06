"""Alpaca news: pagination, resume, rate limiter, created_at to session, 2x2 tagging. No network."""

import json

import pandas as pd

import filing_drift as fd
import news


class Resp:
    def __init__(self, js, status=200):
        self.js, self.status_code = js, status

    def json(self):
        return self.js

    def raise_for_status(self):
        assert self.status_code < 400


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


def test_pagination_429_retry_and_atomic_state(tmp_path, monkeypatch):
    monkeypatch.setattr(news, "BATCH", 2)
    s = FakeSession(fail_once=True)
    df = news.fetch(s, ["A", "B", "BRK-B", "D"], "2026-04-29", "2026-05-02T00:00:00Z", tmp_path, {}, sleep=lambda x: None)
    assert len(s.calls) == 6 and len(df) == 12  # 2 batches x 3 pages x 2 stories
    assert s.calls[0]["symbols"] == "A,B" and s.calls[3]["symbols"] == "BRK.B,D"  # share class in Alpaca's form
    assert [c.get("page_token") for c in s.calls[:3]] == [None, "1", "2"]
    assert s.calls[0]["start"] == "2026-04-29T00:00:00Z"
    assert json.loads((tmp_path / "batches.json").read_text()) == {"A,B": "2026-05-01T14:00:00Z", "BRK.B,D": "2026-05-01T14:00:00Z"}
    assert not list(tmp_path.glob("*.tmp"))


def test_rerun_requests_only_from_the_newest_story_minus_a_day(tmp_path, monkeypatch):
    monkeypatch.setattr(news, "BATCH", 2)
    news.fetch(FakeSession(), ["A", "B", "C", "D"], "2026-04-29", "2026-05-02T00:00:00Z", tmp_path, {})
    s = FakeSession(stamp="2026-05-03T10:00:00Z", pages=1)
    df = news.fetch(s, ["A", "B", "C", "D"], "2026-04-29", "2026-05-04T00:00:00Z", tmp_path, {})
    assert len(s.calls) == 2 and {c["start"] for c in s.calls} == {"2026-04-30T14:00:00Z"}  # one request per batch
    assert len(df) == 12 + 4  # new stories added, nothing duplicated
    # a batch missing from the state starts at --start; an old list-format state is converted from the data
    state = tmp_path / "batches.json"
    state.write_text(json.dumps(["2026-04-29|2026-05-02|A,B", "2026-04-29|2026-05-02|C,D"]))
    s = FakeSession(pages=1)
    news.fetch(s, ["A", "B", "C", "D"], "2026-04-29", "2026-05-04T00:00:00Z", tmp_path, {})
    assert {c["start"] for c in s.calls} == {"2026-05-02T10:00:00Z"}  # newest stored (May 3 10:00) minus a day
    state.unlink()
    s = FakeSession(pages=1)
    news.fetch(s, ["A", "B"], "2026-04-29", "2026-05-04T00:00:00Z", tmp_path, {})
    assert s.calls[0]["start"] == "2026-04-29T00:00:00Z"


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
