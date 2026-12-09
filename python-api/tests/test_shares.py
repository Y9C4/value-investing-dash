"""SEC share counts: selector, cover-page parse, scale check, fallbacks. Recorded SEC JSON/HTML, no network."""

import json
from datetime import date
from pathlib import Path

import pytest

import edgar

FIX = Path(__file__).parent / "fixtures" / "edgar"
NVDA = json.loads((FIX / "companyfacts_nvda.json").read_text())
TODAY = date(2026, 12, 9)


def facts(dei, gaap=None):
    unit = lambda rows: {"units": {"shares": rows}}
    return {"dei": {"EntityCommonStockSharesOutstanding": unit(dei)},
            "us-gaap": {"CommonStockSharesOutstanding": unit(gaap or [])}}


def row(val, end, filed, accn, form="10-Q"):
    return {"val": val, "end": end, "filed": filed, "accn": accn, "form": form}


def test_latest_count_takes_the_newest_end_then_the_newest_filing():
    assert edgar.latest_count(NVDA, "dei", "EntityCommonStockSharesOutstanding")[:2] == (24_100_000_000, "2026-08-21")
    # filed as 2.464bn, then restated for the split: the later filing wins
    only = {"us-gaap": {"CommonStockSharesOutstanding": {"units": {"shares": [
        r for r in NVDA["us-gaap"]["CommonStockSharesOutstanding"]["units"]["shares"] if r["end"] == "2024-01-28"]}}}}
    assert edgar.latest_count(only, "us-gaap", "CommonStockSharesOutstanding")[:3] == (24_643_000_000, "2024-01-28", "2025-02-26")


def test_values_one_filing_reports_for_the_newest_end_are_summed():
    f = facts([row(100, "2026-10-01", "2026-10-05", "a"), row(40, "2026-10-01", "2026-10-05", "a"),
               row(900, "2026-07-01", "2026-07-05", "b")])
    assert edgar.latest_count(f, "dei", "EntityCommonStockSharesOutstanding") == (140, "2026-10-01", "2026-10-05", 2)


def test_cover_page_classes_are_summed_with_their_scale_and_date():
    assert edgar.cover_from_filing((FIX / "cover_bfb.htm").read_text()) == (458_864_265, "2026-11-30", 2)
    # scale=6, and a duration context ahead of the instants must not be taken for one
    assert edgar.cover_from_filing((FIX / "cover_googl.htm").read_text()) == (12_294_000_000, "2026-10-21", 3)
    # a combined filing also states its subsidiaries' counts (LegalEntityAxis, repeated): only the parent's is ours
    assert edgar.cover_from_filing((FIX / "cover_es.htm").read_text()) == (377_027_555, "2026-10-31", 1)
    assert edgar.cover_from_filing("<html></html>") is None


def sec(monkeypatch, f, filings=None):
    rec = {"form": [], "filingDate": [], "accessionNumber": [], "primaryDocument": []}
    monkeypatch.setattr(edgar, "get_json", lambda c, url: {"facts": f} if "companyfacts" in url else {"filings": {"recent": filings or rec}})


def test_scale_check_rejects_a_count_1000x_off_the_other(monkeypatch):
    sec(monkeypatch, facts([row(24_100_000_000, "2026-08-21", "2026-08-26", "a")],
                           [row(24_100_000, "2026-07-26", "2026-08-26", "a")]))
    with pytest.raises(ValueError, match="over 100x apart"):
        edgar.sec_shares(None, 1)


def test_balance_sheet_count_is_used_without_a_cover_count_and_dated_at_its_filing(monkeypatch):
    sec(monkeypatch, facts([], [row(5_000, "2026-09-30", "2026-10-29", "a")]))
    assert edgar.sec_shares(None, 1) == (5_000, "2026-10-29", "balance sheet", 1)


def test_a_newer_filing_than_the_companyfacts_cover_is_read_from_its_own_xbrl(monkeypatch):
    sec(monkeypatch, NVDA,
        {"form": ["10-Q"], "filingDate": ["2026-12-01"], "accessionNumber": ["0-26-1"], "primaryDocument": ["x.htm"]})
    page = (FIX / "cover_bfb.htm").read_text()
    client = type("C", (), {"get": lambda self, url: type("R", (), {"text": page})()})()
    assert edgar.sec_shares(client, 1)[:2] == (458_864_265, "2026-11-30")


@pytest.fixture
def ua(monkeypatch):
    monkeypatch.setenv("SEC_USER_AGENT", "test test@example.com")
    monkeypatch.setattr(edgar, "company_ciks", lambda c: {"AAA": 1})


def test_yahoo_info_fills_when_sec_has_nothing(monkeypatch, ua):
    monkeypatch.setattr(edgar, "sec_shares", lambda c, cik: None)
    rows, notes = edgar.fallback_shares({"AAA": None, "BBB": (date(2026, 5, 1), 3e8)},
                                        {"AAA": {"shares": 7e8, "implied": 9e8}, "BBB": {"implied": 3e8}}, TODAY)
    assert rows == [("AAA", TODAY, 7e8), ("BBB", TODAY, 3e8)]
    assert any("impliedSharesOutstanding" in n for n in notes)


def test_sec_count_is_dated_at_the_cover_and_never_overwrites_or_repeats_a_stored_row(monkeypatch, ua):
    monkeypatch.setattr(edgar, "sec_shares", lambda c, cik: (5e8, "2026-11-30", "cover page", 1))
    rows, _ = edgar.fallback_shares({"AAA": (date(2026, 8, 28), 5e8)}, {"AAA": {"shares": 9e8}}, TODAY)
    assert rows == [("AAA", date(2026, 11, 30), 5e8)]  # SEC beats Yahoo's info
    rows, notes = edgar.fallback_shares({"AAA": (date(2026, 11, 30), 5e8)}, {}, TODAY)
    assert rows == [] and "not newer" in notes[0]
    monkeypatch.setattr(edgar, "sec_shares", lambda c, cik: (2.4e10, "2026-08-21", "cover page", 1))
    assert edgar.fallback_shares({"AAA": (date(2026, 8, 28), 2.4e10)}, {"AAA": {"shares": 9e8}}, TODAY)[0] == []


def test_a_disagreement_with_the_vendor_market_cap_is_only_noted(monkeypatch, ua):
    monkeypatch.setattr(edgar, "sec_shares", lambda c, cik: (5e8, "2026-11-30", "cover page", 2))
    rows, notes = edgar.fallback_shares({"AAA": None}, {"AAA": {"cap": 1e11, "price": 100}}, TODAY)
    assert rows == [("AAA", date(2026, 11, 30), 5e8)]
    assert any("against Yahoo's market cap" in n for n in notes) and any("2 classes" in n for n in notes)


def test_a_scale_rejection_falls_back_to_yahoo(monkeypatch, ua):
    def reject(c, cik):
        raise ValueError("over 100x apart")
    monkeypatch.setattr(edgar, "sec_shares", reject)
    rows, notes = edgar.fallback_shares({"AAA": None}, {"AAA": {"shares": 7e8}}, TODAY)
    assert rows == [("AAA", TODAY, 7e8)] and "unusable" in notes[0]


def test_without_sec_user_agent_nothing_is_requested_and_yahoo_still_fills(monkeypatch):
    monkeypatch.delenv("SEC_USER_AGENT", raising=False)
    monkeypatch.setattr(edgar, "company_ciks", lambda c: pytest.fail("no SEC call without a user agent"))
    monkeypatch.setattr(edgar, "sec_shares", lambda c, cik: pytest.fail("no SEC call without a user agent"))
    rows, notes = edgar.fallback_shares({"AAA": None}, {"AAA": {"shares": 7e8}}, TODAY)
    assert rows == [("AAA", TODAY, 7e8)] and notes == []


def fill(monkeypatch, sec, stored, info=None):
    monkeypatch.setattr(edgar, "sec_shares", lambda c, cik: (sec, "2026-11-30", "cover page", 1))
    return edgar.fallback_shares({"AAA": (date(2026, 8, 28), stored)}, {"AAA": info or {}}, TODAY)


def test_a_count_beyond_a_split_of_the_stored_one_is_not_written(monkeypatch, ua):
    # ERIE: Class B converts 2,400:1, so the SEC sum and Yahoo's sharesOutstanding (Class A alone) read 11.7% under
    # the stored 52,289,868, which Yahoo's impliedSharesOutstanding repeats
    rows, notes = fill(monkeypatch, 46_191_610, 52_289_868)
    assert rows == [] and "disagrees with vendor by -11.7%" in notes[0]
    rows, notes = fill(monkeypatch, 46_191_610, 52_289_868, {"shares": 46_189_068, "implied": 52_289_868})
    assert rows == [("AAA", TODAY, 52_289_868)] and sum("disagrees with vendor" in n for n in notes) == 2


def test_a_genuine_split_and_ordinary_drift_are_written(monkeypatch, ua):
    for sec, stored in ((200e6, 100e6), (50e6, 100e6), (150e6, 100e6), (98.9e6, 100e6), (100.8e6, 100e6)):
        assert fill(monkeypatch, sec, stored)[0] == [("AAA", date(2026, 11, 30), sec)], (sec, stored)
    assert fill(monkeypatch, 211e6, 100e6)[0] == []  # 2.11x is not a split
