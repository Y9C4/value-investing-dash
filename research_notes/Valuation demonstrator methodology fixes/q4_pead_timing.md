# PEAD entry timing and drift that has moved against the signal

## Scope and confidence

Searches were run with WebSearch and WebFetch. Several key papers (Bernard-Thomas 1989/1990, Livnat-Mendenhall 2006 long/short results, Brandt et al. 2008, Chan-Marsh 2024, Martineau 2022 full text) were only reachable through abstracts or secondary summaries. Those are flagged below. Where a number is needed for the tool and no source supplies it, it is marked as a design choice to calibrate, not a literature value.

## Key question 1: Original PEAD (Ball-Brown, Bernard-Thomas, Foster-Olsen-Shevlin)

### Takeaway
PEAD is the tendency for cumulative abnormal returns to keep moving in the direction of the earnings surprise for weeks after announcement. The standard window is about 60 trading days. The literature supports entry-time sensitivity, but no source found gives a published rule for suppressing a trade when price has already moved against the signal.

### Cited Findings
- Bernard and Thomas (1989) report a drift of about 2% over 60 trading days for good-news and bad-news stocks — [Fink 2020 review](https://static.uni-graz.at/fileadmin/sowi/Working_Paper/2020-04_Fink.pdf) (secondary; check the JAR original).
- Bernard and Thomas (1990) find roughly 25-30% of the drift falls in the three-day windows around subsequent earnings announcements, which are about 5% of trading days — [Wikipedia summary](https://en.wikipedia.org/wiki/Post%E2%80%93earnings-announcement_drift) (secondary).
- Bernard-Thomas autocorrelation evidence: seasonally differenced quarterly earnings show positive autocorrelation at the first three lags and negative at lag 4 (Foster 1977 structure, cited via Jacob, Lys and Sabino 1999) — [Wikipedia summary](https://en.wikipedia.org/wiki/Post%E2%80%93earnings-announcement_drift) (secondary; exact coefficients not verified).
- Chordia and Shivakumar (2006) argue price momentum is largely captured by the systematic component of earnings momentum — [IDEAS record](https://ideas.repec.org/a/eee/jfinec/v80y2006i3p627-656.html) (abstract not available on the page; claim from a search summary, unverified).

### Inferences
- Drift is most concentrated in the period around later announcements, so a mid-window entry is not guaranteed to capture the remaining drift evenly.
- The 60-day horizon is the convention, not a finding that drift ends at day 60.

### Gaps
- No source found gives the split of 60-day drift between days 1-30 and days 31-60. Bernard-Thomas full text and a recent event study with 30-day and 60-day CAR cutoffs are needed.
- Livnat-Mendenhall (2006, JAR 44(1):177-205) long/short asymmetry numbers were not found. Only the abstract definition of PEAD was confirmed — [IDEAS](https://ideas.repec.org/a/bla/joares/v44y2006i1p177-205.html).

## Key question 2: Timing profile and whether remaining drift depends on the initial reaction

### Takeaway
Sources agree that drift size depends on competing news and on the announcement-day reaction, but none found quantifies remaining drift for a trade entered at day 27 after a contrary move.

### Cited Findings
- Hirshleifer, Lim and Teoh (2009, JF 64(5):2289-2325): the immediate reaction is weaker and post-announcement drift stronger when more same-day announcements by other firms compete for attention. A working-paper summary reports drift is unprofitable on days with little competing news — [IDEAS](https://ideas.repec.org/a/bla/jfinan/v64y2009i5p2289-2325.html); [MPRA](https://mpra.ub.uni-muenchen.de/3110/).
- Chan, Jegadeesh and Lakonishok (1996, JF 51(5):1681-1713; 1999 FAJ): price momentum and earnings momentum each predict returns and neither subsumes the other. Earnings-surprise spreads were 7.5 percentage points per year and revision-based spreads 9.7 points, versus 15.4 points for price momentum — [CFA Institute summary](https://rpc.cfainstitute.org/research/financial-analysts-journal/1999/the-profitability-of-momentum-strategies); [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:51:y:1996:i:5:p:1681-1713). Analysts' forecasts also underreact, most for the worst past performers (same summary).
- Novy-Marx argues earnings momentum subsumes price momentum, contrary to the partial-independence view — [Novy-Marx paper](https://mysimon.rochester.edu/novy-marx/research/FMFM.pdf) (summary only).
- Garfinkel and Sokobin (2006, JAR): investor opinion divergence at announcement predicts later drift for both positive and negative surprises — [Garfinkel-Sokobin PDF](https://www.biz.uiowa.edu/faculty/jgarfinkel/pubs/drift_JAR.pdf).
- Shin (2006, JAR): disclosure risk can make short-run momentum look like long-run reversal — [Shin PDF](https://www.bis.org/authors/shin_2006.pdf).
- Ben-Rephael working paper (not JAR): the part of the announcement return not explained by the surprise tends to reverse, roughly half of it, slowly over up to three years, while drift in the surprise itself continues — [Ben-Rephael paper](https://haslam.utk.edu/wp-content/uploads/2024/11/Ben-Rephael-Paper.pdf). This is the closest published "announcement return and surprise disagree" result found.
- Brandt, Kishore, Santa-Clara and Venkatachalam (2008, working paper): drift in portfolios formed on the announcement-period price reaction; the predictive power of past returns is absorbed by a long-high-surprise, short-low-surprise portfolio — [Quantpedia summary](https://quantpedia.com/strategies/post-earnings-announcement-effect/). Full text not reached.

### Inferences
- The best-supported conditioning variable is the announcement-window reaction relative to the surprise. A stock whose announcement return disagrees with its surprise sign is a weaker drift candidate (Ben-Rephael; Brandt et al.). This is a reason to downgrade at entry, not a 60-day rule.
- Price that moves against the signal after day 5 is not separately tested in any source found. Drift itself is the price path, so a contrary path is evidence the market has not confirmed the signal, which is consistent with lower expected remaining drift. The direction of later reversal is unknown from these sources.

### Gaps
- No paper found tests remaining drift conditioned on drift-so-far at days 20-40. This is the main gap for the user's example (day 27, +12.5% against a bearish signal).
- Chan-Jegadeesh-Lakonishok short-term reversal evidence (one-month reversal) was not verified for this window.

## Key question 3: Evidence that PEAD has faded (Martineau 2022 and follow-ups)

### Takeaway
PEAD is contested. Martineau (2022) reports it disappeared from non-microcap stocks after 2001-2006. Subsequent work disputes this, and the disagreement largely turns on microcaps and on return window. The tool should not present PEAD as a confident, unconditional edge.

### Cited Findings
- Martineau (2022, Critical Finance Review 11(3-4):613-646): drift faded from non-microcap stocks starting in 2001 and "completely disappeared" by 2006; prices fully adjust on announcement day for most stocks. Linked to decimal pricing and high-frequency trading — [UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again); [Critical Finance Review record](https://nowpublishers.com/article/Details/CFR-0122).
- Subrahmanyam (2025 working paper): earnings drift factor t-stat 2.18 with all stocks and 1.43 excluding microcaps (Feb 2001 to Dec 2024); concludes microcaps drive apparent drift — [UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again) (secondary; working paper not reached).
- Dickerson, Julliard and Mueller (JFE, in press): earnings drift remains a major factor; did not exclude microcaps — same brief.
- Hirshleifer, Peng and Wang (RFS 2025): drift t-stat around 14; weaker with greater social connectedness; did not exclude microcaps — same brief.
- Chan and Marsh (2024 working paper, "Overnight post-earnings announcement drift and SEC Form 8-K disclosures"): drift may be missing from close-to-close returns but visible overnight; extreme misses show significant overnight drift; extreme beats show a weaker overnight premium — [search summary](https://researchonline.ljmu.ac.uk/id/eprint/23092/1/Asymmetric%20post%20earnings%20announcement%20drift%20and%20order%20flow%20imbalance%20The%20impact%20on%20stock%20market%20returns.pdf) (lead only; abstract not fully read).

### Inferences
- Any demonstrator using close-to-close returns on the full universe should expect weak or zero drift in recent large-cap samples. A backtest showing drift is likely driven by microcaps or by the pre-2006 period.
- Label confidence accordingly: for a recommendation on a non-microcap universe after 2006, default to "low confidence, contested". Use "moderate" only for microcap-excluded samples with a demonstrated residual spread.

### Gaps
- Martineau's full return magnitudes and exact microcap cutoffs were not retrieved. The brief gives the NYSE bottom-20th-percentile microcap definition (about 3% of market value, via Subrahmanyam).
- Whether Chan-Marsh overnight drift survives in the tool's data (which may use daily bars only) is unknown.

## Key question 4: Long vs short legs

### Takeaway
No verified source in this session gives the long/short asymmetry numbers. One UK study reports that good-news stocks show less drift, a different sample. Treat the asymmetry as unverified.

### Cited Findings
- Livnat and Mendenhall (2006, JAR): PEAD defined as drift of CARs in the direction of the surprise over several weeks; hedge portfolios use top-quintile surprises against the bottom — [IDEAS](https://ideas.repec.org/a/bla/joares/v44y2006i1p177-205.html); [Lerman-Livnat-Mendenhall](https://archive.nyu.edu/bitstream/2451/27578/2/SSRN-id1122463.pdf) (not read in full).
- A UK study reports drift is significantly asymmetric, with good-news stocks showing less drift — [search summary](https://researchonline.ljmu.ac.uk/id/eprint/23092/1/Asymmetric%20post%20earnings%20announcement%20drift%20and%20order%20flow%20imbalance%20The%20impact%20on%20stock%20market%20returns.pdf) (different sample).

### Inferences
- Do not assume shorts are weaker or stronger than longs without a backtest on the tool's own data. Calibrate separately by leg.

### Gaps
- Livnat-Mendenhall long/short numbers and a US asymmetry test were not found.

## Proposed coded rule (design choice, calibrate before use)

Literature does not supply a published suppression rule. The rule below is a design choice grounded in the findings above (announcement-vs-surprise disagreement, Martineau's contested drift, and time-decay of remaining drift). Thresholds are placeholders to calibrate.

Inputs:
- `decile` in 1..10 (1 = most negative surprise). Bearish if decile <= 2 (or 1 only, to be tested).
- `t` = trading days since announcement.
- `cum_ret` = cumulative return since announcement (day 1 close, or the announcement-day close, to be fixed).
- `sigma60` = residual standard deviation of 60-day market-adjusted returns, estimated from the tool's own sample for the same size bucket. Example value: if sigma60 is about 10%, then 12.5% is about 1.25 sigma.
- `ann_ret` = announcement-window abnormal return (e.g., day -1 to +1).

Derived:
- `against` = -cum_ret if bearish, +cum_ret if bullish (positive means price moved against the signal).
- `z` = against / sigma60.
- `disagree` = sign(ann_ret) differs from sign of surprise.

Rule:
1. If t > 60: status EXPIRED, no recommendation.
2. If t >= 31 and remaining window (60 - t) < 30 days: cap confidence at LOW.
3. If z > 1.0 (against by more than one residual sigma): status CONTRADICTED, do not recommend. This applies regardless of decile.
4. If 0.5 < z <= 1.0: DOWNGRADE to LOW confidence, add warning.
5. If disagree is true (announcement reaction opposite the surprise sign) and t <= 5: DOWNGRADE to LOW confidence.
6. Otherwise: keep the recommendation, confidence MODERATE at most (never HIGH, given Martineau).
7. Universe: if the stock is in the bottom NYSE size 20th percentile (microcap), label the sample as "microcap-driven per Subrahmanyam"; do not raise confidence.

Worked example (bearish decile, day 27, +12.5% against): with sigma60 = 10%, z = 1.25, so rule 3 applies: CONTRADICTED, do not recommend. With sigma60 = 15%, z = 0.83, so rule 4: DOWNGRADE to LOW with a warning.

Why not "warn only": the cited work says drift is weaker for non-microcaps and that announcement returns disagreeing with surprise are a weaker drift signal. Price moving against the signal in the late window is the observable case where the remaining-drift expectation is least supported.

Caveat: none of the thresholds (1.0 sigma, 0.5 sigma, day 5, 30-day remaining) is sourced from a paper. They must be fitted on the tool's own out-of-sample data before the rule is shipped.

## Source list
- [Martineau brief via UCLA Anderson](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)
- [Martineau, Critical Finance Review](https://nowpublishers.com/article/Details/CFR-0122)
- [Chordia-Shivakumar, JFE 2006](https://ideas.repec.org/a/eee/jfinec/v80y2006i3p627-656.html)
- [Chan-Jegadeesh-Lakonishok 1999 FAJ](https://rpc.cfainstitute.org/research/financial-analysts-journal/1999/the-profitability-of-momentum-strategies)
- [Chan-Jegadeesh-Lakonishok 1996 JF](https://econpapers.repec.org/RePEc:bla:jfinan:v:51:y:1996:i:5:p:1681-1713)
- [Hirshleifer-Lim-Teoh 2009 JF](https://ideas.repec.org/a/bla/jfinan/v64y2009i5p2289-2325.html)
- [Livnat-Mendenhall 2006 JAR](https://ideas.repec.org/a/bla/joares/v44y2006i1p177-205.html)
- [Garfinkel-Sokobin 2006 JAR](https://www.biz.uiowa.edu/faculty/jgarfinkel/pubs/drift_JAR.pdf)
- [Shin 2006 JAR](https://www.bis.org/authors/shin_2006.pdf)
- [Ben-Rephael working paper](https://haslam.utk.edu/wp-content/uploads/2024/11/Ben-Rephael-Paper.pdf)
- [Brandt et al. 2008 summary](https://quantpedia.com/strategies/post-earnings-announcement-effect/)
- [Bernard-Thomas summary via Fink 2020](https://static.uni-graz.at/fileadmin/sowi/Working_Paper/2020-04_Fink.pdf)
