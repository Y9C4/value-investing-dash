# PEAD in large caps: size, decay, haircut, edge bar, moderators

Verification note: search tools returned bibliographic records and secondary summaries, not full paper texts. Figures marked **[unverified]** come from memory or were not visible in any source I could open. Figures marked **[from summary]** came from a secondary page, not the paper itself.

## Q1. Size and persistence in large caps after about 2005

### Takeaway
The strongest recent evidence says PEAD has largely disappeared in large, non-microcap US stocks since about 2006. The main counter-evidence (Dickerson, Julliard, Mueller) is contested and turns on whether microcaps are excluded. Any in-house large-cap drift estimate should be treated as an upper bound.

### Cited Findings
- Martineau (2022, Critical Finance Review 11(3-4)): PEAD has been non-existent for large stocks since 2006 and has only recently disappeared for microcaps. Prices absorb earnings news on the announcement day. [Martineau, RePEc](https://ideas.repec.org/p/osf/socarx/z7k3p.html); [Martineau PDF](https://cfr.ivo-welch.info/published/papers/martineau2021rest.pdf)
- A UCLA Anderson brief describes drift leaving non-microcap stocks from about 2001 and fully gone by 2006. [UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)
- The same brief says two 2025 papers accepted for publication claim PEAD is alive. Dickerson, Julliard and Mueller ("The co-pricing factor zoo", listed as forthcoming in JFE) say earnings drift remains a major factor. [UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)
- Subrahmanyam's rerun on 2001-2024 US data reports that the disagreement comes largely from design choices. The key one is that the original Dickerson et al. factor does not exclude microcaps. A separate replication reports that drift does not exist outside microcaps. [UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again) [from summary]
- Chordia, Goyal, Sadka, Sadka and Shivakumar (2009, FAJ): drift is concentrated in illiquid stocks. Value-weighted long-short monthly returns are 0.04% in the most liquid stocks and 2.43% in the most illiquid. Transaction costs absorb 70-100% of paper profits from the earnings-momentum strategy. [CFA RPC](https://rpc.cfainstitute.org/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift) [from summary]
- Fink (2020/2021) reviews 215 published and 7 working papers on PEAD. I could not confirm the journal. The RePEc record points to Journal of Behavioral and Experimental Finance vol. 29, not the Journal of Accounting Literature. [Fink working paper](https://static.uni-graz.at/fileadmin/sowi/Working_Paper/2020-04_Fink.pdf); [RePEc record](https://ideas.repec.org/a/eee/beexfi/v29y2021ics2214635020303750.html)
- Livnat and Mendenhall (2006, JAR 44(1)): drift is larger when surprise is measured by analyst forecast errors than by random-walk forecast errors, for firms with analyst coverage. Citing papers describe this; I could not open the full text. [JAR record](https://econpapers.repec.org/RePEc:bla:joares:v:44:y:2006:i:1:p:177-205); [citing summary](https://econpapers.repec.org/RePEc:taf:ufajxx:v:63:y:2007:i:4:p:63-71) [from summary]
- Hung, Li and Wang (2015, RFS 28(4)): PEAD declines after a financial-reporting quality shock. The decline is larger where limits to arbitrage are lower. Non-US evidence. [RFS record](https://econpapers.repec.org/RePEc:oup:rfinst:v:28:y:2015:i:4:p:1242-1283.)

### Cited Findings: magnitudes and cost survival
- Chordia et al. (2009) is the only cost-survival evidence I could verify. It says costs absorb most of the profit even when the drift exists. [CFA RPC](https://rpc.cfainstitute.org/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift) [from summary]
- Magnitudes for top and bottom fifth or decile in large caps after 2005: **[unverified]** I could not find a source that reports them.
- Richardson, Tuna and Wysocki (2010), Subrahmanyam (2005), Johnson and So, Milian (2015), Bartov, Radhakrishnan and Krinsky (2000), Mendenhall (2004), Hirshleifer, Lim and Teoh (2009), Bernard and Thomas (1989): **[unverified]**. No full text was opened.

### Inferences
- The in-house spread (+1.32% over days +1..+60, t = 2.19) is hard to square with Martineau's large-cap result. Three likely causes to check before trusting it: (a) the CAR is measured against the S&P 500 index with no size or beta control, so size and beta loads can produce a spread; (b) the universe may include stocks that are small or illiquid for the period; (c) the period may fall in the years when drift was still present in some subsamples. Recommendation: rerun the study with a size-and-beta-matched benchmark, and report the largest-decile subsample separately.
- The analyst-surprise (SUE_AF) effect in Livnat-Mendenhall is consistent with the in-house design, but the 2006 sample predates the post-2005 decay, so it does not show that SUE_AF survives today.

### Gaps
- No verified large-cap, post-2005 magnitudes for fifth or decile spreads, net of costs.
- Full text of Martineau's data and replication section was not opened.

## Q2. Haircut for an in-sample anomaly estimate

### Takeaway
The best-documented evidence supports a 42% retention rate (58% post-publication haircut) on an in-sample anomaly mean. For PEAD in S&P 500 names, the evidence supports treating the in-house number as close to an upper bound.

### Cited Findings
- McLean and Pontiff (2016, JF 71(1)): 97 predictors. Out-of-sample returns are about 26% lower and post-publication returns about 58% lower than in-sample. They attribute the decline to a mix of statistical bias and mispricing being traded away. [JF record](https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32). The 26% and 58% figures are from memory and were not visible in the snippet; **[unverified against the paper text]**.
- Jacobs and Müller (2020, JFE 135(1)): across 241 anomalies in 39 countries, the US is the only market with a reliable post-publication decline in long-short returns. Barriers to arbitrage segment markets. [JFE record](https://econpapers.repec.org/RePEc:eee:jfinec:v:135:y:2020:i:1:p:213-230)
- Hou, Xue and Zhang (2020, RFS 33(5), "Replicating Anomalies"): 65% of 452 anomalies fail the t = 1.96 hurdle with NYSE breakpoints and value weighting. 82% fail a t = 2.78 hurdle. Most of the failure is driven by microcaps, and replicated magnitudes are much smaller than originally reported. [NBER w23394](https://nber.org/papers/w23394)
- Harvey, Liu and Zhu (2016, RFS 29(1)): new factors should clear t > 3.0 given the number of factors tested. [NBER w20592](https://www.nber.org/papers/w20592); [RFS record](https://econpapers.repec.org/RePEc:oup:rfinst:v:29:y:2016:i:1:p:5-68.)
- Chen and Zimmermann (2022) and the Jacobs-Müller result on post-publication decay outside the US: **[unverified]**. No source opened.

### Inferences
- Recommended rule: **Displayed expected drift = 0.42 × pooled in-sample mean** (McLean-Pontiff retention), applied to all published-anomaly-style estimates. Apply the same 0.42 factor to the standard error when computing any bound.
- PEAD-specific: the Martineau result implies a large-cap PEAD is near zero, so 0.42 is an optimistic factor for large-cap S&P 500 names. A demonstrator should show the 0.42 figure as the ceiling and should not show a positive drift when the large-cap-only subsample is flat.
- Worked example with the in-house numbers: top fifth 0.81% × 0.42 = 0.34%; bottom fifth 0.49% × 0.42 = 0.21%; spread 1.32% × 0.42 = 0.55%. Each becomes a candidate for costs in Q3.

### Gaps
- Chen-Zimmermann 2022 and PEAD-specific post-publication decay estimates were not verified.

## Q3. Statistical bar for an "edge"

### Takeaway
The one-sided 97.5% lower bound on the pooled mean is defensible as a single test, but it is not the right object by itself: the bar should be applied to the haircut mean and must be net of costs. The "100 setups" issue is about correlated errors, not independent tests, so it does not justify a stricter per-setup bar; it does justify one pooled decision, not 100.

### Cited Findings
- Harvey, Liu and Zhu (2016): t > 3.0 for new factors because of the number of factors tested. [NBER w20592](https://www.nber.org/papers/w20592)
- Harvey, Sancetta and Zhao (NBER w34898): a cutoff of at least 3.0 and a local false-discovery-rate framing. [NBER w34898](https://www.nber.org/system/files/working_papers/w34898/w34898.pdf) [from summary]
- Hou, Xue and Zhang (2020): replication failure rates are high for the full library, dominated by microcaps. [NBER w23394](https://nber.org/papers/w23394)

### Inferences
- The in-house spread has t = 2.19, and the top-fifth mean has t = 2.16. Both are below Harvey-Liu-Zhu's t > 3.0 for a new factor. A t > 3 rule would reject the study outright. That is too strict for this use, because the question here is about a known published effect with a documented prior, not a new factor discovery.
- The 97.5% LCB rule has a single-test size of 2.5%. Because the ~100 setups share one estimate, their errors are perfectly correlated, so the multiplicity burden is the same as for one test. The rule is therefore not diluted across setups. The real multiplicity lies in the researcher's choices: the window (day +1..+60 chosen after looking at 5, 20 and 60), the deciles, and the surprise measure. Those choices were made after seeing the data and should be treated as extra multiple testing.
- Applying the bar to the haircut mean: top fifth 0.34% with SE 0.08% (0.42 × 0.20%); LCB = 0.34 - 1.96 × 0.08 = 0.18%. If option round-trip costs exceed about 0.2% for the window, the setup correctly fails. Chordia et al. suggest costs can absorb most of the profit for illiquid names; S&P 500 names are liquid, so costs will be lower, but option spreads and holding costs are not.
- Alternatives considered: a posterior/shrunk estimate is preferable in principle, but needs a prior that the team cannot defend today. A "mean beats costs" rule (no LCB) ignores sampling error and will overstate edges on noisy setups. A t > 3 rule is too strict for a known published effect.

### Recommended rule (confidence: medium)
Declare an edge only if, using the haircut mean (0.42 × pooled point estimate, SE scaled by 0.42), the **one-sided 97.5% lower bound of the expected return after round-trip costs is positive**. Compute it once for the pooled estimate, not per setup, and state the window and deciles chosen before the test. Document that the choice of window and deciles was made after seeing the data.

### Gaps
- No source verifies the choice between 97.5% and 95% or 90% for a demonstrator. The choice is a judgment call.

## Q4. Moderators of larger drift in S&P 500-type stocks

### Takeaway
Two moderators are cheap to compute from prices and estimates and have support in the literature: analyst-surprise (SUE_AF) rather than time-series surprise, and announcement-return agreement with the surprise sign. Liquidity is the strongest moderator in the literature, but S&P 500 names all sit near the liquid end, so it mostly tells you that drift should be small here.

### Cited Findings
- Chan, Jegadeesh and Lakonishok (1996, JF 51(5)): earnings momentum, measured by SUE, announcement CAR, and analyst revisions, predicts returns. About 41% of the six-month price momentum premium occurs around earnings announcements. Novy-Marx argues the price-momentum result is explained by earnings momentum. [JF record](https://econpapers.repec.org/RePEc:bla:jfinan:v:51:y:1996:i:5:p:1681-1713); [Novy-Marx](https://mysimon.rochester.edu/novy-marx/research/FMFM.pdf)
- Brandt, Kishore, Santa-Clara and Venkatachalam (2008 working paper): a zero-investment portfolio long on high-surprise, short on low-surprise stocks absorbs the predictive power of announcement-window returns. [Quantpedia summary](https://quantpedia.com/strategies/post-earnings-announcement-effect/) [from summary]. The paper's own text was not opened.
- Livnat and Mendenhall (2006, JAR): SUE_AF drift is larger than random-walk-surprise drift for followed firms. [JAR record](https://econpapers.repec.org/RePEc:bla:joares:v:44:y:2006:i:1:p:177-205)
- Chordia et al. (2009): illiquid stocks drift 2.43% per month vs 0.04% for liquid stocks (value-weighted). [CFA RPC](https://rpc.cfainstitute.org/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift) [from summary]
- DellaVigna and Pollet (2009, JF 64(2)): Friday announcements get a 15% lower immediate price response and a 70% higher delayed response. Volume is lower on Fridays. The Friday effect is contested; a later critique says it appears mainly in after-hours announcements and is driven by firm heterogeneity. [NBER w11683](https://www.nber.org/papers/w11683); [JF record](https://econpapers.repec.org/RePEc:bla:jfinan:v:64:y:2009:i:2:p:709-749) [critique from summary]
- Hung, Li and Wang (2015, RFS): drift declines more where limits to arbitrage are lower. Supports arbitrage-cost moderators. [RFS record](https://econpapers.repec.org/RePEc:oup:rfinst:v:28:y:2015:i:4:p:1242-1283.)
- Mendenhall (2004), Bartov et al. (2000), Hirshleifer-Lim-Teoh (2009): **[unverified]**. No source opened.

### Moderator table

| Moderator | Robust? | Large-cap relevant? | Cheap to compute? | Magnitude I can cite |
|---|---|---|---|---|
| Analyst SUE_AF vs time-series surprise | Moderately (Livnat-Mendenhall 2006, pre-decay sample) | Yes, analyst coverage is universal in S&P 500 | Yes, from estimates | Direction only; size **[unverified]** |
| Announcement-return agreement (sign of CAR[-1,+1] matches surprise) | Moderately (Chan et al. 1996; Brandt et al. 2008 working paper) | Yes | Yes, from prices | Direction only; size **[unverified]** |
| Illiquidity / arbitrage costs | Strong (Chordia et al. 2009; Hung et al. 2015) | Weak for S&P 500, all names near liquid end | Yes (Amihud from volume and price) | 2.43% vs 0.04% monthly, illiquid vs liquid, from summary |
| Friday / high-attention announcements | Contested (DellaVigna-Pollet 2009 vs critique) | Yes, but sample small | Yes, from dates | Delayed response 70% higher (working paper); post-2009 replication **[unverified]** |
| Analyst coverage / institutional ownership | Supported directionally (Hung et al. 2015) | Mostly saturated in S&P 500 | Yes | **[unverified]** |
| Idiosyncratic volatility (Mendenhall 2004) | **[unverified]** | Yes | Yes | **[unverified]** |
| Days since announcement | Not verified | Yes | Yes | See Q5 |

### Inferences
- Ranking by expected drift: the one moderator I would use is **announcement-return agreement** (CAR around the announcement has the same sign as the surprise). It is cheap, uses data already needed for the study, and is the least contested of the price-based moderators. Pair it with SUE_AF rather than a time-series surprise.
- Do not rank by Friday timing today; the effect is contested and the sample is too small to use.
- Do not rank by liquidity inside the S&P 500 universe unless the team has a size-sorted subsample to test. The effect is large in the literature but the variation across S&P 500 names is small.

### Recommended rule (confidence: low-medium)
Rank setups within the top and bottom fifth by SUE_AF decile, and break ties by announcement-return agreement. Do not use the whole top fifth as identical. Do not add a multiplier beyond the pooled haircut until a large-cap subsample test shows the moderator survives.

### Gaps
- No verified magnitudes for the SUE_AF vs time-series gap or for announcement-return agreement in large caps post-2005.

## Q5. Drift timing: how much remains after day 20 and day 40

### Takeaway
No verified literature source gave the fraction of the 60-day drift accruing after day 20 or day 40. Using the in-house numbers, about 46% of the 60-day spread accrues by day 20 and about 54% after day 20. Drift accrues more slowly after day 20. Day-40 onward timing is not derivable from the in-house numbers.

### Cited Findings
- In-house study (from task context, not a public source): spread 0.04% at day 5, 0.61% at day 20, 1.32% at day 60.
- Literature on timing (Bernard and Thomas 1989 and others): **[unverified]**. No source opened.

### Inferences
- Days 5 to 20: +0.57% over 15 days, about 0.038% per day.
- Days 20 to 60: +0.71% over 40 days, about 0.018% per day. The rate roughly halves after day 20.
- For a setup already 25-50 days into the window, the remaining expected spread from the in-house path is roughly 1.32% minus the spread at the current day, scaled by the post-day-20 rate. At day 40 the implied remaining drift is about 0.018% × 20 = 0.36% of spread, before the 0.42 haircut, or about 0.15% after it. These numbers are small enough that costs would likely absorb them.

### Gaps
- Fraction of the 60-day drift after day 40 in any published large-cap sample.
- Whether the in-house decay pattern (roughly halving after day 20) matches post-2005 large-cap evidence.

## Summary of recommended rules

- **Q2 (haircut):** Display 0.42 × in-sample mean (McLean-Pontiff retention). For PEAD, treat the in-house figure as an upper bound and show a near-zero large-cap estimate if the large-cap subsample is flat. Confidence: medium on the general factor, low on the PEAD-specific application.
- **Q3 (bar):** Declare an edge only if the one-sided 97.5% lower bound of the haircut mean, net of round-trip costs, is positive. Apply once to the pooled estimate, not per setup. Confidence: medium.
- **Q4 (moderators):** Rank by SUE_AF decile, break ties by announcement-return agreement. Confidence: low-medium.

## Open items for the team
- Rerun the in-house study with a size-and-beta-matched benchmark, and report large-cap-only results separately.
- Verify McLean-Pontiff's 26% and 58% figures against the paper text before showing them in the UI.
- Pull Martineau's replication data and the Dickerson-Julliard-Mueller replication details before settling the "alive or dead" question.
