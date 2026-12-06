"""EDGAR fetcher: submissions parsing, exhibit pick, accepted time, rate limiter, resume, user agent. No network."""

import gzip
import json
import time
from pathlib import Path

import numpy as np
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
            return type("R", (), {"json": lambda s: json.loads(body), "raise_for_status": lambda s: None})()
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


def resp(status, text=""):
    def raise_for_status():
        if status >= 400:
            raise edgar.requests.HTTPError(str(status))
    return type("R", (), {"status_code": status, "text": text, "raise_for_status": staticmethod(raise_for_status)})()


def scripted_client(*responses):
    t = [0.0]
    c = edgar.Client("ua", edgar.Limiter(8, clock=lambda: t[0], sleep=lambda s: t.__setitem__(0, t[0] + s)))
    queue = list(responses)
    c.calls = 0

    def get(url, timeout=None):
        c.calls += 1
        return queue.pop(0)
    c.session = type("S", (), {"get": staticmethod(get)})()
    return c, t


def test_429_and_rate_403_pause_once_then_fail_but_other_403_raises_at_once():
    c, t = scripted_client(resp(429), resp(200))
    assert c.get("u").status_code == 200 and t[0] >= edgar.PAUSE
    c, t = scripted_client(resp(403, "Request Rate Threshold Exceeded"), resp(403, "Request Rate Threshold Exceeded"))
    with pytest.raises(edgar.requests.HTTPError):
        c.get("u")
    assert c.calls == 2 and t[0] < 2 * edgar.PAUSE
    c, t = scripted_client(resp(403, "forbidden"))
    with pytest.raises(edgar.requests.HTTPError):
        c.get("u")
    assert c.calls == 1 and t[0] < edgar.PAUSE


def test_a_ticker_whose_listing_fails_is_logged_and_the_rest_continue(tmp_path, capsys):
    class Client(FakeClient):
        def get(self, url):
            if "CIK0000000001" in url:
                return resp(404)
            return super().get(url)

    df = edgar.fetch(Client(), ["BAD", "AAPL"], {"BAD": 1, "AAPL": 320193}, "2015-01-01", tmp_path)
    assert set(df.ticker) == {"AAPL"}
    assert "listing failed: BAD" in capsys.readouterr().err


def test_ctrl_c_cancels_the_queue_and_still_saves_the_manifest(tmp_path, monkeypatch):
    class Slow(FakeClient):
        def get(self, url):
            if url.endswith("-index.htm"):
                time.sleep(0.2)
            return super().get(url)

    monkeypatch.setattr(edgar, "WORKERS", 1)
    monkeypatch.setattr(edgar, "as_completed", lambda futs: (_ for _ in ()).throw(KeyboardInterrupt))
    with pytest.raises(KeyboardInterrupt):
        edgar.fetch(Slow(), ["AAPL"], {"AAPL": 320193}, "2015-01-01", tmp_path)
    assert len(edgar.load_manifest(tmp_path)) < 2


def test_index_rows_without_a_file_are_skipped_and_an_empty_exhibit_is_an_error(tmp_path):
    page = fixture("index_no_ex99.htm").replace("</table>",
        '<tr><td>3</td><td>Complete submission</td><td></td><td></td><td>9</td></tr></table>')
    assert edgar.parse_index(page)[1] == [("8-K", "b.htm"), ("EX-10.1", "b_ex10.htm")]
    f = {"cik": 1, "accession": "0000000001-24-000001", "primary": "", "ticker": "T"}
    c = FakeClient()
    c.get = lambda url: type("R", (), {"text": fixture("index_no_ex99.htm"), "raise_for_status": lambda s: None})()
    assert edgar.fetch_filing(c, tmp_path, f)["status"].startswith("error: ValueError")


def test_gaps_covers_old_ciks_and_tickers_sharing_a_cik(tmp_path):
    rows = {a: {"ticker": t, "cik": c, "accession": a, "filing_date": d} for a, t, c, d in [
        ("1", "AAA", 10, "2015-03-01"), ("2", "XOM", 20, "2021-01-01"), ("3", "OLDX", 30, "2015-05-01"),
        ("4", "LATE", 40, "2021-01-01")]}
    edgar.save_manifest(tmp_path, rows)
    (tmp_path / "ciks.json").write_text(json.dumps({"AAA2": 10, "XOM": 20}))
    edgar.OLD_CIKS["XOM"] = [30]
    try:
        assert edgar.gaps(tmp_path, ["AAA", "AAA2", "XOM", "LATE", "NONE"]) == ["LATE", "NONE"]
    finally:
        del edgar.OLD_CIKS["XOM"]


def test_doc_text_drops_number_tables_and_cuts_only_the_trailing_safe_harbour():
    text = edgar.doc_text(fixture("release.htm").encode(), "ex99-1.htm")
    assert "1,234" not in text and "Layout cell with real narrative" in text
    assert "briefly" in text  # an early mention is not cut
    assert "safe harbor" not in text and "Contact" not in text
    assert text.startswith("Acme announces record results.\n\n")


def test_head_title_and_hidden_ixbrl_header_are_dropped():
    page = ("<html><head><title>EX-99.1 2 file.htm</title></head><body><div style='display: none'>"
            "<ix:header>cik 0000034088 false</ix:header></div><p>Real headline text.</p></body></html>")
    assert edgar.doc_text(page.encode(), "a.htm") == "Real headline text."


def test_sgml_wrapper_is_stripped():
    page = b"<DOCUMENT>\n<TYPE>EX-99.1\n<FILENAME>a.htm\n<TEXT>\n<html><body><p>Headline.</p></body></html>\n</TEXT>\n</DOCUMENT>\n"
    assert edgar.doc_text(page, "a.htm") == "Headline."


def test_safe_harbour_in_the_first_60_percent_is_kept():
    page = "<p>Forward-looking statements apply.</p><p>" + "word " * 200 + "</p>"
    assert "Forward-looking" in edgar.doc_text(page.encode(), "a.htm")


def test_non_text_exhibits_are_none_and_txt_is_plain_text():
    assert edgar.doc_text(b"%PDF-1.4", "x.PDF") is None and edgar.doc_text(b"\x89PNG", "x.jpg") is None
    txt = b"HEADLINE\nwrapped line\n\n<b>not markup</b> 5 < 6\n\nSecond"
    assert edgar.doc_text(txt, "x.txt") == "HEADLINE wrapped line\n\n<b>not markup</b> 5 < 6\n\nSecond"


def test_lead_and_exhibit_type_normalisation():
    assert edgar.lead("a b c d", 2) == "a b"
    assert [edgar.norm_exhibit(t) for t in ["EX-99..1", "EX-99.01", "EX-99.1 PRESS RELEAS", "EX-99", "8-K", "EX-99.2"]] == [
        "EX-99.1", "EX-99.1", "EX-99.1", "EX-99", "8-K", "EX-99.2"]


LM = (frozenset({"strongly", "pleased"}), frozenset({"risks"}), frozenset())


def test_build_text_is_incremental_and_scores_lead_and_body(tmp_path, monkeypatch):
    rows = {}
    for acc, f in [("0000000001-24-000001", "a.htm"), ("0000000001-24-000002", "b.pdf")]:
        rows[acc] = {"ticker": "T", "cik": 1, "accession": acc, "accepted_et": pd.Timestamp("2024-05-02 16:30"),
                     "exhibit_type": "EX-99..1", "exhibit_file": f, "status": "ok"}
        (tmp_path / "raw/1").mkdir(parents=True, exist_ok=True)
        (tmp_path / f"raw/1/{acc}.html.gz").write_bytes(gzip.compress(fixture("release.htm").encode()))
    rows["0000000001-24-000003"] = {**rows["0000000001-24-000001"], "accession": "0000000001-24-000003", "status": "error: x"}
    edgar.save_manifest(tmp_path, rows)
    df = edgar.build_text(tmp_path, workers=1, lm=LM)
    assert len(df) == 2 and set(df.exhibit_type) == {"EX-99.1"} and set(df.day0) == {pd.Timestamp("2024-05-03")}
    by = df.set_index("accession")
    empty = by.loc["0000000001-24-000002"]
    assert empty.n_words == 0 and empty.lead == "" and np.isnan([empty.tone, empty.neg_share, empty.tone_body]).all()
    a = by.loc["0000000001-24-000001"]
    assert len(a.lead.split()) == a.n_words < 400 and a.pos > 0 and "tone_body" in df.columns and "body" not in df.columns
    monkeypatch.setattr(edgar, "_text_row", lambda a: pytest.fail("re-processed a finished accession"))
    assert len(edgar.build_text(tmp_path, workers=1, lm=LM)) == 2


COVER = ("UNITED STATES SECURITIES AND EXCHANGE COMMISSION FORM 8-K CURRENT REPORT Date of Report (Date of earliest "
         "event reported): April 13, 2020 Check the appropriate box below (see General Instruction A.2.)\n\n"
         "Item 8.01 Other Events. On April 13 the company declared a dividend, signed a signature page.\n\n"
         "Item 9.01 Financial Statements and Exhibits.\n\nSIGNATURE\n\nPursuant to the requirements, duly caused.")


def test_cover_page_and_signature_block_are_cut_from_a_primary_document():
    out = edgar.strip_cover(COVER)
    assert out.startswith("Item 8.01 Other Events.") and out.endswith("Financial Statements and Exhibits.")
    assert "signature page" in out  # lower-case prose is not the heading
    assert edgar.strip_cover("No items here at all.") == "No items here at all."


def test_exhibit_label_is_stripped_only_at_the_start():
    assert edgar.strip_label("Exhibit 99.1 News Release Acme") == "News Release Acme"
    assert edgar.strip_label("EXHIBIT 99 - Acme see Exhibit 99.1") == "Acme see Exhibit 99.1"
    assert edgar.strip_label("Acme Exhibit 99.1") == "Acme Exhibit 99.1"


def test_stale_extract_version_and_legacy_body_are_redone(tmp_path):
    acc = "0000000001-24-000001"
    row = {"ticker": "T", "cik": 1, "accession": acc, "accepted_et": pd.Timestamp("2024-05-02 10:00"),
           "exhibit_type": "EX-99.1", "exhibit_file": "a.htm", "status": "ok"}
    (tmp_path / "raw/1").mkdir(parents=True)
    (tmp_path / f"raw/1/{acc}.html.gz").write_bytes(gzip.compress(b"<p>Pleased strongly.</p>"))
    edgar.save_manifest(tmp_path, {acc: row})
    pd.DataFrame({"accession": [acc], "n_words": [99], "body": ["old"]}).to_parquet(tmp_path / "text.parquet")
    df = edgar.build_text(tmp_path, workers=1, lm=LM)
    assert list(df.n_words) == [2] and list(df.extract_version) == [edgar.EXTRACT_VERSION] and "body" not in df


def test_table_filter_uses_digits_over_letters_and_digits():
    income = ("<table><tr><td>Net sales</td><td>$</td><td>12,345</td><td>$</td><td>11,234</td><td>9,876</td></tr>"
              "<tr><td>Net loss</td><td>$</td><td>(1,203)</td><td>$</td><td>(998)</td><td>(2,541)</td></tr></table>")
    narrative = "<table><tr><td>The board approved a plan in 2024 to reduce costs.</td></tr></table>"
    text = edgar.doc_text(f"<p>Intro.</p>{income}{narrative}".encode(), "a.htm")
    assert "12,345" not in text and "(1,203)" not in text and "board approved" in text


def test_table_cells_are_separated_by_a_space():
    assert edgar.doc_text(b"<table><tr><td>Revenue</td><td>grew</td></tr></table>", "a.htm") == "Revenue grew"


def test_bytes_decode_utf8_then_cp1252_and_an_xml_declaration_is_tolerated():
    assert edgar.doc_text("<p>caf\u00e9 \u2014 ok</p>".encode(), "a.htm") == "caf\u00e9 \u2014 ok"
    assert edgar.doc_text("<p>caf\u00e9 \u2019s</p>".encode("cp1252"), "a.htm") == "caf\u00e9 \u2019s"
    xml = b'<?xml version="1.0" encoding="utf-8"?><html><body><p>Headline.</p></body></html>'
    assert edgar.doc_text(xml, "a.htm") == "Headline."


def test_safe_harbour_regex_variants():
    for s in ["Forward\u2011looking statements", "forward looking statement", "Safe Harbour", "SAFE\nHARBOR", "forward\u2014looking statements"]:
        assert edgar.SAFE_HARBOUR.search(s), s
    page = "<p>" + "word " * 300 + "</p><p>This release has Forward\u2010Looking Statements and risks.</p>"
    assert "risks" not in edgar.doc_text(page.encode(), "a.htm")


def test_pick_exhibit_prefers_a_text_exhibit_and_pdf_ok_rows_are_refetched(tmp_path):
    docs = [("8-K", "p.htm"), ("EX-99.1", "slides.PDF"), ("EX-99.2", "release.htm")]
    assert edgar.pick_exhibit(docs, "p.htm") == ("EX-99.2", "release.htm")
    assert edgar.pick_exhibit(docs[:2], "p.htm") == ("EX-99.1", "slides.PDF")
    edgar.fetch(FakeClient(), ["AAPL"], {"AAPL": 320193}, "2015-01-01", tmp_path)
    rows = {r["accession"]: r for r in edgar.load_manifest(tmp_path).to_dict("records")}
    rows["0000320193-24-000001"].update(exhibit_file="old.pdf", pick_version=None)
    edgar.save_manifest(tmp_path, rows)
    again = FakeClient()
    df = edgar.fetch(again, ["AAPL"], {"AAPL": 320193}, "2015-01-01", tmp_path)
    assert sum(u.endswith("-index.htm") for u in again.urls) == 1
    assert df.set_index("accession").loc["0000320193-24-000001", "exhibit_file"] == "a_ex99-1.htm"


def test_cell_rule_drops_a_three_column_income_statement_but_keeps_prose_tables():
    income = ("<table><tr><td></td><td>2026</td><td>2025</td></tr>"
              "<tr><td>Net sales</td><td>$ 12,345</td><td>$ 11,234</td></tr>"
              "<tr><td>Restructuring and impairment losses</td><td>412</td><td>388</td></tr>"
              "<tr><td>Net loss</td><td>$(1,203)</td><td>$(998)</td></tr>"
              "<tr><td>Growth</td><td>12.5%</td><td>&#8212;</td></tr></table>")
    prose = ("<table><tr><td>Strategy</td><td>We plan to expand in 2027 across all regions.</td></tr>"
             "<tr><td>Outlook</td><td>Management expects margins to improve through the year.</td></tr></table>")
    text = edgar.doc_text(f"<p>Intro.</p>{income}{prose}".encode(), "a.htm")
    assert "Net sales" not in text and "12.5" not in text
    assert "expand in 2027" in text and "margins to improve" in text


def test_pdf_rows_are_repicked_only_once(tmp_path):
    edgar.fetch(FakeClient(), ["AAPL"], {"AAPL": 320193}, "2015-01-01", tmp_path)
    rows = {r["accession"]: r for r in edgar.load_manifest(tmp_path).to_dict("records")}
    assert {r["pick_version"] for r in rows.values()} == {edgar.PICK_VERSION}
    acc = "0000320193-24-000001"
    for v in (None, 1):  # a legacy row has no pick_version
        rows[acc].update(exhibit_file="old.pdf", pick_version=v)
        edgar.save_manifest(tmp_path, rows)
        again = FakeClient()
        edgar.fetch(again, ["AAPL"], {"AAPL": 320193}, "2015-01-01", tmp_path)
        assert sum(u.endswith("-index.htm") for u in again.urls) == 1
    rows[acc].update(exhibit_file="old.pdf", pick_version=edgar.PICK_VERSION)  # picked by the new code: pdf is final
    edgar.save_manifest(tmp_path, rows)
    final = FakeClient()
    edgar.fetch(final, ["AAPL"], {"AAPL": 320193}, "2015-01-01", tmp_path)
    assert not any(u.endswith("-index.htm") for u in final.urls)
