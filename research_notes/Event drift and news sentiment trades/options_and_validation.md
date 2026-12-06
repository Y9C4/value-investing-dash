# Options implementation and validation of event/news drift signals

Scope: turning directional drift signals (PEAD, analyst revisions, insider buying, buybacks, news sentiment) into US single-stock option spreads, and validating the signal and the strategy. Not a catalogue of anomalies.

Source-quality note: items marked "(full text read)" were checked against the paper's PDF this session. Items marked "(abstract/snippet)" rest on abstracts, indexes or search snippets. Items marked "(standard reference, not fetched)" are well-known citations whose content I state from prior knowledge. Treat their exact wording as unverified.

---

## 1. Option-market behaviour around non-earnings news: IV moves and informed option trading

### Takeaway
IV run-up and crush is a feature of *scheduled* events (earnings, FDA PDUFA dates). Before *unscheduled* news (M&A, analyst changes), option prices and volumes lean in the direction of the coming news (call imbalance, IV spread, skew), which points to informed trading. These option-implied measures predict short-horizon stock returns and are cheap to compute from a chain the dashboard already pulls. They make a plausible confirming signal, but the edge is small (tens of bp per week) and it has decayed.

### Cited Findings
**Scheduled vs unscheduled events**
- Implied volatilities "are known to increase prior to scheduled events (e.g. earnings announcements) and drop off sharply immediately after them." The paper sets this against unscheduled analyst announcements (abstract/snippet) — [Alexiou, Directional Options Trading Volume around Analysts' Announcements (working paper)](https://www.bayes.city.ac.uk/__data/assets/pdf_file/0009/729693/Alexiou-Directional-Options-Trading-Volume-around-Analysts-Announcements.pdf)
- FDA decisions (scheduled, binary): a 21-year sample finds pre-announcement IV spreads, call volume and call order imbalance in the 5 days before the FDA date are informative. Investors "strategically trade prior to FDA announcements, using options that are more liquid, cheaper to trade and that expire soon after the horizon of their information" (abstract/snippet) — [Bohmann & Patel, J. Business Finance & Accounting (jbfa.12600)](https://opus.cloud1.lib.uts.edu.au/bitstream/10453/160828/2/10.1111%20jbfa.12600.pdf)
- Practitioner sources describe the biotech pattern: IV surges into a PDUFA date, then "volatility crush" follows the decision (practitioner, not academic) — [E*TRADE, Dueling volatility catalysts](https://us.etrade.com/knowledge/library/perspectives/daily-insights/bio-volatility)

**M&A (unscheduled)**
- Cao, Chen & Griffin (2005): outside takeover periods, option volume is generally uninformative and stock order imbalance predicts next-day returns. *Before* takeover announcements, call-volume imbalances are strongly related to next-day stock returns. Targets with the largest pre-announcement call-imbalance increases have the highest announcement returns. Post-announcement option imbalances do not predict deal outcome (abstract/snippet) — [J. Business 78(3):1073–1109, IDEAS](https://ideas.repec.org/a/ucp/jnlbus/v78y2005i3p1073-1072.html)
- Augustin, Brenner & Subrahmanyam (full text read): sample of 1,859 US takeovers, 1996–2012. About **25%** of takeovers show positive abnormal option volume, concentrated in **short-dated OTM calls**. Over half is unexplained by rumours, news, insiders or deal predictability. The SEC litigates only about **8%** of deals in the sample. Before the announcement there is **positive excess implied volatility**, largest in short-term options expiring just after the announcement. The **percentage bid-ask spread on target options rises from 45% (35%) to 55%** over the 30 (90) days before the announcement, and the IV term-structure slope flattens. None of these effects appear in matched samples with randomised dates — [Augustin, Brenner & Subrahmanyam, "Informed Options Trading prior to Takeover Announcements: Insider Trading?" (2017 version)](https://pages.stern.nyu.edu/~mbrenner/research/brenner-patrick-subrahmanyam-informed-trading.pdf)

**Analyst recommendation changes (unscheduled)**
- A rise in upside implied variance before a recommendation change raises the probability of an upgrade, and a rise in downside variance raises the probability of a downgrade (abstract/snippet) — [Wang, Faff & Zhu, "Informational content of options around analyst recommendations", Int. J. Managerial Finance (2022)](https://ideas.repec.org/a/eme/ijmfpp/ijmf-04-2021-0168.html)
- The IV skew and IV spread predict analyst recommendation changes, and predictive power is roughly **twice as large on news days** as on no-news days, especially for analyst news (abstract/snippet) — [Driessen et al., Netspar working paper](https://www.netspar.nl/wp-content/uploads/079_Driessen.pdf)
- Option-implied measures (IV spread, skew) before recommendation changes, revisions and initiations are most consistent with **analysts tipping option traders** (abstract/snippet) — [HKU working paper](https://repository.hku.hk/bitstream/10722/212043/1/Content.pdf)
- Option-implied measures support a costless long-short strategy around analyst consensus revisions (digest summary) — [CFA Institute digest, "Trading in the options market around financial analysts' consensus revisions"](https://rpc.cfainstitute.org/research/cfa-digest/2015/05/trading-in-the-options-market-around-financial-analysts-consensus-revisions-digest-summary)
- No source found that quantifies an IV *crush* after analyst changes comparable to earnings (see Gaps).

**Option-implied information as a general return predictor**
- **Pan & Poteshman (2006, RFS 19(3):871–908)**: put-call ratios built from *buyer-initiated, open-position* volume (CBOE data, 1990–2001). Stocks with low ratios beat stocks with high ratios by **more than 40 bp over the next day** and about **1% over the next week**. Predictability dies out over several weeks. The authors attribute it to nonpublic information, not inefficiency. **Caveat:** the signal requires open/close and buyer/seller flags that are not in public data. Their publicly observable ratios predict much less (abstract/snippet; the 1-week figure is from memory, verify) — [NBER w10925](https://www.nber.org/papers/w10925); [RFS on IDEAS](https://ideas.repec.org/a/oup/rfinst/v19y2006i3p871-908.html)
- **Cremers & Weinbaum (2010, JFQA 45(2):335–367)**: deviations from put-call parity, measured as the IV spread between matched calls and puts. Stocks with relatively expensive calls beat stocks with expensive puts by about **50 bp per week**. The effect is larger when option liquidity is high and stock liquidity low. It is not explained by short-sale constraints (rebate rates checked). **Predictability declines over the sample**, consistent with mispricing being arbitraged away (abstract/snippet) — [Cambridge Core](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/deviations-from-putcall-parity-and-stock-return-predictability/D9BA8F97580328AAFD7988B092FE5D50)
- **Xing, Zhang & Zhao (2010, JFQA)**: the smirk is OTM put IV minus ATM call IV. Stocks with the steepest smirks underperform the flattest by **10.9% per year** on a Fama-French three-factor risk-adjusted basis (1996–2005). Steep smirks are read as a signal of negative jump risk / bad news (abstract) — [Cambridge Core](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/what-does-the-individual-option-volatility-smirk-tell-us-about-future-equity-returns/ECFD16BA9ACBDC8D577D1BD866FBEA72); [working paper PDF](https://www.pbcsf.tsinghua.edu.cn/__local/A/24/EA/815CC33800CAA0F7D894E9292A1_6CC8B38B_27B25.pdf?e=.pdf)
- **Jin, Livnat & Zhang (2012, J. Accounting Research 50(2):401–432)**: option measures (skew, call-put IV spread) just before events predict short-window event returns better than at other times. **This holds only for unscheduled corporate announcements**, not scheduled earnings. Option traders seem better at processing less-anticipated information (abstract) — [IDEAS](https://ideas.repec.org/a/bla/joares/v50y2012i2p401-432.html)
- A 2026 University of Illinois release reports a study arguing that **stock-borrowing fees explain away** the apparent predictive power of options for future returns (news release; paper not read) — [Gies Business news, Jan 2026](https://giesbusiness.illinois.edu/news/2026/01/07/study--borrowing-fee-is-the-variable-that-debunks-theory-that-options-predict-future-stock-returns)

### Inferences
- For the dashboard: the call-put IV spread (Cremers-Weinbaum) and the OTM-put-minus-ATM-call skew (Xing-Zhang-Zhao) can be computed from the chain already fetched for spread pricing. They are natural *confirmation features* in the logistic regression. Jin-Livnat-Zhang suggests they help most for unscheduled news (analyst changes, M&A rumours, insider filings), which is exactly where the new drift types sit.
- Volume-based signals (Pan-Poteshman, Cao-Chen-Griffin) need signed/open-interest flow data. They are not reproducible from end-of-day quotes, so they are a poor fit unless a flow feed is added.
- The decay noted by Cremers-Weinbaum and the 2026 borrowing-fee critique both argue for out-of-sample testing on recent data before trusting published magnitudes.
- IV crush risk: a long vertical opened *after* an unscheduled news item does not face a scheduled crush, but IV may have already jumped and will mean-revert. Opened *before* an earnings date that falls inside the holding window, it carries crush exposure. Verticals partly hedge this, since net vega is small.

### Gaps
- No academic paper found that measures the average post-event IV change after analyst upgrades/downgrades, insider filings or buyback announcements. The Alexiou paper's full text was 403-blocked.
- Exact Pan-Poteshman horizon figures (next day vs next week) are not verified against the full text.

---

## 2. Can drift magnitudes beat option spread costs? Profitability of option-based anomaly strategies

### Takeaway
Single-stock option spreads are large relative to premium. Quoted spreads average about 5% of option price for liquid names and are much wider for OTM and illiquid names. Published option strategies that look huge at mid-quotes often shrink by 75–85% at quoted bid/ask. Patient or timed execution recovers a lot, though: effective spreads can be one-third smaller than conventional estimates, and much smaller for traders who time their fills. A 1–3% drift over weeks can pay for a vertical's costs only in liquid names, with near-ATM strikes, limit orders near mid, and holding to (or near) expiry to avoid a second crossing.

### Cited Findings
**Option trading costs**
- **Muravyev & Pearson (RFS 2020, 33(11):4973–5014; 2015 WP read in full)**: data are Nanex trades/quotes on liquid equity options, 2003–2006. Average quoted spread is **8.1 cents/share**. A random-time round trip costs **8.4c, about 5% of an average option price of $1.70**. Average quoted spread at the time of trade is 6.6c and the conventional effective spread 6.2c. More than 80% of trades execute at the NBBO. For the average trade, timing-adjusted effective spreads are **one-third smaller** than conventional measures. For trades that reflect execution timing they are **five times smaller** (about 21% of the conventional effective spread). Trades showing timing ability rose from **27.5% to 54%** of trades over the sample. Conventional price-impact measures overstate impact by more than 2x — [WP PDF](https://c.mql5.com/forextsd/forum/209/Option%20Trading%20Costs%20Are%20Lower%20than%20You%20Think.pdf); [RFS on IDEAS](https://ideas.repec.org/a/oup/rfinst/v33y2020i11p4973-5014..html)
- The published RFS abstract puts it as: timers' effective spreads are **less than 40%** of conventional measures, and the overall average effective spread is **one-quarter smaller** (abstract/snippet; differs slightly from the 2015 WP numbers above) — [SUFE newsletter summary](https://academicnewsletter.sufe.edu.cn/info/352530)
- Muravyev & Pearson are also cited in secondary sources for an average quoted spread on S&P 500 stock options "as high as **17.2%**" (search snippet only; source page for this sentence not verified) — [search snippet via Muravyev-Pearson summaries](https://hhs.se/en/houseoffinance/outreach/news--press/news/2021/trading-costs-are-lower-than-previously-thought)
- In M&A targets, the percentage option spread is **35–45% rising to 55%** before announcements (OTM-heavy sample) — [Augustin, Brenner & Subrahmanyam](https://pages.stern.nyu.edu/~mbrenner/research/brenner-patrick-subrahmanyam-informed-trading.pdf)

**Option anomaly strategies after costs**
- **Goyal & Saretto (2009, JFE 94(2):310–326)**: sort on historical-minus-implied volatility (HV−IV). The long-short decile straddle return is **22.7%/month at mid, falling to 3.9%/month at quoted spreads**. This is reported by Muravyev & Pearson (full text read). Straddles are short-dated, near-ATM, monthly rebalanced — [Muravyev & Pearson WP, p.~8](https://c.mql5.com/forextsd/forum/209/Option%20Trading%20Costs%20Are%20Lower%20than%20You%20Think.pdf); [Goyal & Saretto on EconPapers](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326)
- In the same section, Muravyev & Pearson note that Driessen, Maenhout & Vilkov (2009) find their option strategy's alpha becomes **insignificant at quoted bid/ask** — [Muravyev & Pearson WP](https://c.mql5.com/forextsd/forum/209/Option%20Trading%20Costs%20Are%20Lower%20than%20You%20Think.pdf)
- **Saretto (2005 WP, precursor to Goyal-Saretto; full text read)**: the long-short straddle return is 12.9%/month (sd 13.2%) at mid. Held to expiry (average 47 days) it returns **16.1% at mid vs 5.5% with an effective spread of 75% of quoted**. In the medium-spread tercile, the after-cost return is 8.6%. The author holds to expiry *because* costs are large, and assumes effective/quoted < 0.5 in the literature (de Fontnouvelle et al. 2003; Mayhew 2002) — [Saretto, "Option Returns and the Cross-Sectional Predictability of Implied Volatility" (2005)](https://www.cis.upenn.edu/~mkearns/finread/CrossOptions.pdf)
- **Cao, Han, Tong & Zhan (RFS 2022, 35(3):1394–1442)**: stock characteristics predict delta-hedged option gains. Expected returns to *writing* delta-hedged calls fall with stock price, profit margin and profitability, and rise with cash holdings, cash-flow variance and new share issuance. The WP finds significant predictability for **8 of 12** classic stock anomalies in daily-rebalanced delta-hedged gains, with the same signs for calls and puts. This is a *volatility-mispricing* channel, distinct from directional drift (abstract/snippet) — [RFS on EconPapers](https://econpapers.repec.org/RePEc:oup:rfinst:v:35:y:2022:i:3:p:1394-1442.); [WP](https://abfer.org/media/abfer-events-2016/annual-conference/investment-finance/226-option-return-predictability.pdf)

**PEAD and earnings with options**
- Buying ATM straddles a few days before earnings earns significantly positive returns of **2.10% to 3.34%** across holding periods. The effect is stronger for small, high-vol, high-kurtosis, illiquid/high-cost firms (abstract/snippet) — [Gao, Xing & Zhang, "Anticipating Uncertainty: Straddles around Earnings Announcements", JFQA](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD)
- S&P 500, 2010–2021: PEAD appears mainly when ex-ante *option-implied announcement risk premia* are high. Controlling for these premia, "the PEAD factor ... no longer has any abnormal returns". Straddles are unprofitable unconditionally but profitable **net of transaction costs** when premia are high (abstract) — [AEA 2024 program paper](https://aeaweb.org/conference/2024/program/paper/5GGEki7i)
- Stock-based PEAD profits are **significantly reduced by transaction costs** (stock-level; abstract) — [Ng, Rusticus & Verdi (2008), J. Accounting Research, Kellogg summary](https://www.kellogg.northwestern.edu/academics-research/research/detail/2008/implications-of-transaction-costs-for-the-post-earnings-announcement/)
- No paper found that tests a *directional vertical-spread* implementation of PEAD or of any non-earnings drift after costs (see Gaps).

### Inferences
**Why verticals rather than outright calls/puts (reasoning, not sourced):**
- A debit vertical (long K1, short K2) sells back part of the premium. That cuts the debit and the theta drag, and nets out most vega, so a post-event IV drop hurts much less than with an outright option. It also partly offsets skew richness: in a bear put vertical the short OTM put is the expensive, high-IV leg. The cost is a capped payoff, which suits a drift of a few percent better than a lottery-ticket call.
- The downside is two legs, so roughly double the spread crossings. Cost as a % of debit is therefore higher than for a single option. The Muravyev-Pearson 5% round-trip figure for one option becomes very roughly 6–10% of a vertical's debit, depending on width and moneyness, unless the spread is entered as a single complex order near mid.

**Rule-of-thumb break-even (illustrative assumptions, check against live chains):**
- Expected P&L from drift ≈ net spread delta × S × μ, where μ is the expected drift over the hold (first-order approximation that ignores gamma, theta and skew).
- Example: S = $100, IV ≈ 30%, ~30–45 DTE, 100/105 call vertical with net delta ≈ 0.25 and a debit of about $2.0–2.3. A 2% drift gives an expected gain ≈ 0.25 × 100 × 0.02 = $0.50, about **22–25% of debit, gross**.
- Round-trip costs at about 4 half-spreads of $0.03–0.05 each come to $0.12–0.20, or **6–10% of debit**. With 1% drift the gross edge is about 11–12% of debit, so costs consume most or all of it in all but the tightest chains.
- Holding to expiry, or letting the spread expire fully ITM/OTM, removes the exit crossing. That is the same logic Saretto uses.
- Break-even at expiry for that debit vertical is K1 + debit ≈ $102.0–102.3, so the stock must rise about 2.0–2.3% just to break even at expiry. Drift of 1–3% sits right at that threshold. The trade relies on the probability skew of the outcome (the model's p(up)) more than on the mean drift alone.
- A useful dashboard gate: (net delta × S × E[μ]) / (estimated round-trip cost) > 2. Estimate cost from the quoted spread × an effective/quoted ratio. Use 0.5–0.75 per the literature, and 1.0 for a retail user crossing the market.
- Drift papers measure drift from announcement close. If the dashboard only learns of the news after a delay, part of the drift is already gone. Measure μ from the *actual entry time*, not from t = 0.
- Volatility risk premium: equity options are on average priced above realised vol. A long debit vertical with small net vega is mostly insulated, which is another argument for verticals over outright long options.

### Gaps
- No academic study found of directional vertical spreads on PEAD, analyst revisions, insider buying or buybacks after costs. The break-even above is an illustration and must be checked against the user's own chain/fill data.
- No recent (post-2015) systematic measurement of single-stock option effective spreads by moneyness and DTE was retrieved. Penny-pilot and 2020s retail-flow (PFOF) effects on spreads are not covered.
- The Goyal-Saretto published-paper numbers were obtained via Muravyev-Pearson, not the JFE article itself.

---

## 3. Event-study methodology for measuring drift

### Takeaway
Use short-window CARs from a market model or FF factors to measure the announcement effect. For drift over weeks to months, report both BHARs against size/BM-matched control firms or reference portfolios (with skewness-adjusted or bootstrapped tests) *and* calendar-time portfolio alphas. The calendar-time approach also fixes the cross-sectional correlation from overlapping events, which matters here because many news events cluster in time and in the same stocks.

### Cited Findings
- **Barber & Lyon (1997, JFE 43(3))**: identify the **new-listing, rebalancing and skewness biases** in long-horizon abnormal-return tests. Control-firm benchmarks eliminate all three. BHARs avoid the rebalancing bias of cumulated monthly reference returns (secondary descriptions) — [PolyU review "Evaluating Long Horizon Event Study Methodology"](https://ira.lib.polyu.edu.hk/bitstream/10397/55290/1/Evaluating_Long_Horizon_Event_Study_Methodology-HFES.pdf); [EFMA 2013 paper](https://www.efmaefm.org/0EFMAMEETINGS/EFMA%20ANNUAL%20MEETINGS/2013-Reading/papers/EFMA2013_0407_fullpaper.pdf)
- **Lyon, Barber & Tsai (1999, JF 54(1):165–201)**: offer two remedies. The first is BHARs against carefully built reference portfolios, with bootstrapped skewness-adjusted t-stats. The second is mean monthly calendar-time portfolio abnormal returns with a time-series t. Both work in random samples, but "misspecification in nonrandom samples is pervasive. Thus, analysis of long-run abnormal returns is treacherous" (abstract) — [IDEAS](https://ideas.repec.org/a/bla/jfinan/v54y1999i1p165-201.html)
- Barber & Lyon (1997) and Mitchell & Stafford (2000) recommend calendar-time methods. Loughran & Ritter (2000) object that they have low power and weight by time, not by event (secondary) — [PolyU review](https://ira.lib.polyu.edu.hk/bitstream/10397/55290/1/Evaluating_Long_Horizon_Event_Study_Methodology-HFES.pdf)
- Kothari & Warner (1997) is a simulation study of long-horizon inference that documents cross-correlation and bad-model problems (secondary) — [Univ. of Vaasa thesis citing it](https://osuva.uwasa.fi/server/api/core/bitstreams/f60133b2-347a-4ad4-9a15-d4a020440a13/content)
- (standard reference, not fetched) **MacKinlay (1997), "Event Studies in Economics and Finance", J. Economic Literature 35(1):13–39** covers estimation window (e.g. 120–250 days ending before the event), market-model AR = R − (α + βRm), CAR aggregation, variance adjustment, and clustering when event windows overlap in calendar time — [JSTOR](https://www.jstor.org/stable/2729691)
- (standard reference, not fetched) **Kothari & Warner (2007), "Econometrics of Event Studies", Handbook of Corporate Finance**: short-horizon tests are well specified and powerful. Long-horizon tests are sensitive to the benchmark model and to cross-correlation — [SSRN 608601](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=608601)

### Inferences
- Recommended pipeline for each drift type:
  1. Day-0 alignment from the precise timestamp (see Section 4).
  2. AR from a market model or FF3/FF5 + momentum, estimated over [−250, −30], excluding prior events in the same stock.
  3. CAR[0,+1] for the announcement reaction and CAR or BHAR[+2,+20/+40/+60] for drift. Day +2 is the earliest realistic entry if the signal arrives after the close.
  4. Calendar-time portfolio: each day, hold all stocks in their drift window, regress daily portfolio excess returns on factors, and report alpha with Newey-West SEs.
  5. Bootstrap or skewness-adjusted t for BHARs.
- Overlap: when events overlap (many stocks on the same day, or repeated events per stock), naive cross-sectional t-stats overstate significance. Calendar-time portfolios, clustering by date, or Newey-West in the time series fix this.
- For an options strategy, the relevant "abnormal return" is the option P&L, not the stock CAR. Run the event study on the stock to establish μ and its horizon, then run a separate options backtest on historical chains with actual bid/ask.

### Gaps
- Full texts of MacKinlay (1997) and Kothari & Warner (2007) were not fetched. Their content above is stated from standard knowledge.

---

## 4. Validation pitfalls for news/sentiment backtests, and robust validation

### Takeaway
The biggest risks are timestamp look-ahead, survivorship and multiple testing. Defences: precise timestamps mapped to the first *tradable* option quote, a point-in-time universe including delisted stocks, a t > 3 hurdle or deflated Sharpe ratio across *all* variants tried, purged/embargoed walk-forward CV, and haircutting published effect sizes by roughly 26–58%.

### Cited Findings
- **Harvey, Liu & Zhu (2016, RFS 29(1):5–68)**: given extensive data mining, a newly discovered factor should clear **t > 3.0** rather than 2.0. The 316 (or 314) factor count cited in later work is version-dependent (abstract/snippet) — [NBER w20592](https://www.nber.org/papers/w20592); [IDEAS](https://ideas.repec.org/a/oup/rfinst/v29y2016i1p5-68..html)
- **Bailey & López de Prado (2014), "The Deflated Sharpe Ratio", J. Portfolio Management 40(5):94–107**: the expected *maximum* Sharpe ratio across N trials exceeds that of a randomly chosen trial. The DSR is a probabilistic Sharpe ratio whose benchmark is the expected max SR across all tried strategies, adjusted for skew and kurtosis of returns (abstract + summaries). Companion paper: Probability of Backtest Overfitting (J. Computational Finance 2017) — [SSRN 2460551](https://papers.ssrn.com/abstract=2460551); [eScholarship summary](https://escholarship.org/content/qt95t7k79q/qt95t7k79q.pdf); [PBO](https://escholarship.org/content/qt4w1110bb/qt4w1110bb.pdf)
- **McLean & Pontiff (2016, JF 71(1):5–32)** (full text read): 97 predictors from 79 papers. Long-short returns are **26% lower out-of-sample** (pre-publication) and **58% lower post-publication**, implying a **32%** decline from publication-informed trading. Declines are larger for predictors with larger in-sample returns. Returns are higher in high-idiosyncratic-risk, low-liquidity stocks, i.e. where arbitrage, and therefore implementation, is costly — [Gwern copy of JF article](https://www.gwern.net/doc/economics/2016-mclean.pdf); [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32)
- Option-based predictability decays too: Cremers & Weinbaum report that put-call parity predictability declines over their sample — [Cambridge Core](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/deviations-from-putcall-parity-and-stock-return-predictability/D9BA8F97580328AAFD7988B092FE5D50)
- Option strategy results flip with execution assumptions (Goyal-Saretto 22.7% → 3.9% per month; Driessen et al. alpha becomes insignificant at bid/ask) — [Muravyev & Pearson WP](https://c.mql5.com/forextsd/forum/209/Option%20Trading%20Costs%20Are%20Lower%20than%20You%20Think.pdf)
- (standard reference, not fetched) **López de Prado (2018), *Advances in Financial Machine Learning* (Wiley)**: Ch. 7 shows standard k-fold CV leaks when labels span overlapping time windows. Fix it by *purging* training observations whose label windows overlap the test fold, plus an *embargo* period after each test fold. Ch. 11–12 cover the dangers of backtesting and Combinatorial Purged CV (CPCV), which yields a distribution of backtest paths instead of one. Ch. 3 covers triple-barrier labelling and meta-labelling: a secondary model predicts whether to act on a primary signal and sizes the bet from its probability — [Wiley](https://www.wiley.com/en-us/Advances+in+Financial+Machine+Learning-p-9781119482086)

### Inferences
**Timestamp look-ahead (most important for news):**
- Store each item's *first public* timestamp to the second, in UTC, and convert to exchange time. Map it to the first option quote that could be traded: after-close or pre-market news → next session open (or a few minutes after, since opening option quotes are wide); intraday news → next bar after the timestamp plus a latency buffer. Never use the daily close of the news day when the news came after 16:00 ET.
- Vendor timestamps can be revised or backfilled, and archives often carry a "last updated" time. Use the *first* version. Social-media sentiment needs the same point-in-time treatment: deleted posts and later-added posts bias backtests.
- Analyst-revision and insider (Form 4) data: use the *filing/publication* time, not the transaction or effective date. Form 4 allows two business days after the trade.

**Survivorship and universe:** build the universe point-in-time, including delisted and acquired tickers, with their option chains. Free option data often drops expired or delisted underlyings.

**Multiple testing:** count every drift type × horizon × threshold × spread structure tried. Feed N into the DSR and require t > 3 for any new signal. Report all variants, not the best one.

**Validation protocol:**
1. Purged + embargoed walk-forward. Labels are the forward drift over h days, so purge training samples whose [t, t+h] window overlaps the test period and embargo about h days after it.
2. Expanding-window refits, at most quarterly.
3. A final untouched holdout: the most recent 12–24 months, used once.
4. Report the decay-adjusted expectation, i.e. haircut the backtest edge by 30–60% per McLean-Pontiff before sizing.

**Costs:** backtest option fills at mid + k × half-spread per leg with k ∈ {0.5, 0.75, 1.0} and show all three. Use actual historical bid/ask, not model prices. Include commissions (about $0.50–0.65 per contract at retail brokers; not sourced here) and assignment/early-exercise risk on the short leg.

### Gaps
- No academic source fetched specifically on news-timestamp look-ahead bias in sentiment backtests. The points above are reasoning plus common practice.
- The López de Prado book was not fetched this session. The chapter references are from standard knowledge.

---

## 5. Evaluating a logistic-regression direction classifier and converting probabilities into expected return for spread selection and Kelly sizing

### Takeaway
Judge the classifier on probabilistic quality (Brier score / log loss, calibration curve) and ranking skill (AUC, rank IC versus realised abnormal return), always against the base rate, out-of-sample under purged CV. Then convert the calibrated p(up) into a *full return distribution* for the existing spread-pricing / CRRA engine. Do not feed a point "expected return".

### Cited Findings
- (standard reference, not fetched) Brier score = mean squared error of probability forecasts. It decomposes into reliability (calibration), resolution and uncertainty (base-rate variance) — [Brier (1950), Monthly Weather Review](https://doi.org/10.1175/1520-0493(1950)078%3C0001:VOFEIT%3E2.0.CO;2)
- (standard reference, not fetched) Logistic regression tends to be well calibrated out of the box, compared with boosted trees, SVMs and naive Bayes, which need Platt or isotonic recalibration. Calibration should be checked with reliability diagrams — [Niculescu-Mizil & Caruana (2005), ICML](https://doi.org/10.1145/1102351.1102430)
- (standard reference, not fetched) Grinold's fundamental law of active management: IR ≈ IC × √breadth. Small ICs (about 0.02–0.05) can be valuable with many independent bets — [Grinold (1989), J. Portfolio Management](https://doi.org/10.3905/jpm.1989.409211)
- Meta-labelling (López de Prado 2018, standard reference, not fetched): train a secondary classifier on whether the primary directional signal's trade hit its profit target, and size the position from that predicted probability — [Wiley](https://www.wiley.com/en-us/Advances+in+Financial+Machine+Learning-p-9781119482086)

### Inferences
**Metrics to report (all out-of-sample, purged walk-forward):**
- **Base rate first.** The fraction of events with positive *abnormal* drift is often about 50%, but raw-return up-rates are about 52–55% in bull markets. Label on abnormal return, beta- or FF-adjusted, so the model does not just learn market drift. Report hit rate *minus* base rate, not raw accuracy.
- **AUC (ROC)**: ranking skill independent of threshold. Realistic values for return direction are about 0.52–0.58. Anything above 0.65 should be checked for leakage first.
- **Brier score and Brier skill score** versus a climatology forecast (always predict the base rate), plus **log loss**.
- **Calibration**: reliability diagram in deciles of p, calibration slope/intercept, and expected calibration error. If the slope is below 1 (overconfident), apply a temperature or Platt rescale fitted on a validation fold.
- **Information coefficient**: Spearman rank correlation between (p − 0.5) or the model logit and realised CAR/BHAR over the trade horizon, per period. Report mean IC, IC t-stat and IC decay by horizon.
- **Economic metrics**: decile spread of realised abnormal returns by predicted p, the options-strategy Sharpe after costs, and DSR across variants.
- Stability: metrics by year, by drift type and by liquidity bucket.

**Converting p(up) into an input for spread selection and Kelly/CRRA:**
1. Calibrate p on held-out data, so p means the frequency of a positive abnormal return.
2. Estimate conditional magnitudes empirically from the training set: μ_up = E[abnormal return | up] and μ_down = E[abnormal return | down] over the hold horizon, ideally as functions of the stock's IV-implied σ√h, i.e. in standardised units. The drift mean is E[r] = p·μ_up + (1−p)·μ_down. A simpler alternative regresses the realised standardised drift on the logit directly, giving E[r | x] and the residual σ.
3. For option payoffs, build a terminal-price distribution and price the vertical's expected payoff by integration. One option is a two-component mixture (an up-component with weight p and a down-component with weight 1−p, each lognormal with its empirical mean shift and IV-based or realised σ). Another is a single lognormal whose drift is shifted by E[r]. This plugs into the existing CRRA / half-Kelly growth optimiser, which already prices variance via the vol ratio.
4. Shrink. Multiply E[r] by a haircut (0.4–0.75, per McLean-Pontiff decay and estimation error), or shrink p toward the base rate in proportion to its out-of-sample reliability. Half-Kelly already guards against over-betting, but its inputs still need shrinking because Kelly is very sensitive to the mean.
5. Gate trades where expected net-of-cost P&L / round-trip cost < 2 (see Section 2), or where the optimiser's certainty-equivalent growth ≤ 0.
- Binary-Kelly intuition: if a spread pays b per $1 risked with probability q (q = the model's probability that the stock finishes beyond the break-even, not p(up) itself), then f* = q − (1 − q)/b. For a debit vertical with b ≈ (width − debit)/debit, near-ATM verticals have b ≈ 1–1.5, so q needs to exceed about 0.40–0.50 just to be positive. A 55% p(up) does not imply q > 0.5 once the break-even sits above spot.

### Gaps
- None of the classifier-evaluation references were fetched this session. They are standard citations.
- No published benchmark found for typical AUC/IC of news-sentiment logistic models on US single-stock drift. Values given above are rules of thumb, not sourced.
