"""EDGAR fetcher: submissions parsing, exhibit pick, accepted time, rate limiter, resume, user agent. No network."""

import gzip
import json
from pathlib import Path

import pandas as pd
import pytest

import edgar

FIX = Path(__file__).parent / "fixtures" / "edgar"


def fixture(name):
    return (FIX / name).read_text()


def test_recent_page_keeps_8k_since_cutoff_and_drops_amendments_9_01_only_and_old():
    rows = edgar.parse_submissions(json.loads(fixture("submissions_recent.json")), "2015-01-01")
    assert [(r["accession"], r["items"]) for r in rows] == [("0000320193-24-000001", ["2.02", "9.01"])]
    assert rows[0]["acceptance_raw"] == "2024-05-02T20:30:40.000Z" and rows[0]["primary"] == "a_8k.htm"


def test_older_pages_are_listed_only_if_they_reach_the_cutoff_and_parse_flat():
    js = json.loads(fixture("submissions_recent.json"))
    assert edgar.older_pages(js, "2015-01-01") == ["CIK0000320193-submissions-001.json"]
    old = edgar.parse_submissions(json.loads(fixture("submissions_old.json")), "2015-01-01")
    assert [r["accession"] for r in old] == ["0000320193-15-000009"]


def test_index_gives_accepted_time_and_first_ex99():
    accepted, docs = edgar.parse_index(fixture("index_ex99.htm"))
    assert accepted == pd.Timestamp("2024-05-02 16:30:40")
    assert docs[0] == ("8-K", "a_8k.htm")
    assert edgar.pick_exhibit(docs, "a_8k.htm") == ("EX-99.1", "a_ex99-1.htm")


def test_without_ex99_the_primary_document_is_used():
    accepted, docs = edgar.parse_index(fixture("index_no_ex99.htm"))
    assert accepted == pd.Timestamp("2024-12-02 09:05:00")
    assert edgar.pick_exhibit(docs, "b.htm") == ("8-K", "b.htm")


def test_limiter_spaces_requests_on_a_fake_clock():
    t = [0.0]
    lim = edgar.Limiter(8, clock=lambda: t[0], sleep=lambda s: t.__setitem__(0, t[0] + s))
    for _ in range(17):
        lim.wait()
    assert t[0] == pytest.approx(16 / 8)
    lim.pause(600)
    lim.wait()
    assert t[0] >= 600


def test_missing_user_agent_raises(monkeypatch):
    monkeypatch.delenv("SEC_USER_AGENT", raising=False)
    with pytest.raises(RuntimeError, match="SEC_USER_AGENT"):
        edgar.Client()


class FakeClient:
    def __init__(self):
        self.urls = []

    def get(self, url):
        self.urls.append(url)
        if url.endswith(".json"):
            body = fixture("submissions_recent.json" if "submissions-" not in url else "submissions_old.json")
            return type("R", (), {"json": lambda s: json.loads(body)})()
        text = fixture("index_ex99.htm") if url.endswith("-index.htm") else "<p>exhibit</p>"
        return type("R", (), {"text": text, "content": text.encode(), "raise_for_status": lambda s: None})()


def test_resume_skips_ok_and_retries_errors(tmp_path):
    ciks = {"AAPL": 320193}
    first = FakeClient()
    df = edgar.fetch(first, ["AAPL"], ciks, "2015-01-01", tmp_path)
    assert sorted(df.accession) == ["0000320193-15-000009", "0000320193-24-000001"]
    assert set(df.status) == {"ok"} and set(df.exhibit_type) == {"EX-99.1"}
    assert gzip.decompress((tmp_path / "raw/320193/0000320193-24-000001.html.gz").read_bytes()) == b"<p>exhibit</p>"
    n_index = sum(u.endswith("-index.htm") for u in first.urls)
    assert n_index == 2

    second = FakeClient()
    edgar.fetch(second, ["AAPL"], ciks, "2015-01-01", tmp_path)
    assert not any(u.endswith("-index.htm") for u in second.urls)

    rows = {r["accession"]: r for r in edgar.load_manifest(tmp_path).to_dict("records")}
    rows["0000320193-15-000009"]["status"] = "error: boom"
    edgar.save_manifest(tmp_path, rows)
    third = FakeClient()
    edgar.fetch(third, ["AAPL"], ciks, "2015-01-01", tmp_path)
    assert [u for u in third.urls if u.endswith("-index.htm")] == [
        f"{edgar.ARCHIVES}320193/000032019315000009/0000320193-15-000009-index.htm"]


def test_old_cik_filings_are_listed_with_their_own_cik(monkeypatch):
    monkeypatch.setitem(edgar.OLD_CIKS, "AAPL", [999])
    rows = edgar.list_filings(FakeClient(), "AAPL", 320193, "2015-01-01")
    assert {r["cik"] for r in rows} == {320193, 999}
    assert all(r["ticker"] == "AAPL" for r in rows)


def test_gaps_flags_late_first_filing_and_missing_tickers(tmp_path):
    rows = {a: {"ticker": t, "accession": a, "filing_date": d} for a, t, d in
            [("1", "OLD", "2015-03-01"), ("2", "NEW", "2020-01-01")]}
    edgar.save_manifest(tmp_path, rows)
    assert edgar.gaps(tmp_path, ["OLD", "NEW", "NONE"]) == ["NEW", "NONE"]
