"""Alpaca news cross-check (E6): `python news.py fetch [--start D] [--end D]`, then `python news.py study` (2x2 of E2 shocks).

Cache under NEWS_CACHE_DIR (default data/news): news.parquet and batches.json (completed symbol batches).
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
import tone

URL = "https://data.alpaca.markets/v1beta1/news"
START = "2026-04-29"  # the account's history starts here
BATCH = 50  # symbols per request
RATE_PER_MIN = 180  # the account allows 200
BURST = 10  # a small bucket keeps any 60 s window under the limit
MATERIAL = {"1.01", "1.02", "2.01", "2.03", "2.04", "2.05", "2.06", "4.02", "5.02", "7.01", "8.01"}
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
        bucket.take()
        r = session.get(URL, params=params, headers=headers, timeout=30)
        if r.status_code == 429 or r.status_code >= 500:
            sleep(2 ** attempt)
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


def fetch(session, tickers, start, end, root: Path, headers, bucket=None, sleep=time.sleep) -> pd.DataFrame:
    """Fetch every batch of `tickers` not yet recorded as done; news.parquet is rewritten after each batch."""
    root.mkdir(parents=True, exist_ok=True)
    bucket = bucket or Bucket()
    state = root / "batches.json"
    done = set(json.loads(state.read_text())) if state.exists() else set()
    df = load_news(root)
    syms = sorted(t.replace("-", ".") for t in tickers)  # Alpaca writes share classes as BRK.B
    for i in range(0, len(syms), BATCH):
        batch = syms[i:i + BATCH]
        key = f"{start}|{end}|{','.join(batch)}"
        if key in done:
            continue
        new = pd.DataFrame(fetch_batch(session, bucket, batch, start, end, headers, sleep), columns=COLUMNS)
        new["created_at"] = pd.to_datetime(new.created_at, utc=True)
        df = pd.concat([df, new], ignore_index=True).drop_duplicates("id", keep="last").sort_values("id", ignore_index=True)
        _atomic(root, "news.parquet", lambda p: df.to_parquet(p, index=False))
        done.add(key)  # after the stories are saved: a kill in between only repeats the batch
        _atomic(root, "batches.json", lambda p: p.write_text(json.dumps(sorted(done))))
        print(f"batch {i // BATCH + 1}/{-(-len(syms) // BATCH)}: {len(new)} stories, {bucket.count} requests", file=sys.stderr)
    return df


def explode(df: pd.DataFrame) -> pd.DataFrame:
    """One row per (ticker, story) with the story's day 0 session date; tickers use the DB's dash form."""
    df = df.assign(session=df.created_at.map(tone.day0_date))  # at/after 16:00 ET (13:00 early close) counts for the next day
    out = df.explode("symbols").rename(columns={"symbols": "ticker"}).dropna(subset=["ticker"])
    out["ticker"] = out.ticker.map(edgar.norm_ticker)
    return out.reset_index(drop=True)


def material_filings(m: pd.DataFrame) -> pd.DataFrame:
    """ticker, session of each 8-K with a material item (2.02-only and 9.01-only filings have none)."""
    m = m[(m.form == "8-K") & (m.status == "ok")]
    keep = m["items"].map(lambda its: bool(MATERIAL.intersection(its)))
    f = m[keep]
    return pd.DataFrame({"ticker": f.ticker.to_numpy(), "session": f.accepted_et.map(tone.day0_date).to_numpy()})


def match(shocks: pd.DataFrame, dates: dict, ev: pd.DataFrame) -> list[pd.Index]:
    """Per shock, the index labels of `ev` rows (ticker, session) whose session is day -1 or 0."""
    by = dict(tuple(ev.groupby("ticker")))
    out = []
    for s in shocks.itertuples():
        g, d = by.get(s.ticker), dates[s.ticker]
        if g is None:
            out.append(pd.Index([]))
            continue
        n0 = d.searchsorted(s.day0)
        i = d.searchsorted(g.session.to_numpy())  # a weekend or holiday story belongs to the next session
        out.append(g.index[(i >= n0 - 1) & (i <= n0)])
    return out


def tag(shocks, dates, stories, filings):
    """Adds with_8k, with_news and cell; returns the shocks and each shock's matched story rows."""
    hits_news, hits_8k = match(shocks, dates, stories), match(shocks, dates, filings)
    s = shocks.assign(with_8k=[len(h) > 0 for h in hits_8k], with_news=[len(h) > 0 for h in hits_news])
    s["cell"] = np.where(s.with_8k, "8-K", "no 8-K") + " / " + np.where(s.with_news, "Alpaca", "no Alpaca")
    return s, hits_news


def story_tone(stories: pd.DataFrame, lm) -> pd.Series:
    """LM tone of headline + summary per story row. `score_with(model)` would replace this once E5 exists."""
    text = stories.headline.fillna("") + ". " + stories.summary.fillna("")
    return pd.Series([tone.score(t, lm)["tone"] for t in text], index=stories.index)


def score_with(model):
    raise NotImplementedError("E5 model scoring is deferred until E5 is built")


def _pct(n, d):
    return f"{100 * n / d:.0f}%" if d else "-"


def report(s: pd.DataFrame, stories: pd.DataFrame, hits_news, lm) -> None:
    n = len(s)
    print(f"\nE2 shocks with day -1 on/after {START}: {n}")
    print(f"material 8-K on day -1/0: {int(s.with_8k.sum())} ({_pct(s.with_8k.sum(), n)}); "
          f"Alpaca story: {int(s.with_news.sum())} ({_pct(s.with_news.sum(), n)}); "
          f"both: {int((s.with_8k & s.with_news).sum())} ({_pct((s.with_8k & s.with_news).sum(), n)})")
    sign = np.sign(s.z)
    s = s.assign(signed_5=s.drift_5 * sign, signed_20=s.drift_20 * sign)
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
    t = story_tone(stories, lm)
    idx = [i for i, h in enumerate(hits_news) if len(h)]
    d = s.iloc[idx].assign(tone=[t[hits_news[i]].mean() for i in idx])
    print(f"\nLM tone (headline + summary, mean over the shock's stories) IC on {len(d)} shocks with a story (sanity check only):")
    for c in ("reaction", "drift_5"):
        x = d[["tone", c]].dropna()
        rho = spearmanr(x.tone, x[c])[0] if len(x) > 2 else np.nan
        print(f"  Spearman(tone, {c}) = {_fmt(rho)}  (n={len(x)})")
    print(f"\nCaveat: {CAVEAT}")


def _fmt(x) -> str:
    return "-" if x is None or not np.isfinite(x) else f"{x:.2f}"


def study() -> int:
    import dw
    import event_drift as ed

    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings, _ = ed.load(conn)
    px = ed.abnormal_returns(prices)
    dates = {t: pd.DatetimeIndex(g.date) for t, g in px.groupby("ticker")}
    shocks = ed.shock_events(px, earnings)
    # day -1 must be inside Alpaca's history
    shocks = shocks[[dates[t].searchsorted(d0) >= 1 and dates[t][dates[t].searchsorted(d0) - 1] >= pd.Timestamp(START)
                     for t, d0 in zip(shocks.ticker, shocks.day0)]].reset_index(drop=True)
    stories = explode(load_news(cache_dir()))
    filings = material_filings(edgar.load_manifest(edgar.cache_dir()))
    s, hits = tag(shocks, dates, stories, filings)
    for c in ("drift_5", "drift_20"):  # in percent
        s[c] = s[c] * 100
    s["reaction"] = s.reaction * 100
    report(s, stories, hits, tone.load_lm())
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("fetch")
    p.add_argument("--start", default=START)
    p.add_argument("--end", default=pd.Timestamp.now("UTC").strftime("%Y-%m-%d"))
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
