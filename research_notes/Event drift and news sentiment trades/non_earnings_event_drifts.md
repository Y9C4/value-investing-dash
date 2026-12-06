# Post-event drift after non-earnings corporate announcements (US equities): a catalogue of PEAD analogues

Scope note: drift after events other than EPS surprises, for use as extra "drift types" in a dashboard that already trades PEAD with option spreads. All numbers are from the cited paper's own sample unless stated otherwise. "CZ SignalDoc" means the Chen & Zimmermann Open Source Asset Pricing signal documentation file (https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv, downloaded 2026-12-05). Its "Return" column is the original paper's long-short (or long-minus-benchmark) return, which I read as % per month. That reading fits the annual figures (DivOmit 0.92%/mo is about 11%/yr, matching MTW's -11.0%), but the file does not state the unit. Its "OP t" is the t-stat in the original paper.

## Q1. Which event types have documented post-announcement drift, and how big is it? (catalogue)

### Takeaway
Classic event studies from 1984 to 2006 document drift after analyst forecast revisions and recommendation changes, dividend initiations and omissions, buybacks, SEOs, insider buys, credit downgrades, splits, revenue surprises, management guidance and conference-call tone. The cleanest and best replicated are analyst EPS revisions, revenue surprises, dividend omissions and credit downgrades. The long-horizon "corporate finance" drifts (buybacks, SEOs, splits, index inclusion) have largely vanished in post-2000 data.

### Cited Findings

**Comparison table (raw material; each row is sourced in the bullets below)**

| Event | Drift direction | Magnitude and window | Sample (paper year) | Survives post-2000? | Signal type |
|---|---|---|---|---|---|
| Analyst EPS forecast revision (REV6) | same sign as revision | OP t = 4.07 (regression, 6-mo hold) | 1977-1992 (CJL 1996) | CZ: "1_clear", rep quality good; monthly rebalancing needed | continuous |
| Analyst EPS revision (AnalystRevision) | same sign | 0.46%/mo, t = 3.17 | 1975-1980 (Hawkins et al. 1984) | CZ: clear | continuous |
| Recommendation change | same sign; downgrades last longer | buy drift ~1 month, sell drift ~6 months (Womack 1996); CZ: 0.225%/mo | 1985-1998 (Jegadeesh et al. 2004) | drift not different from zero in 2003-2010 (CFA digest) | ordinal / semi-continuous |
| Dividend initiation | up | +7.5% market-adjusted over 12 months; CZ 0.625%/mo, t = 3.37 | 1964-1988 (MTW 1995) | no post-2000 test found | binary (graded by yield) |
| Dividend omission | down | -11.0% over 12 months; CZ 0.92%/mo, t = 6.33 | 1964-1988 (MTW 1995) | no post-2000 test found | binary |
| Open-market buyback | up | +12.1% 4-yr abnormal BHAR; +45.3% for value firms | 1980-1990 (ILV 1995) | gone for 2003-2012 events (Fu & Huang 2016) | binary (graded by % sought, B/M) |
| SEO | down | 5-yr underperformance (Loughran & Ritter 1995) | 1970-1990 | gone for 2003-2012 events (Fu & Huang 2016) | binary (graded by size) |
| Opportunistic insider trades (Form 4) | same sign as trade | 82 bp/mo value-weighted abnormal | 1986-2007 (CMP 2012) | no post-2012 test found | semi-continuous |
| Credit rating downgrade | down | -10% to -14% abnormal in first year; CZ 1.32%/mo, t = 11.04 | Moody's 1970-1997 (DP 2001) | CZ: most of the return is in the first 3 days | ordinal (notches) |
| Credit upgrade | none | no reliable abnormal returns | DP 2001 | n/a | ordinal |
| Stock split | up | drift mainly between announcement and effective date (~40 days) | 1975-1999 | no drift 2000-2011 (Gharghori & Nguyen 2017) | binary |
| S&P 500 addition | up (announcement effect) | 7.4-7.6% in the 1990s, <1% in 2010-2020 | Greenwood & Sammon 2025 | effectively gone | binary |
| S&P 500 deletion | down | -16.6% (1990s), -12.3% (2000s), -0.6% (2010-2020) | Greenwood & Sammon 2025 | effectively gone | binary |
| Revenue surprise (SURGE) | same sign | significant 6-month post-announcement drift; larger when it agrees with SUE | 1987-2003 (Jegadeesh & Livnat 2006) | CZ: clear | continuous |
| Management guidance / warnings | same sign (bad news stronger) | negative abnormal returns for 3 months after warnings | various | smaller drift for credible managers | continuous (vs consensus) |
| Conference-call tone | same sign as tone | tone beats SUE over 60 trading days | Price et al. 2012 | no post-2012 test found | continuous |
| Spinoff (spun-off firm) | up | CZ 2.08%/mo VW, t = 2.43 | 1965-1988 (Cusatis et al. 1993) | CZ: "2_likely", lacks data | binary |
| Exchange switch to NYSE/AMEX | down | CZ 0.455%/mo, t = 3.61 | 1962-1990 (Dharan & Ikenberry 1995) | CZ: clear | binary |
| FDA approval | up on the day | drift mostly a timing artefact (after-close announcements) | NYSE firms (Hamill et al. 2018) | n/a | binary |

**Analyst forecast revisions and recommendation changes**
- CZ SignalDoc lists REV6 (Chan, Jegadeesh & Lakonishok 1996, JF): the 6-month sum of next-quarter consensus EPS revisions scaled by price. Predictability "1_clear", replication quality "1_good", OP t = 4.07, sample 1977-1992. CZ note: "We find only monthly rebalancing works in port sorts." — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- CZ SignalDoc lists AnalystRevision (Hawkins, Chamberlin & Daniel 1984, FAJ): meanest over last month's meanest, 0.46%/mo, t = 3.17, sample 1975-1980, "1_clear" — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- CZ SignalDoc lists AnnouncementReturn (CJL 1996), the earnings-announcement return, at OP t = 9.25, 1977-1992. That is a price-based "surprise" usable for any event type. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- CZ SignalDoc lists ChangeInRecommendation (Jegadeesh et al. 2004, JF): 0.225%/mo, sample 1985-1998, "1_clear". CZ only have IBES recommendations from 1993 but say it "seems to work, and is even mostly monotonic." UpRecomm and DownRecomm (Barber et al. 2001) show t > 8 in 3-day event studies. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- Womack (1996, JF 51(1):137-167) finds significant, systematic gaps between pre-recommendation prices and eventual values for new buy and sell recommendations — [IDEAS](https://ideas.repec.org/a/bla/jfinan/v51y1996i1p137-67.html). A secondary source summarises Womack's drift as about 1 month for buys and about 6 months for sells — [Maynooth paper citing Womack](https://mural.maynoothuniversity.ie/id/eprint/20240/1/2006%20issue%202%20article%208.pdf)
- A CFA Institute digest of a 2016 study says post-revision drift is "insignificantly different from zero during 2003–2010", with transaction costs as the main explanation — [CFA digest](https://rpc.cfainstitute.org/research/cfa-digest/2016/08/can-analysts-pick-stocks-for-the-long-run-digest-summary)
- Press coverage of recommendation revisions raises the initial reaction and reduces the later drift, and drift is bigger in older samples — [Review of Accounting Studies 2019](https://link.springer.com/10.1007/s11142-019-9485-3). Only about 12% of recommendation revisions move prices (Loh & Stulz 2011, as cited in [Warwick WP](https://warwick.ac.uk/fac/soc/economics/staff/mdbernhardt/pretty_good_analyst_july.pdf))
- Following slow-turnover analysts' recommendation changes yields 5-10% higher annualised alpha than following fast-turnover analysts — [JFQA 2022](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/758F95E79E1AD7B431EF1563F99D2108/S0022109022000199a.pdf/speed-and-expertise-in-stock-picking-older-slower-and-wiser.pdf)

**Dividend initiations and omissions**
- Michaely, Thaler & Womack (1995, JF 50(2):573-608): in the 12 months after the announcement (excluding the event month), market-adjusted returns are +7.5% for initiations and -11.0% for omissions. The drift is "distinct from and more pronounced than" PEAD, and a trading rule using both samples is profitable in 22 of 25 years — [NBER w4778](https://www.nber.org/papers/w4778); [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:50:y:1995:i:2:p:573-608)
- CZ SignalDoc: DivInit 0.625%/mo, t = 3.37; DivOmit 0.92%/mo, t = 6.33; sample 1964-1988; both "1_clear", replication quality "2_fair". CZ drop the NYSE/AMEX filter to get enough stocks, hold DivInit 6 months ("most of the returns come in the first 6 months") and DivOmit only 2 months. The OP's DivOmit is short-omitter vs long EW CRSP, which "probably pushes up their t-stat". — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)

**Share repurchases and SEOs**
- Ikenberry, Lakonishok & Vermaelen (1995, JFE 39:181-208): 1980-1990 open-market repurchase announcements; 4-year abnormal buy-and-hold return 12.1%; value stocks +45.3%; glamour stocks show no drift — [NBER w4965](https://www.nber.org/papers/w4965); [IDEAS](https://ideas.repec.org/a/eee/jfinec/v39y1995i2-3p181-208.html)
- CZ SignalDoc ShareRepurchase (a Compustat cash-flow-statement proxy, not announcements): only 0.17%/mo, t = 1.85, "2_likely", replication quality "3_distant" — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- Loughran & Ritter (1995), "The New Issues Puzzle", JF 50(1):23-51: 3,702 SEOs from 1970 to 1990, with unusually low returns over the five years after the offering — [Ritter chapter / citations](https://site.warrington.ufl.edu/ritter/files/2016/09/InvestmentChapter5.pdf)
- Fu & Huang (2016, Management Science 62(4):964-984) use 14,309 open-market repurchases (1984-2012) and 6,739 SEOs (1980-2012). Long-run abnormal returns after both "disappear for the events in 2003–2012". They attribute this to more institutional investment, lower trading costs, better liquidity, and better governance and disclosure regulation, with firms also timing the market less. — [INFORMS](https://pubsonline.informs.org/doi/abs/10.1287/mnsc.2015.2150); [SMU repository](https://ink.library.smu.edu.sg/lkcsb_research/3531)
- Related CZ signals (continuous, annual, not event-time): ShareIss1Y (Pontiff & Woodgate 2008) OP t = 7.08, 1970-2003; CompEquIss (Daniel & Titman 2006) t = 4.39; DebtIssuance (Spiess & Affleck-Graves 1999) 0.29%/mo, t = 2.19 — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)

**Insider trading (Form 4)**
- Cohen, Malloy & Pomorski (2012, JF 67(3)), "Decoding Inside Information", 1986-2007. Going long opportunistic (non-routine) insider trades earns about 82 bp/month value-weighted abnormal return, while routine insiders earn about zero. Opportunistic trades predict news and announcement returns, and the signal is strongest for local, non-senior insiders at geographically concentrated, poorly governed firms. — [NBER w16454](https://www.nber.org/papers/w16454); [NBER digest](https://www.nber.org/digest/apr11/decoding-inside-information)

**Credit rating changes**
- Dichev & Piotroski (2001, JF 56(1):173-203), using essentially all Moody's changes from 1970 to 1997: abnormal returns of -10% to -14% in the first year after downgrades. The effect is strongest in small, low-credit-quality firms, and much of it arrives at later earnings announcements. Upgrades show no reliable abnormal returns. — [IDEAS](https://ideas.repec.org/a/bla/jfinan/v56y2001i1p173-203.html); [SUFE summary](https://academicnewsletter.sufe.edu.cn/info/361535)
- CZ SignalDoc CredRatDG: 1.32%/mo, t = 11.04 in the OP. In CZ's own S&P-ratings replication, "Most of the returns are earned in first 3 days of announcement", so little drift is left after day 3. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)

**Stock splits**
- Boehme & Danielsen (2007, Financial Review 42(4):485-506), 1950-2000: post-split-announcement returns are short-lived and fade by the effective date. They attribute them to market friction or price delay, not underreaction. — [IDEAS](https://ideas.repec.org/a/bla/finrev/v42y2007i4p485-506.html)
- Gharghori & Nguyen (2017): over half of the drift occurs in the roughly 40 days between announcement and effective date, it is concentrated in 1975-1999, and "there is no drift from 2000-2011" — [AUT/ACFR paper](https://acfr.aut.ac.nz/__data/assets/pdf_file/0005/105476/89582-Splits-Longrun-2017.pdf)

**S&P 500 index additions and deletions**
- Greenwood & Sammon (2025, JF 80(2):657-698), "The Disappearing Index Effect". The addition effect fell from 7.4% (or 7.6% in the HKS summary) in the 1990s and 3.4% in the 1980s to under 1% (about 0.8%) in 2010-2020. The deletion effect was -4.6% in the 1980s, -16.6% in the 1990s, -12.3% in 2000-2009 and -0.6% in 2010-2020. Explanations: more migrations from the MidCap index (about 50% to over 70% of additions), more liquidity, and more predictable additions. — [NBER w30748](https://www.nber.org/system/files/working_papers/w30748/w30748.pdf); [IDEAS](https://ideas.repec.org/a/bla/jfinan/v80y2025i2p657-698.html); [HKS summary](https://www.hks.harvard.edu/centers/mrcbg/programs/growthpolicy/disappearing-index-effect). Note: these are announcement or event effects, not long post-event drift.

**Revenue surprises**
- Jegadeesh & Livnat (2006, JAE), "Revenue Surprises and Stock Returns": abnormal returns over the 6 months after earnings announcements are related to revenue surprises, and the market underestimates the persistence of the earnings growth they imply — [working paper (JAE submission)](https://pages.stern.nyu.edu/~jlivnat/JAE%20submission.pdf)
- Jegadeesh & Livnat (2006, FAJ 62(2):22-34): drift is larger when the revenue and earnings surprises agree in sign — [CFA Institute](https://rpc.cfainstitute.org/research/financial-analysts-journal/2006/post-earnings-announcement-drift-the-role-of-revenue-surprises)
- CZ SignalDoc RevenueSurprise: 1987-2003, "1_clear", t > 2.6 in many event studies. Defined as the 4-quarter change in revenue per share minus its 2-year average change, scaled by its standard deviation (a SUE-style construction). — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- Gross-profit surprises (SUGP) largely subsume the extra predictive power of revenue surprises (Chiu & Haight 2014, as cited) — [LMU paper](https://cba.lmu.edu/media/lmucollegeofbusinessadministration/undergrad/Gross%20Profit%20Surprises.pdf)

**Management guidance and earnings warnings**
- Ng, Tuna & Verdi (2013, Review of Accounting Studies 18(4)): investors underreact to management forecasts. More credible forecasts get a larger short-window reaction and a smaller post-forecast drift. — [IDEAS](https://ideas.repec.org/a/spr/reaccs/v18y2013i4d10.1007_s11142-012-9217-4.html)
- A study of earnings warnings (authors not confirmed in my search) finds significant negative abnormal returns over the first three months after both quantitative and qualitative warnings. Drift is larger for imprecise, qualitative warnings. — [CIRPEE WP 13-19](https://depot.erudit.org/dspace/bitstream/003819dd/1/CIRPEE13-19.pdf)
- Rees & Twedt (2010): prices react more to downward guidance than to upward guidance — [Rees & Twedt 2010](https://psc.ky.gov/pscecf/2012-00221/rateintervention@ag.ky.gov/10252012f/Rees_and_Twedt_-_Earnings_Guidance_and_Beating_Analysts_Forecasts_-_2010.pdf)

**Conference-call tone**
- Price, Doran, Peterson & Bliss (2012, JBF 36(4):992-1011): call tone significantly predicts abnormal returns and volume, and "dominates earnings surprises over the 60 trading days following the call". Q&A tone adds explanatory power for PEAD, concentrated in non-dividend payers. — [IDEAS](https://ideas.repec.org/a/eee/jbfina/v36y2012i4p992-1011.html)
- A Harvard HKS working paper on managerial tone notes that prices drift after the initial reaction to tone disappointment — [HKS](https://www.hks.harvard.edu/publications/reading-managerial-tone-how-analysts-and-market-respond-conference-calls)

**FDA and clinical-trial outcomes**
- Hamill, Hutchinson, Nguyen & Mulcahy (2018, Economics Letters) study FDA approval announcements for NYSE firms. Once event-day misspecification is fixed (many approvals come after the close), the reaction is centred on the event day. Apparent "drift" is largely a timing artefact. — [UCC repository](https://cora.ucc.ie/handle/10468/12099)

**Other CZ-documented event signals**
- Spinoff (Cusatis, Miles & Woolridge 1993): 2.08%/mo VW, t = 2.43, 1965-1988, "2_likely". ExchSwitch (Dharan & Ikenberry 1995): 0.455%/mo, t = 3.61, 1962-1990, "1_clear". IndIPO (Ritter 1991): 0.85%/mo, t = 3.97. ChNAnalyst (decline in coverage; Scherbina 2008): 0.46%/mo VW, t = 3.34. Recomm_ShortInterest (Drake, Rees & Swanson 2011): 1.11%/mo, t = 4.09. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)

### Inferences
- In CZ, the drifts that are both "clear" and well replicated, and that work at a monthly horizon, are analyst-revision based (REV6, AnalystRevision, ChangeInRecommendation) and revenue surprise. They map most naturally onto a PEAD-style days-2-to-60 window, because they are measured at quarterly or monthly frequency.
- Dividend omission (-11%/yr) and credit downgrade (-10% to -14%/yr) are the largest one-sided negative drifts, so they suit bearish spreads. Note CZ's warning that downgrade returns are front-loaded in days 0-3.
- Buyback, SEO, split and index drifts are historically famous but should be treated as "historical demonstration only" given the 2003-2012 and 2010-2020 evidence that they are gone.

### Gaps
- Exact Womack (1996) magnitudes. The commonly quoted "+2.4% one month after buy adds, -9.1% over six months after sell adds" is from memory and was NOT confirmed in sources found here.
- Exact Loughran & Ritter (1995) numbers (from memory: about 7% average annual return for issuers vs about 15% for non-issuers over 5 years). Not verified this session.
- Gleason & Lee (2003, TAR) revision-drift magnitudes: search did not return the paper.
- Ikenberry, Rankine & Stice (1996, JFQA) split drift (from memory: about +7.9% in year 1 and +12% over 3 years). Not verified.
- M&A acquirer and target drift (Loughran & Vijh 1997, JF 52(5):1765-1790; from memory: stock-financed acquirers about -25% over 5 years, cash tender offers about +62%). Not verified, and Mitchell & Stafford (2000) dispute long-horizon BHAR inference. No number is cited here for that reason.
- 8-K material-event drift: no search budget left; no source found.
- Peyer & Vermaelen (2009, RFS), on the buyback anomaly persisting to the mid-2000s, conflicts with Fu & Huang's 2003-2012 result. Not verified this session. A 2019 KAIST paper titled "Repurchases Have Changed" ([PDF](https://www.business.kaist.ac.kr/faculty/inmoo/Articles/RepurchasesHaveChanged_June2019_final.pdf)) is a lead, but I did not read it.

## Q2. Does the 2015-2026 evidence say each drift still exists? (post-publication decay)

### Takeaway
Most event drifts with a post-2000 test have shrunk or disappeared: buybacks and SEOs (gone after 2003), splits (gone after 2000), S&P inclusion (about 0.8% in 2010-2020), recommendation drift (about zero in 2003-2010). For the continuous analyst-revision, revenue-surprise and tone signals, I found no clear post-2015 out-of-sample test. Assume about one-third to one-half decay, in line with McLean & Pontiff.

### Cited Findings
- McLean & Pontiff (2016, JF 71(1):5-32) study 97 predictors. Returns fall after publication, and they attribute about 32% (a lower bound) to the publication effect, with investors learning from academic papers. — [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32); [CFA digest](https://rpc.cfainstitute.org/research/cfa-digest/2016/06/does-academic-research-destroy-stock-return-predictability-digest-summary). The search snippet gave only the 32% publication-effect bound. The widely quoted "26% out-of-sample / 58% post-publication decline" figures were not confirmed here.
- Buybacks and SEOs: no robust long-run abnormal returns for 2003-2012 events — [Fu & Huang 2016](https://pubsonline.informs.org/doi/abs/10.1287/mnsc.2015.2150)
- Splits: no drift 2000-2011 — [Gharghori & Nguyen 2017](https://acfr.aut.ac.nz/__data/assets/pdf_file/0005/105476/89582-Splits-Longrun-2017.pdf)
- S&P 500: additions under 1% and deletions -0.6% in 2010-2020 — [Greenwood & Sammon 2025](https://www.nber.org/system/files/working_papers/w30748/w30748.pdf)
- Recommendation revisions: drift about zero in 2003-2010 — [CFA digest](https://rpc.cfainstitute.org/research/cfa-digest/2016/08/can-analysts-pick-stocks-for-the-long-run-digest-summary); smaller drift where media coverage is higher — [RAST 2019](https://link.springer.com/10.1007/s11142-019-9485-3)
- FDA approvals: post-event abnormal returns mostly vanish once after-hours timing is corrected — [Hamill et al. 2018](https://cora.ucc.ie/handle/10468/12099)

### Inferences
- The pattern matches Fu & Huang's explanation: event-time anomalies that need slow, long holds (1-5 years) were arbitraged away as trading costs fell. Shorter, information-processing drifts (revisions, revenue, tone) are more plausibly still alive but smaller.
- For a dashboard demo, an honest label would be "historical effect, reduced or not significant post-2000" for buybacks, SEOs, splits and index inclusion.

### Gaps
- No post-2015 out-of-sample evidence found for revenue-surprise drift, conference-call tone drift, dividend initiation/omission drift, credit downgrade drift or opportunistic-insider returns specifically.
- CZ publish their own in-sample and out-of-sample returns per signal, but the per-signal results file was not retrieved (only SignalDoc).

## Q3. Which events give a continuous / graded surprise (best SUE analogue) vs a binary event?

### Takeaway
The best SUE analogues are revenue surprise (SUE-style standardised), analyst EPS revision (scaled by price), change in consensus recommendation, management guidance vs consensus, and conference-call tone (net tone score). Credit ratings are ordinal (notches). Dividend initiation and omission, splits, index changes, SEOs, buybacks and FDA approvals are binary, though they can be graded by size or by announcement return.

### Cited Findings
- CZ classify the following as "continuous": AnalystRevision, REV6, ChangeInRecommendation, RevenueSurprise, AnnouncementReturn, ShareIss1Y, CompEquIss. They classify as "discrete": CredRatDG, DivInit, DivOmit, ShareRepurchase, Spinoff, ExchSwitch, IndIPO, UpRecomm, DownRecomm, DebtIssuance. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- RevenueSurprise is constructed exactly like a seasonal-random-walk SUE: the change in revenue per share minus the trailing 2-year mean change, divided by its standard deviation — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- REV6 is the price-scaled change in mean next-quarter EPS forecast, summed over 6 months. ChangeInRecommendation is the month-on-month change in the average (6 - IBES rec code) across analysts. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- Revenue and earnings surprises that agree in sign produce larger drift, so a 2-D graded signal is possible — [Jegadeesh & Livnat FAJ 2006](https://rpc.cfainstitute.org/research/financial-analysts-journal/2006/post-earnings-announcement-drift-the-role-of-revenue-surprises)
- Tone is a continuous score that dominates SUE over 60 days — [Price et al. 2012](https://ideas.repec.org/a/eee/jbfina/v36y2012i4p992-1011.html)
- Imprecise (qualitative) guidance produces more drift than quantitative guidance, so precision itself is a grading variable — [CIRPEE 13-19](https://depot.erudit.org/dspace/bitstream/003819dd/1/CIRPEE13-19.pdf)
- Buyback drift is graded by valuation: +45.3% for value vs no drift for glamour stocks — [ILV 1995](https://www.nber.org/papers/w4965)
- Insider signals are graded by trade type (opportunistic vs routine) — [CMP 2012](https://www.nber.org/papers/w16454)

### Inferences
- For a binary event, a practical way to grade it is the event-window abnormal return (the CZ "AnnouncementReturn" idea, CJL 1996, t = 9.25). Use the day [-1, +1] abnormal return as the surprise and predict continuation over days 2-60.
- Credit ratings can be graded by notch size and by crossing investment grade. I found no source quantifying drift by notch size.

### Gaps
- No source found giving drift as a function of dividend-change size (as opposed to initiation and omission), or of the % of shares sought in a buyback.

## Q4. Is the drift concentrated in small or illiquid stocks (hard to trade with listed options)?

### Takeaway
Yes, broadly. Many event anomalies were documented with equal weights in samples dominated by microcaps. The key exceptions with value-weighted evidence are opportunistic insider trades (82 bp/mo VW) and the S&P 500 index effect, which is large-cap by construction but now gone.

### Cited Findings
- Hou, Xue & Zhang (2020, RFS 33(5):2019-2133) replicate 452 anomalies with NYSE breakpoints and value-weighted returns. 65% fail |t| ≥ 1.96 and 82% fail t ≥ 2.78. Microcaps are 60% of the number of stocks in the NYSE-Amex-NASDAQ universe. — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v33y2020i5p2019-2133..html); [NBER w23394](https://www.nber.org/papers/w23394)
- Dichev & Piotroski: post-downgrade underperformance is especially pronounced for small, low-credit-quality firms — [IDEAS](https://ideas.repec.org/a/bla/jfinan/v56y2001i1p173-203.html)
- CZ had to drop the NYSE/AMEX filter for DivInit and DivOmit "to have a reasonable number of stocks", so events are sparse among large caps — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- Nearly all CZ event signals listed above are equal-weighted ("EW") in the OP. Exceptions are Spinoff and ChNAnalyst, which are VW. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- Opportunistic insider alpha is value-weighted (82 bp/mo) but strongest at geographically concentrated, poorly governed firms — [NBER digest](https://www.nber.org/digest/apr11/decoding-inside-information)
- Fu & Huang link the disappearance of buyback and SEO drift to better liquidity and lower trading costs — [INFORMS](https://pubsonline.informs.org/doi/abs/10.1287/mnsc.2015.2150)

### Inferences
- Optionable stocks are mostly mid and large caps, so expect smaller drift than the headline numbers. Revision and recommendation signals (analyst-covered, hence larger firms) are the most compatible with listed options.

### Gaps
- No study found that measures non-earnings event drift only among optionable stocks, or that trades it with options.

## Q5. Meta-studies and replication projects: which event anomalies replicate?

### Takeaway
Chen & Zimmermann's open-source replication rates most event signals as "clear" in the original papers. They give good or fair replication for analyst revisions, revenue surprise, dividend initiation and omission, and exchange switches. Buybacks and spinoffs are only "likely" or distant. Hou-Xue-Zhang show that most anomalies fail under value weights.

### Cited Findings
- CZ (Chen & Zimmermann, "Open Source Cross-Sectional Asset Pricing", FEDS 2021-037 / Critical Finance Review 2022) counter HXZ: HXZ's failure rate drops to 43.1% with all-stock breakpoints and equal weights, and CZ report that most clear predictors replicate — [FEDS 2021-037](https://www.federalreserve.gov/econres/feds/files/2021-037pap.pdf)
- CZ predictability and replication grades for event signals. Clear and good: REV6, AnnouncementReturn, ChNAnalyst, EarningsStreak. Clear and fair: AnalystRevision, DivInit, DivOmit, RevenueSurprise, ExchSwitch, IndIPO. Clear but lacking data: CredRatDG, ChangeInRecommendation, Recomm_ShortInterest. Likely: ShareRepurchase ("3_distant"), Spinoff, UpRecomm, DownRecomm, ConsRecomm, DebtIssuance. — [CZ SignalDoc](https://raw.githubusercontent.com/OpenSourceAP/CrossSection/master/SignalDoc.csv)
- HXZ (2020): 65% of 452 anomalies are insignificant under NYSE breakpoints and value weights; with a t ≥ 2.78 hurdle, 82% fail — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v33y2020i5p2019-2133..html)
- McLean & Pontiff (2016): post-publication decline across 97 predictors, with a publication effect of at least 32% — [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32)

### Inferences
- Ranking of candidates for the dashboard, by evidence quality and fit with options: (1) analyst EPS revisions and recommendation changes, (2) revenue surprise, (3) credit downgrade (bearish only; front-loaded), (4) dividend omission (bearish) and initiation, (5) opportunistic insider buys, (6) conference-call tone (needs NLP). Buybacks, SEOs, splits and index changes only as historical illustrations.

### Gaps
- HXZ's per-anomaly verdicts for the event signals (e.g. their "Re" revisions and "Abr" announcement-return factors) were not retrieved, so I cannot say which specific event anomalies HXZ found significant.
- Engelberg, McLean & Pontiff (2018, JF, "Anomalies and News"), on anomaly returns being concentrated on news days, is relevant but was not verified this session.
