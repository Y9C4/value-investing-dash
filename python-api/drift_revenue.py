"""Study B (H-B1): does a revenue surprise (SURGE, XBRL, as first reported) confirm PEAD? Read-only.

An event gets SURGE only if every quarter behind it was filed by day 0 + 3 sessions, and its drift starts at the close of
the session the SURGE is known. Paths come from event_drift.attach_paths (capped at the next report); the live
drift.events.drift_60 still runs a full 60 sessions, its window migration is not applied.
"""

from __future__ import annotations

import sys
import time

import numpy as np
import pandas as pd

import dw
import event_drift as ed
import xbrl

GRID = 91.3125  # days per quarter: ends of 52/53-week firms stay within a few days of their slot
MATCH_DAYS = 90  # the reported quarter ended 1-90 days before the report; the one before it ended 105+
SESSIONS = 3
HISTORY = 13  # quarters behind a SURGE: q and the 12 feeding its 8 previous changes
MIN_BREAK = 100
MIN_EVENTS, MIN_QUARTERS, T_PASS = 300, 30, 3.0


def surge(q: pd.DataFrame) -> pd.DataFrame:
    """Adds `surge` (Jegadeesh-Livnat) and `known` (latest first-filed date among the quarters it uses) to quarterly revenue rows."""
    out = []
    for _, g in q.groupby("ticker"):
        # slots count from the firm's own first quarter, so a quarter end near a slot boundary cannot flip slots
        g = g.assign(i=np.round((g.end - g.end.min()).dt.days / GRID).astype(int)).drop_duplicates("i").set_index("i")
        grid = np.arange(g.index.min(), g.index.max() + 1)
        rev = g.rev.reindex(grid)
        d = rev - rev.shift(4)
        prior = d.shift(1).rolling(8, min_periods=8)  # the 8 changes before this quarter, not its own
        sd = prior.std()
        filed = g.filed.map(pd.Timestamp.toordinal).reindex(grid).astype(float)
        known = filed.rolling(HISTORY, min_periods=HISTORY).max()
        g = g.assign(surge=((d - prior.mean()) / sd.where(sd > 0)).reindex(g.index),
                     known=known.reindex(g.index).map(lambda x: pd.NaT if np.isnan(x) else pd.Timestamp.fromordinal(int(x))))
        out.append(g.reset_index(drop=True))
    return pd.concat(out, ignore_index=True) if out else q.assign(surge=np.nan, known=pd.NaT)


def join_surge(ev: pd.DataFrame, qs: pd.DataFrame, sessions: np.ndarray) -> pd.DataFrame:
    """Adds qend, surge, known, cutoff (day 0 + 3 sessions) and reason ('ok' or why there is no SURGE) to events."""
    d0 = ev.day0.to_numpy("datetime64[ns]")
    pos = np.searchsorted(sessions, d0) + SESSIONS
    cutoff = pd.to_datetime(np.where(pos < len(sessions), sessions[np.minimum(pos, len(sessions) - 1)], np.datetime64("NaT")))
    ev = ev.assign(cutoff=cutoff, report_date=ev.report_date.astype("datetime64[ns]")).sort_values("report_date")
    ns = {c: qs[c].astype("datetime64[ns]") for c in ("end", "known")}  # pandas keeps the parquet's unit; merge_asof wants equal ones
    m = pd.merge_asof(ev, qs.assign(**ns)[["ticker", "end", "surge", "known"]].rename(columns={"end": "qend"}).sort_values("qend"),
                      left_on="report_date", right_on="qend", by="ticker", direction="backward",
                      allow_exact_matches=False, tolerance=pd.Timedelta(days=MATCH_DAYS))
    reason = np.select(
        [~m.ticker.isin(qs.ticker.unique()), m.qend.isna(), m.surge.isna(), m.known > m.cutoff, m.cutoff.isna()],
        ["no xbrl", "no quarter", "no history", "filed late", "no cutoff"], "ok")
    m.index = ev.index  # merge_asof keeps the left order, so the caller's index comes back
    return m.assign(reason=reason, surge=m.surge.where(reason == "ok")).sort_index()


def add_entry(ev: pd.DataFrame, sessions: np.ndarray) -> pd.DataFrame:
    """Adds `entry` (session offset from day 0 of the close the SURGE is known at, at least +1) and `drift_e`, the drift from
    there to day 60 (NaN when the next report caps the path, as drift_60); only for events with a SURGE."""
    ok = (ev.reason == "ok").to_numpy()
    known = ev.known.astype("datetime64[ns]").to_numpy()
    k = np.searchsorted(sessions, np.where(ok, known, np.datetime64("2000-01-01"))) - np.searchsorted(sessions, ev.day0.to_numpy("datetime64[ns]"))
    entry = np.where(ok, np.clip(k, 1, SESSIONS), 1)
    p = np.vstack(ev.path_nan) if len(ev) else np.empty((0, ed.PATH_LEN))
    drift_e = p[np.arange(len(ev)), ed.PATH_LEN - 1] - p[np.arange(len(ev)), entry + 1]  # path[j + 1] is day j
    return ev.assign(entry=entry, drift_e=np.where(ok, drift_e, np.nan))


def add_fifths(ev: pd.DataFrame) -> pd.DataFrame:
    """surge_q 1..5 on the previous calendar quarter's SURGE quintiles; sue_q 1..5 from drift.events' deciles."""
    cuts = ed.breakpoints(ev[ev.surge.notna()], "surge", ev.quarter.unique(), [.2, .4, .6, .8], MIN_BREAK)
    sq = pd.Series(np.nan, index=ev.index)
    for q, c in cuts.items():
        m = (ev.quarter == q) & ev.surge.notna()
        sq[m] = 1 + np.searchsorted(c, ev.surge[m], side="right")
    return ev.assign(surge_q=sq, sue_q=(ev.decile + 1) // 2)


def diff(a: pd.DataFrame, b: pd.DataFrame, col: str = "drift_e") -> dict:
    """Mean of the quarterly (mean a - mean b) differences and its t (std of the quarterly differences), over quarters with both."""
    d = (a.groupby("quarter")[col].mean() - b.groupby("quarter")[col].mean()).dropna()
    n = len(d)
    t = d.mean() / (d.std() / np.sqrt(n)) if n > 1 else np.nan
    return {"diff": d.mean(), "t": t, "quarters": n,
            "n": int(a.quarter.isin(d.index).sum() + b.quarter.isin(d.index).sum()),
            "n_a": int(a.quarter.isin(d.index).sum()), "n_b": int(b.quarter.isin(d.index).sum())}


def verdict(r: dict, sign: int = 1) -> str:
    if r["n"] < MIN_EVENTS or r["quarters"] < MIN_QUARTERS:
        return "descriptive only"
    return "PASS" if sign * r["diff"] > 0 and abs(r["t"]) >= T_PASS else "FAIL"


def sides(ev: pd.DataFrame) -> dict:
    """The two comparisons: SUE top fifth (SURGE top vs not) and SUE bottom fifth (SURGE bottom vs not)."""
    d = ev[ev.drift_e.notna() & ev.surge_q.notna()]
    top, bot = d[d.sue_q == 5], d[d.sue_q == 1]
    return {"top": diff(top[top.surge_q == 5], top[top.surge_q < 5]), "bottom": diff(bot[bot.surge_q == 1], bot[bot.surge_q > 1])}


def check(ev: pd.DataFrame, raw: pd.DataFrame, qs: pd.DataFrame, sessions: np.ndarray, db_day0: pd.DataFrame) -> list[str]:
    """Failures from data this module did not compute: raw filing dates, the DB's day 0 and a by-hand SURGE."""
    f: list[str] = []
    used = ev[ev.reason == "ok"]
    # filing dates straight from the raw rows, the cutoff as the 3rd session after day 0
    r = raw[raw.tag.isin(xbrl.REVENUE) & raw.form.str.startswith("10-") & raw.start.notna()]
    r = r[(r.end - r.start).dt.days.between(xbrl.QUARTER_DAYS[0], xbrl.YEAR_DAYS[1])]
    first = r.groupby(["ticker", "end"]).filed.min()
    got = pd.Series(list(zip(used.ticker, used.qend)), index=used.index).map(first)
    cut = used.day0.map(lambda d: pd.Timestamp(sessions[sessions > np.datetime64(d)][SESSIONS - 1]))
    if n := int((got.isna() | (got > cut)).sum()):
        f.append(f"look-ahead: {n} used quarters were first filed after day 0 + {SESSIONS} sessions")
    if n := int((used.known > used.cutoff).sum()) + int((used.qend >= used.report_date).sum()):
        f.append(f"look-ahead: {n} used events know a quarter after the cutoff or match a quarter ending after the report")
    pos = np.searchsorted(sessions, used.day0.to_numpy("datetime64[ns]")) + used.entry.to_numpy()
    entry_day = pd.to_datetime(sessions[pos])
    if n := int(((entry_day < used.known) | (used.entry < 1)).sum()):
        f.append(f"look-ahead: {n} events enter before their SURGE is known")
    if n := int((used.day0 < used.report_date).sum()):
        f.append(f"look-ahead: {n} events have day 0 before their report date")
    both = used.merge(db_day0, on=["ticker", "report_date"], suffixes=("", "_db"))
    if n := int((both.day0 != both.day0_db).sum()):
        f.append(f"{n} day 0 dates differ from drift.events")
    # SURGE by hand for a sample: nearest quarter ends, plain loops, no grid
    bad = 0
    sample = used.sample(min(300, len(used)), random_state=0)
    by = {t: g.set_index("end").rev for t, g in qs.groupby("ticker")}
    def at(s, e, k):
        t = e - pd.Timedelta(days=round(k * GRID))
        i = np.abs((s.index - t).days).argmin()
        return s.iloc[i] if abs((s.index[i] - t).days) <= 25 else np.nan
    for row in sample.itertuples():
        s = by[row.ticker]
        ch = [at(s, row.qend, k) - at(s, row.qend, k + 4) for k in range(0, 9)]
        bad += not np.isclose((ch[0] - np.mean(ch[1:])) / np.std(ch[1:], ddof=1), row.surge, rtol=1e-6)
    if bad > 0.02 * len(sample):
        f.append(f"{bad} of {len(sample)} sampled SURGE values differ from the by-hand recomputation")
    if (u := used[used.surge_q.notna()]).surge_q.eq(5).mean() not in pd.Interval(.1, .3):
        f.append(f"SURGE top fifth holds {u.surge_q.eq(5).mean():.0%} of events, not about 20%")
    m = u.groupby("surge_q").reaction.mean()
    if not (m.get(5, 0) > m.get(1, 0)):
        f.append("day -1..+1 reaction is not higher for the SURGE top fifth than the bottom fifth")
    return f


def load_events(conn) -> pd.DataFrame:
    rows = dw.query(conn, "select ticker, report_date, day0, quarter, surprise, decile from drift.events")
    ev = pd.DataFrame(rows, columns=["ticker", "report_date", "day0", "quarter", "surprise", "decile"])
    for c in ("report_date", "day0", "quarter"):
        ev[c] = pd.to_datetime(ev[c])
    ev["quarter"] = ev.quarter.dt.to_period("Q")
    return ev


def _pct(x) -> str:
    return "-" if x is None or not np.isfinite(x) else f"{x * 100:.2f}"


def _line(name: str, r: dict, sign: int = 1) -> None:
    print(f"| {name} | {_pct(r['diff'])} | {r['t']:.2f} | {r['n']} ({r['n_a']}/{r['n_b']}) | {r['quarters']} | {verdict(r, sign)} |")


def build(prices, earnings, db, raw) -> tuple:
    """(events with SURGE, drift_e and fifths; quarterly SURGE rows; benchmark sessions) from the loaded frames and the XBRL rows."""
    qs = surge(xbrl.quarterly_revenue(raw))
    px = ed.abnormal_returns(prices)
    sessions = np.sort(prices[prices.ticker == ed.BENCH].date.unique())
    reports = {t: np.sort(g.report_date.to_numpy()) for t, g in earnings.groupby("ticker")}
    ev = ed.attach_paths(px, db.drop(columns="day0").assign(date=db.report_date), reports)
    return add_fifths(add_entry(join_surge(ev, qs, sessions), sessions)), qs, sessions


def main() -> int:
    start = time.monotonic()
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings, _ = ed.load(conn)
        db = load_events(conn)
    raw = pd.read_parquet(xbrl.cache_dir() / "xbrl.parquet")
    ev, qs, sessions = build(prices, earnings, db, raw)

    full = ev[ev.decile.notna() & ev.drift_60.notna()]
    print("# Study B: XBRL revenue surprise (SURGE) x PEAD (H-B1)\n")
    print(f"XBRL quarterly revenue: {qs.ticker.nunique()} tickers, {len(qs)} quarters, {int(qs.surge.notna().sum())} with SURGE")
    print(f"\n## Coverage (events with a SUE decile and a full drift_60: {len(full)})\n")
    later = full[(full.reason == "ok") & (full.entry > 1)]
    print(f"Entry later than day +1 (SURGE known after that close): {len(later)} of {int((full.reason == 'ok').sum())} events with SURGE\n")
    print(f"SURGE assigned: {int((full.reason == 'ok').sum())} ({(full.reason == 'ok').mean():.1%}); "
          f"with a SURGE fifth (previous-quarter breakpoints): {int(full.surge_q.notna().sum())} ({full.surge_q.notna().mean():.1%})")
    print("\nreason | events\n---|---")
    for k, v in full.reason.value_counts().items():
        print(f"{k} | {v}")
    print("\nreport quarter of the year | events | with SURGE\n---|---|---")
    for k, g in full.groupby(full.report_date.dt.quarter):
        print(f"Q{k} | {len(g)} | {(g.reason == 'ok').mean():.1%}")
    print("\nyear | events | with SURGE\n---|---|---")
    for k, g in full.groupby(full.report_date.dt.year):
        print(f"{k} | {len(g)} | {(g.reason == 'ok').mean():.1%}")

    s = sides(ev)
    print("\n## H-B1 primary and the bottom side (drift_e: from the close the SURGE is known, to day 60, vs ^GSPC, % ; t on quarterly differences)\n")
    print("| comparison | mean diff % | t | n (a/b) | quarters | verdict |\n|---|---|---|---|---|---|")
    _line("SUE top fifth: SURGE top fifth - not top (expected > 0)", s["top"])
    _line("SUE bottom fifth: SURGE bottom fifth - not bottom (expected < 0)", s["bottom"], -1)
    print("\n## By period (same two comparisons)\n")
    print("| period | comparison | mean diff % | t | n (a/b) | quarters | verdict |\n|---|---|---|---|---|---|---|")
    for name, lo, hi in (("2015-2020", 2015, 2020), ("2021-2026", 2021, 2026)):
        p = sides(ev[ev.report_date.dt.year.between(lo, hi)])
        for k, sign in (("top", 1), ("bottom", -1)):
            r = p[k]
            print(f"| {name} | SUE {k} | {_pct(r['diff'])} | {r['t']:.2f} | {r['n']} ({r['n_a']}/{r['n_b']}) | {r['quarters']} | {verdict(r, sign)} |")
    d = ev[ev.drift_e.notna() & ev.surge_q.notna() & ev.sue_q.notna()]
    cell = d.groupby(["sue_q", "surge_q"]).drift_e.agg(["mean", "count"])
    print("\n## Double sort: mean drift_e % (n), rows SUE fifth 1-5, columns SURGE fifth 1-5\n")
    print("| SUE \\ SURGE | " + " | ".join(str(j) for j in range(1, 6)) + " |\n|---|" + "---|" * 5)
    for i in range(1, 6):
        print(f"| {i} | " + " | ".join(f"{_pct(cell.loc[(i, j), 'mean'])} ({int(cell.loc[(i, j), 'count'])})" if (i, j) in cell.index else "-" for j in range(1, 6)) + " |")

    failures = check(ev, raw, qs, sessions, db[["ticker", "report_date", "day0"]])
    print()
    for x in failures:
        print(f"FAIL {x}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
