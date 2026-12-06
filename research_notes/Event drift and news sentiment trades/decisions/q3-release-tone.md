# Q3: Does earnings press-release tone predict drift beyond SUE?

Research date: 2026-12-05.

## Answer

Yes in 1997-2007 broad samples, but the sign depends on how tone is measured, and the effect is weak or absent in large caps and recent years.
- **Unexpected tone** (tone relative to the firm's own norm) drifts in the same direction.
- **Abnormal tone** (tone not explained by fundamentals) reverses.
- **Raw tone level** has no clean prior.

The planned FM/NW design is sound; the tone variable should be changed. For S&P 500 2015-2026 the honest prior is a null or small effect.

Confidence: high on the 1997-2007 findings; moderate on "weak in large caps and recent years" (one size split, plus indirect evidence).

## Evidence

| Paper | Sample | Tone measure | Horizon and magnitude | Design |
|---|---|---|---|---|
| Davis, Piger & Sedor (2012, CAR 29(3):845-868) | ~23,000 quarterly releases, 1998-2003, full text | Diction net optimism | Short-window announcement reaction and future ROA only; **no drift test** | Pooled OLS with SUE control |
| Demers & Vega (2008, Fed IFDP 951; unpublished) | 14,649-20,899 quarterly releases, 1998-2006, full text | Diction / GI net optimism, *unexpected* (surprise) component | CAR[+2,+62] size/BM-adjusted. Joint top-minus-bottom tercile (SUE and tone both): small caps +4.10%, mid +2.10%, **large (size deciles 9-10) +0.83%, n.s.**. SUE alone in large caps: +0.72%, n.s. | Pooled OLS, SEs clustered by firm and calendar quarter; tercile hedge portfolios |
| Huang, Teoh & Zhang (2014, TAR 89(3):1083-1113) | 18,436 *annual* releases, 1997-2007, full text | LM 2011 lists, (pos-neg)/words, negation-adjusted; *abnormal* tone = residual on fundamentals | Decile rank scaled 0-1: CAR[-1,+1] **+0.74%** (t=2.77); CAR[+2,+61] **-2.44%** (t=-2.42); CAR[+2,+121] **-4.70%** (t=-2.95). That is a **reversal**, not a continuation | Pooled OLS on scaled decile ranks (Bernard-Thomas style) with RSUE and accruals controls; two-way clustering by firm and year |
| Feldman, Govindaraj, Livnat & Segal (2010, RAST 15(4)) | 10-Q/10-K MD&A | Tone *change* vs firm's prior filing | Partly explains PEAD | **Fama-MacBeth over 51 quarters** |
| Price, Doran, Peterson & Bliss (2012, JBF 36(4)) | Conference calls | Q&A tone | Dominates SUE over 60 days | (see `non_earnings_event_drifts.md`) |
| Meursault, Liang, Routledge & Scanlon (2023, JFQA 58(6):2299-2326) | Calls, 2010-2019 | ML text surprise | Text drift larger than PEAD, even when classic PEAD ~0. **An LM negative-word strategy "does not produce alpha"** | Quintile portfolios, FF5+mom alpha |
| Wu et al. (2025, ICAIF; conference paper) | 134k releases, 2006-2023 | FinBERT on **first 512 tokens** | Release content about as informative as SUE for the announcement-day return; **fully priced by the market open** | OOS regressions |
| Martineau (2022, CFR 11(3-4)) | CRSP | SUE | Classic PEAD essentially zero in large caps by ~2006 | Portfolio sorts |

Takeaways:
- Every press-release tone drift result is from 1997-2007 and from all-cap samples.
- The only size split (Demers-Vega) shows nothing in the top two size deciles. Our whole universe sits there.
- Post-2010 work finds dictionary tone (LM) carries no drift alpha. Only ML text surprises still drift.

## Is the planned design sound?

**Fama-MacBeth with Newey-West 2 lags: yes.**
- Feldman et al. (2010) use exactly FM over quarterly cross-sections.
- drift_60 is about one quarter long, so it overlaps adjacent quarterly cohorts. NW with 1-2 lags covers that.
- With ~44 quarters, report the number of quarters and the share of quarters with a positive coefficient.

**Percentile ranks scaled 0-1, computed within each quarter: yes.** This is standard (HTZ; Bernard-Thomas). The coefficient reads as a top-minus-bottom return.

**Tone variable: change it.**
- Raw LM tone is highly persistent within a firm (house style and boilerplate), so a cross-sectional rank mostly sorts firms by writing style.
- The literature that finds same-sign drift uses *unexpected* tone: Demers-Vega's surprise; Feldman et al.'s change.
- Fix: primary = tone minus the firm's own mean tone over its previous 4 releases (ΔTONE), ranked each quarter.
- Test the coefficient **two-sided**, because HTZ predict a negative sign for the discretionary part.
- Optional secondary: HTZ-style abnormal tone (residual of tone on SUE, the announcement return, size, B/M, volatility).

**Controls (robustness only):**
- Add CAR[-1,+1]. This tests whether tone predicts drift beyond what the announcement already priced.
- Add log size.

Market-adjusted returns are acceptable inside the S&P 500. Rank regressors limit outlier influence.

## Lead 400 words vs full release

Defensible as primary if fixed in advance; run the full narrative as robustness.
- **For the lead:**
  - The headline, summary paragraph and CEO quote are where managers put spin, and where investors with limited attention look. Huang, Nekrasov & Teoh (TAR 2018, "Headline salience...") find headline content affects the announcement reaction and causes a 60-day reversal.
  - The best recent text model (FinBERT) reads only the first 512 tokens, about 400 words.
  - Truncating also drops the safe-harbor boilerplate and financial tables at the end of EX-99.1. That boilerplate is dense in LM-negative words ("risk", "uncertainties", "loss") and adds noise to full-text tone.
- **Against the lead:** every published press-release tone result (DPS, DV, HTZ) used the full release, so a lead-only result is not a direct replication.
- **Robustness:** full narrative text, with tables and the forward-looking-statements section removed.

Henry & Leone (2016, TAR 91(1)) find that simple equal-weighted, domain-specific word counts (LM or Henry lists) work as well as more complex methods. LM is a fine choice.

## Sources
- Davis, Piger & Sedor 2012 — [EconPapers](https://econpapers.repec.org/RePEc:wly:coacre:v:29:y:2012:i:3:p:845-868)
- Demers & Vega 2008 — [Fed IFDP 951 PDF](https://federalreserve.gov/PUBS/ifdp/2008/951/ifdp951.pdf) (Tables 5A, 6A, 6B)
- Huang, Teoh & Zhang 2014 — [SSRN-era PDF](https://bpb-us-e2.wpmucdn.com/sites.uci.edu/dist/e/360/files/2012/08/Tone-Management.pdf) (Tables 7-8); DOI 10.2308/accr-50684
- Huang, Nekrasov & Teoh, headline salience — [working paper PDF](https://bauer.uh.edu/departments/accy/research/documents/Teoh-paper.pdf)
- Feldman et al. 2010 — [ResearchGate](https://www.researchgate.net/publication/225910556_Management's_tone_change_post_earnings_announcement_drift_and_accruals_Review_of_Accounting_Studies_154_915-953)
- Price et al. 2012 — [IDEAS](https://ideas.repec.org/a/eee/jbfina/v36y2012i4p992-1011.html)
- Meursault et al. 2023 — [Philadelphia Fed WP 21-07](https://www.philadelphiafed.org/-/media/FRBP/Assets/working-papers/2021/wp21-07.pdf); [IDEAS](https://ideas.repec.org/a/cup/jfinqa/v58y2023i6p2299-2326_1.html)
- Wu, Akin, Martineau, Grégoire & Veneris 2025 — [arXiv 2509.24254](https://arxiv.org/pdf/2509.24254)
- Martineau 2022 — [IDEAS](https://ideas.repec.org/a/now/jnlcfr/104.00000122.html)
- Henry & Leone 2016 — [Kellogg](https://www.kellogg.northwestern.edu/academics-research/research/detail/2016/measuring-qualitative-information-in-capital-markets-research/)

Not verified: the exact DPS coefficients (abstract only); the published RAST and TAR tables (working-paper versions read instead); whether the published headline-salience version keeps the 60-day reversal magnitude.
