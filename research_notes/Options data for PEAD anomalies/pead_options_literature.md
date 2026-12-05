# PEAD with SUE_AF and Options Around Earnings: Methodology and Evidence

Scope: US equities, emphasis on large caps and post-2010 samples. The target is a dashboard covering about 500 S&P 500 names, with earnings data since 2007, daily prices since 2015 and Fama-French factors. Its current draft defines surprise as (actual − consensus) / price, measures the reaction over [−1,+1] and the drift from the close of day +1 to day +60, and does not know whether each company reports before the open (BMO) or after the close (AMC).

Note on verification: where I read the primary PDF, findings are cited to it. Where only an abstract, RePEc listing or citing-paper summary was available, the finding is marked "(abstract/secondary)".

---

## 1. SUE_AF definition (Livnat & Mendenhall 2006 and follow-ups), and how it compares with time-series SUE and EAR

### Takeaway
SUE_AF is I/B/E/S actual EPS minus a consensus of each analyst's most recent forecast issued in the 90 days before the announcement, divided by share price. Price is taken at fiscal-quarter end in the Livnat–Mendenhall family, or 5 trading days before the announcement in Martineau (2022). The ratio is winsorised at the 1st/99th percentiles, with filters of price > $1 and a small market-cap floor. On pre-2006 data, analyst-based surprise produced about 30% more drift than seasonal-random-walk SUE. Announcement returns (EAR) predict drift about as well, and neither measure subsumes the other. The draft's (actual − consensus) / price definition matches the literature. Two choices still need to be fixed: which price date to use and whether the consensus is the mean or the median.

### Cited Findings
- **Paper:** Livnat & Mendenhall (2006), "Comparing the Post-Earnings Announcement Drift for Surprises Calculated from Analyst and Time Series Forecasts", *Journal of Accounting Research* 44(1):177–205. Drift is significantly larger when surprise uses I/B/E/S analyst forecasts *and I/B/E/S actuals* than when it uses a time-series model on Compustat earnings. Neither Compustat's restatement policy nor special items explains the gap — [EconPapers abstract](https://econpapers.repec.org/RePEc:bla:joares:v:44:y:2006:i:1:p:177-205); [IDEAS](https://ideas.repec.org:443/a/bla/joares/v44y2006i1p177-205.html)
- **Size of the gap (secondary):** later papers summarise LM 2006 as analyst-based drift about 30% larger than random-walk drift, a difference of about 1 percentage point per quarter in hedge returns — [search summary of citing papers](https://ideas.repec.org:443/a/bla/joares/v44y2006i1p177-205.html). I did not verify this against LM's tables.
- **Exact formula in a Livnat–Mendenhall co-authored paper.** Battalio, Lerman, Livnat & Mendenhall (working paper, Jan 2007):
  - SUEAF = (I/B/E/S actual EPS − F) / P.
  - F is "the mean of the most recent quarterly forecasts of EPS made by analysts during the 90-day period prior to the disclosure of the actual earnings".
  - P is "price per share … at quarter-end".
  - The paper requires at least one forecast in the 90 days and a market cap of at least $1M.
  - Its earlier survey: "recent SUE studies generally find a return difference of about 4% to 6% per quarter between top- and bottom-surprise deciles (see Livnat and Mendenhall (2006))".
  - Source: [Battalio et al., NYU archive PDF](https://archive.nyu.edu/bitstream/2451/27577/2/SSRN-id971007.pdf)
- **Variant scaled by dispersion.** Lerman, Livnat & Mendenhall (2008 working paper) use the same "mean of the most recent forecasts made by each analyst in the 90-day period" as F, but scale SUEAF by the **standard deviation of forecasts** rather than price. The scaling choice therefore varies even within the LM group — [Lerman et al. 2008 PDF](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)
- **Martineau (2022) definition, which "follows Livnat and Mendenhall (2006) and Hartzmark and Shue (2018)":**
  - Analyst surprise = (EPS − E[EPS]) / P(t−5).
  - The consensus is the **median** of all analyst forecasts issued over the 90 days before the announcement, using only each analyst's most recent forecast.
  - P(t−5) is the price **five trading days before the announcement**.
  - Surprises are winsorised at the 1st and 99th percentiles.
  - Source: [Martineau 2022, CFR PDF](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Sample filters (Martineau, citing LM 2006):** Compustat announcement date available; Compustat price at quarter end > $1; market cap > $5M; listed on NYSE/AMEX/NASDAQ; data available to assign one of the 25 FF size/BM portfolios. The I/B/E/S sample runs 1984–2019 with 312,462 announcements — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Date alignment:** Lerman et al. require the Compustat and I/B/E/S announcement dates to agree within two calendar days, "to ensure that we have lined up Compustat and I/B/E/S data properly". Their final sample is 146,706 firm-quarters, 1987Q3–2006Q3 — [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)
- **Time-series SUE (LM-style):**
  - A seasonal random walk with drift: E(t) = δ + E(t−4) + ε, using diluted EPS before extraordinary items.
  - SUE = (E(t) − δ − E(t−4)) / STD, estimated over quarters t−8 to t−1.
  - It uses **unrestated** (as-first-reported) data from Charter Oak / Compustat preliminary data, so the forecast reflects what investors actually knew.
  - Source: [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)
  - Martineau's random-walk version is instead (EPS(t) − EPS(t−4)) / P(quarter end), winsorised at 1/99 — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Street vs GAAP EPS:**
  - LM's result depends on pairing I/B/E/S ("street") actuals with I/B/E/S forecasts [(abstract)](https://econpapers.repec.org/RePEc:bla:joares:v:44:y:2006:i:1:p:177-205).
  - A third-party WRDS pipeline builds three measures: sue1 (Compustat, no special-items adjustment), sue2 (removes 65% of special items) and sue3 (IBES actual − median forecast, scaled by price). These are the repo's own choices — [GabboCg/pead on GitHub](https://github.com/GabboCg/pead)
- **Which measure prices respond to:** Martineau shows that over the past 30 years, prices respond much more strongly to analyst surprises than to random-walk surprises. He recommends analyst surprises because they "better explain price reaction to earnings news and minimize the effect of microcap stocks". Among Compustat announcements, 49% have no analyst coverage, and about 80% of those since 2000 are microcaps — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **EAR vs SUE (Chan et al. 1996, via Lerman et al.):**
  - The four-day (−2,+1) market-adjusted announcement return predicts subsequent returns roughly as well as SRW forecast errors.
  - The 60-day post-announcement extreme-decile spread is 5.9% for EAR and 6.8% for SRW, and neither subsumes the other.
  - Brandt, Kishore, Santa-Clara & Venkatachalam (2006) also find both predict drift and neither subsumes the other.
  - LM 2006 find analyst errors predict more drift but do not subsume time-series errors.
  - Source: [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)
- **Practitioner version (Quantpedia, secondary summary):**
  - Goes long stocks ranking high on **both** SUE and EAR, short those low on both, enters on day 2 and holds 60 trading days; the stock filter is price ≥ $5.
  - EAR-sorted drift is about 7.55% per year, roughly 1.3 points more than SUE-sorted.
  - EAR drift does not reverse, while SUE drift reverses after about 3 quarters.
  - Most of the return comes from the long side.
  - Source: [Quantpedia strategy page](https://quantpedia.com/strategies/post-earnings-announcement-effect/); [Quantpedia screener](https://quantpedia.com/Screener/Details/33)
- **Quintile SUEAF spread, 1987–2006 (all analyst-covered stocks, not just large caps):** 4.31% per quarter (top quintile +2.58%, bottom −1.73%). Combining it with high/low abnormal volume widens the spread to 7.64% — [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)

### Inferences
- The draft's (actual − consensus) / price is the standard SUE_AF. To be faithful, specify the following:
  - Consensus: the median (Martineau) or mean (Battalio/Lerman) of **each analyst's latest forecast within 90 days** of the announcement. A stale "consensus as of quarter end" is not the same thing.
  - Price: fiscal-quarter-end price (LM) or price 5 trading days before the announcement (Martineau). Either avoids using post-announcement prices in the deflator. Never use the day 0/+1 price.
  - Winsorise at 1/99 within each quarter, and apply a price > $1 filter. This filter is irrelevant for the S&P 500, but cheap to keep.
  - Actual and consensus must be on the same basis (street/I/B/E/S-style vs GAAP). Mixing a GAAP actual with a street consensus produces fake surprises around special items.
- If the data vendor gives only one consensus number with no forecast dates, staleness cannot be checked. Record the consensus timestamp, and treat an announcement with no recent consensus as missing.
- Storing SUE_AF, SRW SUE and EAR side by side lets the planned ML/backtest layer combine them. The literature says they carry partly independent information.

### Gaps
- I could not open the LM 2006 published PDF, so a few details remain unverified from the paper itself: whether the 2006 JAR paper uses the mean or the median, its exact deflator, its exact sample years, and its decile hedge returns. Follow-up papers by the same authors use the mean and quarter-end price.
- I found no study that isolates how street vs GAAP actuals affect drift for S&P 500 firms in post-2010 data.

---

## 2. Quintile vs decile sorts and breakpoints

### Takeaway
The literature uses within-quarter **decile** ranks, with quintiles formed by merging the top and bottom two deciles. Martineau and Garfinkel et al. set breakpoints from the **previous quarter's** distribution to avoid look-ahead. Bernard & Thomas (1990) report that results are insensitive to this choice. Quarter cohorts are grouped by fiscal-quarter end. Size groups use NYSE breakpoints, but surprise breakpoints are computed over the study universe. With about 500 names, deciles give about 50 events per tail per quarter and quintiles about 100.

### Cited Findings
- **Cohorts:** LM-family papers group firms whose fiscal quarters end in the same calendar quarter (e.g., Jan–Mar 1999). They assign deciles of SUE, SUEAF, EAR and volume independently within each quarter, scale the ranks to −0.5..+0.5 for regressions, and "aggregate the top (bottom) two deciles" for quintile analysis — [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf); [Battalio et al. 2007](https://archive.nyu.edu/bitstream/2451/27577/2/SSRN-id971007.pdf)
- **Breakpoint timing:** "While some papers assign ranks based on the forecast error distribution in quarter t-1, Bernard and Thomas (1990) report that the drift is insensitive to this research design choice" — [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)
- **Martineau's construction:**
  - He uses decile ranks "because the distribution of earnings surprises has high kurtosis".
  - "The decile ranks are formed on each year-quarter using the previous quarter observations to define the quantiles breakpoints to avoid look-ahead".
  - His regressions include firm and year-quarter fixed effects, with standard errors clustered by firm and announcement quarter.
  - His figures plot quintile portfolios.
  - Source: [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Garfinkel, Hribar & Hsiao:** "the cutoffs are based on the previous quarter distribution", forming decile 10 − decile 1 hedge portfolios with returns cumulated over t+2..t+64. They use monthly NYSE size breakpoints for size groups — [Garfinkel, Hribar & Hsiao CNN paper](https://www.biz.uiowa.edu/faculty/jgarfinkel/working/CNN.pdf)
- **Size segmentation:** Martineau splits stocks at the NYSE 20th percentile of market cap ("all-but-microcap" vs microcap) and also uses NYSE size quintiles — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf). Hou et al. (2020), as cited there, note that microcaps are 3.2% of market cap but 60.7% of stocks — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Asymmetry:** in Martineau's 2006–2010 subsample, drift appears only for the top surprise quintile. Top quintiles drift more than bottom quintiles, consistent with Doyle et al. (2006) — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)

### Inferences
- **For a live dashboard, use prior-quarter breakpoints.** Early in earnings season only a few firms have reported, so current-quarter breakpoints would require knowing reports that have not happened yet. Prior-quarter cutoffs (or a rolling 4-quarter pool) can classify each announcement the day it happens. The backtest should use the same rule as the live view.
- **Counts:** about 500 events per quarter gives about 50 per tail with deciles and about 100 with quintiles. Since 2015 that is about 40 quarters, or about 2,000 events per decile tail.
  - Per-quarter decile portfolio returns of about 50 large-cap names will be noisy. Expected drift is near zero (Section 3), so most quarterly spreads will be noise.
  - Quintiles roughly halve the standard error of the mean per tail relative to deciles. This trades off against weaker extremity.
  - A sensible default is to show deciles as the "extreme" flag but run the statistics on quintiles or on the decile rank as a continuous regressor, as Martineau does.
- Sector clustering is a concern: one sector's announcements bunch on certain dates, so a decile can be dominated by one industry in a given quarter. This argues for date-clustered standard errors (Section 5).

### Gaps
- I found no paper that specifically studies the decile-vs-quintile tradeoff for a 500-stock universe. The noise argument above is my inference from the counts.
- I found no explicit guidance on NYSE vs universe breakpoints for the *surprise* sort, as opposed to size. The papers above compute surprise breakpoints over their own sample.

---

## 3. Has PEAD decayed? Recent magnitudes, large caps, and costs

### Takeaway
For non-microcap US stocks, the best recent evidence (Martineau 2022; Subrahmanyam 2025) finds **no statistically significant drift after about 2005**. Drift began fading in 2001, and since 2011 price discovery happens at the announcement. Even in older samples, the liquid end of the market showed negligible drift: about 0.04% per month in the most liquid decile in Chordia et al. (2009). In that study, transaction costs absorbed 70–100% of paper profits. A SUE_AF drift strategy on S&P 500 stocks over 2015 onward should therefore be expected to show near-zero, statistically insignificant drift before costs, and negative returns after costs. Contrary 2025 papers rely on microcaps or on non-standard factor constructions.

### Cited Findings
- **Headline:** Martineau (2022), *Critical Finance Review* 11(3–4):613–646. "For large stocks, PEAD have been non-existent since 2006 but has only disappeared recently for microcap stocks" — [EconPapers](https://econpapers.repec.org/RePEc:now:jnlcfr:104.00000122); [Martineau PDF](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **By period, quintile BHARs from day −1 to +60 (I/B/E/S sample):**
  - 1984–1990: slow, continuous drift.
  - 1991–2010: drift gradually less persistent.
  - 2006–2010: drift only in the top quintile.
  - "From 2011 … no pronounced price drifts … price discovery mainly occurs at the time of announcements".
  - Source: [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Regression evidence:**
  - In regressions of BHAR[2,60] on the decile rank of surprise, "after 2005, for all-but-microcap stocks, the relation between earnings surprises and price drifts (BHAR[2,60]) is not statistically significant".
  - Over the same period, the coefficient and R² on announcement-window returns BHAR[0,1] rose. Prices became more responsive at the announcement.
  - "Since 2011, the only suggestive evidence of PEAD is for microcap stocks over the 2 to 5-day horizon", with β ≈ 0.001. No size quintile shows prolonged drift in recent years.
  - The drift horizon shortened first for larger firms.
  - Source: [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **Mechanisms:**
  - Martineau cites weakened pre-announcement drift, which he links to Reg FD (2000) and Heflin et al. (2003), plus prices that now behave like a martingale from the announcement date for non-microcaps.
  - The UCLA summary attributes the fade to decimalisation and 2005 rules that accelerated high-frequency trading. It dates the start of the fade among non-microcaps to 2001, complete by 2006.
  - Source: [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf); [UCLA Anderson Review](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)
- **Subrahmanyam (2025), "Keeping it Simple", SSRN 5930255 (working paper), sample Feb 2001–Dec 2024:**
  - Earnings drift factor t-statistic: 2.18 for all stocks, **1.43 excluding microcaps** (bottom 20% of NYSE market cap).
  - Conclusion: apparent PEAD comes from microcaps.
  - Source: [UCLA Anderson Review](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)
- **Counter-claims (2025):**
  - Dickerson, Julliard & Mueller ("The co-pricing factor zoo", JFE) find an earnings drift factor important. Their factor sorts on announcement *abnormal returns*, not accounting surprise, a construction the brief calls non-standard.
  - Hirshleifer, Peng & Wang (RFS 2025) find drift with t ≈ 14 without filtering microcaps.
  - Source: [UCLA Anderson Review](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)
- **Liquidity and costs:** Chordia, Goyal, Sadka, Sadka & Shivakumar (2009), *Financial Analysts Journal* 65(4):18–32.
  - Drift is concentrated in illiquid stocks: long-short about 0.04% per month in the most liquid decile vs 2.43% per month in the most illiquid.
  - Transaction costs account for 70–100% of paper profits.
  - These figures come from an older, pre-2005 sample.
  - Source: [CFA Institute](https://rpc.cfainstitute.org/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift); [EconPapers](https://econpapers.repec.org/RePEc:taf:ufajxx:v:65:y:2009:i:4:p:18-32) (abstract/secondary)
- **Practitioner backtests:**
  - QuantConnect backtests of Quantpedia's PEAD code show low volatility (about 2.5–2.9% annualised), tiny estimated capacity (about $5k–$57k) and negative information ratios against the benchmark.
  - A monthly top-5% SUE strategy had a 63.9% maximum drawdown in 2008–09 (third-party).
  - Source: [Quantpedia](https://quantpedia.com/strategies/post-earnings-announcement-effect/); [QuantConnect backtest](https://www.quantconnect.com/terminal/quantpediaBacktestResult/embedded_backtest_d0629535e1eb7f4decf2b0233367e1ae.html) (secondary summary)
- **Literature survey:** Fink (2021), "A review of the Post-Earnings-Announcement Drift", *Journal of Behavioral and Experimental Finance* 29, 100446, covers 215 published and 7 working papers — [IDEAS](https://ideas.repec.org/a/eee/beexfi/v29y2021ics2214635020303750.html); [working paper](https://static.uni-graz.at/fileadmin/sowi/Working_Paper/2020-04_Fink.pdf). Zhao (2022) attributes the decline partly to falling persistence of earnings news — [Columbia CEASA PDF](https://business.columbia.edu/sites/default/files-efs/imce-uploads/CEASA/Events%20Page/PEAD_Declined_over_time.pdf) (secondary summary).

### Inferences
- S&P 500 constituents sit in the top NYSE size quintiles, the group where Martineau finds drift disappeared first, by about 2006. The dashboard's 2015+ price history is entirely within that regime. The honest prior: SUE_AF extreme deciles in this universe show at most a few days of residual drift (if any), which is not economically significant after costs. The UI should say so instead of implying a tradable edge.
- The feature is still useful. It can monitor whether drift reappears (anomalies are time-varying), and it can provide event labels for other announcement anomalies. A backtest should report the 2015+ subperiod separately rather than pooling with older data. Martineau warns that "aggregating long time-series" hides decay.
- If anything survives in large caps, the literature points to the **top quintile/positive side** and a **short horizon (days 2–5/10)**, not days 2–60.

### Gaps
- I found no paper reporting extreme-decile SUE_AF BHAR in basis points specifically for S&P 500 members after 2010. Martineau reports regression coefficients and figures, not a decile-spread table by size for 2011–2019 in the text I read.
- I did not access Dickerson et al. or Hirshleifer et al. directly.

---

## 4. Options and earnings: IV run-up/crush, implied vs realised moves, straddles, option-implied signals, and options-based PEAD

### Takeaway
- **Implied volatility** climbs into the announcement and collapses the day after: mean ATM IV went 0.467 → 0.514 (day −1) → 0.464 (day +1) over 1996–2013.
- **Straddles:** pre-announcement straddles earned positive raw returns (2.10–3.34% from day −3 or −1 to the event), mostly from the pre-announcement run-up. Held through the announcement, they **lose** money for larger, high-open-interest names (−1.37% on day [0,1]). The positive effect is concentrated in small, illiquid, high-cost names.
- **Option-implied signals:** volatility spread, skew and O/S predicted announcement returns in older samples. Their predictability has weakened over time, and option activity *speeds* price adjustment, which reduces PEAD.
- **Cost:** option spreads are large. Quoted spreads average about 17% on S&P 500 single-stock options.
- **Verdict:** no peer-reviewed evidence I found supports a profitable post-announcement options-on-drift strategy in large caps after costs.

### Cited Findings
- **IV dynamics:** Gao, Xing & Zhang (2018), "Anticipating Uncertainty: Straddles around Earnings Announcements", *JFQA* 53(6):2587–2617, sample Jan 1996–Dec 2013, OptionMetrics.
  - Mean ATM IV is 0.467 at day −30 and 0.499 at day −4. It steepens to a peak of 0.514 at day −1, is 0.506 on day 0, "crashes to 0.464" on day +1, and stays about flat (0.463 at day +30).
  - Realised range-based volatility peaks on days 0 and +1 and resolves after day 2.
  - Source: [GXZ JFQA PDF](https://www.pbcsf.tsinghua.edu.cn/__local/A/11/35/B0A1714D795BD9799087BCCC2AD_A01C4283_54641.pdf?e=.pdf)
- **Straddle returns, normal times vs around earnings (GXZ):**
  - In normal times, delta-neutral ATM single-stock straddles lose −0.19% per day, −2.12% per week (t = −11.92) and −17.09% per month.
  - Around earnings, straddles formed 3 or 1 days before and held to day 0 or +1 earn +2.10% to +3.34%. "[−3, 0] … yield a highly significant 3.34% return."
  - Source: [GXZ PDF](https://www.pbcsf.tsinghua.edu.cn/__local/A/11/35/B0A1714D795BD9799087BCCC2AD_A01C4283_54641.pdf?e=.pdf); [Cambridge](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD)
- **Daily decomposition (GXZ), equal weights:**
  - [−3,−2] +0.70% and [−2,−1] +1.62% (significant); [−1,0] +0.63% (marginal); [0,1] −0.33% (not significant).
  - **With dollar-open-interest weights** (more weight on larger, active names), [−2,−1] is +1.11% (t = 4.19) but **[0,1] is −1.37% (t = −3.07)**. [−3,+1] and [−1,+1] are not significantly different from zero.
  - [−3,−1] is positive in 74% of quarters; [−3,0] is positive in only 55%.
  - Straddle returns were low around 2001 and 2008.
  - Source: [GXZ PDF](https://www.pbcsf.tsinghua.edu.cn/__local/A/11/35/B0A1714D795BD9799087BCCC2AD_A01C4283_54641.pdf?e=.pdf)
- **Cross-section and tradability (GXZ):**
  - Positive straddle returns are higher for smaller firms, higher volatility/kurtosis, more volatile past surprises, lower volume and higher transaction costs.
  - The authors state that their focus is "rather than to search for a profitable trading strategy". Straddles are priced at the midpoint of end-of-day bid/ask quotes, and intraday tradability is left for future work.
  - Source: [GXZ PDF](https://www.pbcsf.tsinghua.edu.cn/__local/A/11/35/B0A1714D795BD9799087BCCC2AD_A01C4283_54641.pdf?e=.pdf)
- **Implied vs realised move (practitioner/vendor, treat with caution):**
  - iVolatility, about 9.6k S&P 500 events: mean implied move 4.14% vs realised 3.32%; the straddle was overpriced in 59.5% of events (synthetic Black–Scholes straddle) — [iVolatility](https://www.ivolatility.com/news/3147)
  - EarningsWatcher, 28,898 US reports 2023–2026: implied ±9.18% vs realised ±6.32%; only 25.2% closed beyond the implied move — [EarningsWatcher](https://earnings-watcher.com/wiki/options-implied-move-vs-actual-earnings-study-2026)
  - Journal of Risk (Arjun, Lipkin & Tatevossian): options generally predict move magnitude well, with significant outliers — [IDEAS](https://ideas.repec.org/a/rsk/journ4/7960706.html)
- **Option-implied predictors of announcement returns:**
  - **Cremers & Weinbaum (2010, JFQA 45(2))**, put-call parity deviations (IV of calls minus puts): stocks with relatively expensive calls beat those with expensive puts by about 50 bp per week. The effect is stronger with high option liquidity and low stock liquidity, and it **declined over the sample** — [Cambridge](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/deviations-from-putcall-parity-and-stock-return-predictability/D9BA8F97580328AAFD7988B092FE5D50); [EconPapers](https://econpapers.repec.org/RePEc:cup:jfinqa:v:45:y:2010:i:02:p:335-367_00) (abstract)
  - **Atilgan (2014, J. Banking & Finance 38:205–215):** over the 2-day announcement window, the expensive-calls quintile beats the expensive-puts quintile by more than 1.5% in abnormal returns. The effect is stronger with more liquid options, more information asymmetry and lower stock liquidity — [EconPapers](https://econpapers.repec.org/RePEc:eee:jbfina:v:38:y:2014:i:c:p:205-215) (abstract)
  - **Xing, Zhang & Zhao (2010, JFQA 45(3)):** steepest-smirk stocks underperform flattest-smirk stocks by 10.9% per year, persisting for at least 6 months. The paper also relates the smirk to future earnings shocks, but I could not retrieve that result — [Cambridge](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/what-does-the-individual-option-volatility-smirk-tell-us-about-future-equity-returns/ECFD16BA9ACBDC8D577D1BD866FBEA72) (abstract/secondary). An unreviewed 2026 arXiv paper reports about half the magnitude in 2015–2017 and no predictive content after 2020 — [arXiv 2608.26115](https://arxiv.org/pdf/2608.26115) (single unreviewed source)
  - **Jin, Livnat & Zhang (2012, JAR 50(2):401–432):** volatility skews and spreads measured just before events predict short-window event returns. Per the abstract summary, predictive power is concentrated in **less-anticipated/unscheduled** events, which suggests option traders' edge lies in processing unexpected news rather than scheduled earnings — [EconPapers](https://econpapers.repec.org/RePEc:bla:joares:v:50:y:2012:i:2:p:401-432) (abstract/secondary)
  - **Lei, Wang & Yan (JBF 2017/2020):** call and put IVs become increasingly misaligned as the announcement approaches; the abnormal volatility spread predicts announcement returns and its sign matches the return direction — [Lei, Wang & Yan 2017 PDF](https://leiq.bus.umich.edu/papers/Lei_Wang_Yan_JBF_2017.pdf) (secondary summary)
  - **Roll, Schwartz & Subrahmanyam (2010, JFE 96(1):1–17), O/S:** O/S is higher around earnings announcements. Later papers report that pre-announcement O/S predicts post-announcement absolute returns and announcement returns, consistent with informed option trading — [IDEAS](https://ideas.repec.org/a/eee/jfinec/v96y2010i1p1-17.html) (abstract/secondary)
- **Options activity reduces drift:** Review of Accounting Studies (2014) 19(1): higher abnormal options volume around earnings announcements speeds stock price adjustment and reduces PEAD — [IDEAS](https://ideas.repec.org/a/spr/reaccs/v19y2014i1d10.1007_s11142-013-9243-x.html); [Springer](https://link.springer.com/doi/10.1007/s11142-013-9243-x) (abstract)
- **Options-based PEAD trades:**
  - An AEA 2014 paper reports investors position before the next announcement by buying shares or calls of past winners and puts of past losers. PEAD autocorrelation has **turned negative for firms with actively traded options**, which is consistent with arbitrage — [AEA 2014 PDF](https://benny.aeaweb.org/conference/2014/retrieve.php?pdfid=731) (secondary summary)
  - An AEA 2024 paper estimating per-announcement option-implied risk premia finds positive PEAD present only when those premia are high — [AEA 2024](https://aeaweb.org/conference/2024/program/paper/5GGEki7i) (secondary summary)
  - Practitioner book *Option Strategies for Earnings Announcements* has a chapter on riding PEAD with post-announcement trades. Its baseline uses ATM/near-ATM options at the nearest expiry with a 2-day hold — [O'Reilly chapter 9](https://www.oreilly.com/library/view/option-strategies-for/9780132947411/ch09.html) (not peer-reviewed)
- **Option trading costs:**
  - **Muravyev & Pearson (2020, RFS 33(11):4973–5014):** traders who time executions pay effective spreads under 40% of conventional measures. Across all trades, the effective spread averages about a quarter below conventional estimates, and non-timers pay the full conventional half-spread. A later study cites them for an average quoted spread of 17.2% on S&P 500 stock options — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v33y2020i11p4973-5014..html); [working paper PDF](https://c.mql5.com/forextsd/forum/209/Option%20Trading%20Costs%20Are%20Lower%20than%20You%20Think.pdf) (secondary summary)
  - **Goyal & Saretto (2009, JFE 94(2):310–326):** a long-short straddle strategy sorts on the realised-minus-implied volatility gap. In the 2007 working paper, returns fall "to 4.1% per month" if the effective spread equals the quoted spread. A later paper finds excess option returns disappear when real-time IV estimates are used — [EconPapers](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326); [working paper PDF](https://www.cis.upenn.edu/~mkearns/finread/CrossOptions.pdf) (secondary summary)

### Inferences
- **Timing matters for any options overlay.** A drift trade entered at the close of day +1 buys options *after* the IV crush, so it does not pay announcement-premium IV. That is the one structural point in its favour. Against it:
  - The underlying expected drift in S&P 500 names is about zero after 2005 (Section 3).
  - Long options carry theta and the normal negative variance risk premium: straddles lose about 2% per week outside events (GXZ).
  - Round-trip option spreads of several percent of premium would swamp any residual drift of tens of basis points.
- **Present strategies as hypotheses with explicit costs.** Candidates: a call debit spread for the top decile, a put debit spread for the bottom decile, and a short-dated ATM call/put. Show break-even move vs the residual drift implied by the backtest. Value fills at the ask/bid, or at mid ± half the quoted spread, not at mid.
- **Pre-announcement vol is the better-documented options anomaly.** The GXZ pre-announcement run-up ([−3,−1]) is a different trade from PEAD. Its benefit is concentrated in smaller, costlier names, and it disappears or reverses through the announcement for larger names.
- **Option-implied signals as model features, not trades.** The volatility spread, skew and O/S measured just before the announcement are natural candidate ML features for predicting the announcement return and the extreme-surprise bucket. Expect decayed post-2010 strength (Cremers–Weinbaum decline; arXiv replication). This requires historical option data, which the project does not currently have.

### Gaps
- I found no peer-reviewed post-2010 study of returns to *post-announcement* option positions that go long calls or puts in the direction of SUE extremes, net of spreads.
- I could not verify GXZ results restricted to S&P 500 or post-2010 subsamples; their sample ends in 2013.
- I could not retrieve Diavatopoulos et al. (implied volatility/skew changes before earnings) or the earnings-surprise section of Xing, Zhang & Zhao.

---

## 5. Event-study methodology for the backtester

### Takeaway
The PEAD papers use **buy-and-hold abnormal returns** against size/book-to-market-matched portfolios (FF 6 or 25 portfolios from French's library):
- **Reaction window:** [−1,+1] (LM family) or [0,1] (Martineau), with day 0 and +1 combined when timing is unknown.
- **Drift window:** day +2 to +60, or to one day after the next announcement.
- **Standard errors:** clustered by firm and by announcement quarter (or date).
- **Calendar-time portfolio regressions** handle cross-sectional correlation better but have lower power. They are best run alongside event-time BHARs.

The draft's [−1,+1] reaction and drift from the close of day +1 are consistent with this practice given unknown BMO/AMC timing.

### Cited Findings
- **Timing:** Martineau lacks exact timestamps (before 1996), so day 0 = announcement date plus the following trading day: "an announcement of firm earnings after 4 p.m. is only impounded in the stock price … on the following trading day". He cites Berkman & Truong (2009) on the importance of after-hours announcements — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **BHAR definition (Martineau):** BHAR[τ,T] = Π(1+R_i) − Π(1+R_p), with R_p the matched FF size/BM portfolio. Windows are BHAR[0,1], BHAR[2,60], and subwindows [2,5], [6,10], [11,30], [31,60]. "Sixty trading days … most likely overlap with the following earnings announcement" — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf)
- **LM-family windows and delistings:**
  - EAR = buy-and-hold return over days −1..+1 minus the return of the value-weighted size/BM-matched portfolio (6 portfolios, 2 size × 3 BM, from French's library).
  - DRIFT = BHAR from **two days after** the announcement to **one day after the next quarter's announcement**, or 100 days if that is unavailable, "to avoid look-ahead bias in cases of takeovers or bankruptcies".
  - Delisted firms: use CRSP delisting returns, then the benchmark return; use −100% for forced delistings with missing returns.
  - Source: [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf); [Battalio et al. 2007](https://archive.nyu.edu/bitstream/2451/27577/2/SSRN-id971007.pdf)
- **Inference (Martineau):** firm and year-quarter fixed effects with standard errors clustered by firm and announcement quarter — [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf). Garfinkel et al. run robustness on six alternative expected-return benchmarks and on Fama–MacBeth regressions with FF5 + momentum-adjusted BHARs — [Garfinkel et al.](https://www.biz.uiowa.edu/faculty/jgarfinkel/working/CNN.pdf)
- **Calendar-time vs BHAR debate:**
  - BHARs do not address cross-sectional correlation of event-firm abnormal returns. Calendar-time portfolios do, but they suffer heteroskedasticity from changing portfolio sizes and lose power as holding periods lengthen (Ang & Zhang 2004).
  - Loughran & Ritter (2000) criticise value-weighted calendar-time approaches; Mitchell & Stafford (2000) defend them.
  - Some authors argue the two approaches are complements.
  - Source: [Evaluating Long-Horizon Event Study Methodology (PolyU)](https://ira.lib.polyu.edu.hk/bitstream/10397/55290/1/Evaluating_Long_Horizon_Event_Study_Methodology-HFES.pdf); [Univ. of Vaasa thesis](https://www.uwasa.fi/materiaali/pdf/isbn_978-952-476-614-2.pdf); [Dutta 2015, IDEAS](https://ideas.repec.org/a/taf/oaefxx/v3y2015i1p1065948.html) (secondary)
- **Unrestated data:** use unrestated, as-first-reported earnings so that forecasts reflect what was known at the time — [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf)

### Inferences
- **Benchmark:** the project has FF factors, not the matched size/BM portfolio returns. Two options:
  - (a) Download the 6 or 25 size/BM daily portfolio returns from French's library and replicate LM/Martineau BHARs.
  - (b) Use FF3/FF5 abnormal returns with betas estimated over a pre-event window that ends before day −10 or so.
  - Market-adjusted returns (stock − S&P 500) are acceptable for a dashboard display but weaker for inference.
  - For S&P 500 names, nearly every stock maps to the big-size portfolios, so (a) mostly controls for value vs growth.
- **Windows:**
  - Keep [−1,+1] for the reaction. It covers both BMO and AMC timing.
  - Start the drift at the close of day +1, i.e. BHAR[2,·], as the draft does.
  - Also report [2,5] and [2,10]. Any residual large-cap drift is short-horizon (Section 3).
  - End at min(+60, next announcement +1) to avoid contaminating the window with the next report.
- **Statistics:**
  - Earnings season clusters events on the same dates, so cluster by announcement date or week, or use calendar-time portfolios. A portfolio would hold each stock from its day +2 to +60, rebalancing daily; regress its daily returns on FF5 and report alpha with Newey–West errors.
  - Event-time mean BHAR t-stats that assume independence will be overstated.
- **Look-ahead and survivorship:**
  - Use point-in-time S&P 500 membership; the repo already tracks membership.
  - Use the consensus as of before the announcement, not a later-revised one, and use breakpoints from the prior quarter.
  - Use as-first-reported EPS where available.
  - Use the announcement date from a source that does not shift. Compustat and I/B/E/S dates should match within 2 days per Lerman et al.

### Gaps
- I did not retrieve the original Mitchell & Stafford (2000), Kothari & Warner, or Lyon–Barber–Tsai papers. The calendar-time vs BHAR points above rest on secondary sources.
- I found no PEAD-specific guidance on clustering by date vs quarter for a small large-cap universe.

---

## 6. Machine learning for PEAD: published work, gains over SUE sorts, and pitfalls

### Takeaway
Published ML-for-PEAD work reports hedge returns comparable to or above SUE decile sorts, but mostly on full CRSP universes including small caps and long samples. The cleanest example is a CNN on earnings bar charts (Garfinkel, Hribar & Hsiao):
- The basic model is "fully explained by SUE".
- Adding earnings-quality shading gives 4.0–5.0% per quarter hedge returns, more than half unexplained by known anomalies.

The main pitfalls are look-ahead in training data and breakpoints, overlapping 60-day labels, and leakage across folds. They call for walk-forward or purged/embargoed cross-validation. I found no evidence of ML gains for S&P 500-only, post-2010 PEAD.

### Cited Findings
- **Garfinkel, Hribar & Hsiao (Dec 2024 working paper), "Visualizing Earnings to Predict Post-Earnings Announcement Returns: A Deep Learning Approach":**
  - Inputs are bar-chart images of the last 8 quarters of earnings, shaded by earnings quality (CFO, IBCA, OE).
  - The training period is 1974Q1–1983Q4, with a 70/30 train/validation split. Out-of-sample predictions start from 1984Q2.
  - Deciles use the previous quarter's cutoffs, with returns over t+2..t+64.
  - A **three-quarter lag** separates the end of training from the start of testing, so prior-quarter decile cutoffs carry no look-ahead.
  - An alternative training window, 1990Q4–1999Q4, tests on 2000Q3–2023Q2.
  - The CNN is trained from scratch, avoiding pretrained-LLM contamination.
  - Source: [Garfinkel et al. PDF](https://www.biz.uiowa.edu/faculty/jgarfinkel/working/CNN.pdf)
- **Results (same paper):**
  - CNN hedge returns are 1.9–2.6% per quarter.
  - The unshaded model's predictive power "can be fully explained by standardized unexpected earnings (SUE)".
  - CNN+ (quality-shaded) earns 4.0–5.0% per quarter; one specification reports 3.9% per quarter (t = 9.57, about 15.6% annualised).
  - 54.6–60.7% of CNN+ predictability is unexplained by known anomalies.
  - The CNN beats logit, elastic-net, LSTM and Temporal Fusion Transformer benchmarks that use numeric inputs.
  - The universe is NYSE/AMEX/NASDAQ common stocks with price > $1, not large caps only.
  - Source: [Garfinkel et al. PDF](https://www.biz.uiowa.edu/faculty/jgarfinkel/working/CNN.pdf)
- **Other ML/text PEAD work (secondary summaries):**
  - Meursault, Liang, Routledge & Scanlon, "PEAD.txt" (Philadelphia Fed WP 21-07): a text-based surprise from earnings calls generates drift — [Philadelphia Fed](https://www.philadelphiafed.org/-/media/FRBP/Assets/working-papers/2021/wp21-07.pdf)
  - Schnaubelt & Seifert (FAU 2020): large-scale ML on press releases and calls for announcement and post-announcement returns — [FAU discussion paper](https://www.iwf.rw.fau.de/files/2020/04/04_2020.pdf)
  - Ye & Schuller (arXiv 2009.03094): GA-tuned supervised learning predicting drift direction from fundamental and technical features — [arXiv](https://arxiv.org/pdf/2009.03094)
  - A JFQA "Double Machine Learning: Explaining the Post-Earnings Announcement Drift" exists; I did not verify its content — [Cambridge PDF](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/F949B8E46EA14FCCD56F30212712B2DA/S0022109023000133a.pdf/div-class-title-double-machine-learning-explaining-the-post-earnings-announcement-drift-div.pdf)
- **Purged and embargoed cross-validation (López de Prado, *Advances in Financial Machine Learning*, 2018, ch. 7; combinatorial purged CV in ch. 12):**
  - Purging drops training observations whose label windows overlap the test fold.
  - Embargoing drops a buffer after the test fold to block serial-correlation leakage.
  - Plain K-fold is inappropriate for overlapping forward labels.
  - Purged K-fold can still train on data after an early test fold, so walk-forward validation better mimics live deployment.
  - Source: [Wikipedia: Purged cross-validation](https://en.wikipedia.org/wiki/Purged_cross-validation); [purgedcv on PyPI](https://pypi.org/project/purgedcv/); [quantt.co.uk](https://www.quantt.co.uk/resources/purged-cross-validation) (secondary)
- **Data-design warnings from the PEAD literature that also apply to ML labels:**
  - The 60-day drift window overlaps the next announcement (Martineau).
  - Unrestated data are needed to avoid hindsight (Lerman et al.).
  - Garfinkel et al. require the 10-K/Q filing to be released no later than one day after the announcement before using accounting features.
  - Sources: [Martineau 2022](https://cfr.ivo-welch.org/published/papers/martineau2021rest.pdf); [Lerman et al. 2008](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf); [Garfinkel et al.](https://www.biz.uiowa.edu/faculty/jgarfinkel/working/CNN.pdf)

### Inferences
- **Labels:** BHAR[2,60] labels for consecutive quarterly events of the same firm overlap with each other and with the next announcement. Use purge and embargo of at least 60 trading days, plus walk-forward splits by announcement quarter. Train on quarters ≤ q, skip a gap, test on q+2 onward, mirroring Garfinkel's 3-quarter lag.
- **Features available without new data:** SUE_AF, SRW SUE, EAR[−1,+1], abnormal volume (the Lerman et al. high-volume premium raised the quintile spread from 4.31% to 7.64% in 1987–2006), earnings-quality proxies, size/BM/momentum, and pre-announcement drift. Option-implied features (volatility spread, skew, O/S) need an options history.
- **Expect smaller gains in large caps.** The baseline drift is about zero in this universe after 2005, so ML gains reported on full-universe 1984+ samples will not carry over directly. Benchmark any model against a simple SUE_AF/EAR decile sort on the same 2015+ S&P 500 sample, net of costs.
- **Use rank-transformed inputs.** Decile-rank features within each quarter, with prior-quarter cutoffs, follow Martineau and Garfinkel. They are robust to the heavy-tailed surprise distribution.

### Gaps
- I found no published ML-for-PEAD study restricted to S&P 500/large caps after 2010, and no study reporting net-of-cost ML drift returns in that universe.
- I could not verify the findings of the JFQA double-ML PEAD paper or the full results of Schnaubelt & Seifert.
