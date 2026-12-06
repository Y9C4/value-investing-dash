# Q6: Return labels for 8-K text: window and neutral band

**Decision:** keep the default. Label = sign of market-adjusted AR over trading days [0, +1]. In **training only**, drop filings with |AR| < 0.5 x trailing daily sigma. Three changes:
1. Day 0 is the first trading session that could react to the filing. If EDGAR acceptance is after 16:00 ET, or on a non-trading day, day 0 is the next session.
2. Sigma must come from a window that ends before the event, e.g. days [-61, -2]. Otherwise the event-day move inflates sigma.
3. Keep **every** filing in validation and test, so that dropping on the realised outcome does not inflate the scores. Treat the band multiple as a hyperparameter: try {0, 0.5} on validation and keep 0.5 only if it wins.

Confidence: high on the window. Moderate on the band: it is defensible, but most of the finance literature does without one.

## What the literature uses
| Paper | Text | Window | Return | Neutral band |
|---|---|---|---|---|
| Ke, Kelly & Xiu, SESTM (NBER WP 26186, 2019; rev. 2021) | DJ Newswires | [-1, +1]: close t-2 to close t+1 | raw 3-day return. Screening uses its sign, topic weights use its rank | none, all articles kept |
| Jegadeesh & Wu (2013, JFE) | 10-K | [0, +3] | buy-and-hold return minus CRSP VW | none. Regresses continuous AR on word counts |
| Loughran & McDonald (2011, JF) | 10-K | [0, +3] | excess over CRSP VW | none |
| Garcia, Hu & Rohrer (2023, JFE) | earnings calls | [0, +2]: close t-1 to close t+2. "Identical with shorter windows" | excess over VW | none (MNIR on continuous returns) |
| Lee, Surdeanu, MacCartney & Jurafsky (2014, LREC) | **8-K, S&P 500** | last price before release to first price after (e.g. prior close to next open) | minus S&P 500 change | **+-1% band = STAY class** (3 classes) |
| Xu & Cohen (2018, ACL, StockNet) | tweets | 1 day | raw | **drop (-0.5%, +0.55%]**, which removes 38.7% of samples |
| Frankel, Jennings & Lee (2022, Mgmt Sci) | 10-K, calls; press releases in the appendix | CAR [0, +1] for earnings press releases | abnormal | none |

Notes:
- **Window.** For press-release-type disclosures, [0, +1] is the standard. 10-Ks use [0, +3] because they are slower and less salient. SESTM's [-1, +1] covers uncertain news timing and newswire restatement of earlier news. EDGAR timestamps remove that problem for us. Lee et al. find the text signal strongest the next day, persisting to day 5.
- **Market adjustment.** SESTM's 2021 draft (Table 3) re-trains on residuals from CAPM, FF3 or CAPM+17-industry models. Out-of-sample EW long-short Sharpe rises slightly, from 4.21 to 4.27-4.42. So market-adjusting is at least harmless. Beta- or industry-adjusting is a small optional gain.
- **Band.** No peer-reviewed finance paper we found uses a volatility-scaled band. The finance papers keep every observation and use the sign (SESTM screening), the rank (SESTM weights) or the continuous AR (JW, MNIR). Fixed-percentage bands appear only in NLP work (Lee et al.; Xu & Cohen). Volatility-scaled thresholds are ML practice (e.g. Lopez de Prado's triple-barrier labels, *Advances in Financial ML*, 2018, a book). Scaling by sigma is better than a fixed 1% for a cross-section that mixes utilities with high-volatility tech.
- **Band size.** A 2-day AR has sd of about sqrt(2) x daily sigma, so 0.5 sigma is about 0.35 sd of a non-event 2-day move. That drops about 28% of filings if event days are as volatile as normal days. If event-day variance is 2x normal, it drops about 20%. On high-variance earnings 8-Ks it drops less. This is in line with Xu & Cohen's 39%.
- **Drift trade.** The [0, +1] label learns the announcement reaction, and the trade is entered after it. SESTM trains on the contemporaneous return and still predicts the t+1 return out of sample (Sharpe 4.29 EW), so this is accepted practice. Backtest P&L must use only returns after entry.

## Sources
- Ke, Kelly & Xiu, NBER WP 26186: https://www.nber.org/papers/w26186. 2021 draft: https://par.nsf.gov/servlets/purl/10289824 (window on p. 14, residual-label robustness in Table 3)
- Jegadeesh & Wu (2013), JFE 110(3) 712-729: https://doi.org/10.1016/j.jfineco.2013.08.018. Working paper: https://repository.upenn.edu/handle/20.500.14332/34335
- Loughran & McDonald (2011), JF 66(1): https://doi.org/10.1111/j.1540-6261.2010.01625.x
- Garcia, Hu & Rohrer (2023), JFE 147(3) 525-549: https://doi.org/10.1016/j.jfineco.2022.11.006
- Lee et al. (2014), LREC: https://aclanthology.org/L14-1048/
- Xu & Cohen (2018), ACL: https://aclanthology.org/P18-1183/
- Frankel, Jennings & Lee (2022), Mgmt Sci 68(7): https://doi.org/10.1287/mnsc.2021.4156
