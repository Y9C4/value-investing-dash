"""Study C (H-C1): do opportunistic insider purchases (Cohen-Malloy-Pomorski 2012) drift up? Read-only.

Trades come from insiders.py (insider_trades.parquet). An insider is classified for year Y from trades filed before Jan 1 of
Y: traded in each of Y-3..Y-1, routine if in one calendar month in all three, else opportunistic; else unclassified.
Day 0 is the first session AFTER the Form 4 filing date, drift_20 runs from the close of day +1 (event_drift paths, capped at
the next report), abnormal vs the equal-weighted universe mean (calendar_drift.benchmark).
"""

from __future__ import annotations

import sys
import time

import numpy as np
import pandas as pd

import calendar_drift as cd
import dw
import event_drift as ed
import insiders

FROM = pd.Timestamp("2015-01-01")  # prices start here; classification needs the 3 years before
MERGE = 5  # sessions: same-ticker purchases within this many sessions of the event's first one are one event
SPLIT = pd.Timestamp("2021-01-01")
RANK = {"unclassified": 0, "routine": 1, "opportunistic": 2}


def classify(trades: pd.DataFrame) -> pd.DataFrame:
    """(ticker, owner_cik, year, grade): routine/opportunistic for insiders with trades in each of the 3 previous years."""
    t = trades.assign(ty=trades.trans_date.dt.year, tm=trades.trans_date.dt.month)
    out = []
    for y in range(int(t.ty.min()) + 3, int(trades.filing_date.max().year) + 2):
        s = t[t.ty.between(y - 3, y - 1) & (t.filing_date < pd.Timestamp(y, 1, 1))]  # known at the start of y
        s = s.drop_duplicates(["ticker", "owner_cik", "ty", "tm"])
        bits = s.assign(b=np.left_shift(1, s.tm)).groupby(["ticker", "owner_cik", "ty"]).b.sum().unstack("ty").dropna()
        if bits.shape[1] < 3:
            continue
        b = bits.to_numpy(int)
        routine = (b[:, 0] & b[:, 1] & b[:, 2]) > 0  # a month in all three years
        out.append(bits.index.to_frame(index=False).assign(year=y, grade=np.where(routine, "routine", "opportunistic")))
    return pd.concat(out, ignore_index=True) if out else pd.DataFrame(columns=["ticker", "owner_cik", "year", "grade"])


def purchases(trades: pd.DataFrame, grades: pd.DataFrame, code: str) -> pd.DataFrame:
    """One row per (ticker, filing, owner) of Form 4 open-market purchases (code P) or sales (S) since FROM, with grade.
    A joint filing is one filer group `grp` (its lowest owner CIK) and its dollars count once, on that owner's row."""
    side = "A" if code == "P" else "D"
    t = trades[(trades.code == code) & (trades.doc_type == "4") & (trades.acquired_disposed == side) & (trades.filing_date >= FROM)]
    t = t.assign(year=t.filing_date.dt.year, grp=t.groupby("accession").owner_cik.transform("min"))
    # each owner of a joint filing repeats the transaction, so dollars come from one row per (accession, transaction)
    tx = t.drop_duplicates(["accession", "trans_sk"])
    dollars = (tx.shares * tx.price).fillna(0).groupby(tx.accession).sum()
    r = t.drop_duplicates(["ticker", "filing_date", "accession", "owner_cik"])[["ticker", "filing_date", "accession", "owner_cik", "year", "grp"]]
    r = r.merge(grades, on=["ticker", "owner_cik", "year"], how="left")
    return r.assign(grade=r.grade.fillna("unclassified"), dollars=np.where(r.owner_cik == r.grp, r.accession.map(dollars), 0.0))


def merge_events(rows: pd.DataFrame, sessions: np.ndarray) -> pd.DataFrame:
    """Same-ticker rows within MERGE sessions of the event's first one are one event (n_insiders = filer groups, dollars, `last` filing date).
    Grade is the best among the first filing date's owners and `date` is the day after it, so nothing later than the entry is used."""
    r = rows.assign(pos=np.searchsorted(sessions, rows.filing_date.to_numpy("datetime64[ns]"), side="right")).sort_values(["ticker", "pos"])
    eid, anchor, last_t, n = np.empty(len(r), int), 0, None, -1
    for i, (tk, p) in enumerate(zip(r.ticker, r.pos)):
        if tk != last_t or p - anchor > MERGE:
            n, anchor, last_t = n + 1, p, tk
        eid[i] = n
    r = r.assign(eid=eid, rank=r.grade.map(RANK))
    first = r.groupby("eid").filing_date.transform("min")
    g = r.groupby("eid")
    ev = pd.DataFrame({"ticker": g.ticker.first(), "filed": g.filing_date.min(), "last": g.filing_date.max(),
                       "n_insiders": g.grp.nunique(), "dollars": g.dollars.sum(),
                       "rank": r[r.filing_date == first].groupby("eid")["rank"].max()}).reset_index()
    ev["grade"] = ev["rank"].map({v: k for k, v in RANK.items()})
    ev["date"] = ev.filed + pd.Timedelta(days=1)  # attach_paths takes the first session on or after it: strictly after the filing date
    ev["quarter"] = ev.filed.dt.to_period("Q")
    return ev.drop(columns="rank")


def with_paths(px: pd.DataFrame, ev: pd.DataFrame, reports: dict) -> pd.DataFrame:
    """Paths from the first filing, plus day0_known and drift_*_known from the day after the last filing (when a cluster's size is known)."""
    a = ed.attach_paths(px, ev, reports)
    if a.empty:  # no event has prices: keep the columns, no rows
        return ev.iloc[:0].assign(**{c: np.nan for c in ("day0_known", "drift_20", "drift_60", "drift_20_known", "drift_60_known")})
    k = ed.attach_paths(px, ev.assign(date=ev["last"] + pd.Timedelta(days=1)), reports)
    k = k.reindex(columns=["eid", "day0", "drift_20", "drift_60"]).rename(
        columns={"day0": "day0_known", "drift_20": "drift_20_known", "drift_60": "drift_60_known"})
    return a.merge(k, on="eid", how="left")


def owner_grade(by: dict, ticker: str, owner: int, year: int) -> str:
    """Independent of classify(): plain sets over the owner's own trades."""
    months = {}
    for td, fd in by.get((ticker, owner), []):
        if year - 3 <= td.year <= year - 1 and fd < pd.Timestamp(year, 1, 1):
            months.setdefault(td.year, set()).add(td.month)
    if len(months) < 3:
        return "unclassified"
    return "routine" if set.intersection(*months.values()) else "opportunistic"


def check(trades: pd.DataFrame, rows: pd.DataFrame, ev: pd.DataFrame, sessions: np.ndarray) -> list[str]:
    f: list[str] = []
    if n := int((ev.day0 <= ev.filed).sum()):
        f.append(f"look-ahead: {n} events have day 0 on or before the filing date")
    if n := int((ev.day0_known <= ev["last"]).sum()):
        f.append(f"look-ahead: {n} clusters enter on or before their last filing date")
    if n := int(trades.duplicated(["accession", "trans_sk", "owner_cik"]).sum()):
        f.append(f"{n} duplicate (accession, transaction, owner) rows in the trades")
    by = {k: list(zip(g.trans_date, g.filing_date)) for k, g in trades.groupby(["ticker", "owner_cik"])}
    bad = sum(owner_grade(by, tk, o, y) != g for tk, o, y, g in zip(rows.ticker, rows.owner_cik, rows.filing_date.dt.year, rows.grade))
    if bad:
        f.append(f"{bad} of {len(rows)} grades differ from the independent recomputation")
    pos = pd.Series(np.searchsorted(sessions, ev.filed.to_numpy("datetime64[ns]"), side="right"), index=ev.index)
    gap = pos.groupby(ev.ticker).diff()  # events are in time order within a ticker
    if n := int((gap <= MERGE).sum()):
        f.append(f"{n} same-ticker events start within {MERGE} sessions of the previous event's first purchase")
    return f


def load(conn) -> tuple[pd.DataFrame, pd.DataFrame]:
    prices, earnings, _ = ed.load(conn)
    return prices, earnings


def _row(label: str, s: tuple, sign: int | None = None) -> str:
    """A verdict column only for the primary: the secondaries are descriptive."""
    v = f" {cd.verdict(s, sign)} |" if sign else ""
    return f"| {label} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} | {s[3]} |{v}"


def main() -> int:
    start = time.monotonic()
    trades = pd.read_parquet(insiders.cache_dir() / "insider_trades.parquet")
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings = load(conn)
    px = cd.benchmark(ed.abnormal_returns(prices))
    sessions = np.sort(prices[prices.ticker == ed.BENCH].date.unique())
    reports = {t: np.sort(g.report_date.to_numpy()) for t, g in earnings.groupby("ticker")}
    grades = classify(trades)
    rows = {c: purchases(trades, grades, c) for c in "PS"}
    merged = {c: merge_events(rows[c], sessions) for c in "PS"}
    ev = {c: with_paths(px, merged[c], reports) for c in "PS"}
    buys, sells = ev["P"], ev["S"]
    opp = buys[buys.grade == "opportunistic"]
    print("# Study C: opportunistic insider buys (H-C1), abnormal vs the equal-weighted universe mean, sums of daily ARs\n")
    print("## Events per grade (Form 4 purchases or sales by the same ticker within 5 sessions of the first are one event; filed from 2015)\n")
    print("| side | grade | events | with prices | drift_20 observed | drift_60 observed (path not cut by the next report) |\n|---|---|---|---|---|---|")
    for name, c, e in (("buy", "P", buys), ("sell", "S", sells)):
        for g in RANK:
            m = e.grade == g
            print(f"| {name} | {g} | {int((merged[c].grade == g).sum())} | {int(m.sum())} | {int(e.drift_20[m].notna().sum())} | {int(e.drift_60[m].notna().sum())} |")
    print(f"\nInput: {len(trades)} P/S trade rows (Forms 4, 4/A, 5; {trades.ticker.nunique()} tickers, {trades.filing_date.min():%Y-%m} to "
          f"{trades.filing_date.max():%Y-%m}); {len(grades)} insider-years classified as routine or opportunistic.")
    print("\n## H-C1 primary (drift_20 from the close of day +1, mean AR %, quarter-clustered t)\n")
    print("| hypothesis | mean % | t | n | quarters | verdict |\n|---|---|---|---|---|---|")
    print(_row("H-C1 opportunistic buys (> 0)", cd.stat(opp, "drift_20"), 1))
    print("\n## Secondary (descriptive)\n")
    print("| set | mean % | t | n | quarters |\n|---|---|---|---|---|")
    print(_row("routine buys, drift_20 (expected ~ 0)", cd.stat(buys[buys.grade == "routine"], "drift_20")))
    print(_row("unclassified buys, drift_20", cd.stat(buys[buys.grade == "unclassified"], "drift_20")))
    print(_row("opportunistic buys, drift_60 (> 0)", cd.stat(opp, "drift_60")))
    print(_row("opportunistic sales, drift_20 (< 0, expected weak)", cd.stat(sells[sells.grade == "opportunistic"], "drift_20")))
    print("\n### Cluster (>= 2 insiders) vs solo, entry after the LAST filing of the cluster (its size is known only then)\n")
    print("| buys | mean % | t | n | quarters |\n|---|---|---|---|---|")
    for name, e in (("all", buys), ("opportunistic", opp)):
        for label, m in (("cluster", e.n_insiders >= 2), ("solo", e.n_insiders < 2)):
            print(_row(f"{name} {label}, drift_20", cd.stat(e[m], "drift_20_known")))
    print("\nFull 60-session paths are rare: a path stops at the next report's day -2 close, so most events have no drift_60.")
    print("\n## 2015-2020 vs 2021-2026 (opportunistic buys; descriptive: the same sign in both)\n")
    print("| column | period | mean % | t | n | quarters |\n|---|---|---|---|---|---|")
    for col in ("drift_20", "drift_60"):
        for name, m in (("2015-2020", opp.filed < SPLIT), ("2021-2026", opp.filed >= SPLIT)):
            s = cd.stat(opp[m], col)
            print(f"| {col} | {name} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} | {s[3]} |")
    print("\nSurvivorship caveat: the universe is today's S&P 500, so long-only levels are biased upward; read these vs the average stock.")
    print("Roles are not filtered: 10% owners and other non-officer filers are in. Entry is 2 sessions after the filing date (day 0, then the day +1 close).")
    failures = check(trades, rows["P"], buys, sessions) + check(trades, rows["S"], sells, sessions)
    print()
    for x in failures:
        print(f"FAIL {x}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
