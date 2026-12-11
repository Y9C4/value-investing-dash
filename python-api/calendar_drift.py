"""Study A, earnings-calendar signals (H-A1 premium into the report, H-A2 seasonality, H-A3 late reporters); read-only.

Abnormal return = a stock's return minus the equal-weighted universe mean that day; windows are sums of daily ARs.
"""

from __future__ import annotations

import argparse
import importlib
import sys
import time

import numpy as np
import pandas as pd

import dw
import event_drift as ed

BEFORE, LATE, HISTORY = 6, 5, 20  # entry sessions before expected; sessions past expected that make a report late; EPS quarters
MIN_N, MIN_QUARTERS, T_BAR, MIN_BREAK = 300, 30, 3.0, 100
SPLIT = pd.Timestamp("2021-01-01")
YEAR_ON = pd.Timedelta(days=364)  # the same weekday a year later
JUST_OUT = pd.Timedelta(days=45)  # a report this close before an expected date is that quarter's, already made


def benchmark(px: pd.DataFrame) -> pd.DataFrame:
    """ed.abnormal_returns is vs ^GSPC; subtracting the day's mean over stocks makes it vs the universe (^GSPC cancels)."""
    px = px.assign(ar=px.ar - px.groupby("date").ar.transform("mean"))
    return px.assign(car=px.ar.fillna(0).groupby(px.ticker).cumsum())


def calendar(earnings: pd.DataFrame, keep_missing: bool = False) -> pd.DataFrame:
    """Per report with EPS: `expected` (the report four back + 364 days, only if 300-430 days back, as drift.double_events)
    and `rank`, the year-ago EPS's place among the previous 20 quarters' EPS (0-1, ties split), known before the report.

    Reports without EPS are dropped unless `keep_missing` (extended history: H-A1/H-A3 need dates only, the rank then needs 20 EPS)."""
    e = (earnings if keep_missing else earnings.dropna(subset=["reported_eps"])).sort_values(["ticker", "report_date"]).reset_index(drop=True)
    g = e.groupby("ticker")
    back4 = g.report_date.shift(4)
    e["expected"] = (back4 + YEAR_ON).where((e.report_date - back4).dt.days.between(300, 430))
    # window = quarters i-20..i-1, whose element 16 is i-4
    rank = g.reported_eps.transform(lambda s: s.shift(1).rolling(HISTORY).apply(
        lambda w: ((w < w[HISTORY - 4]).sum() + ((w == w[HISTORY - 4]).sum() - 1) / 2) / (HISTORY - 1), raw=True))
    gaps = e.groupby("ticker").report_date.diff().dt.days.groupby(e.ticker)  # the 19 gaps inside quarters i-20..i-1 must be quarterly
    contiguous = (gaps.transform(lambda s: s.shift(1).rolling(HISTORY - 1).min()) >= 60) & (
        gaps.transform(lambda s: s.shift(1).rolling(HISTORY - 1).max()) <= 120)
    e["rank"] = rank.where(e.expected.notna() & contiguous)
    e["quarter"] = e.report_date.dt.to_period("Q")
    return e


def windows(px: pd.DataFrame, cal: pd.DataFrame) -> pd.DataFrame:
    """Per report with an expected date and prices: entry and report sessions, `ret_a1` (close of expected-6 sessions to
    the report day +1; NaN when the report is on or before entry day +1 or comes after expected+5, which is H-A3's) and `ret_a3` (close of expected+5 to the same, NaN unless
    the report comes after that session)."""
    by = {t: (g.date.to_numpy(), g.car.to_numpy()) for t, g in px.groupby("ticker")}
    out = []
    for tk, g in cal[cal.expected.notna()].groupby("ticker"):
        if tk not in by:
            continue
        dates, car = by[tk]
        n0, ne = np.searchsorted(dates, g.report_date.to_numpy()), np.searchsorted(dates, g.expected.to_numpy())
        ok = (n0 + 1 < len(dates)) & (ne < len(dates)) & (ne - BEFORE >= 0)
        ok[ok] = (dates[n0[ok]] - g.report_date.to_numpy()[ok]) < np.timedelta64(7, "D")  # no session for the report
        ok[ok] = (dates[ne[ok]] - g.expected.to_numpy()[ok]) < np.timedelta64(7, "D")  # nor for the expected date
        g, n0, ne = g[ok], n0[ok], ne[ok]
        end, entry, late = car[n0 + 1], ne - BEFORE, ne + LATE
        kept = (n0 > entry + 1) & (n0 <= late)  # H-A1 is a report on schedule; later ones are H-A3's
        sold = np.minimum(n0, late) + 1  # ret_trade, no hindsight: late reporters held too, to expected+6
        out.append(g.assign(entry_date=dates[entry], day0=dates[n0], kept=kept, late=n0 > late,
                            ret_a1=np.where(kept, end - car[entry], np.nan),
                            ret_a3=np.where(n0 > late, end - car[np.minimum(late, len(dates) - 1)], np.nan),
                            exit_date=dates[sold], ret_trade=np.where(n0 > entry + 1, car[sold] - car[entry], np.nan)))
    if not out:
        return cal.iloc[:0].assign(entry_date=pd.NaT, day0=pd.NaT, kept=False, late=False, ret_a1=np.nan, ret_a3=np.nan,
                                   exit_date=pd.NaT, ret_trade=np.nan)
    return pd.concat(out, ignore_index=True)


def upcoming(earnings: pd.DataFrame, sessions: np.ndarray, last: int) -> pd.DataFrame:
    """H-A1's matches now: ticker, expected, entry (index into `sessions`) for reports not yet made whose entry, as in windows(),
    is at most the session after `last` (the latest close) and whose latest exit is still ahead. `sessions` runs past `last`."""
    e = earnings.sort_values(["ticker", "report_date"])
    four = e.dropna(subset=["reported_eps"]).groupby("ticker").nth(-4)  # calendar()'s four back, seen from the next report
    expected = four.set_index("ticker").report_date + YEAR_ON
    expected = expected[expected - e.groupby("ticker").report_date.max().reindex(expected.index) > JUST_OUT]
    ne = np.searchsorted(sessions, expected.to_numpy())
    now = (ne - BEFORE <= last + 1) & (ne + LATE + 1 > last)
    return pd.DataFrame({"ticker": expected.index[now], "expected": expected.to_numpy()[now], "entry": ne[now] - BEFORE})


def quintiles(w: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """`quint` 1-5 of rank on the previous calendar quarter's breakpoints (reports with a rank, kept or not)."""
    r = w[w["rank"].notna()]
    cuts = ed.breakpoints(r, "rank", r.quarter.unique(), [.2, .4, .6, .8], MIN_BREAK)
    quint = pd.Series(np.nan, index=w.index)
    for q, c in cuts.items():
        m = (w.quarter == q) & w["rank"].notna()
        quint[m] = 1 + np.searchsorted(c, w["rank"][m], side="right")
    return w.assign(quint=quint), cuts


def stat(ev: pd.DataFrame, col: str) -> tuple:
    """(mean, t, n, quarters) of col, quarter-clustered."""
    ev = ev[ev[col].notna()]
    if ev.empty:
        return (np.nan, np.nan, 0, 0)
    (_, n, [(m, t)]), = ed.summarize(ev.assign(g=1), "g", [1], [col], False)
    return (m, t, n, ev.quarter.nunique())


def spread(ev: pd.DataFrame, col: str) -> tuple:
    """Top minus bottom quintile of col per quarter: (mean, t of the quarterly spreads, n events, quarters)."""
    ev = ev[ev[col].notna() & ev.quint.isin([1, 5])]
    p = ev.groupby(["quarter", "quint"])[col].mean().unstack()
    s = (p[5] - p[1]).dropna() if {1, 5} <= set(p) else pd.Series(dtype=float)
    return (s.mean(), s.mean() / (s.std() / np.sqrt(len(s))) if len(s) > 1 else np.nan, int(ev.quarter.isin(s.index).sum()), len(s))


def primary(w: pd.DataFrame) -> list[tuple]:
    """(label, stat, sign, calendar_time) for H-A1, H-A2, H-A3, in print order."""
    return [("H-A1 premium (> 0)", stat(w, "ret_a1"), 1, False), ("H-A2 top - bottom quintile (> 0)", spread(w, "ret_a1"), 1, True),
            ("H-A3 late reporters (< 0)", stat(w, "ret_a3"), -1, False)]


def ar_curve(px: pd.DataFrame, w: pd.DataFrame) -> pd.DataFrame:
    """H-A1's average AR path by session from the expected date (-6 = entry close): cumulated per-day mean AR over the
    on-schedule reports whose window (to report day +1) has reached that day. grp, grp_label, day, car, events."""
    by = {t: (g.date.to_numpy(), g.ar.to_numpy()) for t, g in px.groupby("ticker")}
    days = np.arange(-BEFORE, LATE + 2)
    rows = []
    for tk, g in w[w.kept].groupby("ticker"):
        dates, ar = by[tk]
        ne, n0 = np.searchsorted(dates, g.expected.to_numpy()), np.searchsorted(dates, g.day0.to_numpy())
        idx = ne[:, None] + days
        ok = (idx <= (n0 + 1)[:, None]) & (days > -BEFORE)  # day -6 is the entry close, which earns nothing
        rows.append(np.where(ok, ar[np.minimum(idx, len(ar) - 1)], np.nan))
    a = np.vstack(rows) if rows else np.empty((0, len(days)))
    n = (~np.isnan(a)).sum(0)
    mean = np.where(n > 0, np.nansum(a, 0) / np.maximum(n, 1), 0.0)
    out = pd.DataFrame({"grp": "ha1", "grp_label": "H-A1 average abnormal return", "day": days, "car": np.cumsum(mean),
                        "events": np.where(days == -BEFORE, len(a), n)})
    return out[out.events >= ed.MIN_CURVE_EVENTS].reset_index(drop=True)


def verdict(s: tuple, sign: int, calendar_time: bool = False) -> str:
    m, t, n, q = s
    if q < MIN_QUARTERS or (not calendar_time and n < MIN_N):
        return f"descriptive only (needs {'' if calendar_time else f'n >= {MIN_N} and '}{MIN_QUARTERS} quarters)"
    return "PASS" if sign * m > 0 and abs(t) >= T_BAR else "FAIL"


def check(cal: pd.DataFrame, w: pd.DataFrame, cuts: dict) -> list[str]:
    f: list[str] = []
    if n := int((w[w.kept].entry_date >= w[w.kept].day0).sum()):
        f.append(f"look-ahead: {n} H-A1 entries are not before the report day")
    if n := int((w.kept & w.late).sum()):
        f.append(f"{n} reports are in both H-A1 and H-A3")
    if n := int((w[w.late].entry_date >= w[w.late].day0).sum()):
        f.append(f"look-ahead: {n} H-A3 entries are not before the report day")
    if n := int((cal.groupby("ticker").cumcount() < HISTORY)[cal["rank"].notna()].sum()):
        f.append(f"{n} ranks have fewer than {HISTORY} earlier quarters")
    for q, c in cuts.items():  # recompute the cuts from the previous quarter's ranks alone
        prev = w["rank"][(w.quarter == q - 1)].dropna()
        if not np.allclose(c, np.quantile(prev, [.2, .4, .6, .8])):
            f.append(f"breakpoints for {q} use more than {q - 1}")
    if abs(((w.day0 - w.expected).dt.days).median()) > 10:
        f.append("expected dates are far from the actual dates: median gap over 10 days")
    return f


def load(conn, extend: bool = False) -> tuple[pd.DataFrame, pd.DataFrame]:
    """prices (in-universe plus ^GSPC, which abnormal_returns needs), earnings; with `extend`, pre-2015 history.py data is spliced in."""
    uni = "(select ticker from raw.company_profile where in_universe)"
    dw.refuse_live(conn)
    px = pd.DataFrame(dw.bulk(conn, f"select ticker, date, close::real, adj_close::real from raw.daily_prices"
                                     f" where ticker = '{ed.BENCH}' or ticker in {uni}"), columns=["ticker", "date", "close", "adj_close"])
    er = pd.DataFrame(dw.query(conn, f"select ticker, report_date, reported_eps from raw.earnings where ticker in {uni}"),
                      columns=["ticker", "report_date", "reported_eps"])
    px["date"], er["report_date"] = pd.to_datetime(px.date), pd.to_datetime(er.report_date)
    if extend:
        history = importlib.import_module("history")  # --extend only; research code that stays out of the image

        px, er = history.splice_prices(px, history.root()), history.splice_earnings(er, history.root())
    return px, er


def _row(label: str, s: tuple, sign: int, calendar_time: bool = False) -> str:
    return f"| {label} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} | {s[3]} | {verdict(s, sign, calendar_time)} |"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--extend", action="store_true", help="splice in the pre-2015 history.py prices and Item 2.02 dates (EPS from XBRL)")
    args = ap.parse_args()
    start = time.monotonic()
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings = load(conn, args.extend)
    px = benchmark(ed.abnormal_returns(prices))
    cal = calendar(earnings, keep_missing=args.extend)
    w, cuts = quintiles(windows(px, cal))
    early, late = w.report_date < SPLIT, w.report_date >= SPLIT
    print("# Study A, earnings-calendar signals (abnormal vs the equal-weighted universe mean; sums of daily ARs)\n")
    print("Survivorship caveat: the universe is today's S&P 500, so long-only levels are biased upward.\n")
    print(f"- reports with EPS: {int(cal.reported_eps.notna().sum())}; with an expected date (a report 300-430 days back): {int(cal.expected.notna().sum())}")
    print(f"- of those with prices for the whole window ({'2008-12' if args.extend else '2015'} on): {len(w)}")
    print(f"- dropped by the entry rule (report on or before entry day +1): {int((~w.kept & ~w.late).sum())}")
    print(f"- excluded from H-A1/H-A2 as late reporters (H-A3's): {int(w.late.sum())}; kept for H-A1: {int(w.kept.sum())}")
    print(f"- with a {HISTORY}-quarter EPS history (rank) among the kept: {int(w[w.kept]['rank'].notna().sum())}")
    if args.extend:
        k = w[w.kept & w["rank"].notna()]
        print("- kept reports with a 20-quarter EPS history, by report year: " + ", ".join(f"{y}: {n}" for y, n in k.groupby(k.report_date.dt.year).size().items()))
    print("\n## Primary metrics (mean AR %, quarter-clustered t)\n")
    print("| hypothesis | mean % | t | n | quarters | verdict |\n|---|---|---|---|---|---|")
    for label, s, sign, cal_time in primary(w):
        print(_row(label, s, sign, cal_time))
    periods = [("2015-2020", early), ("2021-2026", late)]
    if args.extend:
        pre = w.report_date < "2015-01-02"
        periods = [("2009-2014", pre), ("2015-2020", early & ~pre), periods[1]]
    print(f"\n## {' vs '.join(n for n, _ in periods)} (descriptive: the same sign in {'all' if args.extend else 'both'})\n")
    print("| hypothesis | period | mean % | t | n | quarters |\n|---|---|---|---|---|---|")
    for h, fn, col in (("H-A1", stat, "ret_a1"), ("H-A2", spread, "ret_a1"), ("H-A3", stat, "ret_a3")):
        for name, m in periods:
            s = fn(w[m], col)
            print(f"| {h} | {name} | {s[0] * 100:.2f} | {s[1]:.2f} | {s[2]} | {s[3]} |")
    print("\n## H-A2 quintiles of seasonality rank, H-A1 return (5 = year-ago EPS ranks highest)\n")
    print("| quintile | n | mean % | t |\n|---|---|---|---|")
    for b, n, [(m, t)] in ed.summarize(w[w.ret_a1.notna() & w.quint.notna()], "quint", [1, 2, 3, 4, 5], ["ret_a1"], False):
        print(f"| {int(b)} | {n} | {m * 100:.2f} | {t:.2f} |")
    failures = check(cal, w, cuts)
    print()
    for x in failures:
        print(f"FAIL {x}")
    print("checks passed" if not failures else f"{len(failures)} check(s) failed")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
