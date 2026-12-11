"""Event drift research: dividend changes (E1) and price shocks away from earnings (E2); read-only.

Path maths copies drift.events: vs ^GSPC, a 62-day path from day -1, drift from the close of day +1.
"""

from __future__ import annotations

import argparse
import importlib
import sys
import time

import numpy as np
import pandas as pd
from scipy.stats import spearmanr

import dw
from drift import clustered_se

BENCH = "^GSPC"
PATH_LEN = 62  # days -1..+60
SHOCK_Z, SHOCK_GAP, SHOCK_SPACING, VOL_WINDOW = 2.5, 3, 10, 60
CUT_BIG, CUT_MIN, RAISE_MIN, RESUME_GAP = -0.5, -0.05, 0.05, 400
MIN_RAISES, MIN_DECILE_EVENTS = 30, 100
INIT_AFTER = pd.Timestamp("2016-01-01")
BUCKETS = ["cut >50%", "cut 5-50%", "raise top fifth", "initiation/resumption", "other"]
MIN_CURVE_EVENTS = 30
HORIZONS = {"drift_5": 5, "drift_20": 20, "drift_60": 60}


def abnormal_returns(prices: pd.DataFrame) -> pd.DataFrame:
    """ticker, date, ar, car, n per session: stock adj_close return minus ^GSPC close return, on common dates."""
    m = prices[prices.ticker == BENCH][["date", "close"]].rename(columns={"close": "mc"})
    s = prices[(prices.ticker != BENCH) & (prices.adj_close > 0)].merge(m, on="date").sort_values(["ticker", "date"])
    g = s.groupby("ticker")
    s["ar"] = g.adj_close.pct_change() - g.mc.pct_change()
    s["car"] = s.ar.fillna(0).groupby(s.ticker).cumsum()
    s["n"] = s.groupby("ticker").cumcount()
    return s[["ticker", "date", "ar", "car", "n"]].reset_index(drop=True)


def attach_paths(px: pd.DataFrame, ev: pd.DataFrame, reports: dict | None = None) -> pd.DataFrame:
    """Day 0 is the first session on or after `date`; adds day0, ar0, reaction, drift_5/20/60 and path (full 62 only).

    With `reports` (ticker -> sorted report dates) a path ends at the next report's day -2 close, as drift.events does."""
    by = {t: (g.date.to_numpy(), g.car.to_numpy(), g.ar.to_numpy()) for t, g in px.groupby("ticker")}
    out = []
    for tk, g in ev.groupby("ticker"):
        if tk not in by:
            continue
        dates, car, ar = by[tk]
        d = g.date.to_numpy()
        n0 = np.searchsorted(dates, d)
        ok = (n0 >= 2) & (n0 < len(dates))
        ok[ok] = (dates[n0[ok]] - d[ok]) < np.timedelta64(7, "D")  # a gap this long is no session for the event
        g, n0, d = g[ok], n0[ok], d[ok]  # d too: the reports cap below is indexed by event
        idx = n0[:, None] + np.arange(-1, PATH_LEN - 1)
        path = np.where(idx < len(dates), car[np.minimum(idx, len(dates) - 1)] - car[n0 - 2][:, None], np.nan)
        if reports is not None and tk in reports:
            r = reports[tk]
            j = np.searchsorted(r, d, side="right")
            nn = np.searchsorted(dates, r[np.minimum(j, len(r) - 1)])  # the next report's day 0
            last = np.where((j < len(r)) & (nn < len(dates)), nn - n0 - 2, PATH_LEN)  # no next report in the prices: uncapped
            path[np.arange(-1, PATH_LEN - 1)[None, :] > last[:, None]] = np.nan
        extra = {"day0": dates[n0], "ar0": ar[n0], "reaction": path[:, 2]}
        extra |= {c: path[:, h + 1] - path[:, 2] for c, h in HORIZONS.items()}
        extra["path"] = [None if np.isnan(p).any() else p for p in path]
        extra["path_nan"] = list(path)  # the same path with NaN after the cap, for per-day means over events still in their window
        out.append(g.assign(**extra))
    if out:
        return pd.concat(out, ignore_index=True)
    cols = {"day0": px.date.dtype, **dict.fromkeys(["ar0", "reaction", *HORIZONS], "float64"), "path": object, "path_nan": object}
    return ev.iloc[:0].assign(**{c: pd.Series(dtype=t) for c, t in cols.items()})  # no event attached: same columns as a non-empty result


def breakpoints(src: pd.DataFrame, col: str, quarters, probs, min_n: int, lookback: int = 1) -> dict:
    """Per target quarter, quantiles of `col` over the `lookback` quarters before it; absent when under min_n events."""
    out = {}
    for q in quarters:
        s = src[(src.quarter < q) & (src.quarter >= q - lookback)][col]
        if len(s) >= min_n:
            out[q] = np.quantile(s, probs)
    return out


def grade_dividends(divs: pd.DataFrame, first_price: pd.Series) -> pd.DataFrame:
    """One row per regular dividend with a grade (% change on the previous payment) or an initiation/resumption flag."""
    d = divs[divs.amount > 0].sort_values(["ticker", "ex_date"]).reset_index(drop=True)
    g = d.groupby("ticker")
    prev, nxt, prev_date = g.amount.shift(1), g.amount.shift(-1), g.ex_date.shift(1)
    # a special tops 2x every neighbour it has; the payment after it is graded against the special
    special = ((prev.isna() | (d.amount > 2 * prev)) & (nxt.isna() | (d.amount > 2 * nxt)) & (prev.notna() | nxt.notna()))
    after_special = special.groupby(d.ticker).shift(1, fill_value=False).astype(bool)
    gap = (d.ex_date - prev_date).dt.days
    first = d.ticker.map(first_price)
    init = (prev.isna() & (d.ex_date > INIT_AFTER) & (first < d.ex_date)) | (gap > RESUME_GAP)
    keep = ~special & ~after_special & (init | prev.notna())
    ev = pd.DataFrame({"ticker": d.ticker, "date": d.ex_date, "grade": d.amount / prev - 1, "init": init})[keep]
    ev["grade"] = ev.grade.where(~ev.init)
    ev["quarter"] = ev.date.dt.to_period("Q")
    return ev.reset_index(drop=True)


def bucket_dividends(ev: pd.DataFrame) -> pd.DataFrame:
    """Adds `bucket`; a raise of 5%+ is unbucketed (None) in quarters with no breakpoints to place it."""
    raises = ev[ev.grade >= RAISE_MIN]
    quarters = ev.quarter.unique()
    cuts = (breakpoints(raises, "grade", quarters, [0.8], MIN_RAISES, 4)
            | breakpoints(raises, "grade", quarters, [0.8], MIN_RAISES, 1))  # the previous quarter wins over the trailing year
    thr = ev.quarter.map({q: c[0] for q, c in cuts.items()}).astype(float)
    g, is_raise = ev.grade, ev.grade >= RAISE_MIN
    b = pd.Series("other", index=ev.index, dtype=object)
    b[is_raise] = None
    b[is_raise & thr.notna()] = "other"
    b[is_raise & (g >= thr)] = "raise top fifth"
    b[g <= CUT_MIN] = "cut 5-50%"
    b[g < CUT_BIG] = "cut >50%"
    b[ev.init] = "initiation/resumption"
    return ev.assign(bucket=b)


def dividend_events(px: pd.DataFrame, divs: pd.DataFrame) -> pd.DataFrame:
    graded = grade_dividends(divs, px.groupby("ticker").date.min())
    return attach_paths(px, bucket_dividends(graded))


def shock_events(px: pd.DataFrame, earnings: pd.DataFrame) -> pd.DataFrame:
    """Sessions with |z| > 2.5 more than 3 sessions from a report and 10+ sessions after the previous kept shock."""
    z = px.ar / px.groupby("ticker").ar.transform(lambda s: s.rolling(VOL_WINDOW).std().shift(1))
    cand = px.assign(z=z)[z.abs() > SHOCK_Z]
    reports = {t: np.sort(g.report_date.to_numpy()) for t, g in earnings.groupby("ticker")}
    sessions = {t: g.date.to_numpy() for t, g in px[px.ticker.isin(cand.ticker.unique())].groupby("ticker")}
    kept, gaps = [], []
    for tk, g in cand.groupby("ticker"):
        ne = np.searchsorted(sessions[tk], reports.get(tk, np.array([], dtype="datetime64[ns]")))
        dist = np.abs(g.n.to_numpy()[:, None] - ne[None, :]).min(1) if len(ne) else np.full(len(g), 10**9)
        last = -10**9
        for i in np.flatnonzero(dist > SHOCK_GAP):
            if g.n.iloc[i] - last >= SHOCK_SPACING:
                kept.append(g.index[i])
                gaps.append(dist[i])
                last = g.n.iloc[i]
    ev = pd.DataFrame({"ticker": cand.ticker, "date": cand.date, "z": cand.z}).loc[kept]
    ev["earn_gap"] = gaps
    ev["quarter"] = ev.date.dt.to_period("Q")
    cuts = breakpoints(ev, "z", ev.quarter.unique(), np.arange(1, 10) / 10, MIN_DECILE_EVENTS)
    ev["decile"] = np.nan
    for q, c in cuts.items():
        m = ev.quarter == q
        ev.loc[m, "decile"] = 1 + np.searchsorted(c, ev.z[m], side="right")
    return attach_paths(px, ev.reset_index(drop=True), reports)


def summarize(ev: pd.DataFrame, group: str, order: list, cols: list[str], vs_average: bool) -> list[tuple]:
    """(bucket, n, [(mean, t)] per col); t clustered by calendar quarter; vs_average subtracts the quarter's all-event mean."""
    q = pd.factorize(ev.quarter)[0]
    x = ev[cols].to_numpy(float)
    if vs_average:
        x = x - ev.groupby("quarter")[cols].transform("mean").to_numpy()
    rows = []
    for b in order:
        m = (ev[group] == b).to_numpy()
        if not m.any():
            continue
        mean, se = np.nanmean(x[m], 0), clustered_se(x[m], q[m])
        rows.append((b, int(m.sum()), list(zip(mean, mean / se))))
    return rows


def mean_path(ev: pd.DataFrame, group: str, order: list, labels: dict | None = None, last_day: int = PATH_LEN - 2,
              vs_average: bool = False) -> pd.DataFrame:
    """grp, grp_label, day, car, events: per-day mean of path_nan by group, days -1..last_day, over events still in their window.

    vs_average subtracts the quarter's all-event mean path first. Days with under MIN_CURVE_EVENTS events are dropped as noise."""
    cols = ["grp", "grp_label", "day", "car", "events"]
    if ev.empty:
        return pd.DataFrame(columns=cols)
    p = np.vstack(ev.path_nan)[:, : last_day + 2]
    if vs_average:
        p = p - pd.DataFrame(p).groupby(ev.quarter.to_numpy()).transform("mean").to_numpy()
    out = []
    for b in order:
        x = p[(ev[group] == b).to_numpy()]
        n = (~np.isnan(x)).sum(0) if len(x) else np.zeros(p.shape[1], int)
        d = pd.DataFrame({"grp": str(b), "grp_label": (labels or {}).get(b, str(b)), "day": np.arange(-1, last_day + 1),
                          "car": np.nansum(x, 0) / np.maximum(n, 1), "events": n})
        out.append(d[d.events >= MIN_CURVE_EVENTS])
    return pd.concat(out, ignore_index=True) if out else pd.DataFrame(columns=cols)


def decile_spread(ev: pd.DataFrame, cols: list[str]) -> list[tuple]:
    """Per col: mean of the quarterly (decile 10 - decile 1) spreads, its t-stat and the quarters; the same against any baseline."""
    p = ev[ev.decile.isin([1, 10])].groupby(["quarter", "decile"])[cols].mean()
    s = p.xs(10, level="decile") - p.xs(1, level="decile")
    return [(c, s[c].mean(), s[c].mean() / (s[c].std() / np.sqrt(s[c].count())), int(s[c].count())) for c in cols]


def check(e1: pd.DataFrame, e2: pd.DataFrame) -> list[str]:
    """Failures, human-readable; empty means pass."""
    f: list[str] = []
    for name, ev in (("E1", e1), ("E2", e2)):
        n = int((ev.day0 < ev.date).sum())
        if n:
            f.append(f"look-ahead: {n} {name} events have day 0 before their date")
        n = int((ev.path.dropna().map(len) != PATH_LEN).sum())
        if n:
            f.append(f"{n} {name} paths are not {PATH_LEN} long")
    if missing := [b for b in BUCKETS[:4] if b not in set(e1.bucket)]:
        f.append(f"E1 buckets are empty: {missing}")
    if missing := [d for d in range(1, 11) if d not in set(e2.decile)]:
        f.append(f"E2 deciles are empty: {missing}")
    else:
        m = e2.groupby("decile").ar0.mean()
        rho = spearmanr(m.index, m.to_numpy())[0]
        if not rho >= 0.9:
            f.append(f"E2 day-0 reaction does not rise with decile: Spearman {rho} < 0.9")
    n = int((e2.earn_gap <= SHOCK_GAP).sum())
    if n:
        f.append(f"{n} E2 shocks are within {SHOCK_GAP} sessions of an earnings date")
    return f


def load(conn, extend: bool = False, days: int | None = None) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """prices (in-universe plus the benchmark), earnings, dividends; with `extend`, the pre-2015 history.py parquet is spliced in.
    `days` limits the prices to that many calendar days up to the latest benchmark close."""
    uni = "(select ticker from raw.company_profile where in_universe)"
    if not days:
        dw.refuse_live(conn)
    recent = f" and date > (select max(date) from raw.daily_prices where ticker = '{BENCH}') - {days}" if days else ""
    out = []
    for q, cols in (
        (f"select ticker, date, close::real, adj_close::real from raw.daily_prices where (ticker = '{BENCH}' or ticker in {uni}){recent}",
         ["ticker", "date", "close", "adj_close"]),
        (f"select ticker, report_date from raw.earnings where ticker in {uni}", ["ticker", "report_date"]),
        (f"select ticker, ex_date, amount from raw.dividends where ticker in {uni}", ["ticker", "ex_date", "amount"]),
    ):
        df = pd.DataFrame(dw.bulk(conn, q), columns=cols)
        for c in ("date", "report_date", "ex_date"):
            if c in df:
                df[c] = pd.to_datetime(df[c])
        out.append(df)
    if extend:
        history = importlib.import_module("history")  # --extend only; research code that stays out of the image

        r = history.root()
        out = [history.splice_prices(out[0], r), history.splice_earnings(out[1], r), history.splice_divs(out[2], r)]
    return tuple(out)


def _fmt(x) -> str:
    return "-" if x is None or not np.isfinite(x) else f"{x:.2f}"


def _print(title: str, rows: list[tuple], cols: list[str], pct: bool = True) -> None:
    print(f"\n### {title}\n")
    print("| bucket | n | " + " | ".join(f"{c} % | {c} t" for c in cols) + " |")
    print("|---|---|" + "---|---|" * len(cols))
    for b, n, stats in rows:
        print(f"| {b} | {n} | " + " | ".join(f"{_fmt(m * 100)} | {_fmt(t)}" for m, t in stats) + " |")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--extend", action="store_true", help="splice in the pre-2015 history.py data and print PEAD on the SRW SUE basis")
    args = ap.parse_args()
    start = time.monotonic()
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings, divs = load(conn, args.extend)
    px = abnormal_returns(prices)
    e1, e2 = dividend_events(px, divs), shock_events(px, earnings)
    cols = ["reaction", "drift_5", "drift_20", "drift_60"]
    print("# Event drift (market-adjusted vs ^GSPC, drift from the close of day +1)")
    print("\nE1 day 0 is the ex-date: raw.dividends has no declaration dates, so the announcement reaction is not measured.")
    for tag, ev, group, order, c in (
        ("E1 dividends", e1, "bucket", BUCKETS, cols),
        ("E2 shocks", e2, "decile", list(range(1, 11)), ["ar0"] + cols),
    ):
        print(f"\n## {tag}")
        print("\n| bucket | events | full 62-day paths | full drift_20 | full drift_60 |\n|---|---|---|---|---|")
        for b in order:
            m = ev[group] == b
            print(f"| {b} | {int(m.sum())} | {int(ev.path[m].notna().sum())} | {int(ev.drift_20[m].notna().sum())} | {int(ev.drift_60[m].notna().sum())} |")
        _print(f"{tag} vs ^GSPC", summarize(ev, group, order, c, False), c)
        _print(f"{tag} vs the average event in the quarter", summarize(ev, group, order, c, True), c)
    print("\n### E2 top minus bottom decile (same vs ^GSPC and vs the average event: the baseline cancels)\n")
    print("| column | spread % | t | quarters |\n|---|---|---|---|")
    for c, s, t, q in decile_spread(e2, ["ar0"] + cols):
        print(f"| {c} | {_fmt(s * 100)} | {_fmt(t)} | {q} |")
    if args.extend:
        history = importlib.import_module("history")

        srw = history.splice_events(px, history.root())
        print("\n## PEAD on the SRW SUE basis (history.py events; abnormal vs ^GSPC, paths capped at the next report, quarterly top - bottom decile)")
        print("\n`decile` is on the previous quarter's breakpoints, as drift.events has it (primary); `decile_q` is the own-quarter decile (reference, uses same-quarter data).")
        print("\n| sample | decile | column | spread % | t | quarters |\n|---|---|---|---|---|---|")
        for since in ("2011-01-01", "2015-01-01"):
            ev = srw[srw.report_date >= since]
            for d in ("decile", "decile_q"):
                for c, sp_, t, q in decile_spread(ev.assign(decile=ev[d]), ["reaction", "drift_20", "drift_60"]):
                    print(f"| {since[:4]}-2026 | {d} | {c} | {_fmt(sp_ * 100)} | {_fmt(t)} | {q} |")
    failures = check(e1, e2)
    print()
    for f in failures:
        print(f"FAIL {f}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
