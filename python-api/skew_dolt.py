"""Study E, weekly option skew from the DoltHub post-no-preference/options archive (H-E1); read-only research code.

    python skew_dolt.py extract [--since 2019-01-01] [--force]   # DOLT_REPO clone -> SKEW_DIR/months/*.parquet -> SKEW_DIR/weekly.parquet
    python skew_dolt.py study                                     # H-E1 from SKEW_DIR/weekly.parquet and raw.daily_prices

Env: DOLT_REPO (the clone, run from there), DOLT_BIN (default `dolt`), SKEW_DIR (default data/skew_dolt next to this file).
Data: Dolt option_chain, CC BY-SA 4.0, private research use. Its `vol` column is the VENDOR's implied vol (not re-solved here);
bid/ask are used only to keep live quotes (bid > 0, ask >= bid, vol > 0) and for the put-call-parity spot diagnostic.
Dolt has no spot: strikes are matched to our raw.daily_prices close, un-split-adjusted (close x splits dated after the signal date).
Dates: 2019 rows are Saturday-dated (data = Friday close), later rows are session-dated; a row's signal date is the last session
on or before it, and only a week's last session is kept (Friday, or the last session of a holiday week).

Pre-registered before any result was seen (H-E1), verbatim:
  weekly signal date Friday; skew = otm_put_iv - atm_call_iv; each week rank universe tickers with a skew into quintiles on that
  date only; entry at the next Monday's close (conservative; the Friday close is already priced when the data is known); return
  over the next 5 sessions from that close, minus the equal-weighted mean return of all universe tickers with a return that week
  (market-adjusted); primary metric: mean over weeks of (quintile 1 lowest skew minus quintile 5 highest skew) abnormal return,
  expected sign > 0; t = Newey-West(1) over weekly spreads; PASS needs |t| >= 3, expected sign, >= 50 weeks, and also print the
  descriptive IV-spread (Cremers-Weinbaum) quintile spread (calls rich minus puts rich should be > 0), mean return by quintile,
  2019-2022 vs 2023-2026 split, number of tickers per week, and a coverage line.
Fixed details: ATM = the one strike nearest spot with live quotes on both sides (within 3% of spot); OTM put K/S nearest 0.95 and
OTM call nearest 1.05 (3% tolerance); expiry = nearest 30 DTE among those >= 14 DTE; at least 100 tickers with a skew for a week to
be ranked; ticker-weeks whose put-call-parity spot is over 10% from our close are dropped (wrong company or split units); entry = first ^GSPC session after the signal date, exit = the 5th session after entry; returns are adj_close returns.
"""

from __future__ import annotations

import argparse
import io
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

import dw
import event_drift as ed
import filing_drift as fd
import iv_surface as iv

MIN_DTE, TARGET_DTE, MAX_DTE = 14, 30, 75  # chosen expiry is nearest TARGET among >= MIN; MAX only bounds the SQL scan
HOLD, MIN_XS, MIN_WEEKS, T_BAR = 5, 100, 50, 3.0  # forward sessions; tickers with a skew per ranked week; weeks for a verdict; |t| bar
PARITY = 0.10  # max |parity spot / spot - 1|
SPLIT = pd.Timestamp("2023-01-01")
# universe ticker -> [(first day, act_symbol Dolt used from then; None = the symbol belonged to another company)], from Dolt's own
# symbol coverage; a ticker not listed keeps its own symbol (BRK-B and BF-B are BRK.B and BF.B)
_ALL = "1900-01-01"
ALIASES = {
    "META": [(_ALL, "FB"), ("2022-06-09", "META")], "BNY": [(_ALL, "BK"), ("2026-05-21", "BNY")],
    "ELV": [(_ALL, "ANTM"), ("2022-06-28", "ELV")], "COR": [(_ALL, "ABC"), ("2023-08-30", "COR")],
    "CPAY": [(_ALL, "FLT"), ("2024-03-25", "CPAY")], "EG": [(_ALL, "RE"), ("2023-07-08", "EG")],
    "RVTY": [(_ALL, "PKI"), ("2023-05-16", "RVTY")], "WTW": [(_ALL, "WLTW"), ("2022-01-08", "WTW")],
    "VTRS": [(_ALL, "MYL"), ("2020-11-17", "VTRS")], "MRSH": [(_ALL, "MMC"), ("2026-01-14", "MRSH")],
    "FISV": [(_ALL, "FISV"), ("2023-06-03", "FI"), ("2025-11-11", "FISV")], "DOC": [(_ALL, "PEAK"), ("2024-03-05", "DOC")],
    "BALL": [(_ALL, "BLL"), ("2022-05-10", "BALL")], "TFC": [(_ALL, "BBT"), ("2019-12-08", "TFC")],
    "BKR": [(_ALL, "BHGE"), ("2019-10-13", "BKR")], "GEN": [(_ALL, "SYMC"), ("2019-11-03", "NLOK"), ("2022-11-08", "GEN")],
    "LHX": [(_ALL, "HRS"), ("2019-07-01", "LHX")], "RTX": [(_ALL, "UTX"), ("2020-04-02", "RTX")],
    "GL": [(_ALL, "TMK"), ("2019-08-04", "GL")], "TT": [(_ALL, "IR"), ("2020-03-03", "TT")],
    "IR": [(_ALL, None), ("2020-03-03", "IR")], "HWM": [(_ALL, "ARNC"), ("2020-04-01", "HWM")],
    "COHR": [(_ALL, "IIVI"), ("2022-09-08", "COHR")], "J": [(_ALL, "JEC"), ("2019-12-08", "J")],
    "BRK-B": [(_ALL, "BRK.B")], "BF-B": [(_ALL, "BF.B")],
}


def skew_dir() -> Path:
    return Path(os.environ.get("SKEW_DIR") or Path(__file__).parent / "data" / "skew_dolt")


def dolt(query: str) -> pd.DataFrame:
    """Run one query in the clone (DOLT_REPO) and return it as a frame; Dolt's own error text is raised on failure."""
    r = subprocess.run([os.environ.get("DOLT_BIN", "dolt"), "sql", "-r", "csv", "-q", query], cwd=os.environ.get("DOLT_REPO"),
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr.strip() or f"dolt exited {r.returncode}")
    return pd.read_csv(io.StringIO(r.stdout)) if r.stdout.strip() else pd.DataFrame()  # no rows: Dolt prints nothing


def symbol_for(ticker: str, day: pd.Timestamp) -> str | None:
    """The act_symbol Dolt used for a current universe ticker on `day` (None: that symbol then belonged to another company)."""
    sym = ticker
    for since, s in ALIASES.get(ticker, []):
        if day >= pd.Timestamp(since):
            sym = s
    return sym


def week_signals(dolt_dates, sessions) -> pd.DataFrame:
    """One Dolt date per week whose session (the last session on or before it, within 3 days) is the week's last: dolt_date, signal."""
    sessions = pd.DatetimeIndex(sessions).astype("datetime64[ns]").sort_values()
    dd = pd.DatetimeIndex(pd.to_datetime(list(dolt_dates))).astype("datetime64[ns]").sort_values()
    i = sessions.searchsorted(dd, side="right") - 1
    m = pd.DataFrame({"dolt_date": dd, "signal": sessions[np.maximum(i, 0)]})
    m = m[(i >= 0) & (m.dolt_date - m.signal <= pd.Timedelta(days=3))]
    last = pd.Series(sessions, index=sessions).groupby(sessions.to_period("W")).max()
    m = m[m.signal == m.signal.dt.to_period("W").map(last)]
    return m.assign(exact=m.dolt_date != m.signal).sort_values(["signal", "exact"]).drop_duplicates("signal").drop(columns="exact").reset_index(drop=True)


def pick_expiry(chain: pd.DataFrame, signal: pd.Timestamp) -> pd.DataFrame:
    """Adds `dte` and keeps, per ticker, only the expiry nearest TARGET_DTE among those with at least MIN_DTE (the nearer one on a tie)."""
    c = chain.assign(dte=(pd.to_datetime(chain.expiration) - signal).dt.days)
    e = c[c.dte >= MIN_DTE][["ticker", "expiration", "dte"]].drop_duplicates()
    e = e.assign(gap=(e.dte - TARGET_DTE).abs()).sort_values(["ticker", "gap", "dte"]).drop_duplicates("ticker")
    return c.merge(e[["ticker", "expiration"]], on=["ticker", "expiration"])


def build_row(chain: pd.DataFrame, spot: float) -> dict | None:
    """IVs from one ticker's one-expiry chain (strike, call_put, bid, ask, vol); None when no strike qualifies."""
    live = chain[(chain.bid > 0) & (chain.ask >= chain.bid) & (chain.vol > 0)]
    calls = live[live.call_put == "Call"].to_dict("records")
    puts = live[live.call_put == "Put"].to_dict("records")
    put_at = {q["strike"]: q for q in puts}
    atm = iv.nearest_strike([q for q in calls if q["strike"] in put_at], spot, 1.0)  # one strike quoted on both sides
    pa = atm and put_at[atm["strike"]]
    otm_put, otm_call = iv.nearest_strike(puts, spot, 0.95), iv.nearest_strike(calls, spot, 1.05)
    row = {
        "atm_strike": atm and atm["strike"], "atm_call_iv": atm and atm["vol"], "atm_put_iv": pa and pa["vol"],
        "otm_put_iv": otm_put and otm_put["vol"], "otm_call_iv": otm_call and otm_call["vol"],
        # K + C - P at the ATM strike; near spot only if the date alignment is right
        "parity_spot": atm and atm["strike"] + (atm["bid"] + atm["ask"]) / 2 - (pa["bid"] + pa["ask"]) / 2,
    }
    if all(row[k] is None for k in ("atm_call_iv", "atm_put_iv", "otm_put_iv", "otm_call_iv")):
        return None
    return {**row, "skew": iv.skew(row), "iv_spread": iv.iv_spread(row)}


def extract_date(dolt_date: pd.Timestamp, signal: pd.Timestamp, spot: pd.Series) -> list[dict]:
    """Rows for one signal date: `spot` is Series ticker -> unadjusted close on the signal date."""
    syms = {s: t for t in spot.index if (s := symbol_for(t, signal))}
    quoted = ", ".join(f"'{s}'" for s in syms)
    lo, hi = (signal + pd.Timedelta(days=d) for d in (MIN_DTE, MAX_DTE))
    c = dolt(f"select act_symbol, expiration, strike, call_put, bid, ask, vol from option_chain where date = '{dolt_date:%Y-%m-%d}'"
             f" and act_symbol in ({quoted}) and expiration between '{lo:%Y-%m-%d}' and '{hi:%Y-%m-%d}'")
    if c.empty:
        return []
    c = pick_expiry(c.assign(ticker=c.act_symbol.map(syms)), signal)
    rows = []
    for t, g in c.groupby("ticker"):
        if r := build_row(g, float(spot[t])):
            rows.append({"ticker": t, "signal": signal, "dolt_date": dolt_date, "expiry": pd.Timestamp(g.expiration.iloc[0]),
                         "dte": int(g.dte.iloc[0]), "spot": float(spot[t]), **r})
    return rows


def load(conn) -> tuple[pd.DataFrame, pd.DataFrame]:
    """prices (universe plus the benchmark: ticker, date, close, adj_close) and the universe's splits."""
    uni = "(select ticker from raw.company_profile where in_universe)"
    dw.refuse_live(conn)
    px = pd.DataFrame(dw.bulk(conn, f"select ticker, date, close::real, adj_close::real from raw.daily_prices where date >= '2018-12-01' and adj_close > 0"
                                     f" and (ticker = '{ed.BENCH}' or ticker in {uni})"), columns=["ticker", "date", "close", "adj_close"])
    sp = pd.DataFrame(dw.query(conn, f"select ticker, date, ratio from raw.splits where ticker in {uni}"), columns=["ticker", "date", "ratio"])
    px["date"], sp["date"] = pd.to_datetime(px.date), pd.to_datetime(sp.date)
    return px, sp


def unadjusted(px: pd.DataFrame, splits: pd.DataFrame) -> pd.DataFrame:
    """px with `close` as quoted on its day: raw.daily_prices closes are split-adjusted, so multiply by splits dated after the row."""
    px = px.assign(close=px.close.astype(float))
    for t, s, r in zip(splits.ticker, splits.date, splits.ratio):
        px.loc[(px.ticker == t) & (px.date < s), "close"] *= r
    return px


def write_month(rows: list[dict], f: Path) -> None:
    """One month's parquet, written via a temp file so an interrupted run never leaves a half file that resume would skip."""
    df = pd.DataFrame(rows, columns=COLUMNS)
    for c in ("signal", "dolt_date", "expiry"):  # an empty month would otherwise be object dtype and break later `.dt` use
        df[c] = pd.to_datetime(df[c]).astype("datetime64[ns]")
    tmp = f.with_name(f.name + ".tmp")
    df.to_parquet(tmp)
    os.replace(tmp, f)


def combine(root: Path, since: pd.Timestamp) -> pd.DataFrame:
    """All month files with signal >= since (an earlier run may have written older months)."""
    files = sorted((root / "months").glob("*.parquet"))
    if not files:
        raise SystemExit(f"no month files in {root / 'months'}: nothing extracted")
    out = pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)
    return out[out.signal >= since].reset_index(drop=True)


def extract(since: str, force: bool) -> int:
    start = time.monotonic()
    root = skew_dir()
    (root / "months").mkdir(parents=True, exist_ok=True)
    with dw.connect() as conn:
        conn.read_only = True
        px, splits = load(conn)
    sessions = np.sort(px[px.ticker == ed.BENCH].date.unique())
    uni = sorted(set(px.ticker) - {ed.BENCH})
    dates = pd.to_datetime(dolt("select distinct date from option_chain").date)
    wk = week_signals(dates, sessions)
    since = max(pd.Timestamp(since), dates.min() - pd.Timedelta(days=3)).strftime("%Y-%m-%d")  # weeks before Dolt starts are not gaps
    wk = wk[wk.signal >= pd.Timestamp(since)]
    for month, w in wk.groupby(wk.signal.dt.to_period("M")):
        f = root / "months" / f"{month}.parquet"
        if f.exists() and not force:
            continue
        spots = unadjusted(px[px.date.isin(w.signal) & px.ticker.isin(uni)], splits[splits.ticker.isin(uni)])
        rows = []
        for dd, sg in zip(w.dolt_date, w.signal):
            s = spots[spots.date == sg].set_index("ticker").close.dropna()
            rows += extract_date(dd, sg, s[s > 0])
        write_month(rows, f)
        print(f"{month}: {len(w)} weeks, {len(rows)} rows, {time.monotonic() - start:.0f}s", file=sys.stderr)
    out = combine(root, pd.Timestamp(since))
    out.to_parquet(root / "weekly.parquet")
    never = sorted(set(uni) - set(out.ticker))
    print(f"{len(out)} rows, {out.signal.nunique()} weeks, {out.ticker.nunique()} of {len(uni)} universe tickers, {time.monotonic() - start:.0f}s")
    print(f"weeks with no Friday-equivalent Dolt date: {sessions_weeks(sessions, since) - len(wk)}")
    print(f"universe tickers never matched ({len(never)}): {' '.join(never)}")
    return 0


COLUMNS = ["ticker", "signal", "dolt_date", "expiry", "dte", "spot", "atm_strike", "atm_call_iv", "atm_put_iv", "otm_put_iv",
           "otm_call_iv", "parity_spot", "skew", "iv_spread"]


def sessions_weeks(sessions, since: str) -> int:
    s = pd.DatetimeIndex(sessions)
    return s[s >= pd.Timestamp(since)].to_period("W").nunique()


# ---------------------------------------------------------------- study


def quintile(x: pd.Series) -> pd.Series:
    """1-5 from this cross-section alone (ties share the average rank); empty when fewer than MIN_XS values."""
    x = x.dropna()
    if len(x) < MIN_XS:
        return pd.Series(dtype=float)
    return np.ceil(x.rank(pct=True) * 5).clip(1, 5)


def clean(w: pd.DataFrame) -> pd.DataFrame:
    """Drops ticker-weeks whose parity spot is more than PARITY from our close; rows with no ATM strike have none to test."""
    return w[~((w.parity_spot / w.spot - 1).abs() > PARITY)].reset_index(drop=True)


def alignment(w: pd.DataFrame, px: pd.DataFrame) -> pd.DataFrame:
    """Median |parity spot / close - 1| by era against the close one session before the signal date, on it, and one after (the entry)."""
    wide = px[px.ticker != ed.BENCH].pivot(index="date", columns="ticker", values="close")
    si, ci = wide.index.get_indexer(w.signal), wide.columns.get_indexer(w.ticker)
    ok = (si >= 0) & (ci >= 0)  # a row with no close on its signal date or no price series cannot be aligned
    w, si, ci, v = w[ok], si[ok], ci[ok], wide.to_numpy()
    era = np.where(w.dolt_date.dt.day_of_week == 5, "Saturday-dated (2019)", np.where(w.dolt_date.dt.year <= 2024, "2020-2024", "2025-2026"))
    out = {}
    for name, off in (("session before", -1), ("signal date", 0), ("entry", 1)):
        j = np.clip(si + off, 0, len(wide) - 1)
        out[name] = (w.parity_spot / (w.spot * v[j, ci] / v[si, ci]) - 1).abs()
    return pd.DataFrame(out).groupby(era).median()


def forward(px: pd.DataFrame, signals) -> pd.DataFrame:
    """ticker, signal, entry, ret, ar: ret = adj_close return from the close of the first ^GSPC session after the signal date to the
    HOLD-th session after that; ar = ret minus the mean ret of every ticker with a return for that signal date."""
    sessions = np.sort(px[px.ticker == ed.BENCH].date.unique())
    adj = px[px.ticker != ed.BENCH].pivot(index="date", columns="ticker", values="adj_close").reindex(sessions)
    out = []
    for s in pd.DatetimeIndex(signals):
        e = int(np.searchsorted(sessions, s.to_datetime64(), side="right"))  # strictly after the signal date
        if e + HOLD >= len(sessions):
            continue
        r = (adj.iloc[e + HOLD] / adj.iloc[e] - 1).dropna()
        out.append(pd.DataFrame({"ticker": r.index, "signal": s, "entry": pd.Timestamp(sessions[e]), "ret": r.to_numpy()}))
    if not out:
        raise ValueError("no signal date has HOLD sessions after it in the price history")
    f = pd.concat(out, ignore_index=True)
    return f.assign(ar=f.ret - f.groupby("signal").ret.transform("mean"))


def build(w: pd.DataFrame, px: pd.DataFrame) -> pd.DataFrame:
    """Weekly rows with `q` (skew quintile) and `qs` (IV-spread quintile), each ranked within its own signal date, plus the forward ar."""
    d = w.copy()
    for col, name in (("skew", "q"), ("iv_spread", "qs")):
        d[name] = pd.concat([quintile(g[col]) for _, g in d.groupby("signal")]).reindex(d.index)
    return d.merge(forward(px, d.signal.unique()), on=["ticker", "signal"], how="left")


def per_week(d: pd.DataFrame, col: str) -> pd.DataFrame:
    """Mean ar per signal date and quintile, plus `lo_hi` = Q1 - Q5 (NaN where either extreme is missing)."""
    p = d[d.ar.notna() & d[col].notna()].groupby(["signal", col]).ar.mean().unstack()
    return p.assign(lo_hi=p[1] - p[5]) if {1, 5} <= set(p) else p.assign(lo_hi=np.nan)


def stat(x: pd.Series) -> tuple:
    """(mean, NW(1) t, weeks) of a weekly series."""
    x = x.dropna()
    return x.mean(), fd.newey_west_t(x.to_numpy(), lags=1), len(x)


def verdict(s: tuple, sign: int) -> str:
    m, t, n = s
    if n < MIN_WEEKS:
        return f"descriptive only (needs {MIN_WEEKS} weeks)"
    return "PASS" if sign * m > 0 and abs(t) >= T_BAR else "FAIL"


def check(d: pd.DataFrame, px: pd.DataFrame) -> list[str]:
    f: list[str] = []
    sessions = pd.DatetimeIndex(np.sort(px[px.ticker == ed.BENCH].date.unique()))
    if n := int((~d.signal.isin(sessions)).sum()):
        f.append(f"{n} signal dates are not ^GSPC sessions")
    h = d[d.entry.notna()]
    if n := int((~np.isfinite(h.ret)).sum()):
        f.append(f"{n} forward returns are not finite (a zero adj_close?)")
    if n := int((h.entry <= h.signal).sum()):
        f.append(f"look-ahead: {n} entries are not after the signal date")
    if n := int((h.entry <= h.dolt_date).sum()):
        f.append(f"look-ahead: {n} entries are not after the Dolt date the quotes are stamped with")
    if n := int((h.entry - h.signal > pd.Timedelta(days=5)).sum()):
        f.append(f"{n} entries are more than 5 days after the signal date (Monday expected)")
    for date in d.signal.drop_duplicates().iloc[::10]:  # a quintile must not depend on any other date's rows
        g = d[d.signal == date]
        for col, name in (("skew", "q"), ("iv_spread", "qs")):
            if not quintile(g[col]).equals(g[name].dropna()):
                f.append(f"{name} for {date:%Y-%m-%d} differs when recomputed from that date alone")
    adj = px[px.ticker != ed.BENCH].set_index(["ticker", "date"]).adj_close
    for _, r in h[h.ret.notna()].iloc[:: max(1, len(h) // 50)].iterrows():  # ret runs entry close to HOLD sessions on
        i = int(sessions.get_loc(r.entry))
        if abs(adj[(r.ticker, sessions[i + HOLD])] / adj[(r.ticker, r.entry)] - 1 - r.ret) > 1e-9:
            f.append(f"{r.ticker} {r.signal:%Y-%m-%d}: ret is not the {HOLD}-session return from the entry close")
    return f


def _row(label: str, s: tuple, sign: int | None = None) -> str:
    v = f" {verdict(s, sign)} |" if sign else ""
    return f"| {label} | {s[0] * 100:.3f} | {s[1]:.2f} | {s[2]} |{v}"


def main_study() -> int:
    start = time.monotonic()
    w = pd.read_parquet(skew_dir() / "weekly.parquet")
    with dw.connect() as conn:
        conn.read_only = True
        px, _ = load(conn)
    raw_rows, w = len(w), clean(w)
    d = build(w, px)
    uni = px[px.ticker != ed.BENCH].ticker.nunique()
    p, ps = per_week(d, "q"), per_week(d, "qs")
    n = d[d.q.notna() & d.ar.notna()].groupby("signal").size()
    print("# Study E: weekly option skew from Dolt (H-E1); abnormal vs the equal-weighted universe mean, 5 sessions from the Monday close\n")
    print(f"Coverage: {w.ticker.nunique()} of {uni} universe tickers have rows; {len(w)} ticker-weeks over {w.signal.nunique()} weeks "
          f"({w.signal.min():%Y-%m-%d} to {w.signal.max():%Y-%m-%d}); with a skew {int(w["skew"].notna().sum())}, with an IV spread "
          f"{int(w.iv_spread.notna().sum())}; weeks ranked with a forward return {int(p.lo_hi.notna().sum())}; "
          f"{raw_rows - len(w)} of {raw_rows} extracted rows dropped for parity spot over {PARITY:.0%} off; median |parity spot / spot - 1| = "
          f"{float((w.parity_spot / w.spot - 1).abs().median()):.4f}. Vendor IV, not re-solved.")
    print(f"Tickers per ranked week (skew and forward return): min {n.min()}, median {int(n.median())}, max {n.max()}")
    print("\n## Date alignment: median |parity spot / close - 1| (the signal-date close should be nearest in every era)\n")
    print("| era | session before | signal date | entry |\n|---|---|---|---|")
    for era, r in alignment(w, px).iterrows():
        print(f"| {era} | {r['session before']:.4f} | {r['signal date']:.4f} | {r['entry']:.4f} |")
    print("\n## H-E1 primary (skew quintile 1 lowest minus quintile 5 highest, abnormal return over 5 sessions from the next Monday's close)\n")
    print("| hypothesis | mean spread % | NW(1) t | weeks | verdict |\n|---|---|---|---|---|")
    print(_row("H-E1 Q1 - Q5 (> 0)", stat(p.lo_hi), 1))
    print("\n## Descriptive: IV spread (atm_call_iv - atm_put_iv), Q5 calls rich minus Q1 puts rich (Cremers-Weinbaum expects > 0)\n")
    print("| set | mean spread % | NW(1) t | weeks |\n|---|---|---|---|")
    print(_row("Q5 - Q1 IV spread", stat(-ps.lo_hi)))
    print("\n## Mean weekly abnormal return by skew quintile (1 = lowest skew)\n")
    print("| quintile | mean skew | mean ar % | NW(1) t | weeks |\n|---|---|---|---|---|")
    for q in range(1, 6):
        s = stat(p[q]) if q in p else (np.nan,) * 3
        print(f"| {q} | {d["skew"][d.q == q].mean():.4f} | {s[0] * 100:.3f} | {s[1]:.2f} | {s[2]} |")
    halves = [stat(p.lo_hi[m]) for m in (p.index < SPLIT, p.index >= SPLIT)]
    print(f"\n## 2019-2022 vs 2023-2026 (descriptive; signs {'match' if np.sign(halves[0][0]) == np.sign(halves[1][0]) else 'differ'})\n")
    print("| period | mean spread % | NW(1) t | weeks |\n|---|---|---|---|")
    for name, s in zip(("2019-2022", "2023-2026"), halves):
        print(_row(name, s))
    print("\nSurvivorship caveat: the universe is today's S&P 500 (Dolt's early years list the then-index), so levels are biased; read spreads.")
    failures = check(d, px)
    print()
    for x in failures:
        print(f"FAIL {x}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if failures else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("extract")
    e.add_argument("--since", default="2019-01-01")
    e.add_argument("--force", action="store_true")
    sub.add_parser("study")
    a = ap.parse_args()
    return extract(a.since, a.force) if a.cmd == "extract" else main_study()


if __name__ == "__main__":
    sys.exit(main())
