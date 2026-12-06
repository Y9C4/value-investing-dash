# Q5: News vs no-news designs when only 8-Ks are observed

Research date: 2026-12-05.

## Answer

- **What "shock without an 8-K" means:** no material firm-issued disclosure filed at the time of the shock. It is **not** "no news".
- **Label the split accordingly:** "firm-disclosure vs no-firm-disclosure".
- **Expected effect of the mislabelling:** the no-8-K group still contains analyst, media, peer and sector news. That mix dilutes the gap between news and no-news towards zero.
- **Recommended robustness check:** a three-way split on the same sample, after Boudoukh et al.: material 8-K / no 8-K but third-party news / no news at all. The no-disclosure result is credible only if any reversal is concentrated in the true no-news cell.

Confidence: high on the interpretation; moderate that S&P 500 2015-2026 will show the classic pattern, since Chan's effects were mainly in small, illiquid stocks.

## Evidence

| Paper | Sample | News proxy | Result |
|---|---|---|---|
| Chan (2003, JFE 70(2):223-260) | CRSP 1980-2000, monthly | Dow Jones headlines | Drift after bad news. Reversal after extreme moves with no news. "Mainly seen in smaller, more illiquid stocks" |
| Tetlock (2010, RFS 23(9):3520-3557) | Dow Jones archive | News days | Public news reduces volume-induced reversals; stronger in small and illiquid stocks |
| Gutierrez & Kelley (2008, JF) | Weekly | News | No news/no-news difference. Counter-evidence |
| Savor (2012, JFE 106(3):635-659) | Large price shocks | **Analyst reports** | Shocks with information drift; shocks without information reverse |
| Boudoukh, Feldman, Kogan & Richardson (2019, RFS 32(3):992-1033; NBER w18725) | **S&P 500, 2000-2009** | Dow Jones, text-classified | 57% of stock-days have no news. Next-day autocorrelation: -3.7% on no-news days, -2.9% on **unidentified** news days, **+0.7% on identified** news days. Strategies with 1-day holds: reversal on no-news 15.6 bp/day, continuation on identified news 19.6 bp/day (before costs). **Analyst recommendations** are among the strongest continuation events |
| Neuhierl, Scherbina & Schlusche (2013, JFQA 48(4)) | Firm press releases, 2006-2009, 60 categories | Firm-issued only | Reactions depend strongly on category. Many firm releases are not 8-K items |
| Lerman & Livnat (2010, RAST 15(4):752-778) | 8-Ks after 2004 | 8-K items | Abnormal volume and volatility around both the event date and the filing date. Most 8-Ks filed within the 4-business-day limit. Some items drift after filing |

The key lesson, from BFKR: what matters is **how precisely news is classified**. Irrelevant "news" behaves like no news, so a loose news flag blurs both cells.

## Interpreting "shock without an 8-K"

The no-8-K group is a mix of:
1. True no-news (liquidity or flow shocks): expected to reverse.
2. Third-party news (analyst actions, media, peer earnings, sector or macro moves): expected to continue (Savor; BFKR).
3. Firm news not filed on an 8-K: press releases with no 8-K item, or an 8-K filed up to 4 business days later.

So a reversal in the no-8-K group understates the true no-news reversal. A continuation there may come from analyst news, not from "no news".

The 8-K group is contaminated too. Routine filings (5.07 vote results, 9.01-only, many 8.01 and 7.01) are BFKR's "unidentified news", which reverses.

## Design recommendations
1. **Define the 8-K group by material items** (e.g. 1.01, 1.02, 2.01, 2.05, 2.06, 3.01, 4.02, 5.02, 8.01 with a press release). Treat routine-only filings as a separate cell; do not count them as news.
2. **Exclude earnings windows** (an Item 2.02 8-K within a few days) from both groups, since earnings dominate.
3. **Timing:**
   - Match on the 8-K *event date* (period of report) within [-1,+1] of the shock, not just the filing date.
   - Map filings after 16:00 ET to day t+1.
   - Widen to a filing date in [0,+4] business days as a sensitivity check.
4. **Shock definition:** use industry-adjusted returns (stock minus sector ETF) as well as market-adjusted ones. Otherwise sector news shows up as "no-disclosure" shocks.
5. **Robustness check (recommended):** three-way split using an independent news source for 2015+. Options: Alpaca/Benzinga, or yfinance analyst rating changes as a Savor-style information proxy (see `data_sources_and_costs.md`).
6. **Secondary information proxy:** abnormal volume on the shock day (Tetlock 2010). Report high- and low-volume no-8-K shocks separately.

## Sources
- Chan 2003 — [EconPapers](https://econpapers.repec.org/RePEc:eee:jfinec:v:70:y:2003:i:2:p:223-260)
- Tetlock 2010 — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v23y2010i9p3520-3557.html)
- Savor 2012 — [IDEAS](https://ideas.repec.org/a/eee/jfinec/v106y2012i3p635-659.html); [Penn repository](https://repository.upenn.edu/handle/20.500.14332/34495)
- Boudoukh et al. 2019 — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v32y2019i3p992-1033..html); [NBER w18725 PDF](https://www.nber.org/papers/w18725.pdf) (Tables 7-8)
- Neuhierl et al. 2013 — [IDEAS](https://ideas.repec.org/a/cup/jfinqa/v48y2013i04p1207-1240_00.html); [eScholarship PDF](https://escholarship.org/content/qt1xf8t2j6/qt1xf8t2j6.pdf?t=o949bj)
- Lerman & Livnat 2010 — [IDEAS](https://ideas.repec.org/a/spr/reaccs/v15y2010i4d10.1007_s11142-009-9114-7.html)

Not verified: Gutierrez & Kelley's details (cited only via BFKR); whether the published BFKR tables match the NBER numbers; Neuhierl et al.'s drift-by-category tables.
