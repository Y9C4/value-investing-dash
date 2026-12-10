"""SEC Insider Transactions Data Sets (Form 3/4/5), reduced to open-market purchases and sales by S&P 500 insiders.

    python insiders.py fetch [--since 2006q1]

Each quarterly zip is streamed to FORM345_CACHE_DIR (default data/form345), reduced to `parts/{quarter}.parquet`
(also the resume marker) and deleted; `insider_trades.parquet` is the concatenation.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
import time
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import pandas as pd

import edgar

PAGE = "https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets"
DOC_TYPES = ("4", "4/A", "5")
CODES = ("P", "S")  # open-market purchase and sale
COLUMNS = ["ticker", "issuer_cik", "accession", "trans_sk", "doc_type", "filing_date", "owner_cik", "is_director", "is_officer",
           "trans_date", "code", "shares", "price", "acquired_disposed"]


def cache_dir() -> Path:
    return Path(os.environ.get("FORM345_CACHE_DIR") or Path(__file__).parent / "data" / "form345")


def zip_urls(page: str) -> dict[str, str]:
    """quarter -> zip URL; the path prefix changed in 2026, so the links are read off the page, not built."""
    return {q: p if p.startswith("http") else "https://www.sec.gov" + p
            for p, q in re.findall(r'href="((?:https://www\.sec\.gov)?/files/[^"]*?/(\d{4}q\d)_form345\.zip)"', page)}


def tsv(zf: zipfile.ZipFile, name: str, cols: list[str]) -> pd.DataFrame:
    with zf.open(name) as f:
        return pd.read_csv(f, sep="\t", usecols=cols, dtype=str, keep_default_na=False)


def extract(path: Path, cik_to_ticker: dict[int, str]) -> pd.DataFrame:
    """Non-derivative P/S rows of Form 4, 4/A and 5 filings by issuers in the map, one row per (transaction, reporting owner)."""
    with zipfile.ZipFile(path) as zf:
        sub = tsv(zf, "SUBMISSION.tsv", ["ACCESSION_NUMBER", "FILING_DATE", "DOCUMENT_TYPE", "ISSUERCIK"])
        sub["issuer_cik"] = pd.to_numeric(sub.ISSUERCIK, errors="coerce")
        sub = sub[sub.DOCUMENT_TYPE.isin(DOC_TYPES) & sub.issuer_cik.isin(cik_to_ticker)]
        tr = tsv(zf, "NONDERIV_TRANS.tsv", ["ACCESSION_NUMBER", "NONDERIV_TRANS_SK", "TRANS_DATE", "TRANS_CODE", "TRANS_SHARES",
                                            "TRANS_PRICEPERSHARE", "TRANS_ACQUIRED_DISP_CD"])
        tr = tr[tr.TRANS_CODE.isin(CODES) & tr.ACCESSION_NUMBER.isin(sub.ACCESSION_NUMBER)]
        own = tsv(zf, "REPORTINGOWNER.tsv", ["ACCESSION_NUMBER", "RPTOWNERCIK", "RPTOWNER_RELATIONSHIP"])
        own = own[own.ACCESSION_NUMBER.isin(tr.ACCESSION_NUMBER)]
    df = tr.merge(sub, on="ACCESSION_NUMBER").merge(own, on="ACCESSION_NUMBER")
    out = pd.DataFrame({
        "ticker": df.issuer_cik.astype(int).map(cik_to_ticker), "issuer_cik": df.issuer_cik.astype("int64"),
        "accession": df.ACCESSION_NUMBER, "trans_sk": df.NONDERIV_TRANS_SK, "doc_type": df.DOCUMENT_TYPE,
        "filing_date": pd.to_datetime(df.FILING_DATE, format="%d-%b-%Y", errors="coerce"),
        "owner_cik": pd.to_numeric(df.RPTOWNERCIK, errors="coerce"),
        "is_director": df.RPTOWNER_RELATIONSHIP.str.contains("Director"),
        "is_officer": df.RPTOWNER_RELATIONSHIP.str.contains("Officer"),
        "trans_date": pd.to_datetime(df.TRANS_DATE, format="%d-%b-%Y", errors="coerce"), "code": df.TRANS_CODE,
        "shares": pd.to_numeric(df.TRANS_SHARES, errors="coerce"), "price": pd.to_numeric(df.TRANS_PRICEPERSHARE, errors="coerce"),
        "acquired_disposed": df.TRANS_ACQUIRED_DISP_CD})
    return out.dropna(subset=["filing_date", "trans_date", "owner_cik"]).astype({"owner_cik": "int64"}).reset_index(drop=True)


def parse_form4(xml: bytes, accession: str, filed: str, cik_to_ticker: dict[int, str]) -> pd.DataFrame:
    """One filing's non-derivative P/S rows with extract()'s columns; empty for an issuer outside the map."""
    doc = ET.fromstring(xml)

    def text(node, path: str) -> str:
        return (node.findtext(path) or "").strip()

    form, cik = text(doc, "documentType"), int(text(doc, "issuer/issuerCik") or 0)
    trades = doc.findall("nonDerivativeTable/nonDerivativeTransaction") if form in DOC_TYPES and cik in cik_to_ticker else []
    rows = []
    for i, t in enumerate(trades):
        code = text(t, "transactionCoding/transactionCode")
        if code not in CODES:
            continue
        for o in doc.findall("reportingOwner"):
            role = "reportingOwnerRelationship/"
            rows.append((cik_to_ticker[cik], cik, accession, str(i), form, filed, text(o, "reportingOwnerId/rptOwnerCik"),
                         text(o, role + "isDirector") in ("1", "true"), text(o, role + "isOfficer") in ("1", "true"),
                         text(t, "transactionDate/value")[:10], code, text(t, "transactionAmounts/transactionShares/value"),
                         text(t, "transactionAmounts/transactionPricePerShare/value"),
                         text(t, "transactionAmounts/transactionAcquiredDisposedCode/value")))
    return typed(pd.DataFrame(rows, columns=COLUMNS))


def typed(df: pd.DataFrame) -> pd.DataFrame:
    df = df.assign(**{c: pd.to_datetime(df[c], errors="coerce") for c in ("filing_date", "trans_date")},
                   **{c: pd.to_numeric(df[c], errors="coerce").astype("float64") for c in ("owner_cik", "shares", "price")})
    return df.dropna(subset=["filing_date", "trans_date", "owner_cik"]).astype(
        {"issuer_cik": "int64", "owner_cik": "int64", "is_director": bool, "is_officer": bool}).reset_index(drop=True)


def list_form4(client: edgar.Client, cik: int, since: str) -> list[tuple[str, str, str]]:
    """(accession, filing date, URL of the XML) of the issuer's CIK for Forms 4, 4/A and 5 filed after `since`."""
    js = edgar.get_json(client, f"{edgar.SUBMISSIONS}CIK{cik:010d}.json")
    out = []
    for page in [js] + [edgar.get_json(client, edgar.SUBMISSIONS + n) for n in edgar.older_pages(js, since)]:
        c = page.get("filings", {}).get("recent", page)
        for acc, form, filed, doc in zip(c["accessionNumber"], c["form"], c["filingDate"], c["primaryDocument"]):
            if form in DOC_TYPES and filed > since:
                # primaryDocument is the XSL rendering; the raw XML has the same name, one folder up
                out.append((acc, filed, f"{edgar.ARCHIVES}{cik}/{acc.replace('-', '')}/{doc.split('/')[-1]}"))
    return out


def fetch_recent(client: edgar.Client, tickers: list[str], root: Path, since: str) -> pd.DataFrame:
    """P/S rows of universe issuers filed after `since`. Cached: a rerun reads only accessions it has not parsed."""
    root.mkdir(parents=True, exist_ok=True)
    cmap = cik_map(client, tickers)
    path, seen_path = root / "recent.parquet", root / "recent_seen.txt"
    parts = [pd.read_parquet(path)] if path.exists() else [typed(pd.DataFrame(columns=COLUMNS))]
    seen = set(seen_path.read_text().split()) if seen_path.exists() else set()

    def save() -> pd.DataFrame:
        df = pd.concat(parts, ignore_index=True).drop_duplicates(["accession", "trans_sk", "owner_cik"])
        df.to_parquet(path.with_suffix(".tmp"), index=False)
        os.replace(path.with_suffix(".tmp"), path)  # rows first: a kill before `seen` only re-reads, and duplicates are dropped
        seen_path.with_suffix(".tmp").write_text(" ".join(sorted(seen)))
        os.replace(seen_path.with_suffix(".tmp"), seen_path)
        return df

    def read(url: str, accession: str, filed: str) -> pd.DataFrame:
        r = client.get(url)
        r.raise_for_status()
        return parse_form4(r.content, accession, filed, cmap)

    failed = 0
    with ThreadPoolExecutor(edgar.WORKERS) as pool:
        # a filing listed under two issuers' CIKs (one owns the other) is read once
        todo = {a: (url, a, filed) for rows in pool.map(lambda c: list_form4(client, c, since), cmap)
                for a, filed, url in rows if a not in seen}
        print(f"{len(todo)} Form 4 filings to fetch", file=sys.stderr)
        futures = {pool.submit(read, *args): a for a, args in todo.items()}
        for done, f in enumerate(as_completed(futures), 1):
            try:
                parts.append(f.result())
                seen.add(futures[f])
            except Exception as e:  # not marked seen: read again next run
                failed += 1
                print(f"{futures[f]}: {type(e).__name__}", file=sys.stderr)
            if done % edgar.SAVE_EVERY == 0:
                save()
                print(f"{done}/{len(todo)}", file=sys.stderr)
    out = save()
    if failed > max(5, len(todo) // 100):
        raise RuntimeError(f"{failed} of {len(todo)} Form 4 filings failed")
    return out


def download(client: edgar.Client, url: str, dest: Path) -> int:
    tmp = dest.with_suffix(".part")
    for attempt in range(3):
        client.limiter.wait()
        try:
            with client.session.get(url, stream=True, timeout=60) as r:
                r.raise_for_status()
                with open(tmp, "wb") as f:
                    for chunk in r.iter_content(1 << 20):
                        f.write(chunk)
            break
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt * 5)
    os.replace(tmp, dest)  # atomic: a kill mid-download leaves no half zip for a resume to trust
    return dest.stat().st_size


def cik_map(client: edgar.Client, tickers: list[str]) -> dict[int, str]:
    """issuer CIK -> ticker; tickers sharing a CIK (GOOG/GOOGL) keep the first so a filing is one set of events."""
    ciks, out = edgar.company_ciks(client), {}
    for t in sorted(tickers):
        n = edgar.norm_ticker(t)
        found = ([ciks[n]] if n in ciks else []) + edgar.OLD_CIKS.get(n, [])
        if not found:
            print(f"unmapped ticker: {t}", file=sys.stderr)
        for c in found:
            out.setdefault(c, t)
    return out


def load_quarter(client: edgar.Client, q: str, url: str, root: Path, cmap: dict[int, str]) -> tuple[pd.DataFrame, int]:
    """(rows, bytes downloaded); a cached zip that will not extract is dropped and fetched once more."""
    zp, got = root / f"{q}.zip", 0
    for attempt in range(2):
        if not zp.exists():
            got += download(client, url, zp)
        try:
            return extract(zp, cmap), got
        except Exception as e:
            zp.unlink(missing_ok=True)
            if attempt:
                raise RuntimeError(f"{q}: the zip does not extract even after a fresh download") from e


def fetch(client: edgar.Client, tickers: list[str], root: Path, since: str) -> pd.DataFrame:
    (root / "parts").mkdir(parents=True, exist_ok=True)
    cmap = cik_map(client, tickers)
    r = client.get(PAGE)
    r.raise_for_status()
    found = zip_urls(r.text)
    if not found:
        raise RuntimeError("no form345 zip links on the data-sets page: its layout has changed")
    urls = {q: u for q, u in found.items() if q >= since}
    total = 0
    for q, url in sorted(urls.items()):
        part = root / "parts" / f"{q}.parquet"
        if part.exists():
            continue
        df, size = load_quarter(client, q, url, root, cmap)
        df.to_parquet(part.with_suffix(".tmp"), index=False)
        os.replace(part.with_suffix(".tmp"), part)
        (root / f"{q}.zip").unlink()
        total += size
        print(f"{q}: {size / 1e6:.1f} MB downloaded, {len(df)} rows", file=sys.stderr)
    parts = [pd.read_parquet(p) for p in sorted((root / "parts").glob("*.parquet"))]
    out = pd.concat(parts, ignore_index=True)[COLUMNS]
    out.to_parquet(root / "insider_trades.parquet", index=False)
    print(f"downloaded {total / 1e6:.0f} MB this run", file=sys.stderr)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["fetch"])
    ap.add_argument("--since", default="2006q1")
    a = ap.parse_args()
    client = edgar.Client(limiter=edgar.Limiter(rate=1))  # another job holds 8 req/s of the SEC's 10
    t0 = time.time()
    df = fetch(client, edgar.universe(), cache_dir(), a.since)
    print(f"{len(df)} rows, {df.ticker.nunique()} tickers, {time.time() - t0:.0f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
