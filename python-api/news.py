"""Alpaca news cross-check (E6): `python news.py fetch [--start D] [--end D]`, then `python news.py study` (2x2 of E2 shocks).

Cache under NEWS_CACHE_DIR (default data/news): news.parquet and batches.json (per symbol batch, the newest created_at fetched).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from scipy.stats import spearmanr

import edgar
import filing_drift as fd
import tone

URL = "https://data.alpaca.markets/v1beta1/news"
START = "2026-04-29"  # the account's history starts here
BATCH = 50  # symbols per request
RATE_PER_MIN = 180  # the account allows 200
BURST = 10  # a small bucket keeps any 60 s window under the limit
OVERLAP = pd.Timedelta(days=1)  # a story can be indexed after its created_at
COLUMNS = ["id", "created_at", "headline", "summary", "symbols", "source", "url"]

CAVEAT = ('"Without a material 8-K" is not "without news": analyst, media and macro stories never appear in an 8-K, so the '
          'no-8-K group of H3 is contaminated by news. The Alpaca share among no-8-K shocks sizes that: if it is large, '
          'H3 compares 8-K news with other news, not with none.')


def cache_dir() -> Path:
    return Path(os.environ.get("NEWS_CACHE_DIR") or Path(__file__).parent / "data" / "news")


class Bucket:
    """Token bucket: `rate`/min sustained, `burst` tokens at most; counts the requests it admits."""

    def __init__(self, rate=RATE_PER_MIN, burst=BURST, clock=time.monotonic, sleep=time.sleep):
        self.rate, self.burst, self.clock, self.sleep = rate / 60, burst, clock, sleep
        self.tokens, self.last, self.count = float(burst), clock(), 0

    def take(self):
        now = self.clock()
        self.tokens = min(self.burst, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens < 1:
            self.sleep((1 - self.tokens) / self.rate)
            self.last = self.clock()
            self.tokens = 1.0
        self.tokens -= 1
        self.count += 1


def get_page(session, bucket, params, headers, sleep=time.sleep) -> dict:
    for attempt in range(5):
        last = attempt == 4
        bucket.take()
        try:
            r = session.get(URL, params=params, headers=headers, timeout=30)
        except requests.RequestException:
            if last:
                raise
            sleep(2 ** attempt)
            continue
        if r.status_code == 429 or r.status_code >= 500:
            if not last:
                sleep(float(r.headers.get("Retry-After") or 2 ** attempt))
            continue
        r.raise_for_status()
        return r.json()
    r.raise_for_status()
    raise RuntimeError(f"Alpaca news: gave up after 5 attempts ({r.status_code})")


def fetch_batch(session, bucket, symbols, start, end, headers, sleep=time.sleep) -> list[dict]:
    params = {"symbols": ",".join(symbols), "start": start, "end": end, "limit": 50, "sort": "asc",
              "include_content": "false"}
    rows = []
    while True:
        js = get_page(session, bucket, params, headers, sleep)
        rows += [{c: s.get(c) for c in COLUMNS} for s in js.get("news") or []]
        if not js.get("next_page_token"):
            return rows
        params["page_token"] = js["next_page_token"]


def load_news(root: Path) -> pd.DataFrame:
    path = root / "news.parquet"
    return pd.read_parquet(path) if path.exists() else pd.DataFrame(columns=COLUMNS)


def _atomic(root: Path, name: str, write):
    tmp = root / (name + ".tmp")
    write(tmp)
    os.replace(tmp, root / name)  # a kill mid-write keeps the old file


def _iso(ts) -> str:
    return pd.Timestamp(ts).strftime("%Y-%m-%dT%H:%M:%SZ")


def _ts(x) -> pd.Timestamp:
    t = pd.Timestamp(x)
    return t.tz_localize("UTC") if t.tzinfo is None else t.tz_convert("UTC")


def _load_state(root: Path, df: pd.DataFrame) -> dict:
    """symbol -> {"start", "end"} covered. Older states are converted; a symbol with no usable mark is absent and refetched."""
    path = root / "batches.json"
    raw = json.loads(path.read_text()) if path.exists() else {}
    first = _iso(_ts(START))  # the first runs fetched from START
    if isinstance(raw, list):  # first version: done batch keys, no marks, so use each symbol's newest story
        last = df.explode("symbols").groupby("symbols").created_at.max().dropna()
        return {s: {"start": first, "end": _iso(last[s])}
                for k in raw for s in k.split("|")[-1].split(",") if s in last.index}
    out = {}
    for k, v in raw.items():
        if isinstance(v, dict):
            out[k] = v
        elif v and not pd.isna(pd.Timestamp(v)):  # second version: batch -> newest created_at, safe for each of its symbols
            out |= {s: {"start": first, "end": v} for s in k.split(",")}
    return out


def _windows(state: dict, batch, start, end) -> list[tuple]:
    """Merged time windows a batch needs: all of [start, end] for a new symbol; for a covered one the part before its start and from its end minus a day."""
    need = []
    for sym in batch:
        c = state.get(sym)
        if not c:
            need.append((start, end))
            continue
        s0, e0 = _ts(c["start"]), _ts(c["end"])
        if start < s0:
            need.append((start, s0))
        if end > e0 - OVERLAP:
            need.append((max(start, e0 - OVERLAP), end))
    out = []
    for lo, hi in sorted(w for w in need if w[0] < w[1]):  # never start > end
        if out and lo <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], hi))
        else:
            out.append((lo, hi))
    return out


def fetch(session, tickers, start, end, root: Path, headers, bucket=None, sleep=time.sleep) -> pd.DataFrame:
    """Per symbol, fetch only what its covered [start, end] lacks; news.parquet and batches.json are rewritten after each batch."""
    root.mkdir(parents=True, exist_ok=True)
    bucket = bucket or Bucket()
    df = load_news(root)
    state = _load_state(root, df)
    start, end = _ts(start), _ts(end)
    syms = sorted(t.replace("-", ".") for t in tickers)  # Alpaca writes share classes as BRK.B
    for i in range(0, len(syms), BATCH):
        batch = syms[i:i + BATCH]
        got = []
        for lo, hi in _windows(state, batch, start, end):
            got += fetch_batch(session, bucket, batch, _iso(lo), _iso(hi), headers, sleep)
        new = pd.DataFrame(got, columns=COLUMNS)
        new["created_at"] = pd.to_datetime(new.created_at, utc=True)
        df = pd.concat([df, new], ignore_index=True).drop_duplicates("id", keep="last").sort_values("id", ignore_index=True)
        _atomic(root, "news.parquet", lambda p: df.to_parquet(p, index=False))
        for sym in batch:
            c = state.get(sym)
            state[sym] = {"start": _iso(min(start, _ts(c["start"])) if c else start), "end": _iso(max(end, _ts(c["end"])) if c else end)}
        _atomic(root, "batches.json", lambda p: p.write_text(json.dumps(state)))  # after the stories: a kill in between only repeats the batch
        print(f"batch {i // BATCH + 1}/{-(-len(syms) // BATCH)}: {len(new)} stories, {bucket.count} requests", file=sys.stderr)
    return df


def load_coverage(root: Path) -> dict:
    """DB-style ticker -> (start, end) fetched."""
    raw = _load_state(root, load_news(root))
    return {edgar.norm_ticker(k): (_ts(v["start"]), _ts(v["end"])) for k, v in raw.items()}


def explode(df: pd.DataFrame) -> pd.DataFrame:
    """One row per (ticker, story) with the story's day 0 session date; tickers use the DB's dash form."""
    df = df.assign(session=df.created_at.map(tone.day0_date))  # at/after 16:00 ET (13:00 early close) counts for the next day
    out = df.explode("symbols").rename(columns={"symbols": "ticker"}).dropna(subset=["ticker"])
    out["ticker"] = out.ticker.map(edgar.norm_ticker)
    return out.reset_index(drop=True)


def match(shocks: pd.DataFrame, sess: dict, ev: pd.DataFrame) -> list[pd.Index]:
    """Per shock, the index labels of `ev` rows (ticker, session) whose session is day -1 or 0."""
    by = dict(tuple(ev.groupby("ticker")))
    out = []
    for s in shocks.itertuples():
        g = by.get(s.ticker)
        if g is None or s.ticker not in sess:
            out.append(pd.Index([]))
            continue
        d = sess[s.ticker]
        n0 = d.searchsorted(np.datetime64(s.day0, "ns"))
        i = d.searchsorted(g.session.to_numpy().astype("datetime64[ns]"))  # a weekend or holiday story belongs to the next session
        out.append(g.index[(i >= n0 - 1) & (i <= n0)])
    return out


def tag(shocks, sess, stories, material):
    """Adds with_8k (filing_drift's H3 tag over `material`), with_news and cell; also returns each shock's matched story rows."""
    hits = match(shocks, sess, stories)
    s = shocks.assign(with_8k=fd.tag_with_8k(shocks, material, sess, -1, 0), with_news=[len(h) > 0 for h in hits])
    s["cell"] = np.where(s.with_8k, "8-K", "no 8-K") + " / " + np.where(s.with_news, "Alpaca", "no Alpaca")
    return s, hits


def story_tone(stories: pd.DataFrame, lm) -> pd.Series:
    """LM tone of headline + summary per story row."""
    text = stories.headline.fillna("") + ". " + stories.summary.fillna("")
    return pd.Series([tone.score(t, lm)["tone"] for t in text], index=stories.index)


def sample(shocks: pd.DataFrame, sess: dict, cov: dict) -> pd.DataFrame:
    """H3's shocks (deciles 1-2, 9-10) whose news window, the close of day -2 to the close of day 0, lies inside the ticker's fetched [start, end]."""
    ok = []
    for t, d0 in zip(shocks.ticker, shocks.day0):
        c = cov.get(t)
        p = sess[t].searchsorted(np.datetime64(d0, "ns")) if t in sess else 0
        ok.append(bool(c) and p >= 2 and c[0] <= _ts(sess[t][p - 2]) and _ts(d0) + pd.Timedelta(days=1) <= c[1])
    return shocks[np.array(ok, bool) & shocks.decile.isin(fd.SHOCK_DECILES).to_numpy()].reset_index(drop=True)


def _pct(n, d):
    return f"{100 * n / d:.0f}%" if d else "-"


def report(s: pd.DataFrame, stories: pd.DataFrame, hits_news, lm) -> None:
    n = len(s)
    print(f"\nE2 shocks in H3's sample (deciles 1-2, 9-10) with their news window inside the fetched range: {n}")
    print(f"material 8-K or 2.02 on day -1/0: {int(s.with_8k.sum())} ({_pct(s.with_8k.sum(), n)}); "
          f"Alpaca story: {int(s.with_news.sum())} ({_pct(s.with_news.sum(), n)}); "
          f"both: {int((s.with_8k & s.with_news).sum())} ({_pct((s.with_8k & s.with_news).sum(), n)})")
    sg = fd.signed(s)  # same rows and order: the sample is already the extreme deciles
    s = s.assign(signed_5=sg.drift_5 * 100, signed_20=sg.drift_20 * 100, reaction=s.reaction * 100,
                 drift_5=s.drift_5 * 100, drift_20=s.drift_20 * 100)
    print("\n| 8-K \\ Alpaca | Alpaca story | no Alpaca story |\n|---|---|---|")
    for e in (True, False):
        cells = []
        for a in (True, False):
            c = s[(s.with_8k == e) & (s.with_news == a)]
            cells.append(f"n={len(c)} ({_pct(len(c), n)}); signed drift_5 {_fmt(c.signed_5.mean())}% (n={c.signed_5.notna().sum()}), "
                         f"drift_20 {_fmt(c.signed_20.mean())}% (n={c.signed_20.notna().sum()})")
        print(f"| {'material 8-K' if e else 'no material 8-K'} | " + " | ".join(cells) + " |")
    print("\nSigned drift = drift x sign(z), so continuation is positive; cells are descriptive means, no tests.")
    print(f"Share of no-8-K shocks with an Alpaca story: {_pct((~s.with_8k & s.with_news).sum(), (~s.with_8k).sum())}")
    idx = [i for i, h in enumerate(hits_news) if len(h)]
    t = story_tone(stories.loc[pd.Index(np.concatenate([hits_news[i] for i in idx])).unique()], lm) if idx else pd.Series(dtype=float)  # only stories matched to a shock
    d = s.iloc[idx].assign(tone=[t[hits_news[i]].mean() for i in idx])
    print(f"\nLM tone (headline + summary, mean over the shock's stories) IC on {len(d)} shocks with a story (sanity check only; raw tone vs raw returns):")
    for c in ("reaction", "drift_5", "drift_20"):
        x = d[["tone", c]].dropna()
        rho = spearmanr(x.tone, x[c])[0] if len(x) > 2 else np.nan
        print(f"  Spearman(tone, {c}) = {_fmt(rho)}  (n={len(x)})")
    print(f"\nCaveat: {CAVEAT}")


def _fmt(x) -> str:
    return "-" if x is None or not np.isfinite(x) else f"{x:.2f}"


def study() -> int:
    import dw
    import event_drift as ed

    root = edgar.cache_dir()
    mapped = json.loads((root / "ciks.json").read_text()) if (root / "ciks.json").exists() else {}
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings, _ = ed.load(conn)
    px = ed.abnormal_returns(prices)
    sess = fd.sessions_of(px)
    filings = fd.expand_ciks(edgar.load_manifest(root), px.ticker.unique(), mapped)
    merged = fd.merged_filings(filings, pd.read_parquet(root / "text.parquet"), sess)
    shocks = fd.restrict_to_coverage(ed.shock_events(px, earnings), filings)  # no 8-K data is not "no 8-K"
    shocks = sample(shocks, sess, load_coverage(cache_dir()))
    stories = explode(load_news(cache_dir()))
    s, hits = tag(shocks, sess, stories, fd.material_filings(merged))
    report(s, stories, hits, tone.load_lm())
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("fetch")
    p.add_argument("--start", default=START)
    p.add_argument("--end", default=_iso(pd.Timestamp.now("UTC")))
    sub.add_parser("study")
    a = ap.parse_args()
    t0 = time.time()
    if a.cmd == "study":
        rc = study()
        print(f"wall time {time.time() - t0:.0f}s")
        return rc
    headers = {"APCA-API-KEY-ID": os.environ["ALPACA_KEY_ID"], "APCA-API-SECRET-KEY": os.environ["ALPACA_SECRET_KEY"]}
    bucket = Bucket()
    df = fetch(requests.Session(), edgar.universe(), a.start, a.end, cache_dir(), headers, bucket)
    print(f"{len(df)} stories, {bucket.count} requests, {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.exit(main())
