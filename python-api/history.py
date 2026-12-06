"""Free history extension, research only: 2008-2014 prices, 8-K Item 2.02 report dates and SRW SUE events. Writes no DB rows.

    python history.py prices        yfinance -> yf/, prices_pre2015.parquet, dividends_pre2015.parquet
    python history.py report-dates  EDGAR Item 2.02 8-Ks -> report_dates.parquet
    python history.py eps           companyfacts EPS -> eps_q.parquet, events_srw.parquet
    python history.py check         stitch, 2.02 vs raw.earnings, SUE vs analyst surprise

Cache under HISTORY_DIR (default data/history), each command resumable. The DB (DATABASE_URL) is only read.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction
from pathlib import Path

import numpy as np
import pandas as pd

import edgar
import event_drift as ed

BENCH = "^GSPC"
START, END = "2008-12-01", "2015-01-07"  # end is exclusive: last overlap session is 2015-01-06
DB_FIRST = pd.Timestamp("2015-01-02")  # raw.daily_prices starts here
OVERLAP = ("2015-01-02", "2015-01-06")
CHUNK, CHUNK_SLEEP, RETRIES = 50, 2, 4
ZERO_VOLUME_SHARE = 0.5  # a reused ticker carries another security's prices
OVERLAP_TOL = 0.01
SINCE = "2005-01-01"  # `items` is reliable from 2005
EXTRA_OLD_CIKS = {"ORCL": [777676], "ETN": [31277], "VMC": [103973]}  # edgar.OLD_CIKS has XOM only
WORKERS, RATE = 6, 8
REFRESH_DAYS = 7  # a cached submissions file older than this is fetched again
EPS_TAGS = ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted", "EarningsPerShareBasic"]
EPS_COLS = ["cik", "tag", "fy", "fp", "form", "start", "end", "val", "filed", "accn"]
QUARTER_DAYS, NINE_M_DAYS, YEAR_DAYS = (80, 100), (260, 290), (350, 380)
JOIN_DAYS = (10, 75)  # days from period end to its 2.02
SUE_WINDOW, SUE_MIN = 8, 6
EPS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{:010d}.json"


def root() -> Path:
    return Path(os.environ.get("HISTORY_DIR") or Path(__file__).parent / "data" / "history")


def atomic(df: pd.DataFrame, path: Path, index: bool = False):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    df.to_parquet(tmp, index=index)
    os.replace(tmp, path)  # a kill mid-write leaves no half file for a resume to trust


def atomic_text(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(text)
    os.replace(tmp, path)


def manifest_read(r: Path) -> dict:
    p = r / "manifest.json"
    return json.loads(p.read_text()) if p.exists() else {}


def manifest_update(r: Path, key: str, value: dict):
    m = manifest_read(r)
    m[key] = {**value, "built": pd.Timestamp.now("UTC").isoformat()}
    atomic_text(r / "manifest.json", json.dumps(m, indent=1, default=str))


def read_db(query: str, params: tuple | None = None) -> list[tuple]:
    import dw

    with dw.connect() as conn:
        conn.read_only = True
        return dw.query(conn, query, params)


def tickers_of(r: Path) -> list[str]:
    p = r / "universe.json"
    if not p.exists():
        atomic_text(p, json.dumps(edgar.universe()))
    return json.loads(p.read_text())


def ciks_of(r: Path, tickers: list[str]) -> dict[str, list[int]]:
    """ticker -> [current CIK, *old CIKs] for `tickers`.

    ciks.json caches the current CIK per ticker ([] when SEC has none); only tickers missing from it are looked up,
    so a changed universe is picked up. Unmapped tickers are printed on every call."""
    p = r / "ciks.json"
    cache = json.loads(p.read_text()) if p.exists() else {}
    if missing := [t for t in tickers if t not in cache]:
        m = edgar.company_ciks(edgar.Client(limiter=edgar.Limiter(rate=RATE)))
        cache |= {t: [m[edgar.norm_ticker(t)]] if edgar.norm_ticker(t) in m else [] for t in missing}
        atomic_text(p, json.dumps(cache))
    for t in tickers:
        if not cache[t]:
            print(f"unmapped ticker: {t}", file=sys.stderr)
    return {t: [cache[t][0], *edgar.OLD_CIKS.get(edgar.norm_ticker(t), []), *EXTRA_OLD_CIKS.get(t, [])]
            for t in tickers if cache[t]}


def download(tickers: list[str], start: str = START, end: str = END) -> pd.DataFrame:
    import yfinance as yf

    for a in range(RETRIES):
        try:
            return yf.download(tickers, start=start, end=end, auto_adjust=False, actions=True, group_by="ticker",
                               progress=False, threads=True)
        except Exception as e:
            print(f"yfinance retry {a + 1}: {e}", file=sys.stderr)
            time.sleep(5 * 2 ** a)
    raise RuntimeError("yfinance download failed")


def frames(df: pd.DataFrame, tickers: list[str]) -> dict[str, pd.DataFrame]:
    out = {}
    for t in tickers:
        f = df[t] if t in df.columns.get_level_values(0) else pd.DataFrame()
        f = f.dropna(subset=["Close"]) if "Close" in f else pd.DataFrame(columns=["Close"])
        f.index = pd.to_datetime(f.index).tz_localize(None)
        out[t] = f
    return out


def history_one(t: str) -> pd.DataFrame:
    """Single-ticker path for a ticker the batch call returned empty: Ticker.history takes another route on Yahoo."""
    import yfinance as yf

    for a in range(RETRIES):
        try:
            f = yf.Ticker(t).history(start=START, end=END, auto_adjust=False, actions=True)
            return frames(pd.concat({t: f}, axis=1), [t])[t]
        except Exception as e:
            print(f"{t}: yfinance retry {a + 1}: {e}", file=sys.stderr)
            time.sleep(5 * 2 ** a)
    return pd.DataFrame(columns=["Close"])


def has_rows(p: Path) -> bool:
    import pyarrow.parquet as pq

    return p.exists() and pq.ParquetFile(p).metadata.num_rows > 0


def fetch_prices(r: Path, tickers: list[str]) -> list[str]:
    """Download what has no non-empty file; returns the tickers Yahoo still has nothing for (never cached, so retried on resume)."""
    d = r / "yf"
    todo = [t for t in tickers if not has_rows(d / f"{t}.parquet")]
    print(f"{len(todo)} tickers to download", file=sys.stderr)
    empty = []
    for i in range(0, len(todo), CHUNK):
        chunk = todo[i:i + CHUNK]
        for t, f in frames(download(chunk), chunk).items():
            if f.empty:
                empty.append(t)
            else:
                atomic(f, d / f"{t}.parquet", index=True)
        print(f"{min(i + CHUNK, len(todo))}/{len(todo)}", file=sys.stderr)
        time.sleep(CHUNK_SLEEP)
    still = []
    for i in range(0, len(empty), CHUNK):  # rate-limited looks dead: batch again, then one by one
        chunk = empty[i:i + CHUNK]
        for t, f in frames(download(chunk), chunk).items():
            f = f if not f.empty else history_one(t)
            if f.empty:
                still.append(t)
                (d / f"{t}.parquet").unlink(missing_ok=True)  # a stale empty file from an older run
            else:
                atomic(f, d / f"{t}.parquet", index=True)
    print(f"no data from yfinance after retries: {len(still)} {still}", file=sys.stderr)
    return still


def stitch(t: str, f: pd.DataFrame, db: pd.DataFrame, n_sessions: int) -> tuple[str, dict]:
    """(class, info): class is full, partial or a drop reason; info has the pre-2015 frame and the rescale factors."""
    pre = f[f.index < DB_FIRST]
    if pre.empty:
        return "empty", {}
    if t != BENCH and (pre.Volume.fillna(0) == 0).mean() > ZERO_VOLUME_SHARE:
        return "zero_volume", {}
    both = f.join(db.rename(columns={"close": "db_close", "adj_close": "db_adj"}), how="inner")
    if both.empty:
        return "no_overlap", {}
    a, b = both.iloc[0], both.iloc[-1]
    if len(both) > 1:
        gap = abs((b.db_adj / a.db_adj) / (b["Adj Close"] / a["Adj Close"]) - 1)
        if not gap <= OVERLAP_TOL:
            return "overlap_mismatch", {}
    info = {"pre": pre, "fc": a.db_close / a.Close, "fa": a.db_adj / a["Adj Close"]}
    full = pre.index[0] <= pd.Timestamp(START) + pd.Timedelta(days=9) and len(pre) >= 0.95 * n_sessions
    return ("full" if full else "partial"), info


def build_prices(r: Path, tickers: list[str]) -> dict:
    rows = read_db("select ticker, date, close, adj_close from raw.daily_prices where date between %s and %s"
                   " and (ticker = %s or ticker in (select ticker from raw.company_profile where in_universe))",
                   (*OVERLAP, BENCH))
    db = pd.DataFrame(rows, columns=["ticker", "date", "close", "adj_close"])
    db["date"] = pd.to_datetime(db.date)
    n_sessions = int((pd.read_parquet(r / "yf" / f"{BENCH}.parquet").index < DB_FIRST).sum())
    px, divs, cls, dropped, partial, fcs, fas = [], [], {"full": 0, "partial": 0}, {}, {}, [], []
    for t in [*tickers, BENCH]:
        if not has_rows(r / "yf" / f"{t}.parquet"):
            dropped[t] = "no_data"
            continue
        f = pd.read_parquet(r / "yf" / f"{t}.parquet")
        c, info = stitch(t, f, db[db.ticker == t].set_index("date"), n_sessions)
        if c not in cls:
            dropped[t] = c
            continue
        cls[c] += 1
        pre = info["pre"]
        if c == "partial":
            partial[t] = str(pre.index[0].date())
        px.append(pd.DataFrame({"ticker": t, "date": pre.index, "close": pre.Close * info["fc"],
                                "adj_close": pre["Adj Close"] * info["fa"], "volume": pre.Volume}))
        fcs.append(info["fc"])
        fas.append(info["fa"])
        d = pre[pre.Dividends > 0]
        if t != BENCH and len(d):
            divs.append(pd.DataFrame({"ticker": t, "ex_date": d.index, "amount": d.Dividends}))
    atomic(pd.concat(px, ignore_index=True), r / "prices_pre2015.parquet")
    atomic(pd.concat(divs, ignore_index=True), r / "dividends_pre2015.parquet")
    q = lambda x: [round(v, 4) for v in np.quantile(x, [0, .01, .5, .99, 1])]
    rep = {**cls, "dropped": len(dropped), "dropped_tickers": dropped, "partial_tickers": partial,
           "factor_min_p1_median_p99_max": {"close": q(fcs), "adj_close": q(fas)},
           "factor_off_1pct": {"close": int((abs(np.array(fcs) - 1) > .01).sum()), "adj_close": int((abs(np.array(fas) - 1) > .01).sum())}}
    manifest_update(r, "prices", rep)
    return rep



def cik_reports(client: edgar.Client, r: Path, cik: int) -> pd.DataFrame:
    """Item 2.02 8-Ks of one CIK from its submissions JSON and older pages, cached per CIK for REFRESH_DAYS."""
    p = r / "sub" / f"{cik}.parquet"
    if p.exists() and time.time() - p.stat().st_mtime < REFRESH_DAYS * 86400:  # else newer filings are missed
        return pd.read_parquet(p)
    js = edgar.get_json(client, f"{edgar.SUBMISSIONS}CIK{cik:010d}.json")
    rows = edgar.parse_submissions(js, SINCE)
    for name in edgar.older_pages(js, SINCE):
        rows += edgar.parse_submissions(edgar.get_json(client, edgar.SUBMISSIONS + name), SINCE)
    df = pd.DataFrame([{"cik": cik, "accession": x["accession"], "filing_date": x["filing_date"],
                        "acceptance_raw": x["acceptance_raw"], "items": ",".join(x["items"])}
                       for x in rows if "2.02" in x["items"]],
                      columns=["cik", "accession", "filing_date", "acceptance_raw", "items"])
    atomic(df, p)
    return df


def dedupe_reports(df: pd.DataFrame) -> pd.DataFrame:
    """One row per ticker and filing date: the earliest accepted."""
    df = df.assign(filing_date=pd.to_datetime(df.filing_date))
    return df.sort_values(["ticker", "filing_date", "acceptance_raw"]).drop_duplicates(["ticker", "filing_date"]).reset_index(drop=True)


def thin_tickers(df: pd.DataFrame, tickers: list[str]) -> list[str]:
    """Tickers with fewer than 3 releases in some year of 2007-2013, including those with none in the whole span."""
    s = df[df.filing_date.between("2007-01-01", "2013-12-31")]
    per = s.groupby(["ticker", s.filing_date.dt.year]).size().unstack(fill_value=0)
    per = per.reindex(index=tickers, columns=range(2007, 2014), fill_value=0)
    return sorted(per.index[(per < 3).any(axis=1)])


def report_dates(r: Path, tickers: list[str]) -> pd.DataFrame:
    ciks = ciks_of(r, tickers)
    client = edgar.Client(limiter=edgar.Limiter(rate=RATE))

    def one(c):
        try:
            return cik_reports(client, r, c)
        except Exception as e:  # recorded below as a gap; the next run retries it
            print(f"failed: CIK {c}: {e}", file=sys.stderr)

    todo = sorted({c for cs in ciks.values() for c in cs})
    with ThreadPoolExecutor(WORKERS) as pool:
        got = dict(zip(todo, pool.map(one, todo)))
    parts = [got[c].assign(ticker=t) for t, cs in ciks.items() for c in cs if got[c] is not None]
    df = dedupe_reports(pd.concat(parts, ignore_index=True))[["ticker", "cik", "accession", "filing_date", "acceptance_raw", "items"]]
    atomic(df, r / "report_dates.parquet")
    thin = thin_tickers(df, list(ciks))
    manifest_update(r, "report_dates", {"rows": len(df), "tickers": int(df.ticker.nunique()), "pre2015": int((df.filing_date < DB_FIRST).sum()),
                                         "failed_ciks": [c for c in todo if got[c] is None], "tickers_with_a_thin_2007_2013_year": thin})
    return df



def extract_eps(js: dict, cik: int) -> pd.DataFrame:
    rows = []
    for tag in EPS_TAGS:
        for f in js.get("facts", {}).get("us-gaap", {}).get(tag, {}).get("units", {}).get("USD/shares", []):
            if str(f.get("form", "")) in ("10-Q", "10-K") and f.get("start"):
                rows.append({"cik": cik, "tag": tag, **{k: f.get(k) for k in EPS_COLS[2:] if k != "val"}, "val": f["val"]})
    df = pd.DataFrame(rows, columns=EPS_COLS)
    for c in ("start", "end", "filed"):
        df[c] = pd.to_datetime(df[c])
    return df.drop_duplicates().reset_index(drop=True)


def fetch_eps(client: edgar.Client, r: Path, cik: int):
    p = r / "eps_raw" / f"{cik}.parquet"
    if p.exists():
        return
    resp = client.get(EPS_URL.format(cik))
    if resp.status_code != 404:  # 404 = no XBRL facts: cached as empty
        resp.raise_for_status()
    atomic(extract_eps(resp.json() if resp.status_code != 404 else {}, cik), p)


def quarter_pairs(f: pd.DataFrame) -> pd.DataFrame:
    """end, eps, eps_py, filed, accn, tag, derived, basis_from per fiscal quarter of one CIK.

    EPS_q and EPS_{q-4} come from the same filing, so both are on one share basis (a later 10-Q restates for splits).
    Q4 (when the 10-K does not tag it) = FY - 9M YTD for the year and the year before, with both YTDs from the Q3 10-Q:
    a derived pair is valid only if no split fell between that 10-Q's filing and the 10-K's (checked in `build_events`)."""
    cols = ["end", "eps", "eps_py", "filed", "accn", "tag", "derived", "basis_from"]
    f = f.assign(days=(f.end - f.start).dt.days, prio=f.tag.map(EPS_TAGS.index))
    out = []
    for (accn, tag), g in f[f.days.between(*QUARTER_DAYS)].groupby(["accn", "tag"]):
        g = g.sort_values("end").drop_duplicates("end")
        cur = g.iloc[-1]
        py = g[(cur.end - g.end).dt.days.between(*YEAR_DAYS)]
        if len(py):
            out.append({"end": cur.end, "eps": cur.val, "eps_py": py.val.iloc[-1], "filed": cur.filed, "accn": accn,
                        "tag": tag, "derived": False, "basis_from": pd.NaT, "prio": cur.prio})
    direct = pd.DataFrame(out, columns=[*cols, "prio"]).assign(end=lambda d: pd.to_datetime(d.end))
    nine = f[f.days.between(*NINE_M_DAYS) & (f.form == "10-Q")]
    for (accn, tag), g in f[f.days.between(*YEAR_DAYS) & (f.form == "10-K")].groupby(["accn", "tag"]):
        g = g.sort_values("end").drop_duplicates("end")
        cur = g.iloc[-1]
        py = g[(cur.end - g.end).dt.days.between(*YEAR_DAYS)]
        if not len(py) or ((direct.end - cur.end).abs() <= pd.Timedelta(days=3)).any():
            continue
        py = py.iloc[-1]
        for q3, n in nine[nine.tag == tag].groupby("accn"):
            n_cur = n[((n.start - cur.start).abs() <= pd.Timedelta(days=5)) & ((cur.end - n.end).dt.days.between(80, 105))]
            n_py = n[((n.start - py.start).abs() <= pd.Timedelta(days=5)) & ((py.end - n.end).dt.days.between(80, 105))]
            if len(n_cur) and len(n_py):
                out.append({"end": cur.end, "eps": cur.val - n_cur.val.iloc[0], "eps_py": py.val - n_py.val.iloc[0],
                            "filed": cur.filed, "accn": accn, "tag": tag, "derived": True, "basis_from": n_cur.filed.iloc[0],
                            "prio": cur.prio})
                break
    df = pd.DataFrame(out, columns=[*cols, "prio"])
    df = df.sort_values(["end", "prio", "filed"]).drop_duplicates("end").drop(columns="prio").reset_index(drop=True)
    for c in ("end", "filed", "basis_from"):
        df[c] = pd.to_datetime(df[c]).astype("datetime64[us]")  # empty frames are object dtype
    return df.astype({"eps": float, "eps_py": float, "derived": bool})


def cum_ratio(sp: pd.DataFrame, when) -> np.ndarray:
    """Product of the split ratios dated on or before each `when` (sp: date, ratio, one ticker)."""
    s = sp.sort_values("date")
    c = np.concatenate([[1.0], s.ratio.cumprod().to_numpy()])
    return c[np.searchsorted(s.date.to_numpy(), np.asarray(when, dtype="datetime64[ns]"), side="right")]


def srw_sue(q: pd.DataFrame, sp: pd.DataFrame) -> pd.DataFrame:
    """Adds sue and n_prior to the quarters of one ticker.

    Each difference eps - eps_py is rescaled to the share basis of the quarter being scored (splits between its filing
    and that quarter's `filed`), then the 8 quarters before it need >= 6 differences for the std."""
    q = q.sort_values("end").reset_index(drop=True)
    slot = np.round((q.end - q.end.iloc[0]).dt.days / 91.3125).astype(int).to_numpy() if len(q) else np.array([], int)
    d = (q.eps - q.eps_py).to_numpy()
    basis = cum_ratio(sp, q.filed)
    sue, n = np.full(len(q), np.nan), np.zeros(len(q), int)
    for i in range(len(q)):
        prev = np.flatnonzero((slot >= slot[i] - SUE_WINDOW) & (slot < slot[i]))
        adj = d[prev] / (basis[i] / basis[prev])
        n[i] = len(prev)
        if n[i] >= SUE_MIN and adj.std(ddof=1) > 0:
            sue[i] = d[i] / adj.std(ddof=1)
    return q.assign(sue=sue, n_prior=n)


def join_reports(rep: pd.DataFrame, q: pd.DataFrame) -> pd.DataFrame:
    """Each 2.02 date to the latest fiscal period ending 10-75 days earlier; one release per period (the earliest)."""
    left = rep.sort_values("filing_date")
    right = q.assign(key=q.end + pd.Timedelta(days=JOIN_DAYS[0])).sort_values("key")
    m = pd.merge_asof(left, right, left_on="filing_date", right_on="key", direction="backward")
    m = m[m.end.notna() & ((m.filing_date - m.end).dt.days <= JOIN_DAYS[1])]
    return m.sort_values("filing_date").drop_duplicates("end").drop(columns="key")


def add_deciles(ev: pd.DataFrame) -> pd.DataFrame:
    """decile: within the event's own calendar quarter; decile_prev: on the previous quarter's breakpoints (as drift.events does)."""
    p = ev.quarter.dt.to_period("Q")
    src = ev.assign(quarter=p)[ev.sue.notna()]
    probs = np.arange(1, 10) / 10
    prev = ed.breakpoints(src, "sue", p.unique(), probs, ed.MIN_DECILE_EVENTS)
    own = {k: np.quantile(g.sue, probs) for k, g in src.groupby("quarter") if len(g) >= ed.MIN_DECILE_EVENTS}
    for col, cuts in (("decile_prev", prev), ("decile", own)):
        ev[col] = np.nan
        for k, c in cuts.items():
            m = (p == k) & ev.sue.notna()
            ev.loc[m, col] = 1 + np.searchsorted(c, ev.sue[m], side="right")
    return ev


def build_events(rep: pd.DataFrame, pairs: pd.DataFrame, ciks: dict[str, list[int]], splits: pd.DataFrame, ok: set) -> pd.DataFrame:
    """events_srw: one row per Item 2.02 release matched to a fiscal quarter, with its SRW SUE and deciles.

    eps/eps_py are as filed (the basis of `filed`); `lag_days` is filing minus release, to check the 10-Q arrived in ~60."""
    out = []
    for t, g in rep.groupby("ticker"):
        q = pairs[pairs.cik.isin(ciks.get(t, []))]
        if q.empty:
            continue
        sp = splits[splits.ticker == t]
        bad = q.derived & np.array([((sp.date > b) & (sp.date <= f)).any() for b, f in zip(q.basis_from, q.filed)])
        q = q[~bad].sort_values(["end", "filed"]).drop_duplicates("end")
        out.append(join_reports(g[["filing_date"]], srw_sue(q, sp)).assign(ticker=t, has_prices=t in ok))
    ev = pd.concat(out, ignore_index=True).rename(columns={"filing_date": "report_date", "end": "fiscal_end"})
    ev["quarter"] = ev.report_date.dt.to_period("Q").dt.start_time
    ev["lag_days"] = (ev.filed - ev.report_date).dt.days
    ev = add_deciles(ev.sort_values(["ticker", "report_date"]).reset_index(drop=True))
    return ev[["ticker", "report_date", "quarter", "fiscal_end", "eps", "eps_py", "derived", "tag", "filed", "lag_days",
               "sue", "n_prior", "decile", "decile_prev", "has_prices"]]


def round_ratio(r: float) -> bool:
    """True for a real split: within 1% of an integer (or its inverse), so GOOG's 2.002, JCI's 2.0117, 1:30 and 200:1 count,
    or a simple fraction (3:2, 21:20). yfinance also encodes spin-offs as fractional ratios (ABT 2013: 2.0842): no share basis changes."""
    if not r > 0:
        return False
    for x in (r, 1 / r):
        if round(x) >= 2 and abs(x / round(x) - 1) < 1e-2:
            return True
    f = Fraction(r).limit_denominator(25)
    return f.numerator <= 100 and abs(r / f - 1) < 1e-4


def load_splits(r: Path) -> pd.DataFrame:
    """yfinance splits before the DB's first price date (cached tickers not dropped by `prices`) plus raw.splits from it on."""
    out = []
    wrong = manifest_read(r).get("prices", {}).get("dropped_tickers", {})  # wrong-entity tickers: another security's splits
    for p in sorted((r / "yf").glob("*.parquet")):
        f = pd.read_parquet(p)
        if p.stem == BENCH or p.stem in wrong or "Stock Splits" not in f:
            continue
        f = f[(f["Stock Splits"] > 0) & (f.index < DB_FIRST)]
        out.append(pd.DataFrame({"ticker": p.stem, "date": f.index, "ratio": f["Stock Splits"]}))
    db = pd.DataFrame(read_db("select ticker, date, ratio from raw.splits where date >= %s", (DB_FIRST.date(),)),
                      columns=["ticker", "date", "ratio"])
    db["date"] = pd.to_datetime(db.date)
    return pd.concat([*out, db], ignore_index=True)


def split_filter(sp: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(real splits, spin-off artefacts) of a ticker, date, ratio frame."""
    odd = ~sp.ratio.map(round_ratio)
    return sp[~odd], sp[odd]


def kept_tickers(r: Path, tickers: list[str]) -> set:
    """Tickers that survived the price build; refuses to guess when `prices` has not run."""
    prices = manifest_read(r).get("prices")
    if prices is None:
        raise RuntimeError("no prices entry in manifest.json: run `history.py prices` before `eps`")
    return {t for t in tickers if t not in prices["dropped_tickers"]}


def eps(r: Path, tickers: list[str]) -> pd.DataFrame:
    kept = kept_tickers(r, tickers)
    ciks = ciks_of(r, tickers)
    client = edgar.Client(limiter=edgar.Limiter(rate=RATE))

    def one(c):
        try:
            fetch_eps(client, r, c)
        except Exception as e:  # the next run retries it
            print(f"failed: CIK {c}: {e}", file=sys.stderr)

    todo = sorted({c for cs in ciks.values() for c in cs if not (r / "eps_raw" / f"{c}.parquet").exists()})
    print(f"{len(todo)} CIKs to fetch", file=sys.stderr)
    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, todo))
    allc = sorted({c for cs in ciks.values() for c in cs})
    raw = pd.concat([pd.read_parquet(p) for c in allc if (p := r / "eps_raw" / f"{c}.parquet").exists()], ignore_index=True)
    pairs = pd.concat([quarter_pairs(g).assign(cik=c) for c, g in raw.groupby("cik")], ignore_index=True)
    atomic(pairs, r / "eps_q.parquet")
    rep = pd.read_parquet(r / "report_dates.parquet")
    sp, spin = split_filter(load_splits(r))
    ev = build_events(rep, pairs, ciks, sp, kept)
    atomic(ev, r / "events_srw.parquet")
    y = ev.report_date.dt.year
    manifest_update(r, "eps", {"ciks": len(allc), "missing_ciks": [c for c in allc if not (r / "eps_raw" / f"{c}.parquet").exists()],
                               "events": len(ev), "events_2010_2014": int(y.between(2010, 2014).sum()),
                               "sue_eligible_2010_2014": int((y.between(2010, 2014) & ev.sue.notna()).sum()),
                               "events_2010_2014_with_prices": int((y.between(2010, 2014) & ev.has_prices).sum()),
                               "sue_eligible_2010_2014_with_prices": int((y.between(2010, 2014) & ev.sue.notna() & ev.has_prices).sum()),
                               "splits_excluded_as_spinoffs": [[t, str(d.date()), round(x, 6)] for t, d, x in spin[["ticker", "date", "ratio"]].itertuples(index=False)],
                               "sue_eligible_total": int(ev.sue.notna().sum()), "derived_q4_events": int(ev.derived.sum()),
                               "filed_over_60d_after_release": int((ev.lag_days > 60).sum()),
                               "events_by_year": {int(k): [int(v), int(ev.sue[y == k].notna().sum())] for k, v in y.value_counts().sort_index().items()}})
    return ev



def splice_prices(prices: pd.DataFrame, r: Path) -> pd.DataFrame:
    """`prices` (ticker, date, close, adj_close, ...) plus the stitched pre-2015 rows dated before each ticker's first DB row."""
    pre = pd.read_parquet(r / "prices_pre2015.parquet")[["ticker", "date", "close", "adj_close"]]
    pre = pre[pre.date < pre.ticker.map(prices.groupby("ticker").date.min()).fillna(DB_FIRST)]
    return pd.concat([pre, prices], ignore_index=True).sort_values(["ticker", "date"]).reset_index(drop=True)


def splice_divs(divs: pd.DataFrame, r: Path) -> pd.DataFrame:
    pre = pd.read_parquet(r / "dividends_pre2015.parquet")
    return pd.concat([pre[pre.ex_date < DB_FIRST], divs], ignore_index=True)


def splice_earnings(earnings: pd.DataFrame, r: Path) -> pd.DataFrame:
    """`earnings` plus a row for each pre-2015 SRW event date (one release per fiscal period, so corrected or repeated 2.02s
    are not extra reports) with no row of the ticker within 3 days.

    With a `reported_eps` column, a row takes the XBRL EPS of the matching SRW event (nearest within 3 days, in today's share
    basis) and keeps its own value only where there is no match: H-A2's rank is XBRL wherever XBRL exists, no row is dropped."""
    tol = pd.Timedelta(days=3)
    ns = lambda d: d.astype({"report_date": "datetime64[ns]"}).sort_values("report_date")
    ev = pd.read_parquet(r / "events_srw.parquet", columns=["ticker", "report_date", "eps", "filed"])
    rep = ns(ev[ev.report_date < DB_FIRST][["ticker", "report_date"]])
    have = ns(earnings[["ticker", "report_date"]].assign(have=1))
    new = pd.merge_asof(rep, have, on="report_date", by="ticker", tolerance=tol, direction="nearest")
    out = pd.concat([earnings, new[new.have.isna()][["ticker", "report_date"]]], ignore_index=True)
    if "reported_eps" in out:
        sp, _ = split_filter(load_splits(r))
        parts = []
        for t, g in ev.dropna(subset=["eps"]).groupby("ticker"):
            s_t = sp[sp.ticker == t]
            parts.append(g.assign(xeps=g.eps * cum_ratio(s_t, g.filed) / cum_ratio(s_t, [pd.Timestamp("2200-01-01")])[0]))
        x = ns(pd.concat(parts)[["ticker", "report_date", "xeps"]])
        out = pd.merge_asof(ns(out), x, on="report_date", by="ticker", tolerance=tol, direction="nearest")
        out = out.assign(reported_eps=out.xeps.fillna(out.reported_eps)).drop(columns="xeps")
    return out.sort_values(["ticker", "report_date"]).reset_index(drop=True)


def splice_events(px: pd.DataFrame, r: Path) -> pd.DataFrame:
    """drift.events-shaped frame on the SRW basis for the whole sample, paths from `px` (abnormal returns of the spliced prices).

    `surprise` is the SUE; `decile` is on the previous quarter's breakpoints, as drift.events has it; `decile_q` is the
    own-quarter decile (look-ahead: for labelled comparison only). Each path ends at the next report's day -2 close, as in
    drift.events, with every SRW release date as a report."""
    ev = pd.read_parquet(r / "events_srw.parquet")
    reports = {t: np.sort(g.report_date.to_numpy().astype("datetime64[ns]")) for t, g in ev.groupby("ticker")}
    ev = ev[ev.sue.notna() & ev.has_prices].assign(date=lambda d: d.report_date)
    out = ed.attach_paths(px, ev, reports).drop(columns=["path", "path_nan"])
    out = out.assign(surprise=out.sue, decile_q=out.decile, decile=out.decile_prev)
    return out[["ticker", "report_date", "day0", "quarter", "surprise", "decile", "decile_q",
                "reaction", "drift_5", "drift_20", "drift_60"]].reset_index(drop=True)


GAP_FROM, GAP_TO = "2015-01-06", "2015-03-31"


def return_gap(db: pd.DataFrame, yf: pd.DataFrame) -> pd.Series:
    """Per ticker, DB adj_close return from GAP_FROM to GAP_TO minus yfinance's (both frames: date index, ticker columns)."""
    a, b = pd.Timestamp(GAP_FROM), pd.Timestamp(GAP_TO)
    return (db.loc[b] / db.loc[a] - yf.loc[b] / yf.loc[a]).dropna()


def adj_return_gap(tickers: list[str]) -> pd.Series:
    """A dividend or a restated adjustment after the cached pull shows up as a gap here, which the same-date rescale hides."""
    rows = read_db("select ticker, date, adj_close from raw.daily_prices where date in (%s, %s) and ticker = any(%s)",
                   (GAP_FROM, GAP_TO, tickers))
    db = pd.DataFrame(rows, columns=["ticker", "date", "adj_close"]).assign(date=lambda d: pd.to_datetime(d.date))
    cols = {}
    for i in range(0, len(tickers), CHUNK):
        chunk = tickers[i:i + CHUNK]
        cols |= {t: f["Adj Close"] for t, f in frames(download(chunk, "2015-01-05", "2015-04-01"), chunk).items() if not f.empty}
    return return_gap(db.pivot(index="date", columns="ticker", values="adj_close"), pd.DataFrame(cols))


def check(r: Path) -> list[str]:
    from scipy.stats import spearmanr

    lines = []
    px = pd.read_parquet(r / "prices_pre2015.parquet")
    last = px.sort_values("date").groupby("ticker").tail(1).set_index("ticker")
    db = pd.DataFrame(read_db("select ticker, adj_close from raw.daily_prices where date = %s", (DB_FIRST.date(),)),
                      columns=["ticker", "db_adj"]).set_index("ticker")
    j = last.join(db, how="inner")
    ret = (j.db_adj / j.adj_close - 1).drop(index=BENCH)  # DB 01-02 over the last stitched value
    big = ret[ret.abs() > 0.2]
    lines.append(f"stitch: {len(ret)} tickers joined at 2015-01-02, median |ret| {ret.abs().median():.2%}; "
                 f"tickers with a >20% jump: {len(big)} {sorted(big.index)}")
    gap = adj_return_gap(sorted(last.index))
    lines.append(f"adj_close drift, DB vs a fresh yfinance pull, return {GAP_FROM}..{GAP_TO}: {len(gap)} tickers, "
                 f"median |gap| {gap.abs().median():.2e}, max |gap| {gap.abs().max():.2e} ({gap.abs().idxmax()}), "
                 f"{int((gap.abs() > 0.01).sum())} over 1%")
    man = manifest_read(r)["prices"]
    lines.append(f"stitch factors (min, p1, median, p99, max): {man['factor_min_p1_median_p99_max']}, off by >1%: {man['factor_off_1pct']}")

    rep = pd.read_parquet(r / "report_dates.parquet")
    e = pd.DataFrame(read_db("select ticker, report_date from raw.earnings where report_date between '2015-01-01' and '2015-12-31'"
                             " and ticker in (select ticker from raw.company_profile where in_universe)"), columns=["ticker", "report_date"])
    e["report_date"] = pd.to_datetime(e.report_date)
    dates = {t: g.filing_date.to_numpy().astype("datetime64[D]") for t, g in rep.groupby("ticker")}
    # shortcut: busday_count ignores exchange holidays
    hit = [t in dates and np.abs(np.busday_count(dates[t], np.datetime64(d, "D"))).min() <= 1
           for t, d in zip(e.ticker, e.report_date)]
    rate = float(np.mean(hit))
    lines.append(f"2.02 vs raw.earnings 2015: {sum(hit)}/{len(e)} = {rate:.1%} within +-1 session (target >= 80%): {'PASS' if rate >= .8 else 'FAIL'}")

    ev = pd.read_parquet(r / "events_srw.parquet")
    de = pd.DataFrame(read_db("select ticker, report_date, surprise from drift.events where report_date between '2015-01-01' and '2016-12-31'"
                              " and surprise is not null"), columns=["ticker", "report_date", "surprise"])
    de["report_date"] = pd.to_datetime(de.report_date)
    ns = lambda d: d.astype({"report_date": "datetime64[ns]"}).sort_values("report_date")
    m = pd.merge_asof(ns(ev[ev.sue.notna()]), ns(de), on="report_date", by="ticker",
                      tolerance=pd.Timedelta(days=3), direction="nearest").dropna(subset=["surprise"])
    m = m[m.report_date.between("2015-01-01", "2016-12-31")]
    lines.append(f"SRW SUE vs analyst surprise 2015-2016: Spearman {spearmanr(m.sue, m.surprise)[0]:.3f} on {len(m)} matched events")
    return lines


def main():
    from dotenv import load_dotenv

    load_dotenv(os.environ.get("ENV_FILE") or Path(__file__).parent / ".env")
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["prices", "report-dates", "eps", "check"])
    a = ap.parse_args()
    r = root()
    t0 = time.time()
    if a.cmd == "check":
        print("\n".join(check(r)))
        return
    tickers = tickers_of(r)
    if a.cmd == "prices":
        fetch_prices(r, [*tickers, BENCH])
        rep = build_prices(r, tickers)
        print({k: v for k, v in rep.items() if k != "partial_tickers"})
    elif a.cmd == "report-dates":
        df = report_dates(r, tickers)
        print(f"{len(df)} releases, {df.ticker.nunique()} tickers")
    else:
        ev = eps(r, tickers)
        print(manifest_read(r)["eps"])
    print(f"{time.time() - t0:.0f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
