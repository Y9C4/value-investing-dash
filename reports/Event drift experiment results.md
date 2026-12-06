# Almost nothing survived: the event drift experiments are a clean negative

Thirteen pre-registered tests asked whether stocks keep drifting after dividends, price shocks, SEC 8-K filings, earnings-release tone, scheduled report dates, revenue surprise, insider buys, short interest or option skew. **One passed**: stocks rise by **0.24% (t 3.07) in the roughly eight sessions before a scheduled earnings report**. That is far below the **1-2% a 30-45 day option vertical needs just to cover its bid-ask costs** ([Event drift and news sentiment trades](Event%20drift%20and%20news%20sentiment%20trades.md)), so it is not an option trade. Twelve tests failed, most of them by a wide margin (|t| under 1.5), and a text model trained on 8-K filings predicted nothing after the first day. The recommendation is **no-go for every event type** in the daily pipeline (P2) and the option engine (P4). The research page (P3) should show these results as nulls. This is a real finding, not a bug. It matches the earlier report's warning that large-cap drift after public news is small and quick.

## Results against the fixed pass rule

A test passes only if its primary metric has **|t| of at least 3 (clustered by quarter), the expected sign, and at least 300 events**. Terms used here:

- **Abnormal return**: a stock's return minus a benchmark (the S&P 500 index, or the average event in the same quarter).
- **Drift_20, drift_60**: abnormal return over the 20 or 60 sessions after day +1, stopped at the next earnings report.
- **t-statistic, quarter-clustered**: the usual t, with all events in a quarter treated as one observation, because events in the same quarter share the market's mood. The Study D and E rows use Newey-West (NW) t over dates instead.
- **SUE**: standardised earnings surprise. **IC**: rank correlation between a score and later returns.
- **8-K**: the SEC filing a company must make within four days of a material event. Items are its type codes (2.02 is earnings).

Sample: today's S&P 500 members, 2015-2026 unless stated. The extended-sample runs are in the next section.

| # | Hypothesis | Primary metric | Result | t | n | Quarters | Verdict |
|---|---|---|---|---|---|---|---|
| H1 | Dividend cuts drift down, raises up | Cut over 50%, drift_60 vs average event | +2.27% (expected negative) | 1.64 | 53 | n/p | FAIL: wrong sign, n under 300 |
| H2 | Shocks without earnings reverse | Top minus bottom decile, drift_20 | -0.31% | -0.51 | about 20,000 shocks | 45 | FAIL |
| H3 | Shocks with a material 8-K continue, those without reverse | Signed drift_20, with minus without, extreme deciles | -0.82% | -0.78 | 1,122 vs 6,939 | 46 | FAIL: wrong sign |
| H4 | Text model p(up) predicts drift after 8-Ks | Rank IC vs drift_20, out of sample 2019-2026 | -0.0087 | -0.67 | 9,516 | n/p | FAIL: wrong sign |
| H5 | Earnings-release tone adds to SUE | Fama-MacBeth coefficient of tone change on drift_60 | -0.45% | -1.47 | 22,104 matched | 45 | FAIL |
| H6 | Tone of non-earnings 8-Ks grades drift | Top minus bottom tone tercile, drift_20 | -0.19% | -1.20 | 55,820 item events | 44 | FAIL |
| H-A1 | Stocks rise into scheduled reports | Mean abnormal return, 6 sessions before expected date to report day +1 | +0.24% | 3.07 | 19,847 | 48 | **PASS** (small) |
| H-A2 | High-seasonality quarters earn more | Top minus bottom quintile of H-A1 return | -0.30% | -1.23 | 4,962 | 28 | Descriptive (needs 30 quarters); FAIL on the extended sample |
| H-A3 | Late reporters drift down | Abnormal return, expected date +5 to report day +1 | +0.27% (expected negative) | 0.95 | 747 | 46 | FAIL: wrong sign |
| H-B1 | Revenue surprise adds to SUE | SUE-top and SURGE-top minus SUE-top and SURGE-not-top, drift_60 | -0.27% | -0.20 | 1,719 | 45 | FAIL |
| H-C1 | Opportunistic insider buys drift up | drift_20 vs universe mean | -0.27% | -0.62 | 325 | 47 | FAIL: wrong sign |
| H-D1 | High days-to-cover stocks fall | Top minus bottom quintile, 10-session return | -0.09% | -0.70 (NW) | 212 dates | n/a | FAIL: right sign, not significant |
| H-E1 | Low option skew beats high skew | Q1 minus Q5, 5-session return from next Monday | +0.122% per week | 2.17 (NW) | 400 weeks | n/a | FAIL: right sign, t under 3 |

n/p means the run log did not print the quarter count. H-E1 uses DoltHub option data, 2019-2026. The H-E1 spread comes from the top two skew quintiles falling (Q4 -0.105%, t -3.72; Q5 -0.094%, t -2.81), not from the lowest quintile rising (Q1 +0.028%, t 0.84). The IV-spread version, which the literature says should be positive, was -0.052% (t -1.56).

### What the failed tests looked like

**Price shocks (H2, H3).** Stocks that moved more than 2.5 standard deviations without an earnings report reacted by about 6-8% around day 0, then did nothing. The two groups in Figure 1 jump on day 0 and stay flat for 20 sessions. A material 8-K made the day-0 move larger (**1.96 points, t 5.36**) but not more persistent. The 8-K label is also a poor proxy for news. In the 2026 Alpaca cross-check (423 shocks, 2026-04-29 onward), **69% of shocks with no material 8-K still had a news story**, so the "no 8-K" group is mostly not news-free.

![H3 signed paths for shocks with and without a material 8-K](figures/event-drift-results/h3_paths.png)

*Figure 1. Signed abnormal return vs ^GSPC, extreme deciles, sessions -1 to +20, 2015-2026. Dotted lines (right axis) count the events still in the window. Source: E4 run.*

**8-K items (H6).** No item showed a reliable drift. The widest bar, item 2.04 (a debt-acceleration trigger), is **+4.24% on 55 events** with a 95% interval from about -2 to +11. Every interval in Figure 2 spans zero.

![drift_20 by 8-K item with 95% intervals](figures/event-drift-results/h6_items.png)

*Figure 2. drift_20 vs the average event, by 8-K item, with 95% intervals. Item 4.02 has 7 events. Source: E4 run.*

**Earnings-release tone (H5).** Tone change, meaning the release's tone minus the firm's average over its previous four releases, had a negative coefficient that was not significant. The one striking cell in Figure 3, low SUE with tone moving the other way at **-1.44% (t -3.85)**, is a secondary cut and is not a test. It vanished on the extended sample (-0.08%, t -0.22).

![drift_60 by SUE extreme and tone direction](figures/event-drift-results/h5_tone_sue.png)

*Figure 3. drift_60 vs the average event for earnings reports in the extreme SUE deciles, split by whether tone agrees with the surprise. Source: E4 run.*

**Text model (H4).** A logistic regression on word counts, trained only on earlier years, learned the direction of the day 0 to day +1 move slightly (AUC **0.525**, against 0.496 for the Loughran-McDonald tone dictionary; 0.5 is a coin flip). The bootstrap beat the dictionary on AUC in 100% of draws. It did not carry into drift: IC **-0.0087** (t -0.67) at 20 sessions, with the SESTM model at -0.0050 (t -0.40) and the dictionary at +0.0076 (t 0.51). Brier skill pooled to 0.000. The model's probabilities only range from 0.44 to 0.57 (Figure 4), and the drift deciles show no order (Figure 5). The strongest learned words are share repurchase terms and items 2.06 and 2.04. That is announcement-day information the price has probably already absorbed.

![LR calibration out of sample](figures/event-drift-results/e5-calibration.png)

*Figure 4. Mean predicted probability of an up move against the share that went up, 10 equal-count bins. Source: E5 run.*

![Mean drift_20 by model score decile](figures/event-drift-results/e5-deciles.png)

*Figure 5. Mean drift_20 by score decile within quarter, for the logistic model (left) and SESTM (right). Source: E5 run.*

**Alpaca cross-check (E6).** On 305 shocks with a story, LM tone had Spearman 0.10 with the day's reaction, -0.10 with drift_5 and 0.07 with drift_20. This is a sanity check on a small sample, not a test.

| 8-K \ Alpaca story | Story | No story |
|---|---|---|
| Material 8-K | 55 (13%) | 6 (1%) |
| No material 8-K | 250 (59%) | 112 (26%) |

## Go or no-go by event type

The go rule from the plan: the primary metric passes |t| of at least 3, its sign holds in at least two-thirds of years, and the expected drift clears the 1-2% vertical-spread cost band. Types that fail get a research tab as a null result and no trade setups.

| Event type | Tests | Passes t rule | Clears 1-2% cost | P2 pipeline / P4 setups |
|---|---|---|---|---|
| Dividend changes | H1 | No (wrong sign) | n/a | No-go |
| Price shocks, with or without 8-K | H2, H3 | No | n/a | No-go |
| 8-K items and their tone | H6 | No | n/a | No-go |
| Earnings-release tone | H5 | No | n/a | No-go |
| Text model on 8-Ks | H4 | No | n/a | No-go |
| Scheduled report dates | H-A1 to A3 | H-A1 only | **No: 0.24% against 1-2%** | No-go for options |
| Revenue surprise | H-B1 | No | n/a | No-go |
| Insider buys | H-C1 | No (wrong sign) | n/a | No-go |
| Short interest | H-D1 | No | n/a | No-go |
| Option skew | H-E1 | No (t 2.17) | n/a | No-go for now |

Nothing clears all three conditions, so no event type gets a daily pipeline or option setups. H-A1's sign is the same in each sub-period (next section), but I did not check it year by year because the cost test fails anyway. A 0.24% premium might suit a stock-only or calendar-spread idea. That is outside P2-P4 as scoped, and I would not build it without a separate cost estimate.

Two readings of "failed" matter. First, these are tests of large, liquid, heavily watched stocks, where the literature already expected small drift. Second, a null here does not say the effects are absent in small caps or before 2015. It says they are not there in this universe at a size an option spread can use.

## The extended-sample check (2009 and 2011 to 2026)

The history extension adds free 2008-2014 prices from yfinance, 8-K Item 2.02 dates as report dates, and seasonal-random-walk SUE events built from SEC XBRL data. Runs: `r2_calendar_drift--extend.txt`, `r2_event_drift--extend.txt`, `r2_filing_drift--extend.txt`.

| Test | Default sample | Extended sample | Verdict change |
|---|---|---|---|
| H-A1 | +0.24%, t 3.07, n 19,847, 48 q | **+0.22%, t 3.70, n 26,030, 72 q** | Still PASS, same size |
| H-A1 by period | 2015-2020 0.33 (t 3.08); 2021-2026 0.16 (t 1.48) | 2009-2014 0.13 (t 1.93); 2015-2020 0.32 (t 3.29); 2021-2026 0.18 (t 1.62) | Same sign in all three |
| H-A2 | -0.30%, t -1.23, 28 q | -0.08%, t -0.41, 48 q | Now testable: FAIL |
| H-A3 | +0.27%, t 0.95, n 747 | +0.27%, t 1.16, n 1,036 | FAIL |
| H1, cut over 50% vs average | +2.27%, t 1.64, n 53 | +3.40%, t 2.75, n 85 | Still wrong sign |
| H2 top minus bottom drift_20 | -0.31%, t -0.51, 45 q | +0.11%, t 0.27, 70 q | Sign flips; zero either way |
| H3 | -0.82%, t -0.78, 46 q | -0.79%, t -0.78, 48 q | Same |
| H5 tone-change coefficient | -0.45%, t -1.47, 45 q | -0.64%, t -2.13, 44 q | FAIL, closer but under 3 |

The extension changed no verdict. It made H-A1 more precise and showed it is weaker in 2009-2014 (+0.13%, t 1.93) than in 2015-2020. It also made H-A2 testable, and the answer is no. H3 and H6 barely move because the 8-K text cache starts in 2015: the extended H3 run covers only **66.3% of shocks** and the tool prints a coverage warning. The H5 extended run also swaps the analyst surprise for the XBRL-based SUE, so its sample (19,818 events) differs from the default (22,806). On that basis the post-earnings drift itself is weak: the top-minus-bottom SUE decile spread is **1.86% on the reaction (t 8.92) but 0.62% at drift_20 (t 1.57) and 0.40% at drift_60 (t 0.82)**, 2011-2026. That tests GAAP-based SUE, not the product's analyst-based SUE, so it does not settle PEAD.

## Caveats

- **Survivor universe.** Every sample is today's S&P 500. Levels are biased upward and stocks that fell out are missing. Spreads cancel most of this but not all. Read the average-event columns, not the ^GSPC columns: against ^GSPC, nearly every shock decile drifts up.
- **Vendor data.** Prices come from the project's database and yfinance, option data from DoltHub, news from Alpaca (this account's history starts 2026-04-29), 8-Ks from EDGAR. Dolt IV is the vendor's, not re-solved. Day 0 for an 8-K is the acceptance time, but `drift.events` uses the report date, so about 43% of its day-0 dates would move by one session on the default sample.
- **GAAP versus analyst SUE.** The extended events use seasonal-random-walk SUE from reported EPS. Its Spearman correlation with analyst surprise was only 0.131 on 3,070 matched 2015-2016 events.
- **Sparse early data.** `raw.earnings` has about four rows a year before 2014, so 20-quarter EPS histories (needed for H-A2) exist only from 2019 in the default run. In the extended H-A2 sample the kept reports by year start at 4 in 2013, 219 in 2014 and 664 in 2015.
- **Multiple testing.** Thirteen primary tests. At the |t| of 3 threshold each test has about a 0.3% false-pass chance, so roughly 3.5% across thirteen. H-A1's t of 3.70 clears that on paper. It is still thin evidence: it is only 0.24%, it was concentrated in 2015-2020, and it passed only after a code-review fix that excluded late reporters. Secondary cells are not corrected at all, which is why the -3.85 cell in H5 is not a finding.
- **Overlapping windows and correlated events.** Quarter clustering helps, but one market-wide move still counts across many events.
- **H1 day 0.** It is the ex-dividend date, because the database has no declaration dates, so the announcement move is missed.

## What the free data extensions added, and what is still missing

Added: 2008-2014 daily prices for 453 of 504 tickers (411 full history, 42 partial; 51 dropped as missing or reused symbols), pre-2015 dividends, 8-K Item 2.02 report dates (94.7% within one session of `raw.earnings` in 2015), SRW SUE events from 2011, FINRA short interest from 2018, Form 4 insider data (83 quarterly sets), and DoltHub weekly skew from 2019. Research code wrote nothing to the database.

Still missing:

- Analyst consensus estimates before 2015.
- Delisted and removed companies, and point-in-time index membership. This is the biggest gap.
- Dividend declaration dates.
- News before 2026-04-29 (Alpaca) with timestamps and sources.
- Option history before 2019. ORATS sells single-stock history back to 2007 for $599 one time.
- Credit ratings history and call transcripts.
- A longer skew sample. The live collector is meant to fill this and H-E1 can be rechecked in about 12 months.

## What you need to decide

1. **Four unapplied drift migrations** (`20261206000000_drift_window` to `20261206000003_drift_vol_ratio`, open-questions.md item 1). `drift_window` recreates the matviews the master-deployed site reads. A `supabase db push` would apply all of them at once, so decide this first.
2. **Migration `20261207000000_drift_studies`.** It adds the study-results tables and views behind `/anomalies/research/event-drift`, which shows "Results not published yet" until the migration is applied and `publish_studies.py` is run (about 2 minutes). Do a dry run first.
3. **Migration `20261207000001_iv_surface_daily`.** It supports the option-skew collector, which is not wired into `pipeline.py`.
4. **Deploying Cloud Run.** Nothing runs daily until you deploy. I did not and will not do this unasked.
5. **Whether to build any daily pipeline.** On these results, no event type earns one. The only candidate worth keeping is the skew collector, because it costs little and the H-E1 recheck needs data that cannot be bought back later. That is a judgment call and yours. If you skip it, nothing else here needs deploying besides the research page's data.

The branch is ready to verify. No product phase beyond P1 and P3 should start without your sign-off.
