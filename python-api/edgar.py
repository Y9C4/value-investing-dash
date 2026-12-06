"""EDGAR 8-K fetcher and cache: filing list per ticker, then the EX-99 exhibit (or the primary document) of each.

    python edgar.py fetch [--tickers A,B] [--since 2015-01-01]

Cache under EDGAR_CACHE_DIR (default data/edgar): `filings.parquet` manifest and `raw/{cik}/{accession}.html.gz`.
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import pandas as pd
import requests
from lxml import html as lxml_html

RATE = 8  # SEC allows 10/s; leave headroom
PAUSE = 600  # seconds to back off after a 403/429
WORKERS = 10  # enough in-flight requests for the limiter, not latency, to set the pace
SAVE_EVERY = 200
SUBMISSIONS = "https://data.sec.gov/submissions/"
ARCHIVES = "https://www.sec.gov/Archives/edgar/data/"
# tickers whose filings sit partly under an earlier CIK (company_tickers.json only gives the current one)
OLD_CIKS = {"XOM": [34088]}
COLUMNS = ["ticker", "cik", "accession", "form", "filing_date", "acceptance_raw", "accepted_et",
           "items", "exhibit_type", "exhibit_file", "fetched_at", "status"]


def cache_dir() -> Path:
    return Path(os.environ.get("EDGAR_CACHE_DIR") or Path(__file__).parent / "data" / "edgar")


class Limiter:
    """Spaces requests 1/rate apart across threads; `pause` delays everyone."""

    def __init__(self, rate=RATE, clock=time.monotonic, sleep=time.sleep):
        self.gap, self.clock, self.sleep = 1 / rate, clock, sleep
        self.next = 0.0
        self.lock = threading.Lock()

    def wait(self):
        with self.lock:
            now = self.clock()
            slot = max(now, self.next)
            self.next = slot + self.gap
        if slot > now:
            self.sleep(slot - now)

    def pause(self, seconds):
        with self.lock:
            self.next = max(self.next, self.clock() + seconds)


class Client:
    def __init__(self, user_agent=None, limiter=None):
        ua = user_agent or os.environ.get("SEC_USER_AGENT")
        if not ua:
            raise RuntimeError("SEC_USER_AGENT is not set: the SEC requires a contact string in the User-Agent")
        self.limiter = limiter or Limiter()
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": ua, "Accept-Encoding": "gzip, deflate"})

    def get(self, url) -> requests.Response:
        paused = False  # one rate-limit pause per URL, then fail
        for attempt in range(5):
            self.limiter.wait()
            try:
                r = self.session.get(url, timeout=30)
            except requests.RequestException:
                if attempt == 4:
                    raise
                time.sleep(2 ** attempt)
                continue
            if r.status_code == 429 or (r.status_code == 403 and "rate" in r.text.lower()):
                if paused:
                    r.raise_for_status()
                paused = True
                self.limiter.pause(PAUSE)
            elif r.status_code >= 500:
                time.sleep(2 ** attempt)
            else:
                if r.status_code == 403:  # not a rate limit: retrying won't help
                    r.raise_for_status()
                return r
        r.raise_for_status()
        return r


def norm_ticker(t: str) -> str:
    return t.upper().replace(".", "-")


def parse_submissions(js: dict, since: str) -> list[dict]:
    """8-K rows from a submissions JSON; `recent` page or an older page (arrays at top level).

    8-K/A and Item-9.01-only filings are dropped (plan Q7)."""
    cols = js.get("filings", {}).get("recent", js)
    out = []
    for i, form in enumerate(cols.get("form", [])):
        items = [x for x in cols["items"][i].split(",") if x]
        if form != "8-K" or cols["filingDate"][i] < since or items == ["9.01"]:
            continue
        out.append({"accession": cols["accessionNumber"][i], "form": form, "filing_date": cols["filingDate"][i],
                    "acceptance_raw": cols["acceptanceDateTime"][i], "items": items,
                    "primary": cols["primaryDocument"][i]})
    return out


def older_pages(js: dict, since: str) -> list[str]:
    return [f["name"] for f in js.get("filings", {}).get("files", []) if f.get("filingTo", "9999") >= since]


def parse_index(page: str) -> tuple[pd.Timestamp | None, list[tuple[str, str]]]:
    """The ET 'Accepted' time (naive wall clock) and the (type, filename) of each document in the index table."""
    doc = lxml_html.fromstring(page)
    accepted = doc.xpath("//div[@class='infoHead'][normalize-space()='Accepted']/following-sibling::div[1]/text()")
    docs = []
    for tr in doc.xpath("//table[@class='tableFile']//tr[td]"):
        tds = tr.xpath("./td")
        name = tds[2].xpath("string(.//a)").strip()
        if name:  # some rows (e.g. the complete submission text) have no linked file
            docs.append((tds[3].text_content().strip(), name))
    return (pd.Timestamp(accepted[0].strip()) if accepted else None), docs


def pick_exhibit(docs, primary: str) -> tuple[str, str]:
    for typ, name in docs:
        if typ.startswith("EX-99"):
            return typ, name
    return next((t for t, n in docs if n == primary), "8-K"), primary


def load_manifest(root: Path) -> pd.DataFrame:
    path = root / "filings.parquet"
    return pd.read_parquet(path) if path.exists() else pd.DataFrame(columns=COLUMNS)


def save_manifest(root: Path, rows: dict):
    df = pd.DataFrame(list(rows.values()), columns=COLUMNS)
    tmp = root / "filings.parquet.tmp"
    df.to_parquet(tmp, index=False)
    os.replace(tmp, root / "filings.parquet")  # atomic: a kill mid-write keeps the old manifest


def get_json(client: Client, url: str) -> dict:
    r = client.get(url)
    r.raise_for_status()
    return r.json()


def list_filings(client: Client, ticker: str, cik: int, since: str) -> list[dict]:
    out = []
    for c in [cik, *OLD_CIKS.get(norm_ticker(ticker), [])]:
        js = get_json(client, f"{SUBMISSIONS}CIK{c:010d}.json")
        rows = parse_submissions(js, since)
        for name in older_pages(js, since):
            rows += parse_submissions(get_json(client, SUBMISSIONS + name), since)
        out += [{**r, "ticker": ticker, "cik": c} for r in rows]
    return out


def fetch_filing(client: Client, root: Path, f: dict) -> dict:
    row = {c: f.get(c) for c in COLUMNS}
    base = f"{ARCHIVES}{f['cik']}/{f['accession'].replace('-', '')}/"
    try:
        r = client.get(f"{base}{f['accession']}-index.htm")
        r.raise_for_status()
        row["accepted_et"], docs = parse_index(r.text)
        row["exhibit_type"], row["exhibit_file"] = pick_exhibit(docs, f["primary"])
        if not row["exhibit_file"]:
            raise ValueError("no exhibit file")
        r = client.get(base + row["exhibit_file"])
        r.raise_for_status()
        path = root / "raw" / str(f["cik"]) / f"{f['accession']}.html.gz"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(gzip.compress(r.content))
        row["status"] = "ok"
    except Exception as e:  # recorded, retried on the next run
        row["status"] = f"error: {type(e).__name__}: {e}"[:200]
    row["fetched_at"] = pd.Timestamp.now("UTC")
    return row


def fetch(client: Client, tickers: list[str], ciks: dict[str, int], since: str, root: Path) -> pd.DataFrame:
    root.mkdir(parents=True, exist_ok=True)
    rows = {r["accession"]: r for r in load_manifest(root).to_dict("records")}
    todo = [t for t in tickers if norm_ticker(t) in ciks]
    for t in sorted(set(tickers) - set(todo)):
        print(f"unmapped ticker: {t}", file=sys.stderr)
    def listed(t):
        try:
            return list_filings(client, t, ciks[norm_ticker(t)], since)
        except Exception as e:  # one bad ticker must not stop the run
            print(f"listing failed: {t}: {e}", file=sys.stderr)
            return []

    (root / "ciks.json").write_text(json.dumps(ciks))  # lets `gaps` map tickers to CIKs offline
    with ThreadPoolExecutor(WORKERS) as pool:
        # shortcut: filings of tickers sharing a CIK (GOOG/GOOGL) keep the first ticker only, join on cik downstream
        pending = {}
        for fl in pool.map(listed, todo):
            for f in fl:
                pending.setdefault(f["accession"], f)
    pending = [f for a, f in pending.items() if rows.get(a, {}).get("status") != "ok"]
    print(f"{len(pending)} filings to fetch", file=sys.stderr)
    done = 0
    pool = ThreadPoolExecutor(WORKERS)
    futs = [pool.submit(fetch_filing, client, root, f) for f in pending]
    try:
        for fut in as_completed(futs):
            row = fut.result()
            rows[row["accession"]] = row
            done += 1
            if done % SAVE_EVERY == 0:
                save_manifest(root, rows)
                print(f"{done}/{len(pending)}", file=sys.stderr)
    finally:  # also on Ctrl-C: drop the queue, keep what finished
        pool.shutdown(wait=True, cancel_futures=True)
        for fut in futs:
            if fut.done() and not fut.cancelled() and fut.exception() is None:
                rows[fut.result()["accession"]] = fut.result()
        save_manifest(root, rows)
    return load_manifest(root)


def company_ciks(client: Client) -> dict[str, int]:
    js = get_json(client, "https://www.sec.gov/files/company_tickers.json")
    return {norm_ticker(v["ticker"]): v["cik_str"] for v in js.values()}


def universe() -> list[str]:
    import dw

    conn = dw.connect()
    conn.read_only = True
    with conn:
        return [r[0] for r in conn.execute("select ticker from raw.company_profile where in_universe order by ticker")]


def gaps(root: Path, tickers: list[str]) -> list[str]:
    """Tickers with no CIK in the manifest, or whose CIKs' first 8-K comes over 18 months after the manifest's earliest (a likely CIK change)."""
    m = load_manifest(root)
    cutoff = (pd.Timestamp(m.filing_date.min()) + pd.DateOffset(months=18)).strftime("%Y-%m-%d")
    first = m.groupby("cik").filing_date.min()
    mapped = json.loads((root / "ciks.json").read_text()) if (root / "ciks.json").exists() else {}
    own = m.groupby("ticker").cik.unique()

    def ciks_of(t):
        n = norm_ticker(t)
        return {int(c) for c in own.get(t, [])} | set(OLD_CIKS.get(n, [])) | ({mapped[n]} if n in mapped else set())

    return [t for t in tickers if min((first.get(c, "9999") for c in ciks_of(t)), default="9999") > cutoff]


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("fetch")
    p.add_argument("--tickers")
    p.add_argument("--since", default="2015-01-01")
    sub.add_parser("gaps")
    a = ap.parse_args()
    if a.cmd == "gaps":
        print("\n".join(gaps(cache_dir(), universe())))
        return
    client = Client()
    tickers = a.tickers.split(",") if a.tickers else universe()
    t0 = time.time()
    df = fetch(client, tickers, company_ciks(client), a.since, cache_dir())
    print(f"{len(df)} filings, {(df.status == 'ok').sum()} ok, {time.time() - t0:.0f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
