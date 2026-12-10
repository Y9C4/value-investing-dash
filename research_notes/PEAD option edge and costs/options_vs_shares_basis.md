# PEAD via single-stock options: evaluation basis, expression, chain screens, communication, mid-window entry

Scope note: searches were run in this session (about 24 queries, WebSearch only, no full-text paper fetches). Most numbers below come from abstracts, bibliographic pages and search snippets. Each is marked where it is secondary, conflicting or unverified. Nothing here was checked against the demonstrator's own data.

## 0. Reconciling the demonstrator decomposition (check before using)

The stated bullish-side components do not add to the stated total.

- Stated: equity premium +3.0, drift +4.9, bid-ask -5.8, vol carry -1.5. Sum = **+0.6**, not the stated **+1.0** average.
- Market-neutral from the components = drift + bid-ask + vol carry = 4.9 - 5.8 - 1.5 = **-2.4**. The stated figure is **-2.1**, and 1.0 - 3.0 = -2.0. Either the components are rounded or one is off by about 0.3-0.4 points.

The conclusion is unchanged (the bull side's positive headline is mostly the premium, and market-neutral it is negative). The exact figures should be re-derived from the code before they go in any user-facing text.

## 1. Evaluation basis: market-neutral for both sides?

### Takeaway
Yes. If the study's drift is a market-adjusted abnormal return, an option expression should be judged on the part of its return that the anomaly explains, after removing the beta-implied equity premium and the delta exposure. Crediting a long call with beta x equity premium as "edge" is a category error: the option return's expected level is set by its beta (Coval & Shumway), not by the anomaly.

### Cited Findings
- Coval & Shumway (2001) derive that under mild assumptions expected call returns exceed the underlying's return and rise with strike; put returns sit below the risk-free rate. With stronger assumptions, expected option returns are linear in option beta. Zero-beta ATM straddles lose about 3% per week on average, which they attribute to a priced factor such as systematic stochastic volatility. [Coval & Shumway, JF 2001](https://econpapers.repec.org/RePEc:bla:jfinan:v:56:y:2001:i:3:p:983-1009)
- Goyal & Saretto (2009) use delta-hedged call and put returns and sort on realized minus ATM implied vol. Their claimed monthly spread (3.5%, t = 20) appears in a secondary summary only; I did not verify it against the paper. Their behavioural interpretation is that the excess returns largely disappear when alternative real-time implied-vol estimates are used. [Goyal & Saretto, JFE 2009](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326)
- Goyal & Saretto (2022, Dallas Fed WP 2214) argue four factors suffice to explain delta-hedged call returns under an IPCA framework. This conflicts with the 2009 "abnormal" reading and should be cited alongside it. [Dallas Fed WP 2214](https://www.dallasfed.org/-/media/documents/research/papers/2022/wp2214.pdf)
- Cao & Han (2013): delta-hedged option returns fall monotonically with the underlying's idiosyncratic volatility, not explained by standard factors; limits-to-arbitrage proxies weaken the relation by about 40% but leave it significant. [Cao & Han, JFE 2013](https://econpapers.repec.org/RePEc:eee:jfinec:v:108:y:2013:i:1:p:231-249)
- Muravyev (2016, JF) argues option return predictability is largely inventory-risk driven, and that order imbalance is the strongest predictor among more than 50 candidates. Same-day order imbalance regressions are biased by endogeneity; this matters for any "signal" claim. [Muravyev, JF 2016](https://ideas.repec.org/r/bla/jfinan/v71y2016i2p673-708.html)
- Bondarenko (2014, QJF) "Why are put options so expensive?" is a published paper whose findings I could not retrieve; the abstract was not in the results. [Bondarenko, QJF 2014](https://ideas.repec.org/a/wsi/qjfxxx/v04y2014i03ns2010139214500153.html)

### Inferences
- The market-neutral alpha of an option position = option return minus (delta x stock return) minus the beta-implied expected return for that option. For a long call, the beta-implied return is roughly beta_option x equity premium, which is the +3.0 in the decomposition. Counting it as edge would make any high-beta or long-call expression look good in a rising market regardless of the anomaly.
- Practical rule for the demonstrator: report the bull side as **excess over the market-neutral benchmark**, meaning the delta-hedged, premium-removed return. Show the premium as a separate, labelled line or drop it. Apply the same rule to the bear side (it is already market-hedged, so the two sides become comparable).
- Costs must be subtracted after this step, not before, or the cost line will be read as the drag on a number that was already inflated.

### Gaps
- Did not retrieve the Coval & Shumway or Goyal & Saretto full text, so their exact benchmark regressions are unverified.
- No direct paper found that evaluates a PEAD signal in option returns on a delta-hedged, premium-removed basis. (See section 2.)

## 2. Option vs share expression

### Takeaway
For a 1-2% market-adjusted drift over 60 days, options are very likely an inferior vehicle after costs unless the signal carries information about the option market itself. The cost math alone dominates: the demonstrator's -5.8 points of bid-ask on capital at risk is already larger than the drift. Shares (long-short against the index) have much lower cost per unit of exposure, though they carry short-sale costs. Options add leverage, not return.

### Cited Findings
- Roll, Schwartz & Subrahmanyam (2010, JFE): the option-to-stock volume ratio (O/S) rises around earnings announcements, and pre-announcement O/S relates positively to post-announcement absolute returns, consistent with informed options trading before news. [RSS, JFE 2010](https://econpapers.repec.org/RePEc:eee:jfinec:v:96:y:2010:i:1:p:1-17)
- Johnson & So (2012, JFE): low-O/S firms outperform high-O/S firms. The published-version figures conflict across sources in my results: 0.34% per week (about 19.3% annualised) in one and 1.47% per month in another. I could not resolve which is the paper's headline. Their mechanism is short-sale constraints pushing informed traders into options. [Johnson & So, JFE 2012](https://econpapers.repec.org/RePEc:eee:jfinec:v:106:y:2012:i:2:p:262-286)
- Easley, O'Hara & Srinivas (1998, JF): option volume (signed) carries information about future stock moves. Sample in one later summary is 50 firms over 44 days; robustness has been questioned. [EOS, JF 1998](https://www.econbiz.de/Record/option-volume-and-stock-prices-evidence-on-where-informed-traders-trade/10005691696)
- Pan & Poteshman (2006, RFS): signals from opening-buyer-initiated put-call volume predict stock returns of more than 40 bp per day and about 1% per week on a risk-adjusted basis, but only for one to two trading days, after which prices reverse. The information is attributed to private information held by option traders, and predictability is stronger with higher leverage in the option contracts. [Pan & Poteshman, RFS 2006](https://econpapers.repec.org/RePEc:oup:rfinst:v:19:y:2006:i:3:p:871-908)
- Cremers & Weinbaum (2010) and An, Ang, Bali & Cakici (2014) (both JF/JFQA, see section 3) find option-implied information predicts the cross-section of stock returns. An et al. report that the option-volatility cross-section predicts decreases in next-month stock returns. [An et al., JF 2014](https://econpapers.repec.org/RePEc:bla:jfinan:v:69:y:2014:i:5:p:2279-2337)
- PEAD and options: the closest item found is Gao, Xing & Zhang (JFQA 2018). Straddles bought before earnings earn positive returns; the authors read this as underpriced announcement uncertainty, and say the effect is larger for small, volatile firms with low trading volume and higher transaction costs. [Gao, Xing & Zhang, JFQA](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD) A 2024 AEA conference paper reports that PEAD appears only when ex-ante option-implied risk premia are high, and that those premia support profitable straddles. It is a conference version, so treat as preliminary. [AEA 2024 program](https://aeaweb.org/conference/2024/program/paper/5GGEki7i)
- Liquidity: Chordia, Goyal & Sadka (FAJ 2009) find the PEAD is concentrated in illiquid stocks. Monthly long-short return is 0.04% in the most liquid and 2.43% in the most illiquid quintile. This is the strongest cost-related fact for the stock-level question. [CGS, FAJ 2009](https://rpc.cfainstitute.org/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift)

### Inferences
- **Leverage:** an option gives exposure per dollar of premium, not per dollar of return. A 1-2% drift on a stock is a 1-2% move in the share-return space; to express it through calls the premium moves by a multiple of the stock move, so the bid-ask cost as a fraction of premium is large relative to the expected payoff. Cost per unit of exposure is what matters, and it is higher for options than for liquid large-cap shares.
- **Information:** the case for options adding return beyond shares rests on Johnson & So and Easley et al. This applies only when the stock is short-sale constrained and the informed trade shows up in the options first. The PEAD signal is public (announced surprise), so there is no obvious informed-options edge. The Pan & Poteshman evidence says option-signal predictability is short-lived (one to two days), which does not match a 60-day drift.
- **Verdict on the vehicle:** shares (or shares versus the index) are the better expression for a stock-return anomaly. Options are useful only for a different, option-specific question (e.g. is the market's implied earnings move cheap relative to the stock's history). That is a pricing question, not a drift trade.

### Gaps
- No paper found that evaluates a 60-day PEAD trade net of option bid-ask costs versus the equivalent share trade. This is the decision-critical gap.
- The Johnson & So figure conflict is unresolved; I did not open the paper.
- Easley et al. robustness: one later source raises doubts; I did not retrieve the critical paper.
- Ni (2008) and Patell & Wolfson (1979/1981) were not searched in this session. Not verified.

## 3. Option-chain anomalies computable from one snapshot

| Signal | Source | Reported magnitude | Horizon | Post-2010 / OOS evidence | Cost sensitivity | Computable from one snapshot? |
|---|---|---|---|---|---|---|
| Put-call IV parity deviation | Cremers & Weinbaum, JFQA 2010 ([link](https://ideas.repec.org/a/cup/jfinqa/v45y2010i02p335-367_00.html)) | Expensive calls minus expensive puts outperform by 50 bp per week | Weekly | Decays over time per authors; CBS master's thesis (2011-2015 data) fails to reconfirm economic utility (partial snippet only) | High; authors say not explained by borrow constraints; strongest when option liquidity high and stock liquidity low | Yes, for the deviation itself. Needs matched call/put pairs on the same day |
| Volatility smirk (OTM put IV minus ATM call IV) | Xing, Zhang & Zhao, JFQA 2010 ([link](https://ideas.repec.org/a/cup/jfinqa/v45y2010i03p641-662_00.html)) | Magnitude not retrieved | Monthly | Unreviewed 2026 arXiv replication reports about half the magnitude in 2015-2017 and weakening after 2020 (single preprint, treat cautiously) | Not tested in retrieved sources | Yes |
| Cross-section of option implied vols | An, Ang, Bali & Cakici, JF 2014 ([link](https://econpapers.repec.org/RePEc:bla:jfinan:v:69:y:2014:i:5:p:2279-2337)) | Option vol predicts decreases in next-month stock returns (no magnitude retrieved) | Monthly | Not retrieved | Not retrieved | Yes (cross-sectional sort on one date) |
| IV minus realised vol | Goyal & Saretto, JFE 2009 ([link](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326)) | Claimed 3.5% monthly (secondary; unverified). Disappears with alternative real-time IV estimates | Monthly | Contested by the 2022 Dallas Fed IPCA result | Strongly cost-sensitive (delta-hedging and bid-ask) | Partly: needs stock price history for realised vol, plus the chain for IV |
| Implied earnings move vs historical earnings moves | Gao, Xing & Zhang JFQA 2018 (announcement straddles, [link](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD)); JRFM 16(5):270 (historical vs implied move, [link](https://mdpi.com/1911-8074/16/5/270)); Dubinsky, Johannes, Kaeck & Seeger, RFS 2019 ([link](https://ideas.repec.org/a/oup/rfinst/v32y2019i2p646-687..html)) | Announcement straddles earn 2.10-3.34% across holding periods (an unnamed working paper in search results, not the Gao-Xing-Zhang paper); JRFM paper finds straddle returns higher when historical move is high relative to implied | Event-window | Dubinsky et al. find the anticipated price uncertainty is large, time-varying and predictive of future volatility | High for straddles (bid-ask on two legs) | Yes, if the chain has the expiry just after the report. Historical moves need price history |
| Term-structure slope (long vs short ATM IV) | Vasquez, JFQA 2017 ([link](https://econpapers.repec.org/RePEc:cup:jfinqa:v:52:y:2017:i:06:p:2727-2754_00)) | High-slope straddles outperform low-slope ones (magnitude not retrieved) | Option returns, not stock returns | Stock-return extension is a non-peer-reviewed working paper | Not retrieved | Yes (two maturities on one snapshot) |
| Option order flow / O/S volume | Muravyev JF 2016; Johnson & So JFE 2012; RSS JFE 2010 | See section 2 | Days to months | Johnson & So figure conflict | Costly | **No.** Needs trade-level order flow, or volume aggregated over time. A snapshot's same-day volume does not give O/S |
| Cao & Han idiosyncratic vol effect | Cao & Han JFE 2013 | Monotone decline in delta-hedged returns; ~40% weaker after limits-to-arbitrage controls | Monthly | Not checked post-2010 | Costly | Partly (needs stock return history, not the chain) |

Responsible without its own historical validation:
- **Can surface, as descriptive market data (not as a prediction or edge):** put-call parity deviation as a **data-quality and arbitrage-sanity flag** (large deviations usually mean stale quotes, dividend or borrow effects, or early-exercise distortions); the **bid-ask spread as a percent of premium** (a cost fact, the single most decision-relevant number); the **market-implied earnings move** next to the stock's own historical earnings moves, labelled as "what the options market is pricing," with no claim it predicts direction.
- **Should not surface as an edge or a ranking:** skew/smirk, IV minus RV, term-structure slope, cross-sectional IV sorts, O/S and order-flow signals. The evidence is mostly in-sample or from the period before costs and option liquidity changed; post-2010 survival is unconfirmed for most; and each needs historical option data the demonstrator does not have.
- **Cannot be computed responsibly from one snapshot at all:** O/S volume ratios, order flow, and any delta-hedged return (which needs the path of option prices and the stock).

### Gaps
- Magnitudes for An et al., Xing et al. and Vasquez were not retrieved; the table's blank cells are gaps, not zeros.
- Patell & Wolfson, Ni (2008) not searched.
- Transaction-cost sensitivity was not quantified in any retrieved source for the signals other than Cremers & Weinbaum (described qualitatively) and the straddle papers.

## 4. Communicating "no trade clears the bar" to non-experts

### Takeaway
Say plainly that no trade clears the bar, show the bar and the cost that causes the failure, and do not present a positive-looking expected return with a caveat attached. Use a fixed reference (the market-neutral return after costs) rather than an isolated "return on capital at risk."

### Cited Findings
- Natural-frequency and visual aids improve statistical reasoning for lower-numeracy users in several studies (Galesic, Garcia-Retamero & Gigerenzer 2009; Garcia-Retamero & Cokely). [PMC6091269](https://pmc.ncbi.nlm.nih.gov/articles/PMC6091269) [PMC4504147](https://pmc.ncbi.nlm.nih.gov/articles/PMC4504147)
- Critique: Pighin et al. (2016) argue natural frequencies do not reliably improve understanding of test results, with benefits in at most about one-fifth of samples; McDowell, Galesic & Gigerenzer (2018) reply. [Pighin et al. 2016](https://iris.unitn.it/bitstream/11572/156152/4/Pighin%20et%20al%2008Jan2016_bis%20preprist%20version%20Natural%20Frequencies.pdf)
- Garcia-Retamero & Galesic: comprehension problems often come from how the problem is represented rather than the person's ability. [PMC2988162](https://pmc.ncbi.nlm.nih.gov/articles/PMC2988162)

### Inferences
- A frequency format ("of 100 similar setups, X beat the market after costs") would be the natural device, but the demonstrator has no validated history to fill it. Presenting invented frequencies would create illusion of validity. Say so.
- Break-even framing (the move needed to cover the spread) is the most defensible device here, because it is arithmetic, not a forecast. I did not retrieve the break-even literature itself; the recommendation rests on the cost logic, not a cited study.

### Gaps
- No break-even communication study retrieved (the search returned only natural-frequency work). Not verified.

## 5. Mid-window entry after an adverse move

### Takeaway
The evidence points to a split: drift tends to continue when the price reaction agrees with the surprise, and short-term reversal is a separate force when the move is not news-driven. The two should be treated differently. I found no evidence that fixes a numeric threshold.

### Cited Findings
- Chan, Jegadeesh & Lakonishok (1996, JF): past returns and earnings surprises each predict sizable drifts after controlling for the other. High-momentum stocks show little subsequent reversal, with the exception of cases where high past returns are not matched by earnings news, where reversal does occur. [CJL, JF 1996](https://ideas.repec.org/a/bla/jfinan/v51y1996i5p1681-1713.html)
- Chordia & Shivakumar (2006, JFE): the price-momentum predictive power is subsumed by the systematic component of earnings momentum. Novy-Marx argues that this supports an earnings-based reading. [Novy-Marx](https://mysimon.rochester.edu/novy-marx/research/FMFM.pdf)
- Chordia, Goyal & Sadka (FAJ 2009): PEAD is concentrated in illiquid stocks, the same stocks where trading costs are highest, so the drift is hard to capture net of costs. The cost link is my inference from the liquidity split, not a claim made in the abstract. [CGS](https://rpc.cfainstitute.org/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift)
- Bernard & Thomas (1989/1990) and Jegadeesh (1990) / Lehmann (1990) on short-term reversal: **not retrieved in this session.** Named from background knowledge; treat as unverified.

### Inferences
- **Earnings reaction agrees with the surprise, and the stock then moves against the signal:** this is the case CJL flag as the one where reversal can occur, or where the drift is weakened. The adverse move is itself information that the market has priced the surprise differently, so the setup's premise is in doubt.
- **Stock moves against the signal without an earnings reaction:** the short-term-reversal channel is the relevant one. Reversal is plausible; the sign of the drift is less relevant than the cause of the move.

### Recommendation (not validated)
- **Suppress** when the post-announcement return has the opposite sign to the surprise and is large relative to the stock's typical volatility over the window. The premise is contradicted.
- **Warn** (keep the setup, flag the adverse move) when the move against the signal is not tied to the announcement, since the reversal case is plausible but unverified.
- The threshold should be stated in volatility units (for example, a multiple of the stock's trailing daily-return standard deviation scaled by sqrt(days since announcement)). The specific multiple is a judgment call with no supporting source here; the demonstrator cannot validate it without its own history.

### Gaps
- No retrieved source gives a threshold, a mid-window conditional return, or a sample for the "contradicted" case.
- Bernard & Thomas and Lehmann/Jegadeesh need to be retrieved before citing.

## Verification summary

- Verified from search metadata or abstracts: Coval & Shumway (2001), Goyal & Saretto (2009, existence and design), Cao & Han (2013), Cremers & Weinbaum (2010), Xing-Zhang-Zhao (2010), Pan & Poteshman (2006), RSS (2010), Easley et al. (1998, existence and sample), Vasquez (2017), Dubinsky et al. (2019), An et al. (2014, existence and claim), CJL (1996), CGS (2009), Pighin et al. (2016).
- Conflicting: Johnson & So magnitudes; Goyal & Saretto (2009 vs 2022).
- Unverified: 3.5% Goyal-Saretto figure; Bondarenko findings; Gao-Xing-Zhang and JRFM straddle figures (working-paper or snippet only); Muravyev findings; Johnson & So headline; Easley et al. robustness.
- Not searched or not retrieved: Ni (2008), Patell & Wolfson, Bernard & Thomas, Jegadeesh (1990), Lehmann (1990), break-even communication studies, a direct option-based PEAD trade net of costs.
- The decomposition arithmetic in section 0 does not reconcile to the stated totals.
