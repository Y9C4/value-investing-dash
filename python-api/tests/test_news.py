"""Alpaca news: pagination, resume, rate limiter, created_at to session, 2x2 tagging. No network."""

import json

import pandas as pd

import news


class Resp:
    def __init__(self, js, status=200):
        self.js, self.status_code = js, status

    def json(self):
        return self.js

    def raise_for_status(self):
        assert self.status_code < 400


class FakeSession:
    """Two stories per page, three pages per batch, with one 429 first."""

    def __init__(self):
        self.calls, self.fail_once = [], True

    def get(self, url, params, headers, timeout):
        if self.fail_once:
            self.fail_once = False
            return Resp({}, 429)
        self.calls.append(dict(params))
        page = int(params.get("page_token", 0))
        syms = params["symbols"].split(",")
        stories = [{"id": 1000 * ord(syms[0][0]) + 2 * page + k, "created_at": "2026-05-01T14:00:00Z", "headline": "h", "summary": "s",
                    "symbols": syms[:1], "source": "x", "url": "u"} for k in range(2)]
        return Resp({"news": stories, "next_page_token": str(page + 1) if page < 2 else None})


def test_pagination_dedupe_and_resume(tmp_path, monkeypatch):
    monkeypatch.setattr(news, "BATCH", 2)
    tickers = ["A", "B", "BRK-B", "D"]
    s = FakeSession()
    df = news.fetch(s, tickers, "2026-04-29", "2026-05-02", tmp_path, {}, sleep=lambda x: None)
    assert len(s.calls) == 6 and len(df) == 12  # 2 batches x 3 pages x 2 stories
    assert s.calls[0]["symbols"] == "A,B" and s.calls[3]["symbols"] == "BRK.B,D"  # share class in Alpaca's form
    assert [c.get("page_token") for c in s.calls[:3]] == [None, "1", "2"]
    s2 = FakeSession()
    s2.fail_once = False
    news.fetch(s2, tickers, "2026-04-29", "2026-05-02", tmp_path, {})
    assert s2.calls == []  # both batches recorded as done
    assert json.loads((tmp_path / "batches.json").read_text()) and not list(tmp_path.glob("*.tmp"))
    # a half-done run (only the first batch recorded) refetches the second and dedupes by id
    state = tmp_path / "batches.json"
    state.write_text(json.dumps(json.loads(state.read_text())[:1]))
    s3 = FakeSession()
    s3.fail_once = False
    assert len(news.fetch(s3, tickers, "2026-04-29", "2026-05-02", tmp_path, {})) == 12 and len(s3.calls) == 3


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


def test_two_by_two_tagging_uses_day_minus_1_and_0_and_material_items():
    dates = {t: pd.bdate_range("2026-05-01", periods=10) for t in "ABCD"}
    shocks = pd.DataFrame({"ticker": list("ABCD"), "day0": pd.Timestamp("2026-05-06")})  # day -1 = May 5
    stories = pd.DataFrame({"ticker": ["A", "A", "C", "D"],
                            "session": pd.to_datetime(["2026-05-05", "2026-05-08", "2026-05-09", "2026-05-04"])}, index=[10, 11, 12, 13])
    m = pd.DataFrame({"ticker": list("ABBD"), "form": "8-K", "status": "ok",
                      "items": [["8.01", "9.01"], ["2.02", "9.01"], ["9.01"], ["2.02"]],
                      "accepted_et": pd.to_datetime(["2026-05-06 09:00", "2026-05-06 09:00", "2026-05-06 09:00", "2026-05-06 09:00"])})
    s, hits = news.tag(shocks, dates, stories, news.material_filings(m))
    assert list(s.cell) == ["8-K / Alpaca", "no 8-K / no Alpaca", "no 8-K / no Alpaca", "no 8-K / no Alpaca"]
    assert list(hits[0]) == [10] and len(hits[1]) == 0
    # a Saturday story is on Monday May 11, past day 0; the May 4 story is day -2
