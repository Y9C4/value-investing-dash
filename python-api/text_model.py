"""E5 (H4): does a text model's p(up) for an 8-K lead predict drift after the filing? Read-only.

Walk-forward TF-IDF logistic regression and SESTM against LM tone. Label: sign of AR[0,+1]; the 0.5 sigma band drops training rows only."""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd
import scipy.sparse as sp
from scipy.stats import rankdata
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, CountVectorizer, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

import dw
import edgar
import event_drift as ed
import filing_drift as fd
import tone as tonemod
from drift import clustered_se

YEARS = range(2019, 2027)
PURGE = 5  # sessions between the last training day 0 and the scored year
CS, BANDS = (0.01, 0.1, 1, 10), (0.0, 0.5)
SESTM_N, SESTM_KAPPA, SESTM_LAMBDA = (25, 50, 100), (0.86, 0.88, 0.90, 0.92, 0.94), (1, 5, 10)
FINE, COARSE = np.arange(1, 1000) / 1000, np.arange(1, 100) / 100  # SESTM p grids: scoring, tuning
MIN_TRAIN, MIN_VAL, DRAWS = 300, 100, 1000
TOKEN = r"(?u)\b[a-z][a-z]+\b"
WEIGHTS_FILE = "text_model_weights.parquet"


COMMON = {"income", "capital", "energy", "first", "general", "united", "financial", "best", "buy", "target", "group", "holdings",
          "international", "american", "national", "corporation", "company", "incorporated", "limited"}  # ordinary words in firm names


def firm_stoplist(names, tickers, lm_words=()) -> list[str]:
    """Distinctive firm-name tokens and tickers: a model that learns firm identity learns nothing about news.

    A name token is stopped only if capitalised in the name and 4+ letters; LM tone words and COMMON words are never stopped."""
    ok = lambda t: t not in COMMON and t not in lm_words and t not in ENGLISH_STOP_WORDS
    toks = {t.lower() for n in names if isinstance(n, str) for t in re.findall(r"\b[A-Z][A-Za-z]{3,}\b", n)}
    toks |= {t for tk in tickers for t in re.findall(TOKEN, str(tk).lower()) if len(t) >= 3}
    return sorted(t for t in toks if ok(t))


def labelled(px: pd.DataFrame, ev: pd.DataFrame, reports: dict) -> pd.DataFrame:
    """Events (ticker, date) with day0, drift_5/20 (capped at the next earnings report), ar01 and sigma (days -61..-2)."""
    g = px.groupby("ticker")
    px = px.assign(ar01=px.ar + g.ar.shift(-1), sigma=g.ar.transform(lambda s: s.rolling(60).std().shift(2)))
    out = ed.attach_paths(px, ev, reports)
    if out.empty:
        return out
    px = px[["ticker", "date", "ar01", "sigma"]].rename(columns={"date": "day0"})
    out = out.merge(px, on=["ticker", "day0"]).dropna(subset=["ar01", "sigma"])
    out["y"] = (out.ar01 > 0).astype(int)
    out["quarter"] = out.day0.dt.to_period("Q")
    return out.reset_index(drop=True)


def sample(filings: pd.DataFrame, text: pd.DataFrame, sess: dict, reports: dict) -> tuple[pd.DataFrame, dict]:
    """One row per firm and day-0 session: EX-99 leads joined, items unioned (9.01 ignored), non-2.02 rows near earnings dropped.

    `earn` marks 2.02 days (scored, never trained on); n8k90 = firm 8-Ks in the 90 days before the day's first filing."""
    f = filings[(filings.form == "8-K") & (filings.status == "ok")]
    n90 = pd.Series(0, index=f.index)
    for _, g in f.groupby("ticker"):
        t = g.accepted_et.sort_values().to_numpy()
        a = g.accepted_et.to_numpy()
        n90[g.index] = np.searchsorted(t, a, side="left") - np.searchsorted(t, a - np.timedelta64(90, "D"), side="left")
    m = f.assign(n8k90=n90)[["accession", "ticker", "items", "accepted_et", "n8k90"]].merge(
        text[["accession", "day0", "lead", "tone", "exhibit_type"]], on="accession", how="left")
    m["day0"] = m.day0.fillna(m.accepted_et.map(tonemod.day0_date))
    m = fd.roll(sess, m).sort_values("accepted_et", kind="stable")
    has = m.lead.fillna("").str.strip().ne("") & m.tone.notna()
    ex = has & m.exhibit_type.fillna("").str.startswith("EX-99")
    stats = {"filings": len(m), "body_only": int((has & ~ex).sum())}
    m = m.assign(lead=m.lead.where(ex), tone=m.tone.where(ex))
    g = m.groupby(["ticker", "s0"], as_index=False).agg(
        accession=("accession", "first"), accepted_et=("accepted_et", "min"), pos=("pos", "first"), n8k90=("n8k90", "first"),
        items=("items", lambda s: sorted({i for it in s for i in it} - {"9.01"})),
        lead=("lead", lambda s: " ".join(s.dropna())), tone=("tone", "mean"))
    g = g[(g.lead != "") & g.tone.notna() & (g["items"].map(len) > 0)]
    g["earn"] = g["items"].map(lambda x: "2.02" in x)
    near = fd.near_earnings(sess, reports, g) & ~g.earn  # a report inside the [0,+1] window (or just before, after-close) contaminates the label
    stats["near_earnings"] = int(near.sum())
    g = g[~near].rename(columns={"s0": "date"})
    return g.reset_index(drop=True), stats


def meta(df: pd.DataFrame, items) -> pd.DataFrame:
    m = pd.DataFrame({f"item:{i}": df["items"].map(lambda x, i=i: float(i in list(x))) for i in items}, index=df.index)
    m["log_n8k90"] = np.log1p(df.n8k90.astype(float))
    return m


def tfidf(stop) -> TfidfVectorizer:
    return TfidfVectorizer(ngram_range=(1, 2), min_df=5, max_features=50_000, sublinear_tf=True,
                           token_pattern=TOKEN, lowercase=True, stop_words=stop)


def fit_lr(vec, items, df: pd.DataFrame, C: float, keep=None):
    """vec is fitted on text only (no labels), so it may be shared between tuning and the final fit."""
    keep = np.ones(len(df), bool) if keep is None else keep
    X = featurize(vec, items, df)
    clf = LogisticRegression(solver="liblinear", C=C, random_state=0).fit(X[keep], df.y.to_numpy()[keep])
    return {"vec": vec, "items": items, "clf": clf}


def featurize(vec, items, df: pd.DataFrame) -> sp.csr_matrix:
    return sp.hstack([vec.transform(df.lead), sp.csr_matrix(meta(df, items).to_numpy())], format="csr")


def proba(model, df: pd.DataFrame) -> np.ndarray:
    return model["clf"].predict_proba(featurize(model["vec"], model["items"], df))[:, 1]


def sestm_fit(D: sp.csr_matrix, y: np.ndarray, n_words: int, kappa_q: float):
    """Screen words by the share of filings with y > 0 among those containing them, then estimate the two topics."""
    present = (D > 0).astype(np.float64).tocsc()
    k = np.asarray(present.sum(0)).ravel()
    f = np.asarray(present[y > 0].sum(0)).ravel() / np.maximum(k, 1)
    cand = np.flatnonzero((k >= np.quantile(k, kappa_q)) & (k > 0))
    order = cand[np.argsort(f[cand], kind="stable")]
    S = np.unique(np.r_[order[:n_words], order[-n_words:]])
    DS = D.tocsc()[:, S].tocsr()
    s = np.asarray(DS.sum(1)).ravel()
    p = (rankdata(y) / len(y))[s > 0]
    Dn = sp.diags(1 / s[s > 0]) @ DS[s > 0]
    W = np.c_[p, 1 - p]
    O = np.maximum((Dn.T @ W) @ np.linalg.pinv(W.T @ W), 0)
    tot = O.sum(0)
    if len(p) == 0 or (tot == 0).any():
        return None
    O = O / tot
    ok = (O > 0).any(1)
    return S[ok], O[ok, 0], O[ok, 1]


def sestm_phat(D: sp.csr_matrix, fit, lams, grid=FINE, chunk=5000) -> dict:
    """lambda -> p_hat per row: argmax over the grid of the penalised mean log-likelihood; 0.5 for a row with no screened word."""
    S, Op, Om = fit
    L = np.log(grid[None, :] * Op[:, None] + (1 - grid)[None, :] * Om[:, None])
    pen = np.log(grid * (1 - grid))
    DS = D.tocsc()[:, S].tocsr()
    s = np.asarray(DS.sum(1)).ravel()
    out = {lam: np.full(D.shape[0], 0.5) for lam in lams}
    for a in range(0, D.shape[0], chunk):
        rows = np.arange(a, min(a + chunk, D.shape[0]))
        rows = rows[s[rows] > 0]
        if not len(rows):
            continue
        base = (DS[rows] @ L) / s[rows, None]
        for lam in lams:
            out[lam][rows] = grid[np.argmax(base + lam * pen, 1)]
    return out


def counts(stop) -> CountVectorizer:
    return CountVectorizer(min_df=5, token_pattern=TOKEN, lowercase=True, stop_words=sorted(set(stop) | ENGLISH_STOP_WORDS))


def auc(y, s) -> float:
    return roc_auc_score(y, s) if len(set(y)) == 2 else np.nan


def tune_lr(vec, items, inner, val):
    """(band, C) with the best validation AUC; a band of 0.5 has to beat the best band-0 AUC strictly."""
    best = (-np.inf, 0.0, 1)
    for b in BANDS:
        keep = (inner.ar01.abs() >= b * inner.sigma).to_numpy()
        for C in CS:
            a = auc(val.y, proba(fit_lr(vec, items, inner, C, keep), val))
            if a > best[0]:
                best = (a, b, C)
    return best[1:]


def tune_sestm(cv, inner, val):
    """(band, N, kappa quantile, lambda) with the lowest L1 distance between p_hat and the validation return ranks."""
    Di, Dv = cv.transform(inner.lead), cv.transform(val.lead)
    target = rankdata(val.ar01) / len(val)
    best = (np.inf, 0.0, 50, 0.9, 1)
    for b in BANDS:
        keep = (inner.ar01.abs() >= b * inner.sigma).to_numpy()
        for N in SESTM_N:
            for kq in SESTM_KAPPA:
                fit = sestm_fit(Di[keep], inner.ar01.to_numpy()[keep], N, kq)
                if fit is None:
                    continue
                for lam, ph in sestm_phat(Dv, fit, SESTM_LAMBDA, COARSE).items():
                    loss = np.abs(ph - target).mean()
                    if loss < best[0]:
                        best = (loss, b, N, kq, lam)
    return best[1:]


def split(ev: pd.DataFrame, year: int):
    """Train = non-earnings filings with day 0 before Jan 1 of `year` minus PURGE sessions; test = every filing of `year`."""
    cutoff = pd.Timestamp(year, 1, 1) - pd.offsets.BDay(PURGE)
    return (ev.day0 < cutoff) & ~ev.earn, ev.day0.dt.year == year, cutoff


def fold(ev: pd.DataFrame, year: int, stop: list[str], log=print):
    """Fit both models on the training window and score `year`; None (and a printed reason) when there is too little data."""
    tr_m, te_m, cutoff = split(ev, year)
    tr, te = ev[tr_m], ev[te_m]
    vs = cutoff - pd.Timedelta(days=365)  # the last training year validates; its own purge keeps it clear of the fit rows
    inner, val = tr[tr.day0 < vs - pd.offsets.BDay(PURGE)], tr[tr.day0 >= vs]
    if len(te) == 0 or len(inner) < MIN_TRAIN or len(val) < MIN_VAL:
        log(f"skip {year}: {len(tr)} train rows (inner {len(inner)}, validation {len(val)}), {len(te)} to score")
        return None
    items = sorted({i for x in tr["items"] for i in x})
    vec = tfidf(stop).fit(tr.lead)
    b_lr, C = tune_lr(vec, items, inner, val)
    cv = counts(stop).fit(tr.lead)
    b_s, N, kq, lam = tune_sestm(cv, inner, val)
    keep = lambda b: (tr.ar01.abs() >= b * tr.sigma).to_numpy()
    lr = fit_lr(vec, items, tr, C, keep(b_lr))
    ses = sestm_fit(cv.transform(tr.lead)[keep(b_s)], tr.ar01.to_numpy()[keep(b_s)], N, kq)
    out = te.assign(p_lr=proba(lr, te), p_sestm=sestm_phat(cv.transform(te.lead), ses, [lam])[lam] if ses else 0.5,
                    base=tr.y.mean(), fold=year)
    log(f"{year}: train {len(tr)} (val {len(val)}); LR band {b_lr} C {C}; SESTM band {b_s} N {N} kappa {kq} lambda {lam}")
    return out, lr


def walk_forward(ev: pd.DataFrame, years, stop: list[str], log=print):
    """(out-of-sample scores, the last fitted LR model, its cutoff year)."""
    parts, last = [], None
    for y in years:
        r = fold(ev, y, stop, log)
        if r:
            parts.append(r[0])
            last = (r[1], y)
    return (pd.concat(parts, ignore_index=True) if parts else None), last


def weights_frame(model, stop: list[str], version: str) -> pd.DataFrame:
    """The final LR as a table for numpy scoring: n-gram weights and idf, meta weights, the stoplist and the intercept."""
    vec, clf = model["vec"], model["clf"]
    terms = list(vec.get_feature_names_out())
    metas = [f"item:{i}" for i in model["items"]] + ["log_n8k90"]
    w = pd.DataFrame({"term": terms + metas + list(stop),
                      "kind": ["ngram"] * len(terms) + ["meta"] * len(metas) + ["stop"] * len(stop),
                      "weight": np.r_[clf.coef_[0], np.zeros(len(stop))],
                      "idf": np.r_[vec.idf_, np.full(len(metas) + len(stop), np.nan)]})
    return w.assign(intercept=float(clf.intercept_[0]), model_version=version)


def score_numpy(texts, weights: pd.DataFrame, meta_cols: pd.DataFrame | bool | None = None) -> np.ndarray:
    """p(up) from the weights table alone, reproducing the sklearn pipeline (tf-idf, l2 norm, meta columns, logistic).

    meta_cols must hold every `meta` term of the weights (item:*, log_n8k90); pass False to score text only."""
    ng = weights[weights.kind == "ngram"]
    idx = {t: i for i, t in enumerate(ng.term)}
    w, idf = ng.weight.to_numpy(), ng.idf.to_numpy()
    stop = set(weights.term[weights.kind == "stop"])
    z = np.full(len(texts), float(weights.intercept.iloc[0]))
    for r, text in enumerate(texts):
        tok = [t for t in re.findall(TOKEN, text.lower()) if t not in stop]
        c = Counter(g for g in tok + [f"{a} {b}" for a, b in zip(tok, tok[1:])] if g in idx)
        if c:
            i = np.fromiter((idx[g] for g in c), int)
            v = (1 + np.log(np.fromiter(c.values(), float))) * idf[i]
            z[r] += (v * w[i]).sum() / np.sqrt((v**2).sum())
    if meta_cols is not False:
        mw = weights[weights.kind == "meta"].set_index("term").weight
        if missing := [c for c in mw.index if meta_cols is None or c not in meta_cols]:
            raise ValueError(f"meta_cols lacks {missing}; pass meta_cols=False to score text only")
        z += sum(meta_cols[c].to_numpy(float) * mw[c] for c in mw.index)
    return 1 / (1 + np.exp(-z))


def deciles(oos: pd.DataFrame, col: str) -> pd.Series:
    """1..10 by `col` within each calendar quarter; ties take the average rank."""
    r = oos.groupby("quarter")[col].rank(method="average")  # tied scores share a decile, not row order
    return (np.floor((r - 1) * 10 / oos.groupby("quarter")[col].transform("count")) + 1).astype(int)


def rank_ic(oos: pd.DataFrame, col: str, target: str) -> tuple[float, float, int]:
    """Correlation of the within-quarter score decile with the pooled rank of `target`, and its quarter-clustered t."""
    d = oos.assign(_dec=deciles(oos, col)).dropna(subset=[target])
    if len(d) < 3 or d._dec.nunique() < 2:
        return np.nan, np.nan, len(d)
    x, r = d._dec.to_numpy(float), rankdata(d[target])
    z = (x - x.mean()) / x.std() * (r - r.mean()) / r.std()
    q = pd.factorize(d.quarter)[0]
    return z.mean(), z.mean() / clustered_se(z[:, None], q)[0], len(d)


def bootstrap(oos: pd.DataFrame, models: list[str], base: str = "tone", draws: int = DRAWS, seed: int = 0) -> dict:
    """Share of evaluated paired quarter-resampled draws where each model's AUC / drift_20 rank IC beats `base`'s."""
    d = oos[~oos.earn].dropna(subset=["drift_20"]).reset_index(drop=True)
    cols = [base] + models
    dec = {c: deciles(d, c).to_numpy(float) for c in cols}
    rk = rankdata(d.drift_20)
    groups = [g.to_numpy() for _, g in d.groupby("quarter").groups.items()]
    rng, wins, done = np.random.default_rng(seed), {(m, s): 0 for m in models for s in ("auc", "ic20")}, 0
    for _ in range(draws):
        i = np.concatenate([groups[j] for j in rng.integers(0, len(groups), len(groups))])
        if len(set(d.y.to_numpy()[i])) < 2:
            continue
        done += 1
        a = {c: auc(d.y.to_numpy()[i], d[c].to_numpy()[i]) for c in cols}
        ic = {c: np.corrcoef(dec[c][i], rk[i])[0, 1] for c in cols}
        for m in models:
            wins[m, "auc"] += a[m] > a[base]
            wins[m, "ic20"] += ic[m] > ic[base]
    return {k: v / max(done, 1) for k, v in wins.items()}  # a draw with one label class is not evaluated


def metrics(oos: pd.DataFrame, scores: list[str]) -> pd.DataFrame:
    """Rows (one per year plus pooled): n, base rate, per-score AUC and drift_20 rank IC, and the LR's Brier skill."""
    rows = []
    for tag, g in [(str(y), g) for y, g in oos.groupby("fold")] + [("pooled", oos)]:
        r = {"year": tag, "n": len(g), "up": g.y.mean()}
        for s in scores:
            r[f"auc_{s}"] = auc(g.y, g[s])
            r[f"ic20_{s}"] = rank_ic(g, s, "drift_20")[0]
        r["brier_skill"] = 1 - ((g.p_lr - g.y) ** 2).mean() / ((g.base - g.y) ** 2).mean()
        rows.append(r)
    return pd.DataFrame(rows)


def report(oos: pd.DataFrame, model, stop: list[str], figures: bool) -> None:
    oos = oos.assign(p_avg=oos.groupby("fold")[["p_lr", "p_sestm"]].rank(pct=True).mean(axis=1))  # rank average, per scored year
    scores = ["tone", "p_lr", "p_sestm", "p_avg"]
    prim = oos[~oos.earn]
    print("\n## Out-of-sample metrics, non-earnings 8-Ks (AUC; rank IC = within-quarter score decile vs drift_20 rank)\n")
    print(metrics(prim, scores).to_string(index=False, float_format=lambda x: f"{x:.3f}"))
    print("\n## Pooled rank IC (t quarter-clustered), by horizon\n\n| score | drift_5 IC | t | drift_20 IC (primary) | t | n |\n|---|---|---|---|---|---|")
    for s in scores:
        (a, ta, _), (b, tb, n) = rank_ic(prim, s, "drift_5"), rank_ic(prim, s, "drift_20")
        print(f"| {s} | {a:.4f} | {ta:.2f} | {b:.4f} | {tb:.2f} | {n} |")
    print("\n## Secondary: 2.02 (earnings) filings, scored only\n")
    if oos.earn.any():
        print(metrics(oos[oos.earn], scores).query("year == 'pooled'").to_string(index=False, float_format=lambda x: f"{x:.3f}"))
    print(f"\n## Paired quarter bootstrap ({DRAWS} draws): share of draws where the model beats LM tone\n")
    for (m, s), v in bootstrap(oos, ["p_lr", "p_sestm"]).items():
        print(f"{m} {s}: {v:.3f}")
    cal = prim.assign(bin=pd.qcut(prim.p_lr.rank(method="first"), 10, labels=False)).groupby("bin").agg(p=("p_lr", "mean"), up=("y", "mean"), n=("y", "size"))
    print("\n## LR calibration (10 equal-count bins of p(up))\n")
    print(cal.to_string(float_format=lambda x: f"{x:.3f}"))
    for s in ("p_lr", "p_sestm"):
        d = prim.assign(pdec=deciles(prim, s))
        ed._print(f"drift_20 by {s} decile (within quarter)", ed.summarize(d, "pdec", list(range(1, 11)), ["drift_20"], False), ["drift_20"])
    names = np.array([*model["vec"].get_feature_names_out(), *[f"item:{i}" for i in model["items"]], "log_n8k90"])
    o = np.argsort(model["clf"].coef_[0])
    print("\n## Top 30 positive / negative features of the final LR (read for tickers, firm names, boilerplate)\n")
    print("positive:", ", ".join(names[o[::-1][:30]]), "\nnegative:", ", ".join(names[o[:30]]))
    if figures:
        figs(prim, cal)


def figs(prim: pd.DataFrame, cal: pd.DataFrame) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    out = Path(__file__).resolve().parent.parent / "reports" / "figures" / "event-drift-results"
    out.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(5, 5))
    ax.plot([0, 1], [0, 1], "--", color="grey")
    ax.plot(cal.p, cal.up, "o-")
    ax.set(xlabel="mean p(up)", ylabel="share up", title="LR calibration, out of sample")
    fig.savefig(out / "e5-calibration.png", dpi=150, bbox_inches="tight")
    fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    for ax, s in zip(axs, ("p_lr", "p_sestm")):
        m = prim.assign(pdec=deciles(prim, s)).groupby("pdec").drift_20.mean() * 100
        ax.bar(m.index, m.to_numpy())
        ax.set(xlabel=f"{s} decile", title=s)
    axs[0].set_ylabel("mean drift_20, %")
    fig.savefig(out / "e5-deciles.png", dpi=150, bbox_inches="tight")


def load_names(conn) -> list[str]:
    return [r[0] for r in dw.query(conn, "select name from raw.company_profile where in_universe and name is not null")]


def run(root: Path, prices, earnings, names, log=print):
    """(ev, stop, oos, last): labelled 8-Ks, the stoplist, out-of-sample scores and the final fold's model; oos is None when nothing could be scored."""
    filings, text = pd.read_parquet(root / "filings.parquet"), pd.read_parquet(root / "text.parquet")
    stop = firm_stoplist(names, filings.ticker.unique(), set().union(*tonemod.load_lm()))
    reports = {t: np.sort(g.report_date.to_numpy()) for t, g in earnings.groupby("ticker")}
    px = ed.abnormal_returns(prices)
    smp, stats = sample(filings, text, fd.sessions_of(px), reports)
    log(f"sample: {stats['filings']} 8-Ks; {stats['body_only']} body-only (no EX-99 lead) excluded; "
        f"{stats['near_earnings']} non-2.02 day-rows dropped near an earnings report; {len(smp)} firm-days kept")
    ev = labelled(px, smp, reports)
    if ev.empty:
        log("no labelled filings; nothing to score")
        return ev, stop, None, None
    log(f"# E5 text model: {len(ev)} labelled 8-Ks ({int(ev.earn.sum())} are 2.02), {len(stop)} stoplist tokens, "
        f"up share {ev.y.mean():.3f}, day 0 {ev.day0.min().date()} to {ev.day0.max().date()}")
    oos, last = walk_forward(ev, YEARS, stop, log)
    if oos is None:
        log("no year had enough training data; nothing to score")
    return ev, stop, oos, last


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--figures", action="store_true")
    ap.add_argument("--no-save", action="store_true", help="do not write the weights parquet")
    args = ap.parse_args()
    root = edgar.cache_dir()
    with dw.connect() as conn:
        conn.read_only = True
        prices, earnings, _ = ed.load(conn)
        names = load_names(conn)
    _, stop, oos, last = run(root, prices, earnings, names)
    if oos is None:
        return 1
    report(oos, last[0], stop, args.figures)
    if not args.no_save:
        version = f"lr-train-to-{last[1] - 1}"
        weights_frame(last[0], stop, version).to_parquet(root / WEIGHTS_FILE, index=False)
        print(f"\nsaved {version} weights to {root / WEIGHTS_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
