# PEAD decay and the retention factor (0.74) for a post-publication, large-cap, cross-sectional spread

Scope: whether the 0.74 retention factor applied to the study drift (raw SE unchanged) is right for a sample of S&P 500 constituents, events 2015-2026, 60-session drift, measured against the same-quarter average reporter.

Provenance key: **[READ]** = checked against the text (local copy of the PDF, extracted with pdftotext). **[ABSTRACT]** = seen only as an abstract or a page summary. **[SEARCH]** = search-snippet level only. **[RECALLED]** = from memory, not verified in this session.

## Bottom line

The 0.74 factor is not the right object. McLean and Pontiff's 26% figure is a statistical-bias (data-mining) bound on the original in-sample period, and it is already irrelevant to a 2015-2026 measurement that post-dates both publication and the original sample. The 58% post-publication decline is the part that actually applies to our sample, and it is already embedded in what we measure. Multiplying a fresh post-publication estimate by 0.74 therefore corrects for a bias the sample does not carry. The more useful use of the literature is as a benchmark and as a prior on whether the true large-cap drift is near zero, not as a multiplier.

Recommendation (confidence in direction: moderate-high; in the specific replacement number: low):
1. Drop the 0.74 multiplier on the point estimate. Retention = 1.0 for the measured drift, raw SE unchanged. The measured spread is already a post-publication number.
2. Do not scale the SE to match a haircut. If a shrinkage toward zero is wanted, put it in an explicit prior (see the last section), not in a one-off multiplier.
3. Report the literature-implied benchmark alongside: retention of about 0.42 of the originally published magnitude (McLean-Pontiff post-publication remainder, cross-predictor average, not PEAD-specific), and a near-zero expectation for large caps (Martineau, draft text).

## McLean and Pontiff (2016), Journal of Finance 71(1), 5-32

Status: **[READ]** from the JF text (local copy of the published-version PDF that the search returned at gwern.net). The author-version working paper (2013 drafts at ivey.uwo.ca and bocconi.eu) was also extracted but uses 82 predictors and different numbers; do not cite it for the figures below.

Verbatim from the abstract **[READ]**: "We study the out-of-sample and post-publication return predictability of 97 variables shown to predict cross-sectional stock returns. Portfolio returns are 26% lower out-of-sample and 58% lower post-publication. The out-of-sample decline is an upper bound estimate of data mining effects. We estimate a 32% (58%-26%) lower return from publication-informed trading."

Key numbers, all **[READ]** (Section II.C, Table II):
- In-sample mean long-short return across the 97 predictors: 0.582% per month (Table I; 58.2 bps).
- Column (1), full sample of 97 predictors, predictor fixed effects, FGLS standard errors (contemporaneous cross-correlation):
  - Post-sample (pre-publication) coefficient: -0.150 (SE 0.077), i.e. 15.0 bps, which is a 26% decline relative to the in-sample mean. Stars in the table: ***.
  - Post-publication coefficient: -0.337 (SE 0.090), i.e. 33.7 bps, a 58% decline. Stars: ***.
- Column (2), 85 predictors (drops 12 with in-sample t below 1.5): post-sample -0.180 (SE 0.085), post-publication -0.387 (SE 0.097).
- Column (3), interactions with in-sample mean: S x Mean -0.532 (SE 0.221); P x Mean -0.548 (SE 0.178).
- Column (4), interactions with in-sample t-stat: S x t -0.061 (SE 0.023); P x t -0.063 (SE 0.018). Decay is larger for predictors with higher in-sample t-stats.
- Null tests (p-values): S = P 0.024; P = -1 x mean 0.000 (full decay rejected); no decay rejected.
- Statistical-bias decomposition **[READ]**: the authors state the post-sample coefficient is an upper bound on statistical bias, since some traders learn before publication. Pure bias would give equal post-sample and post-publication coefficients of -0.582; they interpret -0.150 as the bias-plus-pre-publication piece and the extra -0.187 (post-publication minus post-sample, roughly 32 points) as the publication effect. Their text: "a lower bound on the publication effect of about 32%".
- Time trend and FE robustness (Table III, **[READ]**): post-publication coefficients between -0.258 and -0.362 across specifications, including time fixed effects. The text reports a 53% drop in one specification.

Event predictors **[READ]** (Section II.E, Table IV):
- MP's four categories are Event (share issues, analyst recommendation changes, unexpected R&D increases), Market, Valuation, Fundamental. The text does not name an earnings-surprise or PEAD predictor; a case-insensitive search of the full text finds no "surprise", "SUE", or "announcement" predictor. Analyst forecast revisions and accruals appear only as examples of other predictors.
- Table IV column 2: Event P x Event = +0.105 (SE 0.091); the sum Event + P x Event = 0.007, p = 0.922. Post-publication decline for event predictors is not statistically different from the rest. This does not isolate earnings-announcement predictors.
- Conclusion: **MP do not report a PEAD-specific decay number.** Any PEAD decay has to come from Martineau, Chordia et al., or our own data.

Large caps, liquidity, arbitrage channel **[READ]** (Section II.F, Table V; II.G, Table VI):
- Costly-arbitrage index and individual measures (size rank, spreads, dollar volume, idiosyncratic risk, dividend dummy) are tested as interactions with the post-publication dummy, using in-sample stock-level averages. Stated expectation: predictors concentrated in larger, more liquid, lower-idiosyncratic-risk stocks should decay more. Five of six sums have the expected sign and five are significant (Table V, text).
- Idiosyncratic risk is the only trait with a significant in-sample slope in the expected direction; the post-publication interaction is -0.047 (SE 0.554). The paper's abstract says returns are higher post-publication for portfolios concentrated in high-idiosyncratic-risk and low-liquidity stocks, which is the costly-arbitrage direction. The body text's wording on this point reads ambiguously; the abstract is the cleaner statement.
- Size, spreads: post-publication interactions have expected signs but are insignificant per the text.
- Trading activity (Table VI, **[READ]** text): post-publication trading volume up 18.7% and dollar volume up 9.7% (log coefficients); variance down 6.5%. Short-interest difference between short and long sides is tested (the coefficient was not checked against the table in this pass).
- Sample: returns from January 1926 with a monthly time index (Table III), short interest 1976-2013 (text).

What applies to a post-publication sample: **[READ]** the 26% is a bound on statistical bias inside the original sample; the 58% is the post-publication decline relative to the in-sample mean. A sample that starts after publication already contains the 58%. The 26% is not an extra haircut on a fresh 2015-2026 estimate.

Caveats:
- Averages across 97 heterogeneous predictors, equal-weighted, long-short quintile spreads, mostly 1926-2013 data. Not large-cap-specific, not earnings-specific, not a cross-sectional demeaned spread like ours.
- Predictor-level, not event-level. Large-cap results are inferred from the size-interaction tests, not from a large-cap split.

## Martineau (2022), "Rest in Peace Post-Earnings Announcement Drift", Critical Finance Review 11(3-4), 613-646 (DOI 10.1561/104.00000122 per search)

Status: **[READ]** from the CFR working draft PDF (header reads "CFR (draft)"; the copy at cfr.ivo-welch.info; a SocArXiv version z7k3p is 2021). Published-version page numbers and any changes to the tables are **not** checked.

Abstract, verbatim **[READ]**: "For large stocks, PEAD have been non-existent since 2006 but has only disappeared recently for microcap stocks." Also: "since 2006, I show, analyst earnings surprises fail to positively predict post-announcement returns over 60 days for all-but-microcap stocks, and since 2016 for microcap stocks."

Definitions **[READ]**: "all-but-microcap" = market cap above the NYSE 20th percentile; microcap = below. Sample 1 January 1984 to 31 December 2019 (analyst surprise); 1973-2019 for random-walk surprises.

Table 3, Panel B (BHAR[2,60] on analyst-surprise decile rank, firm and year-quarter FE, clustered by firm and year-quarter) **[READ]**:
- All-but-microcap, full sample: 0.002*** (SE 0.000)
- All-but-microcap: 1984-1990 0.003***; 1991-1995 0.003***; 1996-2000 0.001 (SE 0.001); 2001-2005 0.002** (SE 0.001); 2006-2010 -0.001 (SE 0.002); 2011-2015 0.000 (SE 0.001); 2016-2019 -0.002** (SE 0.001).
- Microcap: full 0.004***; 2006-2010 0.003*** (SE 0.001); 2011-2015 0.003*** (SE 0.001); 2016-2019 0.002 (SE 0.001).

Table 3 Panel A (BHAR[0,1]): announcement-day responsiveness rises from 0.002 (1984-1990) to 0.012 (2016-2019) for all-but-microcap (R2 1.7% to 11.7%).

Figure 7 text **[READ]**: "Since 2011, the only suggestive evidence of PEAD is for microcap stocks over the 2 to 5-day horizon ... approximately 0.001 ... For the remaining daily intervals, the coefficients are not statistically significant. I conclude in recent years there is no evidence of prolonged persistence price drifts following earnings announcements across all NYSE size quintiles."

Caveats:
- Measure is a rank-based coefficient on decile rank, not a long-short percent spread. Units are not directly comparable to our demeaned percent spread without conversion.
- Analyst-surprise and random-walk surprise results differ in sample and power; random-walk surprises in Table 4 show the same direction but a noisier measure. Not reviewed in full here.
- Sample ends 2019, so it does not cover 2020-2026, which overlaps most of our window.
- "All-but-microcap" is a broader group than the S&P 500. S&P 500 names are inside it, so the result applies a fortiori, but the group is not a clean large-cap split.
- Secondary (search snippet, not read): a UCLA Anderson Review brief says two 2025 papers accepted for publication dispute Martineau's conclusion, and a Subrahmanyam working paper attributes the disagreement mainly to research design. **[SEARCH]** Not verified.

## Chordia, Subrahmanyam and Tong (2014), Journal of Accounting and Economics 58(1), 41-58

Status: **[SEARCH]** and **[ABSTRACT-level]** only. Full text fetch failed (core.ac.uk returned 403; cesifo PDF returned an error page). The following is from search snippets and an Emory research-spotlight summary, not the paper.
- Search snippet quote: "the majority of the anomalies have attenuated and the average returns from a portfolio strategy based on prominent anomalies have approximately halved after decimalization." **[SEARCH]**
- Mechanism proxies (Emory summary, **[ABSTRACT-level]**): decimalization (tick size), hedge-fund AUM, short interest, aggregate share turnover.
- The Emory summary names momentum, reversals and accruals as examples and does not mention earnings announcement or PEAD. Whether PEAD is in the 2014 sample is **unknown**.
- Later challenge (2019, Auer and Rottmann, Journal of Economics and Business, search snippet **[SEARCH]**): US evidence "not fully robust" in an international 21-market sample.

## Green, Hand and Zhang (2017), Review of Financial Studies 30(12), 4389-4436

Status: **[ABSTRACT-level]** via the IDEAS abstract summary. Full text is subscriber-only.
- 94 characteristics tested jointly in Fama-MacBeth regressions. For non-microcap stocks, 1980-2014, 12 characteristics are reliable independent predictors.
- "Predictability sharply fell in 2003," leaving two independent characteristics after that date.
- Outside microcaps, hedge returns from characteristic-based predictability "have been statistically indistinguishable from zero since 2003."
- Gap: the abstract summary does not say whether an earnings-surprise (SUE) characteristic was among the 94 or among the survivors. Not confirmed.

## Jacobs and Muller (2020), Journal of Financial Economics 135, 213-230

Status: **[ABSTRACT-level]** via the University of Duisburg-Essen faculty page (summary, not the full abstract).
- 241 anomalies, 39 stock markets, more than two million anomaly country-months, DOI 10.1016/j.jfineco.2019.06.004.
- The US is the only country with a reliable post-publication decline in long-short returns. Authors argue barriers to arbitrage segment markets and that anomalies more often reflect mispricing than data mining.
- Earnings-specific results: not available in the summary. Gap.

## Is the true expected large-cap PEAD near zero?

Evidence in favour (all for the US, all from the sources above):
- Martineau (draft, **[READ]**): all-but-microcap analyst-surprise coefficient on 60-day drift is insignificant from 2006 on, with point estimates -0.001 to 0.000 in 2006-2015 and -0.002 significant at 5% in 2016-2019.
- Jacobs and Muller (**[ABSTRACT-level]**): the US is the one market showing a reliable post-publication decline.
- Green, Hand and Zhang (**[ABSTRACT-level]**): non-microcap characteristic premia are indistinguishable from zero since 2003 (not PEAD-specific).
- Chordia et al. (**[SEARCH]**): broad attenuation for prominent anomalies.

Evidence against or qualifying:
- Martineau's own microcap result (2011-2015 and 2016-2019 partial) and the 2025 papers reported second-hand **[SEARCH]** suggest the question is contested.
- The sample period question: Martineau stops in 2019; our window to 2026 is untested here.

Reading: it is plausible that the expected 60-session post-2006 large-cap analyst-surprise drift is close to zero. That is a reason to think the measured spread may come in small. It is not a reason to multiply the measured number by a factor. The measured spread and its own SE are the test of whether it is near zero.

## Retention factor: what each number means

| Quantity | Value | Applies to our sample? |
|---|---|---|
| MP out-of-sample decline (pre-publication, post-original-sample) | 26% | No. It bounds data-mining bias in the original sample; a 2015-2026 estimate is not subject to it. |
| MP post-publication decline | 58% | Already in the measured data. Do not apply again. |
| MP publication-informed trading | 32% | Already in the measured data. |
| Retention relative to original published magnitude | 42% (= 1 - 0.58) | Yes, as a benchmark: compare measured drift to 0.42 x original PEAD magnitude. |
| Current 0.74 | 1 - 0.26 | No. It removes a bias the sample is not exposed to and makes the measured drift look artificially large. |

Note that MP's decline is relative to the in-sample mean, and their predictors are long-short quintile spreads. Our measure is a cross-sectional demeaned spread. The comparison is directional, not exact.

## Recommended treatment

1. Retention = 1.0 on the measured drift. Keep the raw SE. Document that the sample is post-publication, so the MP bias term does not apply.
2. Benchmark line in the study: "literature-implied retention vs original PEAD magnitude about 0.42 (MP, cross-predictor average, not PEAD-specific); large-cap expectation near zero (Martineau, draft)."
3. If a prior-based shrinkage is kept, do it as a posterior with an explicit prior mean near zero and a prior SD from the cross-predictor spread, which widens the posterior interval rather than shrinking the SE. Do not multiply the point estimate alone.
4. Confidence: high that 0.74 double-counts or mis-specifies the bias for a post-publication sample. Moderate that large-cap PEAD is near zero (Martineau's draft, single-source, sample to 2019). Low on any exact replacement number, because MP has no PEAD-specific decay and the earnings-specific literature here is partly unread.

## Gaps

- MP earnings-specific number: not reported in the text (no PEAD or SUE predictor in the 97). Gap.
- MP large-cap split: only size-interaction tests, no large-cap-only portfolio numbers. Gap for an exact large-cap figure.
- Chordia et al.: full text not obtained (403 and error pages). Their PEAD coverage is unknown.
- Green, Hand and Zhang: SUE status not in abstract. Gap.
- Jacobs and Muller: sample detail and earnings-specific results not obtained. Gap.
- Martineau: draft only; published Critical Finance Review version not checked; 2020-2026 not covered.
- The 2025 papers disputing Martineau: seen only in a search snippet; not read.
- Whether the study's 2015-2026 S&P 500 sample overlaps the Martineau 2006-2019 window in a way that makes it non-independent: not analysed.

## Sources

- McLean, R. D. and Pontiff, J. (2016), JF 71(1), 5-32. Full text read from local copy of the published PDF (gwern.net). Abstract also at ideas.repec.org (no abstract shown there). SSRN: papers.ssrn.com/sol3/papers.cfm?abstract_id=2156623
- Martineau, C. (draft), "Rest in Peace Post-Earnings Announcement Drift", CFR draft at cfr.ivo-welch.info/published/papers/martineau2021rest.pdf (read locally). Published: nowpublishers.com/article/Details/CFR-0122; SocArXiv ideas.repec.org/p/osf/socarx/z7k3p.html
- Chordia, T., Subrahmanyam, A., Tong, Q. (2014), JAE 58(1), 41-58. Record: ink.library.smu.edu.sg/lkcsb_research_smu/180 (fetch returned empty); Emory summary: goizueta.emory.edu/research-spotlight/increased-trading-activity-and-declining-returns
- Green, H., Hand, J., Zhang, X. F. (2017), RFS 30(12), 4389-4436. Abstract summary: ideas.repec.org/a/oup/rfinst/v30y2017i12p4389-4436..html
- Jacobs, H. and Muller, S. (2020), JFE 135, 213-230. Summary: fin.wiwi.uni-due.de/forschung/publikationen/anomalies-across-the-globe-once-public-no-longer-existent-14591/

Scratch extractions of the PDFs are in /private/tmp/claude-501/s/008950059050/scratchpad/pead/ (mp2016.txt, martineau.txt, mp_wp.txt).
