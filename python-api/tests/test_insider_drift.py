"""Insider study: CMP classification and its look-ahead guard, the 5-session merge, day 0 after the filing date, the zip filter."""

import zipfile

import numpy as np
import pandas as pd

import calendar_drift as cd
import event_drift as ed
import insider_drift as idr
import insiders

DATES = pd.bdate_range("2018-01-01", periods=60)


def trades(rows):
    """(owner, trade date, filing date) -> a purchase of ticker A; the filing defaults to two days after the trade."""
    return pd.DataFrame([{"ticker": "A", "owner_cik": o, "trans_date": pd.Timestamp(t), "filing_date": pd.Timestamp(f or pd.Timestamp(t) + pd.Timedelta(days=2))}
                         for o, t, f in rows])


def grade(g, owner, year):
    m = g[(g.owner_cik == owner) & (g.year == year)].grade
    return m.iloc[0] if len(m) else "unclassified"


BASE = [(1, "2015-03-10", None), (1, "2016-03-20", None), (1, "2017-03-05", None),   # same month every year
        (2, "2015-03-10", None), (2, "2016-06-20", None), (2, "2017-09-05", None),   # a trade every year, never the same month
        (3, "2015-03-10", None), (3, "2017-03-05", None)]                            # no trade in 2016


def test_routine_opportunistic_and_unclassified():
    g = idr.classify(trades(BASE))
    assert [grade(g, o, 2018) for o in (1, 2, 3)] == ["routine", "opportunistic", "unclassified"]


def test_classification_for_a_year_ignores_that_year_and_later_trades_and_late_filings():
    base = idr.classify(trades(BASE))
    more = idr.classify(trades(BASE + [(1, "2018-06-01", None), (2, "2018-03-01", None), (3, "2018-03-01", None),
                                       (4, "2015-01-05", None), (4, "2016-01-05", None), (4, "2017-12-29", "2018-01-03"),  # filed in 2018: unknown on Jan 1
                                       (3, "2016-05-05", "2018-02-01")]))                                                  # a late filing of the missing 2016 trade
    assert [grade(more, o, 2018) for o in (1, 2, 3, 4)] == [grade(base, o, 2018) for o in (1, 2, 3)] + ["unclassified"]
    assert grade(more, 1, 2019) == "opportunistic"  # 2016-03, 2017-03, 2018-06: no common month


def test_independent_grade_matches_classify():
    t = trades(BASE + [(1, "2018-06-01", None), (4, "2017-12-29", "2018-01-03")])
    g = idr.classify(t)
    by = {k: list(zip(x.trans_date, x.filing_date)) for k, x in t.groupby(["ticker", "owner_cik"])}
    for o in (1, 2, 3, 4):
        for y in (2018, 2019):
            assert idr.owner_grade(by, "A", o, y) == grade(g, o, y)


def rows(spec):
    """(ticker, session index of the filing, owner, grade, dollars)"""
    return pd.DataFrame([{"ticker": t, "filing_date": DATES[i], "accession": f"{t}-{i}-{o}", "owner_cik": o, "grp": o, "year": 2018, "grade": g, "dollars": d}
                         for t, i, o, g, d in spec], columns=["ticker", "filing_date", "accession", "owner_cik", "grp", "year", "grade", "dollars"]).astype({"filing_date": "datetime64[ns]"})


def test_purchases_within_five_sessions_of_the_first_merge_and_the_next_starts_a_new_event():
    ev = idr.merge_events(rows([("A", 10, 1, "unclassified", 100), ("A", 12, 2, "opportunistic", 200), ("A", 15, 1, "routine", 50),
                                ("A", 16, 3, "routine", 10), ("B", 11, 4, "routine", 5)]), DATES.to_numpy())
    a = ev[ev.ticker == "A"].reset_index(drop=True)
    assert len(ev) == 3 and len(a) == 2  # filings at 10, 12, 15 share an event (positions 11, 13, 16); 16's position is 17: new
    assert (a.n_insiders[0], a.dollars[0], a["last"][0], a.filed[0]) == (2, 350, DATES[15], DATES[10])
    assert (a.n_insiders[1], a.dollars[1]) == (1, 10)
    assert a.grade[0] == "unclassified"  # the opportunistic owner filed later, so it cannot grade an entry at the first filing


def test_day0_is_the_session_after_the_filing_date_and_drift_starts_at_the_day_plus_1_close():
    r = np.zeros(59)
    r[12] = 0.04  # session 13 = day 0 + 2: counts
    r[11] = 0.04  # session 12 = day +1: the drift starts from its close
    c = lambda x: 100 * np.cumprod(np.r_[1, 1 + x])
    p = pd.concat([pd.DataFrame({"ticker": ed.BENCH, "date": DATES, "close": 100.0, "adj_close": 100.0}),
                   pd.DataFrame({"ticker": "A", "date": DATES, "close": c(r), "adj_close": c(r)}),
                   pd.DataFrame({"ticker": "B", "date": DATES, "close": 100.0, "adj_close": 100.0})], ignore_index=True)
    px = cd.benchmark(ed.abnormal_returns(p))  # A's AR is its return minus the A/B mean
    sat = DATES[10] + pd.Timedelta(days=1)  # a filing dated on a non-session (Saturday) goes to Monday
    for filed, day0 in ((DATES[10], DATES[11]), (DATES[4], DATES[5]), (sat, DATES[12])):
        ev = idr.with_paths(px, idr.merge_events(rows([("A", 10, 1, "opportunistic", 1)]).assign(filing_date=filed), DATES.to_numpy()), {})
        assert ev.day0.iloc[0] == day0 and ev.day0.iloc[0] > ev.filed.iloc[0]
    ev = idr.with_paths(px, idr.merge_events(rows([("A", 10, 1, "opportunistic", 1)]), DATES.to_numpy()), {})
    assert np.isclose(ev.drift_20.iloc[0], 0.02)  # day +2's 4% return less the A/B mean; day +1's is before the start
    assert ev.drift_20_known.iloc[0] == ev.drift_20.iloc[0]  # a solo event: the first and the last filing are the same


def fake_zip(path):
    sub = ["ACCESSION_NUMBER\tFILING_DATE\tDOCUMENT_TYPE\tISSUERCIK\tREMARKS",
           "a1\t05-MAR-2018\t4\t0000320193\t\"quoted\tremark\"", "a2\t05-MAR-2018\t4\t0000000999\t", "a3\t05-MAR-2018\t3\t0000320193\t",
           "a4\t06-MAR-2018\t4\t0000320193\t"]
    tr = ["ACCESSION_NUMBER\tNONDERIV_TRANS_SK\tTRANS_DATE\tTRANS_CODE\tTRANS_SHARES\tTRANS_PRICEPERSHARE\tTRANS_ACQUIRED_DISP_CD\tOTHER",
          "a1\t1\t01-MAR-2018\tP\t100\t10.5\tA\tx", "a1\t2\t01-MAR-2018\tS\t50\t11\tD\tx", "a1\t3\t01-MAR-2018\tA\t75\t0\tA\tx",
          "a2\t4\t01-MAR-2018\tP\t100\t10.5\tA\tx", "a3\t5\t01-MAR-2018\tP\t100\t10.5\tA\tx", "a4\t6\t02-MAR-2018\tP\t10\t\tA\tx"]
    own = ["ACCESSION_NUMBER\tRPTOWNERCIK\tRPTOWNER_RELATIONSHIP\tRPTOWNER_TITLE",
           "a1\t0000000007\tOfficer\tCEO", "a2\t0000000008\tDirector\t", "a3\t0000000009\tDirector\t",
           "a4\t0000000010\tDirector,Officer\tCFO", "a4\t0000000011\tTenPercentOwner\t"]
    with zipfile.ZipFile(path, "w") as z:
        for name, lines in (("SUBMISSION.tsv", sub), ("NONDERIV_TRANS.tsv", tr), ("REPORTINGOWNER.tsv", own)):
            z.writestr(name, "\n".join(lines) + "\n")


def test_extract_keeps_universe_issuers_form_4_and_5_and_open_market_codes_only(tmp_path):
    fake_zip(tmp_path / "z.zip")
    df = insiders.extract(tmp_path / "z.zip", {320193: "AAPL"})
    assert list(df.columns) == insiders.COLUMNS
    assert sorted(zip(df.accession, df.owner_cik, df.code, df.trans_sk)) == [("a1", 7, "P", "1"), ("a1", 7, "S", "2"), ("a4", 10, "P", "6"), ("a4", 11, "P", "6")]
    p = df[(df.accession == "a1") & (df.code == "P")].iloc[0]
    assert (p.ticker, p.issuer_cik, p.shares, p.price, p.acquired_disposed) == ("AAPL", 320193, 100, 10.5, "A")
    assert p.filing_date == pd.Timestamp("2018-03-05") and p.trans_date == pd.Timestamp("2018-03-01") and p.is_officer and not p.is_director
    d = df[df.owner_cik == 10].iloc[0]
    assert d.is_director and d.is_officer and np.isnan(d.price)
    assert not df[df.owner_cik == 11].iloc[0][["is_director", "is_officer"]].any()


def test_zip_urls_reads_both_path_prefixes():
    page = ('<a href="/files/structureddata/data/insider-transactions-data-sets/2025q4_form345.zip">x</a>'
            '<a href="/files/datastandardsinnovation/data/insider-transactions-data-sets/2026q2_form345.zip">y</a>')
    page += '<a href="https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2026q3_form345.zip">z</a>'
    assert insiders.zip_urls(page) == {
        "2026q3": "https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2026q3_form345.zip",
        "2025q4": "https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2025q4_form345.zip",
        "2026q2": "https://www.sec.gov/files/datastandardsinnovation/data/insider-transactions-data-sets/2026q2_form345.zip"}


def test_a_joint_filing_is_one_filer_group_and_its_dollars_count_once():
    def tr(acc, owner, day, sk, shares, price):
        return {"ticker": "A", "accession": acc, "trans_sk": sk, "owner_cik": owner, "filing_date": DATES[day], "trans_date": DATES[day - 2], "code": "P",
                "doc_type": "4", "acquired_disposed": "A", "shares": shares, "price": price}
    t = pd.DataFrame([tr("J", o, 30, sk, sh, pr) for o in (6, 5) for sk, sh, pr in ((1, 100, 10.0), (2, 50, 20.0))]  # both owners report both lines
                     + [tr("K", 5, 32, 3, 10, 10.0)]                                                                 # the same insider files again
                     + [tr("L", 7, 33, 4, 1, 100.0)])
    t["filing_date"] = t.filing_date.where(t.filing_date >= idr.FROM, pd.Timestamp("2018-03-01"))
    r = idr.purchases(t, pd.DataFrame(columns=["ticker", "owner_cik", "year", "grade"]), "P")
    assert len(r) == 4 and r.dollars.sum() == 100 * 10 + 50 * 20 + 100 + 100
    assert r[(r.accession == "J") & (r.owner_cik == 6)].dollars.iloc[0] == 0
    ev = idr.merge_events(r, DATES.to_numpy())
    assert len(ev) == 1 and ev.n_insiders[0] == 2 and ev.dollars[0] == 2200  # groups 5 (J and K) and 7


def test_a_corrupt_cached_zip_is_redownloaded_once_and_only_new_bytes_are_counted(tmp_path, monkeypatch):
    (tmp_path / "2018q1.zip").write_bytes(b"not a zip")

    def download(client, url, dest):
        fake_zip(dest)
        return dest.stat().st_size
    monkeypatch.setattr(insiders, "download", download)
    df, got = insiders.load_quarter(None, "2018q1", "u", tmp_path, {320193: "AAPL"})
    assert len(df) == 4 and got == (tmp_path / "2018q1.zip").stat().st_size
    df, got = insiders.load_quarter(None, "2018q1", "u", tmp_path, {320193: "AAPL"})  # a good cached zip: no download
    assert len(df) == 4 and got == 0


def test_a_zip_that_fails_twice_raises_naming_the_quarter(tmp_path, monkeypatch):
    def download(client, url, dest):
        dest.write_bytes(b"still not a zip")
        return 15
    monkeypatch.setattr(insiders, "download", download)
    try:
        insiders.load_quarter(None, "2019q2", "u", tmp_path, {})
    except RuntimeError as e:
        assert "2019q2" in str(e)
    else:
        raise AssertionError("no error")


def test_with_paths_keeps_nan_drift_columns_when_no_event_has_prices():
    px = cd.benchmark(ed.abnormal_returns(pd.concat([pd.DataFrame({"ticker": ed.BENCH, "date": DATES, "close": 100.0, "adj_close": 100.0}),
                                                     pd.DataFrame({"ticker": "A", "date": DATES, "close": 100.0, "adj_close": 100.0})], ignore_index=True)))
    for spec in ([], [("Z", 10, 1, "opportunistic", 1)]):  # no events at all; an event of a ticker without prices
        out = idr.with_paths(px, idr.merge_events(rows(spec), DATES.to_numpy()), {})
        assert out.empty and {"drift_20", "drift_60", "drift_20_known", "drift_60_known", "day0_known"} <= set(out.columns)
        assert cd.stat(out.assign(quarter=pd.PeriodIndex([], freq="Q")), "drift_20")[2] == 0


def form4_xml(issuer="0000320193", form="4"):
    def tx(code, price, side):
        value = lambda tag, v: f"<{tag}><value>{v}</value></{tag}>" if v is not None else f"<{tag}/>"
        return (f"<nonDerivativeTransaction>{value('transactionDate', '2026-10-01-05:00')}"
                f"<transactionCoding><transactionCode>{code}</transactionCode></transactionCoding><transactionAmounts>"
                f"{value('transactionShares', 100)}{value('transactionPricePerShare', price)}"
                f"{value('transactionAcquiredDisposedCode', side)}</transactionAmounts></nonDerivativeTransaction>")

    def owner(cik, director, officer):
        return (f"<reportingOwner><reportingOwnerId><rptOwnerCik>{cik}</rptOwnerCik></reportingOwnerId><reportingOwnerRelationship>"
                f"<isDirector>{director}</isDirector><isOfficer>{officer}</isOfficer></reportingOwnerRelationship></reportingOwner>")

    return (f'<?xml version="1.0"?><ownershipDocument><documentType>{form}</documentType><issuer><issuerCik>{issuer}</issuerCik></issuer>'
            f"{owner('0000000010', '1', 'true')}{owner('0000000011', 'false', '0')}<nonDerivativeTable>"
            f"{tx('P', 10.5, 'A')}{tx('M', 1, 'A')}{tx('S', None, 'D')}</nonDerivativeTable></ownershipDocument>").encode()


def test_parse_form4_gives_the_columns_of_the_data_sets():
    df = insiders.parse_form4(form4_xml(), "a1", "2026-10-02", {320193: "AAPL"})
    assert list(df.columns) == insiders.COLUMNS
    assert sorted(zip(df.owner_cik, df.code, df.trans_sk)) == [(10, "P", "0"), (10, "S", "2"), (11, "P", "0"), (11, "S", "2")]
    p = df[(df.owner_cik == 10) & (df.code == "P")].iloc[0]
    assert (p.ticker, p.issuer_cik, p.doc_type, p.shares, p.price, p.acquired_disposed) == ("AAPL", 320193, "4", 100, 10.5, "A")
    assert p.filing_date == pd.Timestamp("2026-10-02") and p.trans_date == pd.Timestamp("2026-10-01")
    assert p.is_director and p.is_officer and not df[df.owner_cik == 11].iloc[0][["is_director", "is_officer"]].any()
    assert np.isnan(df[df.code == "S"].price).all()
    assert df.owner_cik.dtype == "int64" and df.issuer_cik.dtype == "int64" and df.is_officer.dtype == bool
    assert insiders.parse_form4(form4_xml(issuer="999"), "a2", "2026-10-02", {320193: "AAPL"}).empty
    assert insiders.parse_form4(form4_xml(form="3"), "a3", "2026-10-02", {320193: "AAPL"}).empty
    r = idr.purchases(df, pd.DataFrame(columns=["ticker", "owner_cik", "year", "grade"]), "P")
    assert r.dollars.sum() == 1050 and set(r.grp) == {10}  # one joint filing


def test_a_rerun_reads_only_new_accessions(tmp_path, monkeypatch):
    listed = [("a1", "2026-10-02", "u1")]
    monkeypatch.setattr(insiders, "cik_map", lambda client, tickers: {320193: "AAPL"})
    monkeypatch.setattr(insiders, "list_form4", lambda client, cik, since: list(listed))
    read = []

    class Client:
        def get(self, url):
            read.append(url)
            return type("R", (), {"content": form4_xml(), "raise_for_status": lambda self: None})()

    first = insiders.fetch_recent(Client(), ["AAPL"], tmp_path, "2026-09-30")
    listed.append(("a2", "2026-10-05", "u2"))
    again = insiders.fetch_recent(Client(), ["AAPL"], tmp_path, "2026-09-30")
    assert read == ["u1", "u2"] and len(first) == 4 and len(again) == 8
