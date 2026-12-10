# PEAD benchmark choice under current-constituent survivorship

Status: partial. Primary fund-provider and S&P DJI pages were unreachable (Invesco pages returned navigation only; S&P DJI PDFs returned HTTP 403). Figures below are marked by how they were obtained: **[abstract]** = read in a search-result abstract or snippet, **[secondary]** = quoted by a third party, **[recalled]** = from memory, not verified this session. Where a figure is not in that list, it was not obtained.

## (a) Survivorship and look-ahead bias in current-constituent backtests

### Takeaway
No published study I could reach quantifies the bias from using today's S&P 500 members for an event study. The mechanism is clear and the direction is known (bullish-surprise names are over-represented; bad-news names that were later dropped are missing). The closest quantified evidence is mutual-fund survivorship (Elton-Gruber-Blake 1996, Brown et al. 1992), which is a different population, and an emerging-market small-cap index example.

### Cited Findings
- Brown, Goetzmann, Ibbotson, Ross (1992), "Survivorship Bias in Performance Studies," RFS 5(4): 553-580. The bias creates apparent predictability in the return-volatility relation in a truncated sample; under a single-period survival rule the bias is constant, multi-period rules change the picture. [abstract] https://ideas.repec.org/a/oup/rfinst/v5y1992i4p553-80.html ; description of the constant-bias result from Carhart, Carpenter, Lynch, Musto (2002) https://terpconnect.umd.edu/~wermers/ftpsite/FAME/carhart_carpenter_lynch_musto.pdf
- Elton, Gruber, Blake (1996), "Survivorship Bias and Mutual Fund Performance," RFS 9(4): 1097-1120. Follows all funds alive at end-1976 (Wiesenberger cohort); attrition is driven by poor performance, so survivors' returns are inflated. The bias magnitude is in the full text (JSTOR), which I could not read, so I have no number. [abstract] https://ideas.repec.org/a/oup/rfinst/v9y1996i4p1097-1120.html
- A commonly cited figure for US mutual-fund survivorship is about 0.9% a year of fund alpha. It is from a Wikipedia summary, not the primary paper, and it measures funds, not index backtests. [secondary] https://en.wikipedia.org/wiki/Survivorship_bias
- Emerging-market analogue: on India's NIFTY Smallcap 250, a backtest on today's constituents gave 26.17% a year (Sharpe 1.16) vs 21.23% (Sharpe 1.06) using the full historical universe of 1,437 stocks, a gap of about 5 pp a year. The backtest excluded 1,185 of the 1,437 names, which is 82.5%. This is a small-cap, non-US index with heavy churn. [abstract/snippet] https://arxiv.org/pdf/2603.19380
- Churn figure: a Norgate-based note reports the S&P 500 index held 858 constituents 19 years earlier and that the current list has 656 names. This is not a bias estimate, but it shows how much of the historical universe a current-member sample drops. [secondary, unverified] the originating page was not identified in the search results, so cite nothing from this line until the source is found
- Chen, Noronha, Singal (2004), "The Price Response to S&P 500 Index Additions and Deletions: Evidence of Asymmetry and a New Explanation," JF 59(4): 1901-1929. Additions show a permanent price increase; deletions show no permanent decline. Their explanation is investor awareness. I did not retrieve their return magnitudes. [abstract] https://www.econbiz.de/Record/the-price-response-to-s-p-500-index-additions-and-deletions-evidence-of-asymmetry-and-a-new-explanation/10005334684 ; DOI 10.1111/j.1540-6261.2004.00683.x
- Greenwood and Sammon (2025), "The Disappearing Index Effect," JF 80(2): 657-698, DOI 10.1111/jofi.13410. Addition abnormal returns fell from about 7.4% on average in the 1990s to under 1% in recent years (working-paper abstract). The NBER draft (w30748, 2022) reports 3.4% in the 1980s, 7.6% in the 1990s and 0.8% over the past decade. Deletions: about -0.1% in 2010-2020 vs large negatives in the 1990s. Migrations from the S&P MidCap went from about 50% of additions to over 70%. Trading-cost declines are too small to explain the decline. The published and working-paper numbers differ, so cite the JF version for exact values. [abstract, via search snippets] https://papers.ssrn.com/abstract=4294297 ; https://www.nber.org/papers/w30748 (NBER page was unavailable; the PDF link is https://www.nber.org/system/files/working_papers/w30748/w30748.pdf)

### Inferences
- For the current study, the relevant bias is not the general "index-membership" bias but the event-window version: a stock added to the index during the +1 to +60 session window gets an addition price jump that is an excess return relative to the S&P 500. That jump is captured in the sample for stocks that later joined, so the sample's excess return is inflated by roughly P(addition in window) x (addition effect). With the post-2010 addition effect near 0.8% (NBER-draft figure), the contribution is small per event, but it is positive and concentrated in the bullish side, because positive-news firms are the ones being added.
- The pre-inclusion run-up (Chen et al. 2004, Greenwood-Sammon 2025 on migrations) is documented for the 1980s-2000s; the recent decline means the bias from additions is probably small for 2015-2026. The bigger issue is the membership selection itself (see c).
- Bad-news firms that fell out of the index before 2026 are not in the sample. Their post-announcement drift is therefore missing; this biases bear-side excess returns toward zero (understated magnitude), consistent with the observed bear result being weaker than the bull result.

### Gaps
- No published estimate I could reach quantifies the bias in an S&P 500 earnings-event backtest on today's members. Searches for "current constituents survivorship S&P 500 magnitude" returned only generic explainers.
- Elton-Gruber-Blake and Brown et al. magnitudes are not extractable from abstracts. The 0.9% figure is secondary.
- Chen et al. (2004) and Greenwood-Sammon return tables not read in full.

## (b) Equal-weight vs cap-weight gap, 2015-2026

### Takeaway
Over the 10-year windows I could find, the S&P 500 Equal Weight index (and RSP) trailed the cap-weighted S&P 500 by roughly 2.5 to 3.5 pp a year, with the gap driven by mega-cap concentration in 2023-2025 rather than by a size or value premium. S&P DJI says equal weight beat cap weight over its full live history (over 20 years); the 2015-2026 window is the reverse. I could not obtain a primary annual total-return series, so these numbers are secondary and have mixed end dates.

### Cited Findings
- Invesco product page, 10-year annualised, through 30 June 2025 (as shown in search snippet, not fetched): RSP NAV 10.45; S&P 500 Equal Weight index 10.70; S&P 500 index 13.65. [abstract/snippet] https://www.invesco.com/us/financial-products/etfs/product-detail?ticker=RSP
- Schwab (Morningstar data), 10-year NAV annualised through 31 March 2026: RSP +11.2% vs S&P 500 total return +14.2%. [secondary] https://www.schwab.wallst.com/Prospect/Research/etfs/summary.asp?symbol=RSP
- ChartRow, 10-year annualised through 2 July 2026: RSP about +12.2%. [secondary, third-party calc] https://chartrow.com/quote/rsp/trailing-returns
- Motley Fool, 10-year through 30 April 2024: RSP 10.06% vs Vanguard S&P 500 ETF (VOO) 12.37%. [secondary] https://www.fool.com/investing/how-to-invest/etfs/how-to-invest-in-rsp-etf
- S&P DJI December 2025 dashboard (quoted second-hand): the equal-weight index underperformed the S&P 500 by 6% in 2025. The PDF returned HTTP 403, so this is unverified. https://www.spglobal.com/spdji/en/documents/performance-reports/dashboard-us-equal-weight-sector-2025-12.pdf
- Secondary reports: 2025 about +18% S&P 500 vs about +11% RSP; 2023-2025 cumulative about 86% S&P 500 vs about 43% equal weight. Sources disagree on price vs total return and end dates. [secondary; unverified]
- Chartrow calendar-year RSP total returns (secondary, S&P 500 comparison not retrieved): 2015 about -2.7%, 2016 +14.5%, 2017 +18.5%, 2018 -7.8%. [secondary] https://chartrow.com/sp500-equal-weight/returns
- S&P DJI "Research More Equal Than Others: 20 Years of the S&P 500 Equal Weight Index" (URL in search results) states equal weight beat cap weight over the live history. Not read (HTTP 403). https://www.spglobal.com/spdji/en/documents/research/research-more-equal-than-others-20-years-of-the-sp-500-equal-weight-index.pdf

### Inferences
- The 10-year equal-weight deficit is roughly 2.5-3.5 pp a year (from the snippets above, mixed windows). This is a sample-period effect from mega-cap concentration, not evidence about survivorship.
- Logic for the bias test: the sample's average reporting stock earned +0.67% over the 60-session window versus the cap-weighted index (about 2.7% a year). The cap-weighted index is the wrong control for an equal-weighted average stock, because it carries the concentration drag. Against an equal-weight point-in-time benchmark, the same sample would look less positive. So the equal-weight gap does not explain the +2.7%: the sample beat an index that was itself dragged down by mega-caps. The survivorship inflation would therefore have to be larger than the gap for the sample's excess to be pure bias, which makes the "bias" reading more, not less, plausible. This is an inference from secondary figures and should be re-checked against the primary series.
- The S&P 500 Equal Weight index is constructed with point-in-time membership and quarterly rebalancing (S&P DJI methodology, recalled, not verified this session). It is therefore a survivorship-free control for "average constituent" returns in a way that today's member list is not. That is the reason to use it, not the size premium argument.

### Gaps
- No primary annual total-return series (SPX and SPXEW/RSP) for 2015-2025 was obtained. Invesco, S&P DJI and fund pages returned navigation only or HTTP 403.
- Price vs total return and end dates conflict across sources; do not mix them in a single number.
- The S&P 500 EW vs cap gap over the 60-session event windows used in the study is not computed here; the decade-level gap is not a window-level number.

## (c) Benchmarks used in the PEAD literature; is cross-sectional demeaning survivorship-neutral?

### Takeaway
The literature uses size-matched or characteristic-matched benchmarks (DGTW 1997, Bernard-Thomas 1989) or a matched-portfolio drift (Livnat-Mendenhall 2006), and it generally estimates drift from the whole universe of listed firms, not from an index-member list. Subtracting the same-quarter average reporting stock removes common time shocks and a uniform level bias, but it does not remove differential survivorship across deciles. It therefore cannot give an unbiased index-hedged expected excess return for a decile, and it likely overstates the bull side and understates the bear side.

### Cited Findings
- Daniel, Grinblatt, Titman, Wermers (1997), "Measuring Mutual Fund Performance with Characteristic-Based Benchmarks," JF 52(3): 1035-1058. Characteristic benchmarks built from size, book-to-market and momentum quintiles. This is a fund-evaluation method, not a PEAD method; I did not confirm any PEAD application in the snippets. [abstract] https://ideas.repec.org/a/bla/jfinan/v52y1997i3p1035-58.html
- Chordia and Shivakumar (2006), "Earnings and Price Momentum," JFE 80(3): 627-656. Earnings momentum subsumes price momentum; the earnings-surprise zero-investment return is linked to future macro activity. [abstract/snippet] https://ideas.repec.org/a/eee/jfinec/v80y2006i3p627-656.html
- Livnat and Mendenhall (2006), "Comparing the Post-Earnings Announcement Drift for Surprises Calculated from Analyst and Time Series Forecasts," JAR 44(1): 177-205. Abstract confirms drift is larger for analyst-followed firms; the benchmark design is not in the snippets. [abstract] https://ideas.repec.org/a/bla/joares/v44y2006i1p177-205.html
- Bernard and Thomas (1989, JAR; recalled, not retrieved this session): size-adjusted or size-decile benchmark returns. [recalled] The 1990 date in one snippet is probably the JAR 1990 Supplement version; check before citing.
- Frazzini, Israel, Moskowitz (AQR, SSRN 3229719, "Trading Costs"): live-trade estimate of annual costs on the S&P 500 of 4.81 bps, close to the Vanguard 500 Index Fund's observed tracking drag. Short selling costs 0.6 bps more than long selling, not significant. Authors are at AQR, the firm whose data is used; treat as self-reported. Publication venue (JFE) not verified in snippets. [abstract] https://papers.ssrn.com/abstract=3229719

### Inferences
- Demeaning arithmetic: the decile's index-relative excess equals (decile minus average reporting stock) + (average reporting stock minus index). For the study: bulls 0.73 + 0.67 ≈ 1.40 (vs 1.47 reported directly, small rounding/window differences); bears -0.48 side-signed implies roughly +0.19 vs index (vs +0.24 reported). The two routes are consistent, so the demeaning is not hiding a large arithmetic error, but both routes share the same survivorship problem.
- Demeaning cancels a bias that is equal across deciles. It does not cancel differential bias. Under the usual story, positive-surprise firms are more likely to be added to the index (pre-inclusion run-up, greater survival), while negative-surprise firms are more likely to be dropped and so are missing. The bull decile is therefore inflated, and the bear decile is understated. The demeaned +0.73% is an upper-biased bull estimate; the -0.48% side-signed bear estimate is a lower-biased bear estimate.
- The best survivorship-neutral estimate is therefore a point-in-time universe, not a demeaned current-member sample. Options in order of preference: (1) all listed US common stocks (CRSP) with DGTW-style size/book-to-market/momentum matched controls; (2) S&P 500 point-in-time membership as of each announcement date, with the S&P 500 Equal Weight index as a second control; (3) current members with a demeaned benchmark only as a sensitivity check.

### Residual bias (what to report)
- Differential survivorship by decile: bulls up, bears down (direction from the mechanism; magnitude not quantified in the literature I found).
- Event-window addition effect: small after 2010 per Greenwood-Sammon (about 0.8% per addition in the NBER draft), but concentrated in the bull side.
- Delisting and bankruptcy: stocks that fell out of the index through distress are absent. This is the largest bear-side issue and is not solved by the S&P 500 point-in-time list alone; it needs CRSP delisting returns.

### Gaps
- Bernard-Thomas 1989 and Livnat-Mendenhall 2006 benchmark design not read in full.
- No paper found that quantifies differential survivorship by surprise decile for S&P 500 members.

## (d) Recommended rule and confidence

### Takeaway
Do not use today's S&P 500 membership as the event universe. Use point-in-time S&P 500 membership (as of each announcement date), measure excess return against the S&P 500 total-return index, and cross-check against a DGTW-style matched control drawn from all listed US stocks. Report the demeaned figures only as a sensitivity check and label the bull side as upper-biased and the bear side as lower-biased.

### Cited Findings
- Rule inputs are as described in (a)-(c). Confidence on direction of each bias is supported by the mechanism and by the disappearing-index-effect literature; confidence on magnitude is low because no S&P 500 event-study magnitude was found.

### Inferences
- Confidence (direction of bias): moderate-high. The bull-side inflation and bear-side understatement follow from who stays in the index.
- Confidence (magnitude, and whether the +2.7% a year is mostly bias): low. Secondary EW-vs-cap figures cannot settle it; a point-in-time rerun is the only way to measure it.
- Confidence (the 0.8% addition-effect figure applies to 2015-2026 additions): moderate; from the NBER draft and the JF abstract, versions differ.

### Gaps
- Magnitudes for S&P 500 survivorship in an event study were not found in the literature I could reach.

## (e) Trading costs (secondary)

### Takeaway
Costs for a large-cap S&P 500 position are small. The only quantified source I could read gives an annual implementation cost on the S&P 500 of about 4.8 bps (AQR, self-reported). I did not obtain a round-trip effective-spread or price-impact figure from a primary source for a retail-size order.

### Cited Findings
- AQR live-trade cost estimate: 4.81 bps a year on the S&P 500; short-sell premium 0.6 bps (not significant). [abstract] https://papers.ssrn.com/abstract=3229719
- Novy-Marx and Velikov (2016), "A Taxonomy of Anomalies and Their Trading Costs," RFS 29(1): 104-147, NBER w20721. Costs reduce profitability and significance in every case; strategies with turnover below about 50% a month generate significant net spreads when designed to mitigate costs; buy/hold spreads are the most effective mitigation. No bps numbers read. [abstract] https://www.nber.org/papers/w20721
- D'Avolio (2002), "The Market for Borrowing Stock," JFE 66(2-3): 271-306. Aggregate borrow is cheap; a later quote says at most 9% of stocks had fees above 1% a year, and these specials averaged 4.3% a year. Large-cap breakdown not read. [secondary] https://www.aqr.com/Insights/Research/Journal-Article/The-Market-for-Borrowing-Stock?aqrPDF=1
- A Lamont NBER paper (secondary mention): most large caps are cheap to short, but some large caps become temporarily expensive. [secondary]

### Inferences
- For a long-only or long-short index-hedged PEAD position in large caps, round-trip costs are plausibly low single-digit bps per trade, but this is not sourced. Borrow is cheap for most large caps except during specials; the 4.3% mean special fee applies to a small minority.

### Gaps
- No primary effective-half-spread or price-impact number for S&P 500 names was obtained. Any figure I would give from memory is unverified.
- Frazzini-Israel-Moskowitz 4.81 bps is an annual figure for a passive index-tracking implementation, not a round-trip figure for a 60-session event position.

## Sources not reached
- S&P DJI performance dashboards and factsheets (HTTP 403).
- Invesco and Vanguard fund pages (navigation only).
- NBER full text for Greenwood-Sammon (page unavailable).
- JSTOR full text for Elton-Gruber-Blake (not read).
