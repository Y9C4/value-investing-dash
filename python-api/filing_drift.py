"""8-K experiments (E4): H3 shocks with vs without a material 8-K, H6 8-K item study, H5 earnings-release tone x SUE; read-only.

Day 0 for a filing is text.day0 (after-close aware), rolled to the first session on or after by attach_paths.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

import dw
import edgar
import event_drift as ed
import tone

ITEMS = ["1.01", "1.02", "2.01", "2.03", "2.04", "2.05", "2.06", "4.02", "5.02", "7.01", "8.01"]  # decisions q4
VOLUNTARY = {"7.01", "8.01"}  # dropped within NEAR sessions of an earnings date
NEAR = 2
MATERIAL = set(ITEMS) | {"2.02"}
MIN_ITEM_EVENTS, MIN_TERCILE_EVENTS, MIN_FM_OBS = 300, 100, 20
SHOCK_DECILES = [1, 2, 9, 10]
T_BAR, MATCH_BAR = 3.0, 0.8
COLS = ["reaction", "drift_5", "drift_20", "drift_60"]
NO_8K, WITH_8K = "no material firm disclosure", "material 8-K"
PATH_DAYS = 20  # the H3 figure stops here: few shocks keep a window past day 20
FIGURES = Path(__file__).resolve().parent.parent / "reports" / "figures" / "event-drift-results"


def sessions_of(px: pd.DataFrame) -> dict:
    return {t: g.date.to_numpy().astype("datetime64[ns]") for t, g in px.groupby("ticker")}


def roll(sess: dict, f: pd.DataFrame) -> pd.DataFrame:
    """Adds `pos` (index of the first session on or after day0, -1 if none within a week) and `s0` (that session's date)."""
    pos = np.full(len(f), -1)
    s0 = np.full(len(f), np.datetime64("NaT"), dtype="datetime64[ns]")
    d0 = f.day0.to_numpy().astype("datetime64[ns]")
    for tk, idx in f.groupby("ticker").indices.items():
        if tk not in sess:
            continue
        s = sess[tk]
        p = np.searchsorted(s, d0[idx])
        ok = p < len(s)
        ok[ok] = (s[p[ok]] - d0[idx][ok]) < np.timedelta64(7, "D")  # a gap this long is no session for the filing
        pos[idx[ok]], s0[idx[ok]] = p[ok], s[p[ok]]
    return f.assign(pos=pos, s0=s0)[pos >= 0].reset_index(drop=True)


def merged_filings(filings: pd.DataFrame, text: pd.DataFrame, sess: dict) -> pd.DataFrame:
    """One row per firm and day-0 session with the union of its items (9.01 ignored); 8-K/As are never in the manifest."""
    f = filings[filings.status == "ok"].merge(text[["accession", "day0", "tone", "tone_body"]], on="accession", how="left")
    f["day0"] = f.day0.fillna(f.accepted_et.map(tone.day0_date))
    f = roll(sess, f).sort_values("accepted_et", kind="stable")  # "first" is the earliest filing of the day
    g = f.groupby(["ticker", "s0"], as_index=False).agg(
        accession=("accession", "first"), accepted_et=("accepted_et", "min"), pos=("pos", "first"),
        items=("items", lambda s: sorted({i for it in s for i in it} - {"9.01"})),
        tone=("tone", "mean"), tone_body=("tone_body", "mean"))
    return g.rename(columns={"s0": "day0"}).assign(s0=lambda d: d.day0)


def near_earnings(sess: dict, reports: dict, f: pd.DataFrame) -> pd.Series:
    """True where the filing's session is within NEAR sessions of one of the firm's report sessions."""
    out = np.zeros(len(f), bool)
    for tk, idx in f.groupby("ticker").indices.items():
        if tk in reports and tk in sess:
            ep = np.searchsorted(sess[tk], reports[tk])
            out[idx] = (np.abs(f.pos.to_numpy()[idx][:, None] - ep[None, :]) <= NEAR).any(1)
    return pd.Series(out, index=f.index)


def item_events(merged: pd.DataFrame, sess: dict, reports: dict) -> pd.DataFrame:
    """One row per (filing, item) of the H6 list; filings with 2.02 are out, and 7.01/8.01 within NEAR sessions of earnings."""
    m = merged[~merged["items"].map(lambda i: "2.02" in i)].copy()
    m["item"] = m["items"]
    e = m.explode("item", ignore_index=True)
    e = e[e.item.isin(ITEMS)]
    e = e[~(e.item.isin(VOLUNTARY) & near_earnings(sess, reports, e))]
    e = e.assign(date=e.day0, quarter=e.day0.dt.to_period("Q"))
    return e.drop(columns=["items"]).reset_index(drop=True)


def material_filings(merged: pd.DataFrame) -> pd.DataFrame:
    """H3's 'material 8-K': any merged filing with an H6 item or a 2.02 (off-cycle releases and preannouncements are disclosures)."""
    return merged[merged["items"].map(lambda i: bool(set(i) & MATERIAL))][["ticker", "day0", "pos", "accepted_et"]]


def by_filing(items: pd.DataFrame) -> pd.DataFrame:
    """One row per merged filing; `big` = any of its items has >= MIN_ITEM_EVENTS item events."""
    counts = items.item.value_counts()
    big = items.item.isin(counts[counts >= MIN_ITEM_EVENTS].index).groupby([items.ticker, items.day0]).transform("any")
    return items.assign(big=big).drop_duplicates(["ticker", "day0"]).drop(columns="item").reset_index(drop=True)


def expand_ciks(filings: pd.DataFrame, tickers, mapped: dict) -> pd.DataFrame:
    """Filings under every ticker that shares a CIK (GOOGL gets GOOG's), from the manifest's pairs plus ciks.json."""
    pairs = pd.concat([filings[["ticker", "cik"]], pd.DataFrame(
        [(t, mapped[edgar.norm_ticker(t)]) for t in tickers if edgar.norm_ticker(t) in mapped], columns=["ticker", "cik"])]).drop_duplicates().astype({"ticker": filings.ticker.dtype})
    return filings.drop(columns="ticker").merge(pairs, on="cik").drop_duplicates(["ticker", "accession"]).reset_index(drop=True)


def restrict_to_coverage(ev: pd.DataFrame, filings: pd.DataFrame) -> pd.DataFrame:
    """Events of tickers in the manifest, dated between the ticker's first and last accepted_et."""
    r = filings.groupby("ticker").accepted_et.agg(["min", "max"])
    lo, hi = ev.ticker.map(r["min"]).dt.normalize(), ev.ticker.map(r["max"])
    return ev[(ev.date >= lo) & (ev.date <= hi)]


def tag_with_8k(shocks: pd.DataFrame, material: pd.DataFrame, sess: dict, lo: int, hi: int) -> pd.Series:
    """True where a material filing's session lies in [shock session + lo, shock session + hi]."""
    out = pd.Series(False, index=shocks.index)
    fp = {t: np.sort(g.pos.to_numpy()) for t, g in material.groupby("ticker")}
    for tk, g in shocks.groupby("ticker"):
        if tk not in fp or tk not in sess:
            continue
        sp = np.searchsorted(sess[tk], g.date.to_numpy().astype("datetime64[ns]"))
        out[g.index] = np.searchsorted(fp[tk], sp + hi, side="right") > np.searchsorted(fp[tk], sp + lo, side="left")
    return out


def signed(shocks: pd.DataFrame) -> pd.DataFrame:
    """Shocks in the extreme deciles with drift signed by the shock's direction (continuation is positive)."""
    s = shocks[shocks.decile.isin(SHOCK_DECILES)].copy()
    sgn = np.sign(s.z)
    for c in COLS + ["ar0"]:
        s[c] = s[c] * sgn
    s["path_nan"] = [p * k for p, k in zip(s.path_nan, sgn)]
    return s


def tone_terciles(ev: pd.DataFrame, col: str = "tone"):
    """Tercile 1-3 of `col` on the previous calendar year's breakpoints (NaN when that year has too few events)."""
    year = ev.date.dt.to_period("Y")
    cuts = ed.breakpoints(ev.assign(quarter=year).dropna(subset=[col]), col, year.unique(), [1 / 3, 2 / 3], MIN_TERCILE_EVENTS)
    t = pd.Series(np.nan, index=ev.index)
    for y, c in cuts.items():
        m = (year == y) & ev[col].notna()
        t[m] = 1 + np.searchsorted(c, ev.loc[m, col], side="right")
    return t, cuts


def quarterly_spread(ev: pd.DataFrame, hi: pd.Series, lo: pd.Series, cols: list[str]) -> list[tuple]:
    """Per col: (col, mean of the quarterly hi-minus-lo means, its t on the quarters, quarters); quarters missing a side drop out."""
    a = ev[hi.to_numpy()].groupby("quarter")[cols].mean()
    b = ev[lo.to_numpy()].groupby("quarter")[cols].mean()
    s = (a - b).dropna(how="all")
    n = s.count()
    return [(c, s[c].mean(), s[c].mean() / (s[c].std() / np.sqrt(n[c])) if n[c] > 1 else np.nan, int(n[c])) for c in cols]


def newey_west_t(x, lags: int = 2) -> float:
    """t of the mean with a Bartlett-weighted long-run variance."""
    x = np.asarray(x, float)
    n = len(x)
    if n < 3:
        return np.nan
    e = x - x.mean()
    v = e @ e / n + sum(2 * (1 - k / (lags + 1)) * (e[k:] @ e[:-k]) / n for k in range(1, lags + 1))
    return x.mean() / np.sqrt(v / n)


def fama_macbeth(df: pd.DataFrame, y: str, xs: list[str], min_obs: int = MIN_FM_OBS, lags: int = 2) -> list[tuple]:
    """Quarterly OLS of y on within-quarter percentile ranks of xs: (x, mean coef, NW t, quarters, share of quarters > 0)."""
    rows = {}
    for q, g in df.dropna(subset=[y] + xs).groupby("quarter"):
        if len(g) >= min_obs:
            X = np.column_stack([np.ones(len(g))] + [g[c].rank(pct=True) for c in xs])
            rows[q] = np.linalg.lstsq(X, g[y].to_numpy(float), rcond=None)[0][1:]
    b = pd.DataFrame(rows, index=xs).T
    return [(c, b[c].mean(), newey_west_t(b[c]), len(b), (b[c] > 0).mean()) for c in xs]


def earnings_releases(filings: pd.DataFrame, text: pd.DataFrame, sess: dict) -> pd.DataFrame:
    """2.02 filings with an EX-99 lead, with dtone / dtone_body vs the firm's previous 4 releases (all releases count, matched or not)."""
    t = text[text.exhibit_type.str.startswith("EX-99")][["accession", "day0", "tone", "tone_body"]]
    f = filings[filings.status.eq("ok") & filings["items"].map(lambda i: "2.02" in i)].merge(t, on="accession")
    f = roll(sess, f.reset_index(drop=True))
    f["dtone"] = tone.delta_tone(f)
    f["dtone_body"] = tone.delta_tone(f.assign(tone=f.tone_body))
    return f


def match_releases(ev: pd.DataFrame, rel: pd.DataFrame, sess: dict) -> pd.DataFrame:
    """drift.events with the nearest same-ticker release within +-1 session of its day 0; `shift` = release session - event session."""
    e = ev.assign(pos=[int(np.searchsorted(sess[t], d.to_datetime64())) if t in sess else -1 for t, d in zip(ev.ticker, ev.day0)])
    e = e[e.pos >= 0].sort_values("pos")
    r = rel[["ticker", "pos", "dtone", "dtone_body", "accepted_et"]].assign(fpos=rel.pos).sort_values("pos")
    m = pd.merge_asof(e, r, on="pos", by="ticker", direction="nearest", tolerance=1)
    return m.assign(shift=m.fpos - m.pos)


def check_day0(f: pd.DataFrame, col: str) -> int:
    """Filings whose day 0 falls before their acceptance date."""
    return int((f[col] < f.accepted_et.dt.normalize()).sum())


def load_events(conn, extend_px: pd.DataFrame | None = None) -> pd.DataFrame:
    """drift.events columns; given `extend_px` (abnormal returns of the spliced prices), the SRW-SUE events of history.py instead."""
    if extend_px is not None:
        import history

        return history.splice_events(extend_px, history.root())
    cols = ["ticker", "report_date", "day0", "quarter", "surprise", "decile", "reaction", "drift_60"]
    df = pd.DataFrame(dw.query(conn, f"select {', '.join(cols)} from drift.events"), columns=cols)
    for c in ("report_date", "day0", "quarter"):
        df[c] = pd.to_datetime(df[c])
    for c in ("surprise", "reaction", "drift_60"):
        df[c] = df[c].astype(float)
    return df.assign(decile=df.decile.astype(float))


def _fmt(x, pct: bool = False) -> str:
    return "-" if x is None or not np.isfinite(x) else f"{x * (100 if pct else 1):.2f}"


def _verdict(t, rule: bool = True) -> str:
    return "PASS" if np.isfinite(t) and abs(t) >= T_BAR and rule else "FAIL"


SMALL60 = "drift_60 (small sample, events right after a report)"


def table(title: str, rows: list[tuple], cols: list[str], ev: pd.DataFrame | None = None, group: str | None = None) -> None:
    """With ev and group, also lists n with a full window at each horizon (paths end at the next report)."""
    lab = lambda c: SMALL60 if c == "drift_60" and ev is not None else c
    print(f"\n### {title}\n\n| group | n | " + " | ".join(f"{lab(c)} % | {lab(c)} t" for c in cols) + " |\n|---|---|" + "---|---|" * len(cols))
    for b, n, stats in rows:
        print(f"| {b} | {n} | " + " | ".join(f"{_fmt(m, True)} | {_fmt(t)}" for m, t in stats) + " |")
    if ev is not None:
        dc = [c for c in cols if c.startswith("drift")]
        print("\n| group | " + " | ".join(f"n full {c}" for c in dc) + " |\n|---|" + "---|" * len(dc))
        for b, *_ in rows:
            print(f"| {b} | " + " | ".join(str(int(ev.loc[ev[group] == b, c].notna().sum())) for c in dc) + " |")


def fm_table(title: str, rows: list[tuple]) -> None:
    print(f"\n### {title}\n\n| regressor | coef (0-1 rank) | NW t | quarters | quarters > 0 |\n|---|---|---|---|---|")
    for c, b, t, n, p in rows:
        print(f"| {c} | {_fmt(b, True)} % | {_fmt(t)} | {n} | {_fmt(p, True)} % |")


def run(root: Path, prices, earnings, devents) -> dict:
    """Every number main prints, from the loaded frames and the EDGAR cache at `root`."""
    text = pd.read_parquet(root / "text.parquet")
    mapped = json.loads((root / "ciks.json").read_text()) if (root / "ciks.json").exists() else {}
    px = ed.abnormal_returns(prices)
    filings = expand_ciks(edgar.load_manifest(root), px.ticker.unique(), mapped)
    sess = sessions_of(px)
    reports = {t: np.sort(g.report_date.to_numpy().astype("datetime64[ns]")) for t, g in earnings.groupby("ticker")}

    # H6
    merged = merged_filings(filings, text, sess)
    items = ed.attach_paths(px, item_events(merged, sess, reports), reports)
    counts = items.item.value_counts()
    fil = by_filing(items)
    fil["tercile"], cuts = tone_terciles(fil)
    top, bot = fil.tercile.eq(3) & fil.big, fil.tercile.eq(1) & fil.big
    h6 = {c: (s, t, q) for c, s, t, q in quarterly_spread(fil, top, bot, ["drift_5", "drift_20", "drift_60"])}

    # H3
    all_shocks = ed.shock_events(px, earnings)
    shocks = restrict_to_coverage(all_shocks, filings)
    mat = material_filings(merged)
    s3 = signed(shocks.assign(with_8k=tag_with_8k(shocks, mat, sess, -1, 0)))
    s3["group"] = np.where(s3.with_8k, WITH_8K, NO_8K)
    s3b = s3.assign(group=np.where(tag_with_8k(s3, mat, sess, 0, 4), WITH_8K, NO_8K))
    h3 = {c: (d, t, q) for c, d, t, q in quarterly_spread(s3, s3.with_8k, ~s3.with_8k, COLS)}
    h3b = {c: (d, t, q) for c, d, t, q in quarterly_spread(s3b, s3b.group.eq(WITH_8K), s3b.group.eq(NO_8K), COLS)}

    # H5
    rel = earnings_releases(filings, text, sess)
    de = devents[devents.ticker.isin(filings.ticker.unique()) & devents.report_date.between(filings.accepted_et.min().normalize(), filings.accepted_et.max())]
    de = de[de.surprise.notna()]
    m5 = match_releases(de, rel, sess)
    rate, frate = m5.fpos.notna().mean(), m5.fpos.notna().sum() / max(len(rel), 1)
    mm = m5[m5.fpos.notna()]
    n5 = len(mm.dropna(subset=["drift_60", "surprise", "dtone"]))  # rows behind the primary regression, before drift_60 is demeaned
    spec = {"primary: SUE + dTONE": ["surprise", "dtone"], "robustness: + CAR[-1,+1]": ["surprise", "dtone", "reaction"],
            "robustness: dTONE from the full narrative": ["surprise", "dtone_body"]}
    fm = {k: fama_macbeth(mm, "drift_60", v) for k, v in spec.items()}
    prim = fm["primary: SUE + dTONE"][1]
    mm = mm.assign(drift_60=mm.drift_60 - mm.groupby("quarter").drift_60.transform("mean"))  # the quarter's average over all matched events
    ext = mm[mm.decile.isin([1, 2, 9, 10]) & mm.dtone.notna() & (mm.dtone != 0)]
    ext = ext.assign(panel=np.where(ext.decile >= 9, "SUE high, ", "SUE low, ") + np.where((ext.dtone > 0) == (ext.decile >= 9), "tone agrees", "tone disagrees"))
    panel_order = ["SUE high, tone agrees", "SUE high, tone disagrees", "SUE low, tone agrees", "SUE low, tone disagrees"]
    panel = ed.summarize(ext, "panel", panel_order, ["drift_60"], False) if len(ext) else []
    mm = mm.assign(panel=ext.panel)  # NaN outside the four panels; the curves still subtract the all-matched quarterly mean
    pp = ed.attach_paths(px, mm[["ticker", "report_date", "quarter"]].assign(date=mm.report_date), reports)[["ticker", "report_date", "path_nan"]]
    mm = mm.merge(pp, on=["ticker", "report_date"], how="left")  # paths for the curves only; the metrics above use drift.events' own columns
    mm["path_nan"] = [p if isinstance(p, np.ndarray) else np.full(ed.PATH_LEN, np.nan) for p in mm.path_nan]
    return dict(filings=filings, text=text, devents=devents, items=items, fil=fil, counts=counts, cuts=cuts, h6=h6, h3=h3, h3b=h3b, shocks=shocks, all_shocks=all_shocks, s3=s3, s3b=s3b, rel=rel, m5=m5, mm=mm, rate=rate, frate=frate, fm=fm, prim=prim, panel=panel, panel_order=panel_order, n5=n5)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--figures", action="store_true", help=f"write PNGs to {FIGURES}")
    ap.add_argument("--extend", action="store_true", help="pre-2015 history.py prices and Item 2.02 dates; H5 on the SRW SUE decile")
    args = ap.parse_args()
    start = time.monotonic()
    root = edgar.cache_dir()
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings, _ = ed.load(conn, args.extend)
        devents = load_events(conn, ed.abnormal_returns(prices) if args.extend else None)
    r = run(root, prices, earnings, devents)
    filings, text, items, fil, counts, cuts, h6, h3, h3b, shocks, all_shocks, s3, s3b, rel, m5, mm, rate, frate, fm, prim, panel = (
        r[k] for k in "filings text items fil counts cuts h6 h3 h3b shocks all_shocks s3 s3b rel m5 mm rate frate fm prim panel".split())
    print(f"# 8-K experiments (E4): {len(filings)} filings, {len(text)} texts, {filings.ticker.nunique()} tickers, "
          f"{filings.accepted_et.min():%Y-%m-%d} to {filings.accepted_et.max():%Y-%m-%d}")
    print("\n## Primary metrics (PASS needs |t| >= 3)\n\n| H | primary metric | value | t | n quarters | result |\n|---|---|---|---|---|---|")
    d, t, q = h3["drift_20"]
    print(f"| H3 | drift_20 signed by shock direction, material 8-K minus {NO_8K}, deciles 1-2 and 9-10 | {_fmt(d, True)} % | {_fmt(t)} | {q} | {_verdict(t, d > 0)} (continuation must be positive) |")
    s, t, q = h6["drift_20"]
    print(f"| H6 | drift_20, top minus bottom tone tercile, items with >= {MIN_ITEM_EVENTS} events | {_fmt(s, True)} % | {_fmt(t)} | {q} | {_verdict(t)} |")
    print(f"| H5 | Fama-MacBeth dTONE-rank coefficient on drift_60, NW 2 lags, two-sided | {_fmt(prim[1], True)} % | {_fmt(prim[2])} | {prim[3]} | {_verdict(prim[2])} |")

    print("\n## H3 shocks with vs without a material 8-K")
    cov = len(shocks) / max(len(all_shocks), 1)
    print(f"\nShocks in the cache's tickers and dates: {len(shocks)} of {len(all_shocks)} ({cov:.1%})."
          + (f" WARN (partial cache) H3 coverage {cov:.1%} < {MATCH_BAR:.0%}" if cov < MATCH_BAR else ""))
    print(f"\nMaterial = any of {', '.join(ITEMS)} or 2.02 (off-cycle releases). Signed drift vs ^GSPC, extreme deciles pooled. "
          "Paths end at the next report, so drift_60 rests on events right after a report. "
          f"'{NO_8K}' is not 'no news': analyst, media and macro news never shows up in an 8-K (E6 sizes the gap).")
    for title, ev in (("window [-1, 0] sessions (primary)", s3), ("sensitivity: filing day 0 in [0, +4] sessions", s3b)):
        table(f"H3 {title}", ed.summarize(ev, "group", [WITH_8K, NO_8K], COLS, False), COLS, ev, "group")
        dd = h3 if ev is s3 else h3b
        print("\n| difference (with - without) | " + " | ".join(f"{c} {_fmt(dd[c][0], True)} % (t {_fmt(dd[c][1])}, {dd[c][2]} q)" for c in COLS) + " |")

    print("\n## H6 8-K item study")
    print(f"\n{len(items)} (filing, item) events in {len(fil)} filings after excluding 2.02, 9.01-only, 7.01/8.01 within {NEAR} sessions of earnings and merging same-day filings. "
          "Terciles and the spread use one row per filing; paths end at the next report.")
    table("H6 per item vs the average event in the quarter", ed.summarize(items, "item", ITEMS, COLS, True), COLS, items, "item")
    tc = fil.dropna(subset=["tercile"]).assign(tercile=lambda d: d.tercile.map({1: "bottom", 2: "middle", 3: "top"}))
    table("H6 tone terciles (previous-year breakpoints), all items, vs the average event", ed.summarize(tc, "tercile", ["bottom", "middle", "top"], COLS, True), COLS, tc, "tercile")
    print("\n| spread top - bottom, filings with an item of >= %d events | " % MIN_ITEM_EVENTS + " | ".join(f"{c} {_fmt(h6[c][0], True)} % (t {_fmt(h6[c][1])}, {h6[c][2]} q)" for c in h6) + " |")
    print(f"\nitems qualifying: {sorted(counts[counts >= MIN_ITEM_EVENTS].index) or 'none'}")

    print("\n## H5 earnings-release tone x SUE")
    print(f"\ndrift.events in the cache's tickers and dates: {len(m5)}; matched to a release within +-1 session: {int(m5.fpos.notna().sum())} "
          f"(match rate {rate:.1%}); releases matched {frate:.1%} of {len(rel)}.")
    moved = (mm["shift"] != 0).mean() if len(mm) else np.nan
    print(f"Day 0 would move for {moved:.1%} of matched events if it came from accepted_et (+1 session: {(mm['shift'] == 1).mean():.1%}, -1: {(mm['shift'] == -1).mean():.1%}).")
    for k, v in fm.items():
        fm_table(f"H5 {k}", v)
    table("H5 drift_60 vs the average event by SUE extreme and dTONE direction", panel, ["drift_60"])

    fails = []
    n = check_day0(fil, "s0") + check_day0(rel, "s0")
    if n:
        fails.append(f"{n} filing day 0s fall before their acceptance date")
    for y, c in cuts.items():
        prev = fil[(fil.date.dt.to_period("Y") == y - 1)].tone.dropna()
        if not np.allclose(c, np.quantile(prev, [1 / 3, 2 / 3])):
            fails.append(f"tone breakpoints for {y} are not the {y - 1} quantiles")
    print()
    if rate < MATCH_BAR:
        full = filings.ticker.nunique() >= 0.9 * devents.ticker.nunique()
        print(f"{'FAIL' if full else 'WARN (partial cache)'} H5 match rate {rate:.1%} < {MATCH_BAR:.0%}: investigate before reporting")
        fails += [f"H5 match rate {rate:.1%}"] if full else []
    for f in fails:
        print(f"FAIL {f}")
    print("checks passed" if not fails else f"{len(fails)} check(s) failed")
    if args.figures:
        figures(s3, items, ed.summarize(items, "item", ITEMS, ["drift_20"], True), panel)
        print(f"figures written to {FIGURES}")
    print(f"wall time {time.monotonic() - start:.0f}s")
    return 1 if fails else 0


def figures(s3, items, item_rows, panel) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    FIGURES.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(7, 4))
    n_ax = ax.twinx()
    days = np.arange(-1, PATH_DAYS + 1)
    for k in (WITH_8K, NO_8K):
        p = np.array(list(s3.path_nan[s3.group == k]))[:, : len(days)]  # events still in their window carry numbers
        if len(p):
            line = ax.plot(days, np.nanmean(p, 0) * 100, label=f"{k} (n={len(p)})")[0]
            n_ax.plot(days, (~np.isnan(p)).sum(0), ls=":", c=line.get_color())
    ax.axhline(0, c="grey", lw=0.5)
    ax.set(xlabel="session from the shock", ylabel="signed CAR vs ^GSPC, %", title="H3 signed paths, extreme deciles (dotted: events in window)")
    n_ax.set_ylabel("events in window")
    ax.legend()
    fig.savefig(FIGURES / "h3_paths.png", dpi=150, bbox_inches="tight")
    fig2, ax = plt.subplots(figsize=(7, 4))
    ax.bar([r[0] for r in item_rows], [r[2][0][0] * 100 for r in item_rows], yerr=[np.nan_to_num(abs(r[2][0][0] / r[2][0][1]) * 196) for r in item_rows])
    ax.set(xlabel="8-K item", ylabel="drift_20 vs average event, %", title="H6 drift_20 by item (95% interval)")
    fig2.savefig(FIGURES / "h6_items.png", dpi=150, bbox_inches="tight")
    fig3, ax = plt.subplots(figsize=(7, 4))
    ax.bar([r[0] for r in panel], [r[2][0][0] * 100 for r in panel])
    ax.set(ylabel="drift_60 vs average event, %", title="H5 SUE x dTONE")
    ax.tick_params(axis="x", rotation=20)
    fig3.savefig(FIGURES / "h5_tone_sue.png", dpi=150, bbox_inches="tight")
    plt.close("all")


if __name__ == "__main__":
    sys.exit(main())
