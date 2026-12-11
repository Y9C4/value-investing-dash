"""Study D, FINRA short interest and days-to-cover (H-D1); read-only research code.

    python short_interest.py fetch [--since 2018-01-01]    # cache to SI_CACHE_DIR (default data/short_interest)
    python short_interest.py                                # the study

Abnormal return = a stock's return minus the equal-weighted universe mean that day; windows are sums of daily ARs.
"""

from __future__ import annotations

import argparse
import email.utils
import os
import re
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests

import calendar_drift as cd
import drift_revenue as dr
import dw
import edgar
import event_drift as ed
import filing_drift as fd

URL = "https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest"
PAGE, RATE, LAG, FWD, VOL_WIN = 5000, 2, 8, 10, 20  # rows per request; req/s; publication lag in sessions; forward sessions; DTC volume sessions
MIN_XS, MIN_DATES, T_BAR, STALE = 100, 60, 3.0, pd.Timedelta(days=21)  # stocks per cross-section; dates for a verdict; |t| bar; max age of a DTC for the veto
SPLIT = pd.Timestamp("2022-01-01")
COLUMNS = ["ticker", "settlement_date", "short_shares", "finra_adv", "finra_dtc"]
REQUESTS = 0


def cache_dir() -> Path:
    return Path(os.environ.get("SI_CACHE_DIR") or Path(__file__).parent / "data" / "short_interest")


def finra_symbol(ticker: str) -> str:
    """FINRA drops share-class punctuation: BRK-B is BRKB."""
    return re.sub(r"[^A-Z0-9]", "", ticker.upper())


def retry_after(value: str | None) -> float:
    """Seconds from a Retry-After header (delta-seconds or an HTTP date); 0 if absent or unparseable."""
    if not value:
        return 0.0
    try:
        return float(value)
    except ValueError:
        pass
    try:
        return max(0.0, (email.utils.parsedate_to_datetime(value) - pd.Timestamp.now(tz="UTC")).total_seconds())
    except (ValueError, TypeError):
        return 0.0


def post(session: requests.Session, limiter: edgar.Limiter, body: dict, tries: int = 6) -> list:
    """Rows of one request; backs off on 429/5xx/network errors and honours Retry-After."""
    global REQUESTS
    for attempt in range(tries):
        limiter.wait()
        REQUESTS += 1
        try:
            r = session.post(URL, json=body, headers={"Accept": "application/json"}, timeout=60)
            if r.status_code in (429, 500, 502, 503, 504):
                wait = retry_after(r.headers.get("Retry-After")) or 2 ** attempt * 2
            else:
                r.raise_for_status()
                return r.json()
        except (requests.ConnectionError, requests.Timeout):
            wait = 2 ** attempt * 2
        if attempt == tries - 1:
            raise RuntimeError(f"FINRA request failed {tries} times: {body.get('compareFilters')}")
        time.sleep(wait)


def settlement_dates(session, limiter, since: str) -> list[str]:
    """Every settlement date since `since`, read off the API via two always-reported symbols (their union guards against a gap)."""
    out: set[str] = set()
    for sym in ("AAPL", "MSFT"):
        rows = post(session, limiter, {"limit": PAGE, "fields": ["settlementDate"],
                                       "compareFilters": [{"compareType": "EQUAL", "fieldName": "symbolCode", "fieldValue": sym}]})
        out |= {r["settlementDate"] for r in rows}
    return sorted(d for d in out if d >= since)


def fetch_date(session, limiter, date: str, symbols: dict[str, str]) -> pd.DataFrame:
    """One settlement date for the universe symbols (finra symbol -> ticker), paged by offset; a revised row replaces its first."""
    rows, offset = [], 0
    while True:
        page = post(session, limiter, {
            "limit": PAGE, "offset": offset, "domainFilters": [{"fieldName": "symbolCode", "values": sorted(symbols)}],
            "compareFilters": [{"compareType": "EQUAL", "fieldName": "settlementDate", "fieldValue": date}]})
        rows += page
        if len(page) < PAGE:
            break
        offset += PAGE
    df = pd.DataFrame({
        "ticker": [symbols.get(r["symbolCode"]) for r in rows], "settlement_date": pd.to_datetime(date),
        "short_shares": [r["currentShortPositionQuantity"] for r in rows], "finra_adv": [r["averageDailyVolumeQuantity"] for r in rows],
        "finra_dtc": [r["daysToCoverQuantity"] for r in rows]}, columns=COLUMNS)
    return df.dropna(subset=["ticker"]).drop_duplicates(["ticker"], keep="last").astype(
        {"short_shares": "float64", "finra_adv": "float64", "finra_dtc": "float64"}).reset_index(drop=True)


def fetch(tickers: list[str], root: Path, since: str, session=None, limiter=None) -> pd.DataFrame:
    """Resumable: a settlement date already in the parquet is skipped (dates with no universe rows are remembered in `empty.txt`)."""
    root.mkdir(parents=True, exist_ok=True)
    session, limiter = session or requests.Session(), limiter or edgar.Limiter(rate=RATE)
    symbols = {finra_symbol(t): t for t in tickers}
    if len(symbols) != len(tickers):
        raise RuntimeError("two universe tickers map to the same FINRA symbol")
    path, empty = root / "short_interest.parquet", root / "empty.txt"
    have = pd.read_parquet(path) if path.exists() else pd.DataFrame(columns=COLUMNS).astype({"settlement_date": "datetime64[ns]"})
    blank = set(empty.read_text().split()) if empty.exists() else set()
    # shortcut: dates already cached are never re-fetched, so tickers added to the universe later have no history; delete the cache to refill
    skip = {d.strftime("%Y-%m-%d") for d in have.settlement_date.unique()} | blank
    for date in settlement_dates(session, limiter, since):
        if date in skip:
            continue
        df = fetch_date(session, limiter, date, symbols)
        if df.empty:
            blank.add(date)
            empty.with_suffix(".tmp").write_text(" ".join(sorted(blank)))
            os.replace(empty.with_suffix(".tmp"), empty)
            continue
        have = pd.concat([have, df], ignore_index=True)
        have.to_parquet(path.with_suffix(".tmp"), index=False)
        os.replace(path.with_suffix(".tmp"), path)  # atomic: a kill leaves the last whole file
        print(f"{date}: {len(df)} rows ({REQUESTS} requests)", file=sys.stderr)
    return have


def split_factor(si: pd.DataFrame, splits: pd.DataFrame) -> pd.Series:
    """Product of split ratios dated after each row's settlement: raw.daily_prices volume is split-adjusted, FINRA shares are as reported."""
    by = {t: (g.date.to_numpy(), g.ratio.to_numpy()) for t, g in splits.groupby("ticker")}
    # shortcut: fractional spin-off ratios are scaled like splits; revisit if the DTC/FINRA ratio check drifts
    out = np.ones(len(si))
    for i, (t, d) in enumerate(zip(si.ticker, si.settlement_date.to_numpy())):
        if t in by:
            out[i] = by[t][1][by[t][0] > d].prod()
    return pd.Series(out, index=si.index)


def dtc(si: pd.DataFrame, prices: pd.DataFrame, splits: pd.DataFrame) -> pd.DataFrame:
    """Adds `dtc` = short shares (in today's split-adjusted units) / mean volume of the 20 sessions ending at or before settlement."""
    v = prices[prices.ticker != ed.BENCH].sort_values(["ticker", "date"])
    v = v.assign(adv=v.groupby("ticker").volume.transform(lambda s: s.rolling(VOL_WIN).mean()))  # NaN until 20 sessions
    v = v.assign(date=v.date.astype("datetime64[ns]"))  # parquet and the DB may differ in datetime unit, which merge_asof rejects
    m = pd.merge_asof(si.assign(settlement_date=si.settlement_date.astype("datetime64[ns]")).sort_values("settlement_date"),
                      v[["ticker", "date", "adv"]].sort_values("date"),
                      left_on="settlement_date", right_on="date", by="ticker", tolerance=pd.Timedelta(days=5))
    m["dtc"] = m.short_shares * split_factor(m, splits) / m.adv.where(m.adv > 0)
    return m.drop(columns="date").sort_values(["settlement_date", "ticker"]).reset_index(drop=True)


def signal_dates(settlement: pd.Series, sessions) -> pd.Series:
    """The LAG-th session strictly after settlement; NaT where `sessions` (sorted ^GSPC dates) does not reach it yet."""
    sessions = pd.DatetimeIndex(sessions).astype("datetime64[ns]")
    i = sessions.searchsorted(pd.DatetimeIndex(settlement).astype("datetime64[ns]"), side="right") + LAG - 1
    return pd.Series(sessions.append(pd.DatetimeIndex([pd.NaT]))[np.minimum(i, len(sessions))], index=settlement.index)


def quintile(x: pd.Series) -> pd.Series:
    """1-5 from this cross-section alone (ties share the average rank); empty when fewer than MIN_XS values."""
    x = x.dropna()
    if len(x) < MIN_XS:
        return pd.Series(dtype=float)
    return np.ceil(x.rank(pct=True) * 5).clip(1, 5)


def forward(px: pd.DataFrame, d: pd.DataFrame) -> pd.DataFrame:
    """Adds `entry` (first session on or after the signal date) and `ret` (sum of the next 10 sessions' ARs after that close)."""
    by = {t: (g.date.to_numpy(), g.car.to_numpy()) for t, g in px.groupby("ticker")}
    d = d.assign(entry=pd.NaT, ret=np.nan)
    for tk, g in d.groupby("ticker"):
        if tk not in by:
            continue
        dates, car = by[tk]
        n0 = np.searchsorted(dates, g.signal.to_numpy())
        ok = n0 + FWD < len(dates)
        ok[ok] = (dates[n0[ok]] - g.signal.to_numpy()[ok]) < np.timedelta64(7, "D")  # no session for the signal date
        d.loc[g.index[ok], "entry"] = dates[n0[ok]]
        d.loc[g.index[ok], "ret"] = car[n0[ok] + FWD] - car[n0[ok]]
    return d


def build(si: pd.DataFrame, px: pd.DataFrame, sessions) -> pd.DataFrame:
    d = si.assign(signal=signal_dates(si.settlement_date, sessions))
    d = d[d.signal.notna()]  # dropped, not extrapolated, until the 8th session exists
    d["quint"] = pd.concat([quintile(g.dtc) for _, g in d.groupby("settlement_date")]).reindex(d.index)
    return forward(px, d)


def per_date(d: pd.DataFrame) -> pd.DataFrame:
    """Mean ret per signal date and quintile, plus the Q5 - Q1 `spread` (NaN where either extreme is missing)."""
    p = d[d.ret.notna() & d.quint.notna()].groupby(["signal", "quint"]).ret.mean().unstack()
    return p.assign(spread=p[5] - p[1]) if {1, 5} <= set(p) else p.assign(spread=np.nan)


def stat(x: pd.Series) -> tuple:
    """(mean, NW(1) t, dates) of a per-date series."""
    x = x.dropna()
    return (x.mean(), fd.newey_west_t(x.to_numpy(), lags=1), len(x))


def verdict(s: tuple, sign: int) -> str:
    m, t, n = s
    if n < MIN_DATES:
        return f"descriptive only (needs {MIN_DATES} dates)"
    return "PASS" if sign * m > 0 and abs(t) >= T_BAR else "FAIL"


def veto(px: pd.DataFrame, db: pd.DataFrame, reports: dict, d: pd.DataFrame) -> pd.DataFrame:
    """PEAD events (SUE deciles 9-10) with drift_20 and `dq`, the latest DTC quintile published on or before day 0 (NaN if over 21 days old)."""
    ev = ed.attach_paths(px, db[db.decile >= 9].drop(columns="day0").assign(date=db.report_date), reports)
    q = d[d.quint.notna()][["ticker", "signal", "quint"]].astype({"signal": "datetime64[ns]"}).sort_values("signal")
    ev = pd.merge_asof(ev.astype({"day0": "datetime64[ns]"}).sort_values("day0"), q, left_on="day0", right_on="signal", by="ticker", tolerance=STALE)
    return ev.rename(columns={"quint": "dq"})


def check(d: pd.DataFrame, ratio: float, sessions) -> list[str]:
    f: list[str] = []
    if n := int((~d.signal.isin(pd.DatetimeIndex(sessions))).sum()):
        f.append(f"{n} signal dates are not ^GSPC sessions")
    if n := int((d.signal <= d.settlement_date).sum()):
        f.append(f"{n} signal dates are not after settlement")
    if n := int((d.entry.notna() & (d.entry < d.signal)).sum()):
        f.append(f"look-ahead: {n} entries are before the signal date")
    for date in d.settlement_date.drop_duplicates().iloc[::10]:  # a quintile must not depend on any other date's rows
        g = d[d.settlement_date == date]
        if not quintile(g.dtc).equals(g.quint.dropna()):
            f.append(f"quintiles for {date:%Y-%m-%d} differ when recomputed from that date alone")
    if not 0.5 <= ratio <= 2:
        f.append(f"median own DTC / FINRA DTC is {ratio:.2f}, outside 0.5-2 (volume or split units?)")
    return f


def load(conn) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """prices with volume (in-universe plus the benchmark), splits, earnings."""
    uni = "(select ticker from raw.company_profile where in_universe)"
    dw.refuse_live(conn)
    px = pd.DataFrame(dw.bulk(conn, f"select ticker, date, close::real, adj_close::real, volume::real from raw.daily_prices"
                                     f" where ticker = '{ed.BENCH}' or ticker in {uni}"), columns=["ticker", "date", "close", "adj_close", "volume"])
    sp = pd.DataFrame(dw.query(conn, f"select ticker, date, ratio from raw.splits where ticker in {uni}"), columns=["ticker", "date", "ratio"])
    er = pd.DataFrame(dw.query(conn, f"select ticker, report_date from raw.earnings where ticker in {uni}"), columns=["ticker", "report_date"])
    px["date"], sp["date"], er["report_date"] = pd.to_datetime(px.date), pd.to_datetime(sp.date), pd.to_datetime(er.report_date)
    return px, sp, er


def _row(label: str, s: tuple, sign: int | None = None) -> str:
    v = f" {verdict(s, sign)} |" if sign else ""
    return f"| {label} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} |{v}"


def main() -> int:
    start = time.monotonic()
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", nargs="?", choices=["fetch"])
    ap.add_argument("--since", default="2018-01-01")
    a = ap.parse_args()
    if a.cmd == "fetch":
        df = fetch(edgar.universe(), cache_dir(), a.since)
        print(f"{len(df)} rows, {df.settlement_date.nunique()} dates, {df.ticker.nunique()} tickers, {REQUESTS} requests, "
              f"{time.monotonic() - start:.0f}s", file=sys.stderr)
        return 0
    si = pd.read_parquet(cache_dir() / "short_interest.parquet")
    with dw.connect() as conn:
        conn.read_only = True
        prices, splits, earnings = load(conn)
        db = dr.load_events(conn)
    px = cd.benchmark(ed.abnormal_returns(prices))
    reports = {t: np.sort(g.report_date.to_numpy()) for t, g in earnings.groupby("ticker")}
    sessions = np.sort(prices[prices.ticker == ed.BENCH].date.unique())
    d = build(dtc(si, prices, splits), px, sessions)
    ratio = float((d.dtc / d.finra_dtc.where(d.finra_dtc > 0)).median())
    pdt = per_date(d)
    print("# Study D: short interest, days-to-cover quintiles (H-D1); abnormal vs the equal-weighted universe mean, sum of 10 daily ARs\n")
    print(f"Input: {len(si)} FINRA rows, {si.ticker.nunique()} tickers, {si.settlement_date.nunique()} settlement dates "
          f"({si.settlement_date.min():%Y-%m-%d} to {si.settlement_date.max():%Y-%m-%d}). DTC = short shares / own 20-session mean volume "
          f"(volume is split-adjusted, so short shares are scaled by later splits); median own DTC / FINRA DTC = {ratio:.2f}.")
    print(f"- rows with a DTC: {int(d.dtc.notna().sum())}; in a quintile: {int(d.quint.notna().sum())}; with a forward return: "
          f"{int((d.quint.notna() & d.ret.notna()).sum())}; dates with no spread (short of 10 forward sessions or under {MIN_XS} names): "
          f"{d.settlement_date.nunique() - int(pdt.spread.notna().sum())}")
    print("\n## H-D1 primary (top - bottom DTC quintile, forward 10 sessions from the close of the signal date = the 8th ^GSPC session after settlement)\n")
    print("| hypothesis | mean spread % | NW(1) t | dates | verdict |\n|---|---|---|---|---|")
    print(_row("H-D1 Q5 - Q1 (< 0)", stat(pdt.spread), -1))
    print("\n## Quintiles (1 = lowest DTC)\n")
    print("| quintile | mean DTC | mean ret % | NW(1) t | dates |\n|---|---|---|---|---|")
    for q in range(1, 6):
        s = stat(pdt[q]) if q in pdt else (np.nan,) * 3
        print(f"| {q} | {d.dtc[d.quint == q].mean():.2f} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} |")
    halves = [stat(pdt.spread[m]) for m in (pdt.index < SPLIT, pdt.index >= SPLIT)]
    print(f"\n## 2018-2021 vs 2022-2026 (descriptive; signs {'match' if np.sign(halves[0][0]) == np.sign(halves[1][0]) else 'differ'})\n")
    print("| period | mean spread % | NW(1) t | dates |\n|---|---|---|---|")
    for name, s in zip(("2018-2021", "2022-2026"), halves):
        print(_row(name, s))
    ev = veto(px, db, reports, d)
    print("\n## Secondary: PEAD veto, SUE deciles 9-10 drift_20 by the latest published DTC quintile (descriptive; next-report cap)\n")
    print("| set | mean % | t | n | quarters |\n|---|---|---|---|---|")
    for name, m in (("DTC quintile 5", ev.dq == 5), ("DTC quintiles 1-4", ev.dq < 5), ("no recent DTC", ev.dq.isna())):
        s = cd.stat(ev[m], "drift_20")
        print(f"| {name} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} | {s[3]} |")
    (_, diff, t, q), = fd.quarterly_spread(ev, ev.dq == 5, ev.dq < 5, ["drift_20"])
    print(f"\nQ5 minus quintiles 1-4: {diff * 100:.2f} % (t {t:.2f}, {q} quarters; negative would support a veto).")
    print("\nSurvivorship caveat: the universe is today's S&P 500, so long-only levels are biased upward; read these vs the average stock.")
    failures = check(d, ratio, sessions)
    print()
    for x in failures:
        print(f"FAIL {x}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
