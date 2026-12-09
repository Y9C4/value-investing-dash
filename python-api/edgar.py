"""EDGAR 8-K fetcher and cache: filing list per ticker, then the EX-99 exhibit (or the primary document) of each.

    python edgar.py fetch [--tickers A,B] [--since 2015-01-01]
    python edgar.py text    # text.parquet: first 400 words of each cached exhibit, with LM tone of the lead and of the first 20k words

Cache under EDGAR_CACHE_DIR (default data/edgar): `filings.parquet` manifest and `raw/{cik}/{accession}.html.gz`.
"""

from __future__ import annotations

import argparse
import gzip
import json
import logging
import os
import re
import sys
import threading
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed
from datetime import date
from pathlib import Path

import pandas as pd
import requests
from lxml import html as lxml_html

import tone

RATE = 8  # SEC allows 10/s; leave headroom
PAUSE = 600  # seconds to back off after a 403/429
WORKERS = 10  # enough in-flight requests for the limiter, not latency, to set the pace
SAVE_EVERY = 200
BODY_WORDS = 20_000
TEXT_CHUNK = 5000  # docs per manifest-style save of text.parquet
NOT_TEXT = (".pdf", ".jpg", ".jpeg", ".png", ".gif", ".tif", ".tiff")
EXTRACT_VERSION = 3  # bump when text extraction changes: build_text redoes rows of another version
PICK_VERSION = 2  # manifest rows picked by the PDF-avoiding pick_exhibit
NUMBER = re.compile(r"\d+(\.\d+)?")
SAFE_HARBOUR = re.compile(r"forward[-\u2010-\u2014\s]?looking\s+statements?|safe\s+harbou?r", re.I)
CELLS = ("td", "th")
BLOCKS = ("p", "div", "tr", "li", "table", "h1", "h2", "h3", "h4", "h5", "h6")
SUBMISSIONS = "https://data.sec.gov/submissions/"
ARCHIVES = "https://www.sec.gov/Archives/edgar/data/"
# tickers whose filings sit partly under an earlier CIK (company_tickers.json only gives the current one)
OLD_CIKS = {"XOM": [34088]}
COMPANYFACTS = "https://data.sec.gov/api/xbrl/companyfacts/"
COVER_FORMS = {"10-K", "10-K/A", "10-KT", "10-Q", "10-Q/A"}
SHARES_RATE = 5  # the service's own cap, below the SEC's 10/s
SHARES_SCALE = 100  # XBRL US DQC.US.0095: cover and balance-sheet counts further apart than this are a scaling error
SHARES_MAX_AGE = 400  # days: an older count is no better than none
SHARES_MISMATCH = 0.10  # price x count against Yahoo's market cap; logged, never corrected
SPLITS = (2, 3, 4, 5, 10, 20, 1.5)  # ratios a new count may differ from the stored one by: split or reverse split
SHARES_WINDOW = 130  # warehouse.spec.shares_window_days
log = logging.getLogger(__name__)
COLUMNS = ["ticker", "cik", "accession", "form", "filing_date", "acceptance_raw", "accepted_et",
           "items", "exhibit_type", "exhibit_file", "fetched_at", "status", "pick_version"]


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
    ex = [(t, n) for t, n in docs if t.startswith("EX-99")]
    if ex:  # a readable exhibit beats an earlier PDF/image one
        return next(((t, n) for t, n in ex if not n.lower().endswith(NOT_TEXT)), ex[0])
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
    row["pick_version"] = PICK_VERSION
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
    def stale(r):  # ok rows with a PDF/image exhibit picked before pick_exhibit preferred text: re-pick once
        v = r.get("pick_version")
        return str(r.get("exhibit_file")).lower().endswith(NOT_TEXT) and (pd.isna(v) or v < PICK_VERSION)

    pending = [f for a, f in pending.items() if rows.get(a, {}).get("status") != "ok" or stale(rows[a])]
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


def latest_count(facts: dict, ns: str, tag: str) -> tuple[float, str, str, int] | None:
    """Newest dimensionless count (sum, end, filed, values) by (end, filed); values one filing reports for that end are classes and sum.

    Not xbrl.first_filed, which keeps the earliest filing per period: right for restated revenue, wrong here."""
    rows = [f for f in facts.get(ns, {}).get(tag, {}).get("units", {}).get("shares", [])
            if f.get("form") in COVER_FORMS and f["val"] > 0]
    if not rows:
        return None
    end, filed, accn = max((f["end"], f["filed"], f["accn"]) for f in rows)
    vals = [f["val"] for f in rows if f["end"] == end and f["accn"] == accn]
    return sum(vals), end, filed, len(vals)


def cover_from_filing(text: str) -> tuple[float, str, int] | None:
    """(sum, date, classes) of the cover counts in a filing's inline XBRL, for the newest date.

    companyfacts leaves per-class (dimensional) facts out, so a multi-class filer's cover is read here.
    Counts of other registrants in a combined filing (LegalEntityAxis) are not this company's shares.
    shortcut: regex over `ix:nonFraction`, not an XBRL parser; an odd number format is skipped, upgrade if one matters."""
    found = {}
    for m in re.finditer(r'<ix:nonFraction\b([^>]*name="dei:EntityCommonStockSharesOutstanding"[^>]*)>(.*?)</ix:nonFraction>',
                         text, re.S | re.I):
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        digits = re.sub(r"[^\d.]", "", re.sub(r"<[^>]+>", "", m.group(2)))
        ctx = re.search(rf'<xbrli:context id="{re.escape(attrs.get("contextRef", ""))}"[^>]*>((?:(?!</xbrli:context>).)*)',
                        text, re.S | re.I)
        day = ctx and re.search(r"<xbrli:instant>([^<]+)</xbrli:instant>", ctx.group(1))
        axes = ctx and tuple(re.findall(r'dimension="([^"]+)">([^<]+)<', ctx.group(1)))
        if digits and day and all(axis != "dei:LegalEntityAxis" for axis, _ in axes):
            found[day.group(1).strip(), axes] = float(digits) * 10 ** int(attrs.get("scale", 0))  # a fact can repeat
    if not found:
        return None
    day = max(d for d, _ in found)
    counts = [v for (d, _), v in found.items() if d == day]
    return sum(counts), day, len(counts)


def latest_filing(client: Client, cik: int) -> tuple[str, str, str] | None:
    """(filing date, accession, primary document) of the newest 10-K or 10-Q."""
    rec = get_json(client, f"{SUBMISSIONS}CIK{cik:010d}.json")["filings"]["recent"]
    return max(((rec["filingDate"][i], rec["accessionNumber"][i], rec["primaryDocument"][i])
                for i, form in enumerate(rec["form"]) if form in ("10-K", "10-Q")), default=None)


def sec_shares(client: Client, cik: int) -> tuple[float, str, str, int] | None:
    """(shares, as-of date, source, classes) from SEC filings; raises ValueError when the two counts disagree beyond a scaling error.

    1. dei cover-page count: companyfacts, unless a newer 10-K/10-Q exists than the one it comes from (multi-class
       filers tag dimensionally, so companyfacts holds nothing or an old stray): then that filing's own XBRL.
    2. us-gaap balance-sheet count, dated at its filing, used only without a cover count."""
    facts = get_json(client, f"{COMPANYFACTS}CIK{cik:010d}.json").get("facts", {})
    cover = latest_count(facts, "dei", "EntityCommonStockSharesOutstanding")
    filing = latest_filing(client, cik)
    if filing and (not cover or filing[0] > cover[2]):
        got = cover_from_filing(client.get(f"{ARCHIVES}{cik}/{filing[1].replace('-', '')}/{filing[2]}").text)
        cover = (got[0], got[1], filing[0], got[2]) if got else cover
    cover = cover and (cover[0], cover[1], "cover page", cover[3])
    balance = latest_count(facts, "us-gaap", "CommonStockSharesOutstanding")
    if cover and balance and not 1 / SHARES_SCALE <= cover[0] / balance[0] <= SHARES_SCALE:
        raise ValueError(f"cover count {cover[0]:,.0f} and balance-sheet count {balance[0]:,.0f} are over {SHARES_SCALE}x apart")
    return cover or (balance and (balance[0], balance[2], "balance sheet", balance[3]))


def plausible(new: float, stored: float) -> bool:
    """A count within SHARES_MISMATCH of the stored one, or a split ratio away (to 2%) from it."""
    ratio = new / stored
    return abs(ratio - 1) <= SHARES_MISMATCH or any(abs(ratio / s - 1) <= 0.02 or abs(ratio * s - 1) <= 0.02 for s in SPLITS)


def fallback_shares(stale: dict[str, tuple[date, float] | None], vendor: dict[str, dict],
                    today: date) -> tuple[list[tuple], list[str]]:
    """(ticker, date, shares) rows and notes for tickers whose newest stored count (`stale`: date, shares; None if
    none) is old.

    SEC filings first; Yahoo's `info` counts only when SEC gave nothing. Any count that disagrees with the stored
    one by more than 10% and not by a split is dropped (an unlisted class that converts at a ratio: ERIE, where
    Yahoo's sharesOutstanding is Class A alone and impliedSharesOutstanding the total). A row is kept only if dated
    after the stored one, so a Yahoo row is never overwritten and a rerun adds nothing. Flags are notes."""
    rows, notes = [], []

    def flag(msg):
        notes.append(msg)
        log.warning(msg)

    try:
        client = Client(limiter=Limiter(SHARES_RATE))
        ciks = company_ciks(client)
    except Exception as exc:  # noqa: BLE001 - SEC_USER_AGENT unset or SEC unreachable: Yahoo's counts only
        log.warning("share counts without SEC: %s", exc)
        client, ciks = None, {}
    for ticker, newest in stale.items():
        stored, stored_shares = newest or (None, None)
        info, got = vendor.get(ticker) or {}, None
        if client and (cik := ciks.get(norm_ticker(ticker))):
            try:
                got = sec_shares(client, cik)
            except Exception as exc:  # noqa: BLE001 - one ticker must not stop the rest
                flag(f"{ticker}: SEC share count unusable: {exc}")
        if got and (today - date.fromisoformat(got[1])).days > SHARES_MAX_AGE:
            flag(f"{ticker}: SEC count dated {got[1]} is over {SHARES_MAX_AGE} days old")
            got = None
        cands = [(got[0], date.fromisoformat(got[1]), f"SEC {got[2]}", got[3])] if got else []
        cands += [(info[k], today, name, 1) for k, name in (("shares", "Yahoo info"), ("implied", "Yahoo impliedSharesOutstanding"))
                  if info.get(k)]
        pick = None
        for cand in cands:
            if stored_shares and not plausible(cand[0], stored_shares):
                flag(f"{ticker}: {cand[2]} count disagrees with vendor by {cand[0] / stored_shares - 1:+.1%}, not written")
            else:
                pick = cand
                break
        if not pick:
            flag(f"{ticker}: no usable share count from SEC or Yahoo")
            continue
        shares, as_of, source, classes = pick
        if stored and as_of <= stored:
            flag(f"{ticker}: {source} count dated {as_of} is not newer than the stored {stored}, skipped")
            continue
        if classes > 1:
            flag(f"{ticker}: {classes} classes summed ({shares:,.0f}) and priced at this class: approximate")
        if source.startswith("Yahoo imp"):
            flag(f"{ticker}: Yahoo impliedSharesOutstanding used (includes convertibles)")
        if info.get("cap") and info.get("price") and abs(shares * info["price"] / info["cap"] - 1) > SHARES_MISMATCH:
            flag(f"{ticker}: {source} count x price is {shares * info['price'] / info['cap'] - 1:+.0%} against Yahoo's market cap")
        if (today - as_of).days >= SHARES_WINDOW:
            flag(f"{ticker}: count dated {as_of} is outside the {SHARES_WINDOW}-day window and will not value the stock")
        rows.append((ticker, as_of, float(shares)))
    return rows, notes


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


def _drop_number_tables(doc):
    for t in doc.xpath("//table"):
        text = t.text_content()
        digits = sum(c.isdigit() for c in text)
        letters = sum(c.isalpha() for c in text)  # symbols and commas don't dilute the ratio
        cells = [re.sub(r"[\s$,()%\u2014\u2013-]", "", c.text_content()) for c in t.xpath(".//td|.//th")]
        cells = [c for c in cells if c]  # a "$" or empty cell is layout, not a figure
        numeric = sum(bool(NUMBER.fullmatch(c)) for c in cells)
        if (digits and digits / (digits + letters) > 0.5) or (cells and numeric / len(cells) > 0.4):
            t.drop_tree()


def doc_text(raw: bytes, exhibit_file: str) -> str | None:
    """Narrative text with paragraphs separated by blank lines, or None for a non-text exhibit.

    Number tables are dropped, and so is everything from the first safe-harbour paragraph in the last 40%."""
    name = exhibit_file.lower()
    if name.endswith(NOT_TEXT):
        return None
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        text = raw.decode("cp1252", "replace")
    text = re.sub(r"(?is)\A\ufeff?\s*<DOCUMENT>.*?<TEXT>|</TEXT>\s*(</DOCUMENT>)?\s*\Z", "", text)  # SGML wrapper
    if not name.endswith(".txt"):
        text = re.sub(r"\A\s*<\?xml[^>]*\?>", "", text)  # lxml rejects a str with an encoding declaration
        try:
            doc = lxml_html.fromstring(text)
        except Exception:  # empty or unparseable document
            return ""
        # head/title and hidden iXBRL headers are metadata, not narrative
        for el in doc.xpath("//head|//script|//style|//title|//*[name()='ix:header']"
                            "|//*[contains(translate(@style,' ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'display:none')]"):
            el.drop_tree()
        _drop_number_tables(doc)
        for el in doc.iter(*BLOCKS, *CELLS, "br"):
            sep = "\n" if el.tag == "br" else " " if el.tag in CELLS else "\n\n"
            el.text = (sep if el.tag != "br" else "") + (el.text or "")
            el.tail = sep + (el.tail or "")
        text = doc.text_content()
    text = re.sub(r"[^\S\n]+", " ", text)  # spaces, tabs, nbsp
    paras = [" ".join(p.split()) for p in re.split(r"\n\s*\n", text)]
    paras = [p for p in paras if p]
    total, seen = sum(map(len, paras)), 0
    for i, p in enumerate(paras):
        if seen >= 0.6 * total and SAFE_HARBOUR.search(p):
            paras = paras[:i]
            break
        seen += len(p)
    return "\n\n".join(paras)


def lead(text: str, n: int = 400) -> str:
    return " ".join(text.split()[:n])


def strip_cover(text: str) -> str:
    """Primary-document 8-K: from the first Item heading after the cover page to the SIGNATURE heading."""
    d = re.search(r"date of report", text, re.I)
    m = re.compile(r"Item\s+\d\.\d{2}", re.I).search(text, d.end() if d else 0)
    if not m:
        return text
    sig = re.compile(r"\bSIGNATURES?\b").search(text, m.end())  # upper case only: body prose says "signature"
    return text[m.start():sig.start() if sig else None].strip()


def strip_label(text: str) -> str:
    return re.sub(r"(?i)\A\s*exhibit\s+99(\.\d+)?\b[\s.:-]*", "", text)


def norm_exhibit(t: str) -> str:
    m = re.match(r"EX-99(?:\.+0*(\d+))?", t or "")
    return t if not m else "EX-99" + (f".{m[1]}" if m[1] else "")


LM = None


def _init(lm):
    global LM
    LM = lm


def _text_row(args):
    path, row = args
    try:
        raw = gzip.decompress(Path(path).read_bytes())
        text = doc_text(raw, row["exhibit_file"]) or ""
        text = strip_cover(text) if row["exhibit_type"] == "8-K" else strip_label(text)
        n = len(text.split())
        head = lead(text)
        a, b = tone.score(head, LM), tone.score(lead(text, BODY_WORDS), LM)
        empty = n == 0  # no text, no tone: NaN rather than a neutral 0.0
        nan = float("nan")
        return {**row, "extract_version": EXTRACT_VERSION, "n_words": n, "lead": head,
                **{k: a[k] for k in ("pos", "neg", "unc")},
                **{k: nan if empty else a[k] for k in ("tone", "neg_share")},
                "tone_body": nan if empty else b["tone"], "neg_share_body": nan if empty else b["neg_share"]}
    except Exception as e:  # not recorded, so the next run retries it
        print(f"text failed: {row['accession']}: {e}", file=sys.stderr)


def build_text(root: Path, workers: int | None = None, lm=None) -> pd.DataFrame:
    """Add rows to `text.parquet` for manifest rows with status ok that it lacks or has from another
    EXTRACT_VERSION (atomic write per chunk)."""
    out = root / "text.parquet"
    done = pd.read_parquet(out).drop(columns="body", errors="ignore") if out.exists() else pd.DataFrame()
    if "extract_version" in done:
        done = done[done.extract_version == EXTRACT_VERSION]
    else:
        done = done.iloc[0:0]
    m = load_manifest(root)
    m = m[(m.status == "ok") & ~m.accession.isin(done.get("accession", []))]
    jobs = [(root / "raw" / str(r.cik) / f"{r.accession}.html.gz",
             {"accession": r.accession, "cik": r.cik, "ticker": r.ticker, "exhibit_file": r.exhibit_file,
              "exhibit_type": norm_exhibit(r.exhibit_type),
              "day0": tone.day0_date(r.accepted_et) if pd.notna(r.accepted_et) else pd.NaT})
            for r in m.itertuples()]
    lm = lm or tone.load_lm()
    workers = workers or os.cpu_count() or 1
    pool = ProcessPoolExecutor(workers, initializer=_init, initargs=(lm,)) if workers > 1 else None
    if pool is None:
        _init(lm)
    try:
        for i in range(0, len(jobs), TEXT_CHUNK):
            chunk = jobs[i:i + TEXT_CHUNK]
            rows = pool.map(_text_row, chunk, chunksize=50) if pool else map(_text_row, chunk)
            new = pd.DataFrame([r for r in rows if r]).drop(columns="exhibit_file", errors="ignore")
            done = pd.concat([done, new], ignore_index=True)
            done.to_parquet(root / "text.parquet.tmp", index=False)
            os.replace(root / "text.parquet.tmp", out)  # atomic
            print(f"{min(i + TEXT_CHUNK, len(jobs))}/{len(jobs)}", file=sys.stderr)
    finally:
        if pool:
            pool.shutdown(cancel_futures=True)
    return done


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("fetch")
    p.add_argument("--tickers")
    p.add_argument("--since", default="2015-01-01")
    sub.add_parser("gaps")
    sub.add_parser("text")
    a = ap.parse_args()
    if a.cmd == "text":
        t0 = time.time()
        df = build_text(cache_dir())
        print(f"{len(df)} rows, {time.time() - t0:.0f}s", file=sys.stderr)
        return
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
