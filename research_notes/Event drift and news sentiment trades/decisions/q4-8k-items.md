# Q4: Which 8-K items to study

## Decision
Keep 1.01, 2.01, 2.03, 2.05, 2.06, 4.02, 5.02, 7.01, 8.01. Keep 1.02 but expect nothing from it.
Add 2.04 (acceleration of an obligation). It shows the cleanest drift in the literature, but it will be rare in the S&P 500.
Do not add 1.05, 3.01, 4.01 or 5.07 as separate buckets. 1.03 and 5.01 are too rare in large caps to test.
Also drop 7.01 and 8.01 filings dated within about 2 trading days of an earnings date, not only filings that contain 2.02.
How sure: medium about which items move prices at announcement. Low about drift surviving in the S&P 500 from 2015 to 2026.

## Evidence
Main source: Lerman & Livnat (2010), Table 3, from the SSRN version. The sample is all 8-Ks from 2005-06, about 124k filing dates.
Abnormal returns are buy-and-hold returns net of a size/B-M portfolio. FD is the 3-day window around the filing date, and drift runs from FD+1 to 30/60/90 calendar days.

| Item | 3-day FD | Drift 30 / 60 / 90 d | Read |
|---|---|---|---|
| 1.01 material agreement | +0.41%*** | +0.01 / +0.10 / +0.22%* | announcement only |
| 1.02 termination | -0.24% ns | -0.15 / 0.00 / -0.42% ns | nothing |
| 2.01 acquisition/disposition completed | +0.44%*** | ns | announcement only |
| 2.03 new obligation | +0.19%** | -0.40 / -0.59 / -0.65%** | positive, then reverses |
| 2.04 obligation accelerated | -1.05% ns | -1.53* / -2.50** / -2.04%* | drift (not on our list) |
| 2.05 exit/restructuring costs | -1.08%*** | -1.11*** / -0.97* / -1.14% | negative, drift continues |
| 2.06 impairment | -1.65%*** | -1.23*** / -1.62** / -1.95%** | negative, drift continues |
| 3.01 delisting/transfer | -2.90%*** | ns | announcement only |
| 4.01 auditor change | -0.59%*** | ns (about -0.8%) | announcement only |
| 4.02 non-reliance (restatement) | -1.61%*** | ns, positive | announcement only |
| 5.02 officer/director change | -0.11%** | -0.28*** / -0.36** / -0.45%** | small negative drift |
| 7.01 Reg FD | +0.16%*** | +0.29 / +0.53 / +0.69%*** | positive drift |
| 8.01 other events | +0.06% ns | -0.13* / -0.35*** / -0.45%*** | negative drift |

The table runs equal-weighted over all listed firms, mostly small caps, from 2005-06. Expect large-cap drift to be smaller, and to have decayed since publication.

Caveats:
- The 7.01 drift may be partly earnings-related. In Lerman & Livnat, 8-Ks filed alongside a periodic report drift +0.28% at 30 days. Stand-alone 8-Ks drift about 0.
- Ben-Rephael, Da, Easton & Israelsen (2022) studied Bloomberg-covered firms. Most price discovery happens on the event date and in the days before the filing date. Media coverage on the filing day draws retail buying, and that pressure reverses from about day t+5 to t+8.
  For large caps this means the filing date can sit after the move, followed by a short reversal. Measure from the event date (the report date) as well as from the filing date, and look for a reversal before calling anything drift.
- Segal & Segal (2016) find that bad non-earnings 8-K news is timed after hours and late in the week. They find no under-reaction. Use the EDGAR acceptance time to set day 0 to the next session.
- Carter & Soo (1999), using 1993 data: most of the reaction comes before the filing date, and timely filings carry the information. This supports measuring from the event date.
- Zhao (2017): firms that file more 8-Ks earn lower future returns, a long-short spread of about 4.4% a year. Add 8-K count as a control so item effects are not a filing-frequency factor in disguise.
- He & Plumlee (2020): 2.02, 7.01 and 8.01 are the voluntary items. 7.01 and 8.01 are mixed bags whose sign depends on content, so they suit text or sentiment splits better than item-only drift.

Why not add the others:
- 1.05 (cyber, from Dec 2023): since the SEC's May 2024 guidance, non-material incidents go under 8.01. Only about 54 filings from 36 firms exist, with a negative short-run return (Block 2025, arXiv, not peer reviewed). Too few in the S&P 500.
- 3.01: large reaction but no drift. In the S&P 500 it is mostly exchange transfers, not delistings.
- 4.01: negative at announcement, no significant drift, rare in large caps.
- 5.07: routine annual vote results. The only priced case is close votes on governance proposals (Cuñat, Gine & Guadalupe 2012, JF), too few to trade.

## Sources
- Lerman, A., Livnat, J. (2010). The new Form 8-K disclosures. RAST 15(4), 752-778. https://doi.org/10.1007/s11142-009-9114-7 . Tables from the SSRN version: https://archive.nyu.edu/bitstream/2451/27579/2/SSRN-id1126816.pdf
- Ben-Rephael, A., Da, Z., Easton, P., Israelsen, R. (2022). Who pays attention to SEC Form 8-K? The Accounting Review 97(5), 59-88. https://www3.nd.edu/~zda/8k.pdf
- Segal, B., Segal, D. (2016). Are managers strategic in reporting non-earnings news? RAST 21(4), 1203-1244. https://ideas.repec.org/a/spr/reaccs/v21y2016i4d10.1007_s11142-016-9366-y.html
- Carter, M.E., Soo, B.S. (1999). The relevance of Form 8-K reports. JAR 37(1), 119-132. https://ideas.repec.org/a/bla/joares/v37y1999i1p119-132.html
- Zhao, X. (2017). Does information intensity matter for stock returns? Evidence from Form 8-K filings. Management Science 63(5), 1382-1404. https://doi.org/10.1287/mnsc.2015.2408
- He, J., Plumlee, M. (2020). Measuring disclosure using 8-K filings. RAST 25(3), 903-962. https://ideas.repec.org/a/spr/reaccs/v25y2020i3d10.1007_s11142-020-09551-y.html
- Block, M. (2025). Market reactions to material cybersecurity incident disclosures. arXiv 2512.06144. https://arxiv.org/abs/2512.06144
