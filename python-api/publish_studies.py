"""Publish study results to drift.study_results and drift.study_curves (the only writer; studies stay read-only).

Values and curve CARs are fractions (0.01 = 1%); H4's value is a rank correlation.
Usage: python publish_studies.py [--dry-run] [--only dividends,shocks,...]
"""

from __future__ import annotations

import argparse
import functools
import sys
import time

import numpy as np
import pandas as pd

import calendar_drift as cd
import dw
import edgar
import event_drift as ed
import filing_drift as fd
import text_model as tm

try:
    import drift_revenue as dr
    import xbrl
except ImportError:  # the revenue study is optional on older branches
    dr = xbrl = None

T_BAR = 3.0  # |t| needed for a pass, news-drift.md section 4
MAX_DAYS = 100  # days per curve group: the tables are meant to stay tiny
RESULT_COLS = ["study", "hypothesis", "study_name", "claim", "metric", "value", "t_stat", "n", "quarters", "verdict", "sample", "note", "sort"]
CURVE_COLS = ["study", "grp", "grp_label", "day", "car", "events"]
STUDY_NAMES = {
    "dividends": "Dividend changes", "shocks": "Price shocks away from earnings", "shocks_8k": "Shocks with and without an 8-K",
    "items_8k": "8-K item tone", "release_tone": "Earnings-release tone and SUE", "text_model": "Text model on 8-K leads",
    "calendar": "Earnings calendar", "revenue": "Revenue surprise",
}
# hypothesis -> (study, display order, claim)
HYPOTHESES = {
    "H1": ("dividends", 10, "Dividend cuts drift down, raises drift up"),
    "H2": ("shocks", 20, "Price shocks away from earnings reverse"),
    "H3": ("shocks_8k", 30, "Shocks with a same-day 8-K continue; shocks without one reverse"),
    "H4": ("text_model", 40, "A text model's p(up) for an 8-K lead predicts drift after the filing"),
    "H4-sestm": ("text_model", 41, "The SESTM model's p(up) predicts drift after the filing (secondary model)"),
    "H5": ("release_tone", 50, "Earnings-release tone predicts drift beyond the earnings surprise"),
    "H6": ("items_8k", 60, "Tone of non-earnings 8-Ks grades their drift"),
    "H-A1": ("calendar", 70, "Stocks rise into scheduled earnings reports"),
    "H-A2": ("calendar", 71, "High earnings-seasonality quarters earn more into the report"),
    "H-A3": ("calendar", 72, "Late reporters drift down"),
    "H-B1": ("revenue", 80, "A revenue surprise confirms the earnings-surprise drift"),
}


def _f(x) -> float | None:
    return float(x) if x is not None and np.isfinite(x) else None


def verdict(text: str) -> str:
    """Map a study module's verdict ('PASS', 'FAIL', 'descriptive only (...)') to the table's."""
    return text.split()[0].lower()


def call(t: float, rule: bool = True) -> str:
    return "pass" if np.isfinite(t) and abs(t) >= T_BAR and rule else "fail"


def result(hyp: str, metric: str, value, t, n, quarters, verd: str, sample: str | None = None, note: str | None = None) -> dict:
    study, sort, claim = HYPOTHESES[hyp]
    assert verd in ("pass", "fail", "descriptive"), verd
    return dict(study=study, hypothesis=hyp, study_name=STUDY_NAMES[study], claim=claim, metric=metric, value=_f(value), t_stat=_f(t),
                n=int(n), quarters=int(quarters), verdict=verd, sample=sample, note=note, sort=sort)


def curve_rows(study: str, frame: pd.DataFrame) -> list[dict]:
    """One row per (group, day); refuses a group over MAX_DAYS so a bad frame cannot bloat the table."""
    if frame.empty:
        return []
    if (frame.groupby("grp").day.nunique() > MAX_DAYS).any():
        raise ValueError(f"{study}: a curve group has more than {MAX_DAYS} days")
    return [dict(study=study, grp=r.grp, grp_label=r.grp_label, day=int(r.day), car=float(r.car), events=int(r.events))
            for r in frame.itertuples() if np.isfinite(r.car)]


def _span(dates: pd.Series) -> str:
    return f"{dates.min():%Y}-{dates.max():%Y}"


def event_rows(e1: pd.DataFrame, e2: pd.DataFrame) -> tuple[list, list]:
    """H1 (cuts over 50%, drift_60 vs the average event) and H2 (top minus bottom decile, drift_20), with their curves."""
    full = e1[(e1.bucket == "cut >50%") & e1.drift_60.notna()]
    rows = ed.summarize(e1, "bucket", ["cut >50%"], ["drift_60"], True)
    m, t = rows[0][2][0] if rows else (np.nan, np.nan)
    h1 = result("H1", "drift_60 vs the average event, dividend cuts over 50%", m, t, len(full), full.quarter.nunique(),
                call(t, m < 0), f"S&P 500 survivors, ex-dates {_span(e1.date)}",
                "Day 0 is the ex-date: there are no declaration dates, so the announcement move is missed.")
    (_, s, t, q), = ed.decile_spread(e2, ["drift_20"])
    ends = e2[e2.decile.isin([1, 10]) & e2.drift_20.notna()]
    h2 = result("H2", "drift_20, top minus bottom shock decile (vs ^GSPC, the baseline cancels)", s, t, len(ends), q,
                call(t, s < 0), f"S&P 500 survivors, {_span(e2.date)}", "Paths end at the next earnings report, so windows are short.")
    d = e2.assign(g=e2.decile.map({1: "d1", 10: "d10"}).fillna("x"))
    shocks = pd.concat([ed.mean_path(d, "g", ["d1", "d10"], {"d1": "Decile 1 (biggest drops)", "d10": "Decile 10 (biggest gains)"}),
                        ed.mean_path(d.assign(g="all"), "g", ["all"], {"all": "All shocks"})], ignore_index=True)
    return [h1, h2], curve_rows("dividends", ed.mean_path(e1, "bucket", ed.BUCKETS)) + curve_rows("shocks", shocks)


def filing_rows(r: dict) -> tuple[list, list]:
    """H3, H6 and H5 from filing_drift.run's output."""
    filings, shocks, fil = r["filings"], r["shocks"], r["fil"]
    span = f"{filings.ticker.nunique()} tickers, 8-Ks {_span(filings.accepted_et)}"
    d, t, q = r["h3"]["drift_20"]
    cov = len(shocks) / max(len(r["all_shocks"]), 1)
    h3 = result("H3", "drift_20 signed by shock direction, material 8-K minus no material firm disclosure", d, t, r["s3"].drift_20.notna().sum(), q,
                call(t, d > 0), span, f"{cov:.0%} of shocks fall inside the EDGAR cache." + (" Partial cache." if cov < fd.MATCH_BAR else ""))
    s, t, q = r["h6"]["drift_20"]
    ends = fil[fil.tercile.isin([1, 3]) & fil.big]
    h6 = result("H6", f"drift_20, top minus bottom tone tercile, items with {fd.MIN_ITEM_EVENTS}+ events", s, t, ends.drift_20.notna().sum(), q,
                call(t), span)
    _, coef, t, q, _ = r["prim"]
    h5 = result("H5", "Fama-MacBeth coefficient of the tone-change rank on drift_60 (two-sided)", coef, t, r["n5"], q, call(t), span,
                f"Release matched to {r['rate']:.0%} of earnings events.")
    tc = fil.dropna(subset=["tercile"]).assign(tercile=lambda x: x.tercile.map({1: "bottom", 2: "middle", 3: "top"}))
    curves = (curve_rows("shocks_8k", ed.mean_path(r["s3"], "group", [fd.WITH_8K, fd.NO_8K], {g: f"{g}, signed by shock direction" for g in (fd.WITH_8K, fd.NO_8K)}, last_day=fd.PATH_DAYS))
              + curve_rows("items_8k", ed.mean_path(tc, "tercile", ["bottom", "middle", "top"], {k: f"{k.capitalize()} tone tercile (vs quarter average)" for k in ("bottom", "middle", "top")}, vs_average=True))
              + curve_rows("release_tone", ed.mean_path(r["mm"], "panel", r["panel_order"], {k: f"{k} (vs quarter average)" for k in r["panel_order"]}, vs_average=True)))
    return [h3, h6, h5], curves


def text_rows(oos: pd.DataFrame | None, ev: pd.DataFrame) -> tuple[list, list]:
    if oos is None:
        return [], []
    prim = oos[~oos.earn].dropna(subset=["drift_20"])
    span = f"{len(ev)} labelled 8-Ks, out of sample {oos.fold.min()}-{oos.fold.max()}"
    out = []
    for hyp, col, verd in (("H4", "p_lr", None), ("H4-sestm", "p_sestm", "descriptive")):
        ic, t, n = tm.rank_ic(prim, col, "drift_20")
        out.append(result(hyp, f"Rank IC of the {col} decile with drift_20, non-earnings 8-Ks", ic, t, n, prim.quarter.nunique(),
                          verd or call(t, ic > 0), span))
    return out, []


def calendar_rows(px: pd.DataFrame, w: pd.DataFrame) -> tuple[list, list]:
    """H-A1..H-A3 from calendar_drift.primary, and H-A1's average AR path."""
    metrics = {"H-A1": "Mean abnormal return, expected date - 6 sessions to report day +1",
               "H-A2": "Top minus bottom seasonality quintile of the H-A1 return",
               "H-A3": "Mean abnormal return, expected date + 5 sessions to report day +1"}
    out = []
    for h, (_, s, sign, ct) in zip(metrics, cd.primary(w)):
        out.append(result(h, metrics[h], s[0], s[1], s[2], s[3], verdict(cd.verdict(s, sign, ct)),
                          f"S&P 500 survivors, reports {_span(w.report_date)}", "Abnormal vs the equal-weighted universe mean."))
    return out, curve_rows("calendar", cd.ar_curve(px, w))


def revenue_rows(ev: pd.DataFrame) -> tuple[list, list]:
    r = dr.sides(ev)["top"]
    full = ev[ev.decile.notna() & ev.drift_60.notna()]
    return [result("H-B1", "drift from the SURGE-known close to day 60, SURGE top fifth minus not top, among the SUE top fifth", r["diff"], r["t"],
                   r["n"], r["quarters"], verdict(dr.verdict(r)), f"S&P 500 survivors, reports {_span(ev.report_date)}",
                   f"SURGE available for {(full.reason == 'ok').mean():.0%} of events.")], []


def compute(conn, only: set) -> tuple[list, list]:
    """Run the studies behind `only` (read-only) and return (result rows, curve rows)."""
    load = functools.cache(ed.load)  # one load of prices, earnings and dividends for every study
    results, curves = [], []
    want = lambda *s: only & set(s)

    def add(rows):
        results.extend(rows[0])
        curves.extend(rows[1])

    if want("dividends", "shocks"):
        prices, earnings, divs = load(conn)
        px = ed.abnormal_returns(prices)
        add(event_rows(ed.dividend_events(px, divs), ed.shock_events(px, earnings)))
    if want("shocks_8k", "items_8k", "release_tone"):
        prices, earnings, _ = load(conn)
        add(filing_rows(fd.run(edgar.cache_dir(), prices, earnings, fd.load_events(conn))))
    if want("text_model"):
        prices, earnings, _ = load(conn)
        ev, _, oos, _ = tm.run(edgar.cache_dir(), prices, earnings, tm.load_names(conn), log=lambda *a: None)
        add(text_rows(oos, ev))
    if want("calendar"):
        prices, earnings = cd.load(conn)
        px = cd.benchmark(ed.abnormal_returns(prices))
        w, _ = cd.quintiles(cd.windows(px, cd.calendar(earnings)))
        add(calendar_rows(px, w))
    if want("revenue"):
        if dr is None:
            print("skipping revenue: drift_revenue is not on this branch")
        else:
            prices, earnings, _ = load(conn)
            raw = pd.read_parquet(xbrl.cache_dir() / "xbrl.parquet")
            add(revenue_rows(dr.build(prices, earnings, dr.load_events(conn), raw)[0]))
    results = [r for r in results if r["study"] in only]
    return sorted(results, key=lambda r: r["sort"]), [c for c in curves if c["study"] in only]


def write(conn, results: list, curves: list) -> None:
    """Replace each produced study's rows in one transaction; a study that produced nothing keeps its old rows."""
    studies = sorted({r["study"] for r in results})
    with conn.cursor() as cur:
        for table in ("drift.study_curves", "drift.study_results"):
            cur.execute(f"delete from {table} where study = any(%s)", (studies,))
        for table, cols, rows in (("drift.study_results", RESULT_COLS, results), ("drift.study_curves", CURVE_COLS, curves)):
            cur.executemany(f"insert into {table} ({', '.join(cols)}) values ({', '.join(f'%({c})s' for c in cols)})",
                            [r for r in rows if r["study"] in studies])


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="compute and print, write nothing")
    ap.add_argument("--only", help=f"comma-separated studies: {', '.join(STUDY_NAMES)}")
    args = ap.parse_args()
    only = set(args.only.split(",")) if args.only else set(STUDY_NAMES)
    if bad := only - set(STUDY_NAMES):
        ap.error(f"unknown studies: {sorted(bad)}")
    start = time.monotonic()
    with dw.connect() as conn:
        conn.read_only = True
        results, curves = compute(conn, only)
    if not results:
        print("no results computed, nothing written", file=sys.stderr)
        return 1
    for r in results:
        f = lambda x, k=1.0: "-" if x is None else f"{x * k:.2f}"
        print(f"{r['hypothesis']:9} {r['verdict']:11} value {f(r['value'])} t {f(r['t_stat'])} n {r['n']} q {r['quarters']}  {r['metric']}")
    per = pd.DataFrame(curves, columns=CURVE_COLS).groupby("study").size().to_dict() if curves else {}
    print(f"{len(results)} result rows, {len(curves)} curve rows {per}")
    if args.dry_run:
        print(f"dry run, nothing written ({time.monotonic() - start:.0f}s)")
        return 0
    with dw.connect() as conn:
        write(conn, results, curves)
    print(f"published to {dw.database_url().rsplit('@', 1)[-1]} ({time.monotonic() - start:.0f}s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
