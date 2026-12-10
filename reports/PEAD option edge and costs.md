# Decay and costs erase PEAD option edge

No option expression of post-earnings-announcement drift clears the bar on current evidence. The engine's bullish average of **+1.0 points of capital at risk** is positive only because the **equity premium (+3.0)** is counted as edge; market-neutral, the figure is about **-2.0**, and **costs (-5.8)** exceed **drift (+4.9)**. Charge **0.75 of the quoted half-spread per leg**, not the full spread. Haircut the in-house drift by the **26% statistical-bias component**, not the 58% publication decay, because the in-house sample already sits after publication. Even then, the market-neutral figure stays negative (about -1.8 by my arithmetic) and the lower bound fails before costs. Test the signal on shares, not options, and tell users in plain words that no setup clears the bar.

## Cost at three-quarters of the quoted half-spread

Muravyev and Pearson find the overall average effective spread in listed options is **one-quarter smaller than conventional estimates**, and timed trades pay **under 40%** of conventional measures ([RePEc](https://econpapers.repec.org/RePEc:oup:rfinst:v:33:y:2020:i:11:p:4973-5014.)). Their earlier working paper, read through a secondary summary of 2003-2006 data, reports conventional effective spreads of 6.2c against 8.1c quoted ([CXO summary](https://www.cxoadvisory.com/equity-options/timing-option-trades-to-suppress-trading-frictions/)), about 0.77 of quoted. A marketable retail order therefore pays roughly **0.75 of quoted per leg**, and wholesaler price improvement in retail-heavy weeklies points the same way ([Bryzgalova et al.](https://lbsresearch.london.edu/id/eprint/2827)). The current model's full-spread charge overstates a marketable order. Scaling the -5.8 cost line linearly gives -4.35 at 0.75 and -2.9 at 0.5, the patient-fill case.

**Implement: Charge 0.75 of quoted half-spread per leg, each way, and show 0.5 and 1.0 as the sensitivity range.**

## Post-publication data already carries the decay

McLean and Pontiff report that post-publication returns run about **58% lower** than in-sample, and out-of-sample returns about **26% lower**, with the gap split between statistical bias and mispricing traded away ([JF](https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32)). The in-house sample, 2015-2026, is entirely after PEAD's publication, so its estimate already contains whatever erosion occurred. Applying 58% on top double-counts that erosion. The 26% bias component is different: the window (days +1 to +60, chosen after viewing days 5, 20 and 60), the deciles and the surprise measure were all picked on the same data. That snooping persists regardless of sample period, so the correct haircut is **retention 0.74**, not 0.42.

Two further problems matter. Martineau finds PEAD has been **non-existent for large stocks since 2006** ([Martineau](https://ideas.repec.org/p/osf/socarx/z7k3p.html)), so a **1.32% spread** in S&P 500 names likely reflects size or beta loads, and the in-house benchmark must be size- and beta-matched before any number is shown. Second, the bar should use a **one-sided 97.5% lower bound** of the haircut mean, net of costs. Harvey, Liu and Zhu's t > 3 rule is for new factors ([NBER](https://www.nber.org/papers/w20592)) and would be too strict for a known effect. The earlier notes scaled the standard error by 0.42, which is wrong: a multiplicative haircut does not shrink sampling error. Using the raw t-statistics, the spread's lower bound is about **-0.2%** before costs, and the top fifth's is about **-0.1%**. Both fail.

**Implement: Declare an edge only when 0.74 times the in-sample mean, minus 1.96 raw standard errors, minus round-trip costs, is positive, computed once for the pooled estimate.**

## Score bullish trades against the market-neutral line

The bullish components are equity premium +3.0, drift +4.9, volatility carry -1.5, cash +0.4 and costs -5.8, summing to **+1.0**. The earlier notes omitted the cash line and reported +0.6 and -2.4 or -2.1 as results. Market-neutral, the sum is **-2.0**. The equity premium is the beta-implied return on the option, not the anomaly ([Coval and Shumway](https://econpapers.repec.org/RePEc:bla:jfinan:v:56:y:2001:i:3:p:983-1009)), so counting it as edge makes any long-call expression look good in a rising market. Costs come after removing the premium, or the cost line reads as a drag on an inflated number. The bear side is already market-hedged, so the two sides become comparable only on this basis.

**Implement: Report every trade's edge as return over the market-neutral benchmark after costs, and drop the premium line or label it separately.**

## Shares test the drift, options price the cost

A **1-2% drift over 60 days** is smaller than the **-5.8 cost line** on options. Options add leverage, not expected return, and cost per unit of exposure is higher than for liquid large-cap shares. The option-informed-trading evidence does not fit a public, 60-day drift: Pan and Poteshman find predictability for **one to two days** ([RFS](https://econpapers.repec.org/RePEc:oup:rfinst:v:19:y:2006:i:3:p:871-908)), and Johnson and So's headline magnitude conflicts across sources ([JFE](https://econpapers.repec.org/RePEc:eee:jfinec:v:106:y:2012:i:2:p:262-286)). The closest PEAD-option paper, Gao, Xing and Zhang, finds announcement straddles earn more for small, volatile, costly-to-trade firms ([JFQA](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD)), which is not the S&P 500 profile. No study compares net-of-cost option and share PEAD trades directly.

**Implement: Test the signal on shares against the index, and use option quotes only to show cost and the market's implied earnings move, never as the P&L that supports an edge.**

## Snapshot anomalies serve as data checks

From one chain snapshot, **put-call parity deviation** is useful as a data-quality flag, since large gaps usually mean stale quotes, dividend or borrow effects, or early-exercise distortion. Cremers and Weinbaum's 50 bp per week put-call signal ([JFQA](https://ideas.repec.org/a/cup/jfinqa/v45y2010i02p335-367_00.html)) is weekly, decays by the authors' own account, and is not a demonstrator-grade edge. Skew, implied-minus-realised volatility, term-structure slope and cross-sectional implied-volatility sorts have in-sample support only, and I found no post-2010 validation that survives costs. Order-flow and open-interest-to-volume signals cannot be computed from a snapshot at all.

**Implement: Show parity breaks as a labelled data warning and bid-ask as a share of premium, and drop any skew, volatility-spread or term-structure ranking.**

## Suppress when the market disagreed with the surprise

Chan, Jegadeesh and Lakonishok find that high past returns show reversal where they are **not matched by earnings news** ([JF](https://ideas.repec.org/a/bla/jfinan/v51y1996i5p1681-1713.html)). The earlier notes place the reversal case on setups where the reaction agrees with the surprise and then moves against it, which contradicts the cited finding. I read the reversal case as the announcement reaction disagreeing with the surprise, which matches the moderator the notes recommend. The threshold for a later adverse move has no source; any cut-off is a judgment call to state as such. Mid-window entry is also weak: at day 40 the in-house path implies about 0.27% of remaining spread after the 0.74 haircut, which costs will likely absorb.

**Implement: Suppress a setup when the announcement-window return has the opposite sign to the surprise, warn without suppressing on later adverse moves, and show remaining drift for mid-window entries as likely below costs.**

## Tell users no setup clears the bar

Natural-frequency displays help some users, but Pighin et al. find benefits in at most about one-fifth of samples ([Pighin et al.](https://iris.unitn.it/bitstream/11572/156152/4/Pighin%20et%20al%2008Jan2016_bis%20preprist%20version%20Natural%20Frequencies.pdf)). Frequencies invented for a demonstrator would create false validity, so the page should use arithmetic instead: the move needed to cover round-trip cost, and the lower bound that must be positive. The bar should be visible before any number, not as a footnote.

**Implement: Show a standing "no setup clears the bar" line with the bar and the cost that causes the failure, and display the market-neutral figure beside any positive expected return.**

## Confidence and unverified claims

Direction is medium confidence; exact figures are low. Unverified or weakly sourced:

- McLean and Pontiff's 26% and 58% were recalled from memory, not checked against the paper.
- The 0.75 cost ratio rests on 2003-2006 data; no verified 2010-2026 listed-option ratio exists, and the Bryzgalova spread table was not read.
- The 0.5 cost case and the -1.8 figure are my arithmetic, assuming cost scales linearly with the spread fraction and only drift is haircut.
- The in-house figures come from task context; the notes' top-fifth standard error (0.20%) does not reconcile with its t = 2.16 on a 0.81% mean.
- Martineau's large-cap finding is contested by Dickerson, Julliard and Mueller; neither full text was read.
- Johnson and So's headline magnitude, the Goyal and Saretto 3.5% figure, and Chordia et al.'s numbers came from summaries.
- The Chan et al. reversal reading comes from an abstract.
- No break-even communication study was found.
