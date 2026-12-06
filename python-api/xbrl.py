"""SEC companyfacts fetcher and quarterly revenue: one request per CIK, extract a fixed tag list, discard the raw JSON.

    python xbrl.py fetch [--tickers A,B]
    python xbrl.py show --tickers A,B     # last 8 quarterly revenues per ticker

Cache under XBRL_CACHE_DIR (default data/xbrl): `cik/{cik}.parquet` per CIK (resume) and `xbrl.parquet`, the long frame
(ticker, cik, tag, fy, fp, form, start, end, val, filed, accn).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import pandas as pd

import edgar

RATE = 1  # the 8-K fetch holds 8 req/s of the SEC's 10; this one stays at 1
WORKERS = 4  # the files are large, so a few in flight keep the 1/s limiter, not the download, as the pace
URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{:010d}.json"
REVENUE = ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
           "RevenueFromContractWithCustomerIncludingAssessedTax"]  # priority order
TAGS = REVENUE + ["NetIncomeLoss", "NetCashProvidedByUsedInOperatingActivities", "Assets", "GrossProfit",
                  "PaymentsForRepurchaseOfCommonStock"]
COLUMNS = ["cik", "tag", "fy", "fp", "form", "start", "end", "val", "filed", "accn"]
QUARTER_DAYS, YEAR_DAYS = (80, 100), (350, 380)  # duration of a 3-month and a 12-month period, 52/53-week years included


def cache_dir() -> Path:
    return Path(os.environ.get("XBRL_CACHE_DIR") or Path(__file__).parent / "data" / "xbrl")


def extract(js: dict, cik: int) -> pd.DataFrame:
    """Long frame of the fixed tags' USD facts."""
    rows = []
    for tag in TAGS:
        for f in js.get("facts", {}).get("us-gaap", {}).get(tag, {}).get("units", {}).get("USD", []):
            rows.append({"cik": cik, "tag": tag, **{k: f.get(k) for k in COLUMNS[2:] if k != "val"}, "val": f["val"]})
    df = pd.DataFrame(rows, columns=COLUMNS)
    for c in ("start", "end", "filed"):
        df[c] = pd.to_datetime(df[c])
    df["fy"] = pd.to_numeric(df.fy).astype("Int64")
    df["val"] = df.val.astype(float)
    return df.drop_duplicates().reset_index(drop=True)


def fetch_cik(client: edgar.Client, root: Path, cik: int) -> int:
    r = client.get(URL.format(cik))
    if r.status_code == 404:  # no XBRL facts for this CIK: cache the emptiness so a resume skips it
        df = extract({}, cik)
    else:
        r.raise_for_status()
        df = extract(r.json(), cik)
    path = root / "cik" / f"{cik}.parquet"
    tmp = path.with_suffix(".tmp")
    df.to_parquet(tmp, index=False)
    os.replace(tmp, path)  # atomic: a kill mid-write leaves no half file for a resume to trust
    return len(df)


def combine(root: Path) -> pd.DataFrame:
    """xbrl.parquet from the per-CIK files, one copy per ticker that maps to the CIK."""
    m = json.loads((root / "ciks.json").read_text())
    parts = [pd.read_parquet(p).assign(ticker=t) for t, ciks in m.items() for c in ciks
             if (p := root / "cik" / f"{c}.parquet").exists()]
    df = pd.concat(parts, ignore_index=True)[["ticker", *COLUMNS]] if parts else pd.DataFrame(columns=["ticker", *COLUMNS])
    df.to_parquet(root / "xbrl.parquet", index=False)
    return df


def fetch(client: edgar.Client, tickers: list[str], ciks: dict[str, int], root: Path) -> pd.DataFrame:
    (root / "cik").mkdir(parents=True, exist_ok=True)
    mapped = json.loads((root / "ciks.json").read_text()) if (root / "ciks.json").exists() else {}
    for t in tickers:
        n = edgar.norm_ticker(t)
        if n in ciks:
            mapped[t] = [ciks[n], *edgar.OLD_CIKS.get(n, [])]
        else:
            print(f"unmapped ticker: {t}", file=sys.stderr)
    (root / "ciks.json").write_text(json.dumps(mapped))
    todo = sorted({c for t in tickers for c in mapped.get(t, []) if not (root / "cik" / f"{c}.parquet").exists()})
    print(f"{len(todo)} CIKs to fetch", file=sys.stderr)
    pool = ThreadPoolExecutor(WORKERS)
    futs = {pool.submit(fetch_cik, client, root, c): c for c in todo}
    try:
        for i, fut in enumerate(as_completed(futs), 1):
            try:
                fut.result()
            except Exception as e:  # one bad CIK must not stop the run; the next run retries it
                print(f"failed: CIK {futs[fut]}: {e}", file=sys.stderr)
            if i % 25 == 0:
                print(f"{i}/{len(todo)}", file=sys.stderr)
    finally:  # also on Ctrl-C: drop the queue, keep what finished
        pool.shutdown(wait=True, cancel_futures=True)
    return combine(root)


def first_filed(r: pd.DataFrame) -> pd.DataFrame:
    """One row per ticker and period end (ends within 5 days are one period): the earliest `filed`, ties to the higher-priority tag."""
    r = r.sort_values(["ticker", "end"])
    period = ((r.end.diff() > pd.Timedelta(days=5)) | (r.ticker != r.ticker.shift())).cumsum()
    return r.assign(period=period).sort_values(["filed", "prio"]).drop_duplicates("period").drop(columns="period")


def quarterly_revenue(long: pd.DataFrame) -> pd.DataFrame:
    """ticker, start, end, rev, filed, tag, derived per fiscal quarter, as first reported.

    3-month rows of 10-Q/10-K filings; per period the earliest `filed` wins, ties go to the higher-priority tag, so a
    restatement or a later re-tagging never replaces what was known at the time. Q4 = FY - (Q1+Q2+Q3) when no 3-month row
    exists and the year and the three quarters share a tag."""
    cols = ["ticker", "start", "end", "rev", "filed", "tag", "derived"]
    if long.empty:
        return pd.DataFrame(columns=cols)
    r = long[long.tag.isin(REVENUE) & long.form.str.startswith("10-") & long.start.notna()].copy()
    r["prio"] = r.tag.map(REVENUE.index)
    r["days"] = (r.end - r.start).dt.days
    q = first_filed(r[r.days.between(*QUARTER_DAYS)]).assign(derived=False)
    out = [q]
    for t, years in first_filed(r[r.days.between(*YEAR_DAYS)]).groupby("ticker"):
        tq = q[q.ticker == t]
        for y in years.itertuples():
            if (tq.end - y.end).abs().le(pd.Timedelta(days=3)).any():
                continue
            inside = tq[(tq.start >= y.start) & (tq.end < y.end)]
            if len(inside) != 3 or not 80 <= (y.end - inside.end.max()).days <= 105 or (inside.tag != y.tag).any():
                continue  # a re-tagged year would subtract unlike figures
            out.append(pd.DataFrame([{"ticker": t, "start": inside.end.max() + pd.Timedelta(days=1), "end": y.end,
                                      "val": y.val - inside.val.sum(), "filed": max(y.filed, inside.filed.max()),
                                      "tag": y.tag, "derived": True}]))
    df = pd.concat(out, ignore_index=True).rename(columns={"val": "rev"})
    return df[cols].sort_values(["ticker", "end"]).reset_index(drop=True)


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("fetch", "show"):
        sub.add_parser(name).add_argument("--tickers")
    a = ap.parse_args()
    if a.cmd == "show" and not a.tickers:
        ap.error("show needs --tickers")
    root = cache_dir()
    tickers = a.tickers.split(",") if a.tickers else None
    if a.cmd == "show":
        q = quarterly_revenue(pd.read_parquet(root / "xbrl.parquet"))
        for t in tickers:
            print(f"\n{t}\n{q[q.ticker == t].tail(8)[['end', 'rev', 'filed', 'tag', 'derived']].to_string(index=False)}")
        return
    client = edgar.Client(limiter=edgar.Limiter(rate=RATE))
    t0 = time.time()
    df = fetch(client, tickers or edgar.universe(), edgar.company_ciks(client), root)
    print(f"{len(df)} rows, {df.ticker.nunique()} tickers, {time.time() - t0:.0f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
