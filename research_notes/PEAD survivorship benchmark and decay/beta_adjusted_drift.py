import psycopg, numpy as np, pandas as pd
c = psycopg.connect("postgresql://postgres:postgres@127.0.0.1:54322/postgres")
ev = pd.DataFrame(c.execute("""select ticker, day0, decile, window_days, reaction, drift_60, quarter
  from drift.events where decile in (1,2,9,10) and drift_60 is not null and path is not null""").fetchall(),
  columns="ticker day0 decile w reaction drift60 quarter".split())
px = pd.DataFrame(c.execute("select ticker, date, adj_close, close from raw.daily_prices where adj_close > 0").fetchall(),
  columns="ticker date adj close".split())
m = px[px.ticker == "^GSPC"].set_index("date")["close"].sort_index()
px = px[~px.ticker.str.startswith("^")]
print(len(ev), px.ticker.nunique())
out = []
for tk, g in ev.groupby("ticker"):
    s = px[px.ticker == tk].sort_values("date").set_index("date")["adj"]
    s = s[s.index.isin(m.index)]
    mm = m.reindex(s.index)
    ri = s.pct_change().to_numpy(); rm = mm.pct_change().to_numpy()
    idx = {d: i for i, d in enumerate(s.index)}
    for r in g.itertuples():
        n0 = idx.get(r.day0)
        if n0 is None or n0 + r.w >= len(s) or n0 - 2 - 252 < 1: continue
        lo, hi = n0 - 2 - 252, n0 - 2
        x, y = rm[lo:hi], ri[lo:hi]
        ok = np.isfinite(x) & np.isfinite(y)
        if ok.sum() < 120: continue
        b = np.polyfit(x[ok], y[ok], 1)[0]
        steps = slice(n0 + 2, n0 + r.w + 1)
        idxd = ri[steps] - rm[steps]
        betad = ri[steps] - (0.67 * b + 0.33) * rm[steps]
        mk = rm[steps].sum()
        out.append((tk, r.decile, r.quarter, r.drift60, idxd.sum(), betad.sum(), b, mk, r.w))
d = pd.DataFrame(out, columns="ticker decile quarter table idx beta rawbeta mk w".split())
print("check study vs recompute: corr", np.corrcoef(d.table, d.idx)[0,1], "max abs diff", (d.table-d.idx).abs().max())
d["side"] = np.where(d.decile >= 9, "bull", "bear")
for side, sg in (("bull", 1), ("bear", -1)):
    s = d[d.side == side]
    qs = s.groupby("quarter")
    for col in ("idx", "beta"):
        qm = qs[col].mean() * sg
        print(side, col, "n=%d mean=%.3f%% quarter-t=%.2f" % (len(s), 100*sg*s[col].mean(), qm.mean() / (qm.std(ddof=1)/np.sqrt(len(qm)))))
    print(side, "mean raw beta %.2f, mean market return over drift window %.2f%%" % (s.rawbeta.mean(), 100*s.mk.mean()))
d.to_pickle("/private/tmp/claude-501/s/008950059050/scratchpad/bench/ev.pkl")
