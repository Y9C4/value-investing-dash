import psycopg, numpy as np, pandas as pd
c = psycopg.connect("postgresql://postgres:postgres@127.0.0.1:54322/postgres")
rows = c.execute("""select ticker, day0, decile, window_days, quarter, path from drift.events
  where decile is not null and path is not null""").fetchall()
px = pd.DataFrame(c.execute("select ticker, date, adj_close from raw.daily_prices where adj_close > 0 and ticker not like '^%'").fetchall(), columns="ticker date adj".split())
vol = {}
for tk, g in px.groupby("ticker"):
    s = g.sort_values("date").set_index("date")["adj"]
    vol[tk] = (s.index.to_numpy(), np.log(s).diff().to_numpy())
def prevol(tk, day0):
    idx, r = vol[tk]; n = np.searchsorted(idx, np.datetime64(day0))
    x = r[max(1, n-253):n-2]
    x = x[np.isfinite(x)]
    return x.std(ddof=1) * np.sqrt(252) if len(x) >= 120 else np.nan
recs = []
for tk, d0, dec, w, q, path in rows:
    p = np.array([np.nan if v is None else float(v) for v in path])
    if len(p) < w + 2: continue
    v = prevol(tk, d0)
    for d in (10, 20, 30):
        if w < d + 10: continue
        recs.append((tk, dec, q, d, p[d+1] - p[2], p[w+1] - p[d+1], v))
df = pd.DataFrame(recs, columns="ticker decile quarter d todate rest vol".split()).dropna()
df["z"] = 0.0
df["rest_ex"] = df.rest - df.groupby(["quarter", "d"]).rest.transform("mean")
df["todate_ex"] = df.todate - df.groupby(["quarter", "d"]).todate.transform("mean")
def tq(s, q):
    m = s.groupby(q).mean(); return m.mean()/(m.std(ddof=1)/np.sqrt(len(m)))
for name, dec, sg in (("bull", (9,10), 1), ("bear", (1,2), -1)):
    s = df[df.decile.isin(dec)].copy()
    s["adv"] = -sg * s.todate / (s.vol * np.sqrt(s.d / 252))
    s["adv_ex"] = -sg * s.todate_ex / (s.vol * np.sqrt(s.d / 252))
    s["remaining"] = sg * s.rest_ex
    s["bucket"] = pd.cut(s.adv, [-99, -0.5, 0, 0.5, 1, 99], labels=["<-0.5 (favourable)", "-0.5..0", "0..0.5", "0.5..1", ">1 (veto)"])
    print("\n", name, "n", len(s))
    for b, g in s.groupby("bucket", observed=True):
        print("  %-20s n=%5d remaining drift vs avg %.3f%%  t=%.2f" % (b, len(g), 100*g.remaining.mean(), tq(g.remaining, g.quarter)))
    # pooled regression of remaining on drift to date (side-signed, vs average), quarter-clustered by demeaning
    X = (sg*s.todate_ex).to_numpy(); Y = s.remaining.to_numpy()
    b = (X*Y).sum()/(X*X).sum()
    res = Y - b*X
    qs = s.quarter.to_numpy(); uq = np.unique(qs)
    sc = np.array([(X[qs==u]*res[qs==u]).sum() for u in uq])
    se = np.sqrt((sc**2).sum())/ (X*X).sum() * np.sqrt(len(uq)/(len(uq)-1))
    print("  slope of remaining on drift-to-date: %.3f (se %.3f, t %.2f)" % (b, se, b/se))

print("\n--- robustness: adverse z>1 vs rest, by entry day and half-sample (remaining drift vs avg, side-signed)")
df["yr"] = pd.to_datetime(df.quarter).dt.year
for name, dec, sg in (("bull", (9,10), 1), ("bear", (1,2), -1)):
    s = df[df.decile.isin(dec)].copy()
    s["adv"] = -sg * s.todate / (s.vol * np.sqrt(s.d / 252))
    s["remaining"] = sg * s.rest_ex
    s["veto"] = s.adv > 1
    for key, lab in (("d", "entry day"), ("yr", "year")):
        parts = []
        for k, g in s.groupby(key if key == "d" else (s.yr >= 2021)):
            a, b = g[g.veto], g[~g.veto]
            parts.append("%s: veto %.2f%% (n=%d) vs other %.2f%% (n=%d)" % (k, 100*a.remaining.mean(), len(a), 100*b.remaining.mean(), len(b)))
        print(name, lab, " | ".join(parts))

print("\n--- pooled veto vs other, difference t (quarter-clustered)")
for name, dec, sg in (("bull", (9,10), 1), ("bear", (1,2), -1)):
    s = df[df.decile.isin(dec)].copy()
    s["adv"] = -sg * s.todate / (s.vol * np.sqrt(s.d / 252))
    s["remaining"] = sg * s.rest_ex
    s["veto"] = s.adv > 1
    qm = s.groupby(["quarter", "veto"]).remaining.mean().unstack()
    diff = (qm[True] - qm[False]).dropna()
    print(name, "veto %.2f%% (n=%d)  other %.2f%% (n=%d)  diff %.2f%% t=%.2f" % (100*s[s.veto].remaining.mean(), s.veto.sum(), 100*s[~s.veto].remaining.mean(), (~s.veto).sum(), 100*diff.mean(), diff.mean()/(diff.std(ddof=1)/np.sqrt(len(diff)))))
