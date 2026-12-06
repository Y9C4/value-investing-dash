# Per-stock realised-to-implied volatility ratio (k) as the option engine's volatility multiplier

Context checked in the repo: `lib/option-lab.ts` `evalAt` sets `sig = A.rvRatio * legs[0].iv`, draws ln S at exit from N(ln S − sig²t/2 + drift, sig²t) over the calendar-day hold `t`, and values each leg at exit by Black-Scholes at the leg's (unchanged) IV. Per trade, the expected exit value is E[f(S_h)], where f is a smooth BS value at exit, or a kinked payoff when the exit is at expiry. `supabase/migrations/20261206000003_drift_vol_ratio.sql` computes y = ln(RV20/IV) per report, shrinks each stock's mean of y toward the pooled mean (Morris method of moments, with tau² floored at 0) and returns `exp(shrunk mean)`. RV20 is `stddev_samp` of 20 daily log returns × sqrt(252). The view drops the within-stock variance after using it for the shrinkage weight.

## 1. What the variance risk premium literature measures, and how big RV/IV is for single stocks

### Takeaway
The literature works in variance, either as a difference or as a log ratio. It uses logs because levels are badly non-normal. In ATM-vol terms the single-stock premium is small: Carr & Wu's 35 stocks have mean RV about equal to mean 30-day ATM IV (ratio about 1.01). Their mean log variance ratio is about −0.14, roughly −7% in vol. The flat 0.90 is at the conservative end, and post-earnings evidence specific to this setup is thin.

### Cited Findings
- Carr & Wu define the variance risk premium both as RP = 100×(RV − SW) and as the "log variance risk premium" LRP = ln(RV/SW). The stated reason for logs: "To make the distribution closer to normality, we represent the excess return in continuously compounded form." RV is annualised realised variance over the next 30 calendar days. SW is the 30-day synthetic variance swap rate. Sample: Jan 1996 – Feb 2003, 5 indexes and 35 stocks. — [Carr & Wu, Variance Risk Premiums (working paper; RFS 2009)](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf); [RFS 22(3):1311–1341 record](https://ideas.repec.org/a/oup/rfinst/v22y2009i3p1311-1341..html)
- Carr & Wu: "The distributions of the return variance and variance risk premia are highly non-normal. The distribution becomes much closer to normal when we represent the variance in log terms and the variance risk premia in log differences." In Table 5, RP's excess kurtosis reaches 226 (LU), 35 (ORCL) and 28 (MSFT). LRP's skew lies within about ±0.6 and its excess kurtosis below about 1.5 for most stocks. The one big log outlier is CSCO, with LRP kurtosis of 71.6. — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Carr & Wu Table 5, 35 single stocks (my aggregation of their table): mean LRP = ln(RV/SW) averages **−0.136**, median −0.130, range −0.35 (TYC) to +0.007 (BRCD). The time-series sd of LRP averages **0.547**, in log *variance* units. Indexes are much larger: SPX −0.594, OEX −0.509, DJX −0.525. — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Carr & Wu: "The mean log variance risk premia are significantly negative for 21 of the 35 individual stocks. However, the mean variance risk premia (RP) are insignificant for all but three of the 35 individual stocks." — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Carr & Wu use 30-day interpolated ATM implied vol as the volatility swap rate (VS), citing Carr & Lee (2003) that "at-the-money implied volatility is an accurate approximation of the volatility swap rate". Table 4 reports mean √RV, √SW and VS in vol units. My aggregation over the 36 single-name and QQQ rows: average mean√RV / mean√SW = **0.96**, and average mean√RV / mean VS (ATM IV) = **1.01**. Examples: MSFT 0.97, GE 0.97, IBM 0.99, AMZN 0.98, INTC 1.06, TXN 1.06. The ordering is RV lowest, SW highest, VS in the middle. — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Bollerslev, Tauchen & Zhou define the variance risk premium as model-free implied variance minus realised variance, in *variance* units, at the index level. They stress model-free rather than Black-Scholes implied vol. — [BTZ, RFS 22(11) 2009](https://scholars.duke.edu/publication/732839); [Bollerslev & Zhou FEDS 2007-11](https://www.federalreserve.gov/pubs/feds/2007/200711/index.html); [CREATES RP 2008-48](https://repec.econ.au.dk/repec/creates/rp/08/rp08_48.pdf)
- Goyal & Saretto sort stocks on historical RV minus ATM IV (in vol levels). A long-short of straddles or delta-hedged calls earns significant monthly returns, i.e. the RV−IV gap varies a lot across stocks and persists enough to be priced. A later replication by the same authors reports 3.5% per month, t = 20. — [Goyal & Saretto, JFE 94 (2009)](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326); [Dallas Fed WP 2214](https://www.dallasfed.org/-/media/documents/research/papers/2022/wp2214.pdf)
- Christensen & Prabhala find that S&P 100 implied vol is a less biased forecaster of realised vol than earlier work suggested, using non-overlapping monthly data. The forecasting slope is generally below 1, and errors-in-variables in IV are a cited cause. — [Christensen & Prabhala, JFE 50 (1998), abstract](https://academicnewsletter.sufe.edu.cn/info/358008); [review noting slopes below unity, FEDS 2003-040](https://fraser.stlouisfed.org/files/docs/publications/bog_feds/feds_2003-040.pdf)
- Around earnings, IV rises into the announcement and falls after it. Announcement-implied vol tends to exceed realised announcement moves, consistent with an announcement risk premium. These are search summaries of [Dubinsky & Johannes (NBER SI 2006)](https://conference.nber.org/confer/2006/si2006/ap\johannes.pdf) and [Journal of Risk, "Earnings moves and pre-earnings implied volatility"](https://www.risk.net/journal-of-risk/7960706/earnings-moves-and-pre-earnings-implied-volatility); I did not read the full texts.

### Inferences
- Unit conversion: ln(RV/IV) in vol = ½·ln(variance ratio). Carr & Wu's stock mean of −0.136 is about **−0.068 in log vol**, so the geometric-mean vol ratio relative to SW is 0.934. The per-observation sd of about 0.55 in log variance is **about 0.27 in log vol**. Their RV is a 30-calendar-day (about 21-session) daily-return estimate, close to this project's RV20, so 0.27 is a good prior for the sd of y here.
- Why the log means are significant while the level means are not: with an sd of 0.55 in log variance, E[RV/SW] ≈ exp(−0.136 + 0.55²/2) = exp(+0.015) ≈ 1.0. **The mean of logs understates the mean ratio by a factor of about exp(s²/2)**. This is the Jensen gap at the centre of the k question, visible in their own table.
- The single-stock premium sits mostly in the smile, since SW exceeds ATM IV. Against ATM IV, the closest analogue to the engine's input, mean RV over mean IV is about 1 in the 1996–2003 sample. Two caveats: that window includes earnings months, which inflate RV, and it is a tech-heavy, high-vol era. A flat 0.90 is therefore conservative for ATM-referenced pricing, not a literature-backed central value.
- Post-earnings: this view takes IV *after* the crush (the first reading within 5 days after the report) and drops RV windows that contain the next report. Both sides therefore exclude the announcement jump, and the ratio estimates a "quiet-period" RV/IV. The pre-announcement IV inflation in the earnings literature should not contaminate it. The one leftover risk is that post-crush IV still embeds some residual announcement premium for 20–60 day expiries. That would bias k down a little, not up.

### Gaps
- I found no paper that directly estimates RV over the 20 sessions after the report divided by post-report ATM IV for single stocks. The magnitude here comes from the analogy to Carr & Wu's unconditional 30-day ratios.
- I did not get exact estimators or magnitudes from Bakshi & Kapadia (2003), Canina & Figlewski (1993) or Jiang & Tian (2005). Their full texts were not retrieved.
- Carr & Wu's sample (1996–2003) is old. I did not verify a more recent single-stock RV/ATM-IV level.

## 2. Which plug-in makes expected option values unbiased: E[σ], √E[σ²] or the median?

### Takeaway
It depends on the payoff's curvature in vol. For the engine's main case, a smooth BS value at an exit before expiry, the expected value is driven by return variance, so the unbiased plug-in is the root-mean-square ratio √E[(σ/IV)²]. ATM held to expiry needs E[σ]. A bull spread held to expiry needs slightly less. The median, exp(E ln), is below all of these. The gap between E[σ] and RMS is only exp(τ²/2) ≈ 1–2%, but the gap between RMS and the current exp(mean y) is about 5–9%.

### Cited Findings
- Hull & White (1987): when volatility is independent of the price, the option price equals the Black-Scholes price evaluated at the root of the average variance over the option's life, averaged over the distribution of that average variance. — [Hull & White, JF 42(2) 1987](https://econpapers.repec.org/RePEc:bla:jfinan:v:42:y:1987:i:2:p:281-300); [Alòs, generalisation of the Hull-White formula](https://econ-papers.upf.edu/papers/740.pdf)
- Carr & Wu derive the variance swap from the AM–GM gap: "the geometric mean of a set of positive numbers is never more than the arithmetic mean … the larger the variance of the numbers, the greater is the difference". — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Carr & Lee (cited in Carr & Wu): ATM implied vol approximates the volatility swap rate, i.e. the risk-neutral E[√RV]. ATM option value is linear in vol, so its unbiased plug-in is E[σ], not √E[σ²]. — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Own Monte Carlo (Python, 200,000 reports). Setup: IV = 40%; true per-report vol σ = IV·exp(ln 0.9 + 0.17·Z), i.e. median ratio 0.90 and true log-sd τ = 0.17; RV20 from 20 Student-t(5) daily returns (fat-tailed, excess kurtosis 6). For each trade I solved for the single k that makes the engine's one-sigma expected exit value equal the mixture's (the Hull-White average). Targets: E[σ/IV] = 0.913, √E[σ²/IV²] = **0.926**, median 0.900. Unbiased k by trade:
  - ATM call, 30d, exit at day 7: **0.922**
  - 10% OTM call, 45d, exit at day 14: **0.923**
  - 10% OTM call held to its 30d expiry: **0.922**
  - ATM call held to its 30d expiry: **0.912**, which is E[σ]
  - ATM 100/110 call spread held to expiry: **0.893**

  Source: my own simulation; script not kept in the repo.

### Inferences
- Before expiry, the exit value f(S_h) is smooth, so E[f] ≈ f(S̄) + ½Γ·S²·Var(r_h). That is linear in return *variance*, which is why the short-hold and OTM cases all land on the RMS ratio (0.922–0.923 against RMS 0.926). Only payoffs that are concave in vol, like a debit spread to expiry, want less than E[σ].
- The engine ranks many single-leg and short-hold trades, so **RMS (the variance ratio) is the right default target**. Its worst case in the simulation (the spread to expiry) is about 3.7% too high in k. The current exp(mean y) is about 5–8% too low on every trade type. RMS is the more accurate choice, and the less biased one across the board.
- k must be a mean of *per-report* ratios, E[(RV/IV)²], not √(ΣRV²/ΣIV²). The engine multiplies each report's own IV by k, and pooling levels over-weights high-IV reports.

### Gaps
- No source directly tests which plug-in minimises bias for an exit-before-expiry option engine. The conclusion rests on Hull-White plus the simulation above.
- The simulation assumes vol is independent of the return (Hull-White's ρ = 0). Negative spot-vol correlation (leverage) shifts OTM put versus call values. I did not model it.

## 3. Log-ratio estimation: is ln(RV/IV) roughly normal, and what is the bias of exp(mean log)?

### Takeaway
Yes, log vol is close to Gaussian, and so are log variance ratios. exp(mean y) estimates the *median* ratio, not the mean. Under lognormality, mean = exp(μ + s²/2) and RMS = exp(μ + s²). Because s² is mostly measurement noise here, use the pooled *within-stock* variance, not per-stock sample variances.

### Cited Findings
- Andersen, Bollerslev, Diebold & Ebens (JFE 61, 2001; the stock-level paper; the ABDL 2001 JASA paper is on FX): realised variances are strongly right-skewed, but "realized logarithmic standard deviations … are approximately Gaussian". — [NBER w7933](https://www.nber.org/papers/w7933); [Kellogg summary](https://www.kellogg.northwestern.edu/faculty/research/detail/2001/the-distribution-of-realized-stock-return-volatility/?p=1)
- ABDL (Econometrica 2003) model log RV with a VAR and a lognormal-normal mixture for returns, which gives well-calibrated density forecasts. — [ABDL 2003](https://users.ssc.wisc.edu/~bhansen/718/Anderson2003.pdf)
- Carr & Wu: LRP skew and kurtosis are "much smaller" than RP's (see Q1 table figures). — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- Monte Carlo, same setup as Q2, single-stock pooled estimators against targets (E[σ/IV] = 0.913, RMS 0.926):

  | Estimator | Normal daily returns | t(5) daily returns |
  |---|---|---|
  | exp(μ̂) | 0.876 | 0.847 |
  | exp(μ̂ + s²/2) | 0.901 | 0.884 |
  | exp(μ̂ + s²) | **0.927** | **0.923** |
  | mean(RV/IV) | 0.901 | 0.885 |
  | √mean((RV/IV)²) | **0.926** | **0.926** |

  Source: my own simulation.

### Inferences
- The current view returns exp(shrunk mean of y), which is the noisy-data median. In the simulation it sits **5–8% below** the variance-unbiased k. With a true median of 0.90, it would report about 0.85–0.88.
- exp(μ̂ + s²) matches the RMS target almost exactly, even with noisy RV20 (see Q5 for why). The nonparametric √mean((RV/IV)²) is exactly unbiased but uses heavy-tailed levels, so it is a good diagnostic and a poor per-stock estimator.

### Gaps
- I did not check the actual distribution of y in this project's data. The view is empty until 200 observations. Once it fills, check the skew and kurtosis of y and compare exp(μ + s²_total) with √mean((RV/IV)²) on the pooled sample. If they disagree by more than about 2%, the lognormal correction is off.

## 4. Empirical Bayes shrinkage: logs or levels?

### Takeaway
Shrink in log space; that part of the current design is right. Logs are the variance-stabilising, near-normal scale that the normal-normal Morris/James-Stein model assumes. The mistake is only in the back-transform: it should add the noise-and-dispersion correction, not just exponentiate.

### Cited Findings
- Morris (1983) reviews parametric empirical Bayes (normal-normal) shrinkage, with estimates of error and confidence intervals. — [Morris, JASA 78(381) 1983, doi 10.2307/2287098](https://doi.org/10.2307/2287098); [Everson & Morris normal hierarchical model code](https://swarthmore.edu/NatSci/peverso1/normhm.pdf)
- Efron & Morris (1975) apply Stein's estimator to batting averages, toxoplasmosis rates and more. Brown (2008) notes that they "used a variance stabilizing transformation as a preliminary step", the arcsine transform for proportions: shrink on a scale where sampling variance is constant, then back-transform. — [Efron & Morris, JASA 70(350) 1975](https://www.medicine.mcgill.ca/epidemiology/hanley/bios602/MultilevelData/EfronMorrisJASA1975.pdf); [Brown 2008, arXiv 0803.3697](https://arxiv.org/pdf/0803.3697.pdf)

### Inferences
- For a sample variance from n returns, Var(ln σ̂²) ≈ 2/(n−1) under normality, whatever σ is. Log is therefore the variance-stabilising transform for vol, the analogue of Efron-Morris's arcsine for proportions. This is what makes a common σ²/n_i in the Morris formula valid. In levels, the noise variance scales with σ², so high-vol stocks would get the wrong weights.
- After shrinking, the posterior for stock i's true mean log ratio θ_i is approximately N(m̂_i, V_i), with V_i = (σ²_w/n_i)·τ²/(τ² + σ²_w/n_i). For a stock with no reports, V_i = τ². The RMS ratio for that stock is E[exp(2θ_i + 2·within)]^½ = exp(m̂_i + σ²_w + V_i). V_i is small (at most about 0.01 for n_i ≥ 8) and is an optional refinement.
- Shrinking per-stock arithmetic means of RV/IV or (RV/IV)² in levels would work under the heavy right tails Carr & Wu show for level premia (kurtosis up to 226). Method-of-moments tau² would then be dominated by a few outliers. Not recommended.

### Gaps
- I found no finance paper that uses empirical Bayes on per-stock RV/IV ratios specifically. The log-scale choice rests on general EB practice and RV distribution evidence.

## 5. Measurement noise in RV20 and the s²/2 correction

### Takeaway
The concern that exp(μ + s²/2) over-corrects is backwards. Sampling noise lowers the mean of ln RV20 by about the same amount (ν) that it adds to s². So exp(μ̂ + s²/2) still *under*-shoots E[σ] slightly, and exp(μ̂ + s²) recovers the variance ratio almost exactly. That is because realised *variance* is an unbiased estimator of return variance.

### Cited Findings
- The normal-theory derivation (standard results, checked numerically in my simulation):
  - With normal returns, σ̂² = σ²·χ²₂₀/20. Then E[ln σ̂] − ln σ = ½[ψ(10) − ln 10] = **−0.0254**, and Var(ln σ̂) = ¼ψ′(10) = **0.0263**, i.e. a noise sd of 0.162, the "about 16%".
  - The simulation measured a noise variance of 0.028 with normal returns and **0.056** with t(5) returns. Fat tails roughly double it: Var(ln σ̂) ≈ (κ−1)/(4n), with κ the return kurtosis.
  - Source: own simulation; see Q3.
- Carr & Wu's per-stock sd of LRP is about 0.55 in log variance, about 0.27 in log vol, which implies a total variance of y around 0.075. — [Carr & Wu](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)

### Inferences
- Let ν be the noise variance of ln RV20, and let θ and τ² be the true per-report mean and variance of ln(σ/IV). Then:
  - E[y] ≈ θ − ν and s² ≈ τ² + ν.
  - exp(E[y] + s²/2) = exp(θ + τ²/2 − ν/2) = E[σ/IV]·e^(−ν/2): about 1.3–3% low.
  - exp(E[y] + s²) = exp(θ + τ²) = √E[(σ/IV)²]: unbiased. The −ν in the mean cancels the +ν in s².
  - This mirrors the fact that E[RV20²] = E[return variance] exactly, so noise is mean-zero in variance space.
- Plugging in Carr & Wu-like numbers: a total s² of about 0.075 splits into noise ν ≈ 0.03–0.06 and true dispersion τ² ≈ 0.02–0.045 (τ ≈ 0.14–0.21). Most of the observed scatter is noise. That has two consequences:
  - Per-stock sample variances, from 5–15 reports, are mostly noise themselves. Use the pooled within-stock σ²_w, already computed in the view as `pool.sigma2`, as the correction.
  - The view's shrinkage weights already use σ²_w, which is correct, because σ²_w/n_i is the right sampling variance of a stock mean.
- The noise variance depends on return kurtosis, which differs across stocks: small caps and biotech have fatter tails. A single pooled σ²_w slightly under-corrects fat-tailed names and over-corrects calm ones. The error is about ±1–2% in k. Acceptable.

### Gaps
- I did not find empirical single-stock estimates of daily-return kurtosis in post-earnings windows to pin down ν. It can be measured from this project's data once the view fills.

---

## Recommendation

**Use the variance-ratio (RMS) target, estimated in log space with the existing Morris shrinkage, and back-transform with the pooled within-stock variance:**

For report j of stock i, y_ij = ln(RV20_ij / IV_ij), as now. Then:

- m̂_i = B_i·m_i + (1 − B_i)·μ, where B_i = τ²/(τ² + σ²_w/n_i), as now. For a stock with no reports, m̂_i = μ.
- **k_i = exp( m̂_i + σ²_w )**
- Optional: k_i = exp(m̂_i + σ²_w + V_i), with V_i = (σ²_w/n_i)·B_i, and V_i = τ² for a stock with no reports.

Here σ²_w is the pooled within-stock variance of y (`pool.sigma2`). In SQL, the only change is `exp(<shrunk mean>)` → `exp(<shrunk mean> + pool.sigma2)`.

Why this target:

- It makes the engine's expected exit values unbiased for smooth BS-valued exits and OTM legs, the bulk of its trades, because those depend on return variance (Hull-White).
- It is the one estimator that measurement noise in RV20 does not bias.
- Expected size of the change: with σ²_w ≈ 0.05–0.09, k rises by a factor of exp(σ²_w) ≈ **1.05–1.09** over the current exp(shrunk mean). A median-like 0.85 would become about 0.90–0.93.

Rejected alternatives:

- exp(mean ln ratio): median of noisy data, 5–8% too low.
- exp(mean + s²/2): targets E[σ], right only for ATM held to expiry, and still about 1–3% low because of noise.
- Shrunk arithmetic mean of RV/IV: the same E[σ] target with noise bias, and heavy-tailed for shrinkage.
- √(mean RV² / mean IV²) across reports: right target but wrong weighting. Use per-report ratios: √mean((RV/IV)²) is a good *pooled diagnostic* against exp(μ + σ²_w + τ²).

**Confidence:**

- **High (about 80%)** that exp(shrunk mean) is biased low and that the back-transform should add a variance term.
- **Moderate-high (about 70%)** that +σ²_w (the RMS target) is the right correction rather than +σ²_w/2. The trade mix matters: spreads held to expiry want slightly less.
- **Moderate (about 60%)** on the magnitude of σ²_w until it is measured on the project's own data.
