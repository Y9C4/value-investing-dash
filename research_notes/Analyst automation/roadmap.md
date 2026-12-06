# Analyst automation roadmap: which trade reports to automate next

Written 2026-12-06. Read-only research: no code or DB was changed. It builds on
`reports/Event drift and news sentiment trades.md` (R0), `.claude/plans/news-drift.md` (the 8-K and
news experiments, which this roadmap doesn't repeat) and `.claude/plans/announcement-drift.md` (the
live PEAD setups).

**Bottom line.** Three processes are cheap enough to test before anything else:
1. **Earnings-calendar signals**, using data already in the DB.
2. **XBRL revenue surprise**, as a second axis on PEAD.
3. **Opportunistic insider buys**, from the SEC's free Form 4 data sets.

Short interest and options skew are next. Options skew needs its data collected starting now,
because we have no history. Lazy Prices has the strongest paper but the heaviest backfill. FOMC
drift, buybacks, index changes and 13F crowding aren't worth building.

Every candidate runs into the same two caveats:
- **Survivor universe.** We only have today's S&P 500, so long-only returns are biased upward.
  Always read the "vs average stock" column, as `news-drift.md` §1.2 does.
- **Most of this evidence predates 2010 and covers all stocks, not just large caps.** Expect
  post-publication decay of about 58% ([McLean & Pontiff](https://www.gwern.net/doc/economics/2016-mclean.pdf)).
  Large-cap PEAD itself has been called dead since 2006 ([Martineau 2022](https://cfr.ivo-welch.info/published/papers/martineau2021rest.pdf)),
  though that is disputed ([UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again)).
  Our own data agrees: top-minus-bottom drift_60 is +1.52% with t 2.41, which is **below** the
  |t| ≥ 3 bar.

## 1. Ranked table

Scores run from 1 to 5, and higher is better. Evidence counts double. Rank = 2×Evidence + Data +
Compute. Effort is for an implementer agent: S ≤ 1 day, M = 2-4 days, L = 1-2 weeks.

| # | Process | Trade signal | Best evidence (original sample) | Large caps after 2010? | Free data source and terms | Compute shape | Ev | Data | Comp | Effort |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Earnings-calendar signals** (announcement premium, earnings seasonality, late reporters) | Long stocks due to report in the next 5-10 sessions, ranked by seasonality (does the coming quarter's year-ago EPS rank high among the last 20 quarters?). Avoid firms whose report is overdue against last year's date. | Announcement premium of 7-18%/yr, **strongest in large caps**, back to 1927 ([Frazzini & Lamont](https://www.nber.org/papers/w13090)). Present in 46 countries ([Barber et al. 2013](https://econpapers.repec.org/RePEc:eee:jfinec:v:108:y:2013:i:1:p:118-138)). Abnormal returns in positive-seasonality months ([Chang, Hartzmark, Solomon & Soltes, RFS 2017](https://ideas.repec.org/a/oup/rfinst/v30y2017i1p281-323..html)). Delayed dates foreshadow bad news: 62-138 bp/week ([Johnson & So, JFQA 2018](https://www.doi.org/10.1017/S0022109018000492)). | Unknown. The announcement premium is a large-cap effect, which is promising. | **Already in the DB**: `raw.earnings` (2007→, so 20 quarters of seasonality history from about 2012) and `raw.daily_prices` (2015→). Next report date from the yfinance calendar, already used by the setups. | Matview in `drift.refresh()`, under 5 s | 4 | 5 | 5 | S |
| 2 | **Revenue surprise (SURGE) + XBRL fundamentals** | On earnings day, SURGE = seasonal-random-walk revenue surprise. Trade PEAD only when SURGE and SUE agree in sign. Accruals and gross profitability are reported as descriptive extras. | Drift is larger when revenue and EPS surprises agree ([Jegadeesh & Livnat, FAJ 2006](https://rpc.cfainstitute.org/research/financial-analysts-journal/2006/post-earnings-announcement-drift-the-role-of-revenue-surprises)). Chen-Zimmermann rate RevenueSurprise "clear" (R0). Accruals are **gone** ([Green, Hand & Soliman 2011](https://ideas.repec.org/a/inm/ormnsc/v57y2011i5p797-816.html)). | Weak. JL's working paper finds the drift is not significant for large firms. | SEC companyfacts, keyless, ≤ 10 req/s. **Checked here**: AAPL and KO facts begin with filings of 2009-07 (period ends 2007-09). Each fact carries a `filed` date, so it is point-in-time. Revenue tags change over time (`SalesRevenueNet` → `Revenues` → `RevenueFromContractWithCustomerExcludingAssessedTax`). Q4 must be derived as FY − (Q1+Q2+Q3). US-government data, public domain. | One-off backfill: about 515 requests, about 2 GB transferred, about 2 min at 8 req/s. Incremental: refetch only tickers with a new 10-Q/K. | 3 | 4 | 4 | M |
| 3 | **Opportunistic insider buys / clusters** (Form 4) | Open-market purchase (code P) by an insider with no routine calendar pattern, or by ≥ 2 insiders within 5 days. Long from the session after the filing is accepted. | 82 bp/mo value-weighted, 1986-2007 ([Cohen, Malloy & Pomorski, JF 2012](https://www.nber.org/papers/w16454)). Cluster buys about 2.1% the next month, 1986-2016 (cited in [IBKR summary](https://www.interactivebrokers.com/campus/traders-insight/securities/stocks/what-corporate-insider-buying-can-tell-investors-evidence-from-academic-research/)). | Weaker in large firms ([Lakonishok & Lee via Zeckhauser](https://scholar.harvard.edu/sites/scholar.harvard.edu/files/rzeckhauser/files/insider_trading.pdf)). No post-2010 S&P 500 test found. **S&P 500 purchases are rare**, so n may be the binding constraint. | [SEC Insider Transactions Data Sets](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets): quarterly zips, 2006→, keyless, public domain. Live data: EDGAR daily index plus Form 4 XML (same rules and `SEC_USER_AGENT` as E2). | One-off: about 80 zips. Daily: 1 index file + about 20-100 XML files. | 4 | 5 | 4 | M |
| 4 | **Short interest / days-to-cover** | Short high days-to-cover, long low. Better used as a veto on PEAD longs (skip a top-fifth long when DTC is in the top decile). | DTC long-short 1.2%/mo equal-weighted, 1988-2012 ([Hong, Li, Ni, Scheinkman & Yan](https://www.nber.org/papers/w21166)). | Unknown. Shorting large caps is cheap, so expect a weaker effect. | FINRA `consolidatedShortInterest` API, **keyless, checked here**: AAPL returns rows from 2018-01 onward; 2017-06 and earlier return empty. Twice monthly. "Public, no fee"; Equity Data terms limit onward redistribution, so show derived ranks only ([terms PDF](https://developer.finra.org/sites/default/files/2022-12/Developer%20API%20-%20Specific%20Terms%20-%20Equity%20Data%20%2812-2022%29%5B10%5D.pdf)). | One-off: about 210 settlement dates. Then 2 pulls a month. | 3 | 4 | 5 | S |
| 5 | **Options-implied skew and IV spread** | Steep put smirk → underperform. Calls rich relative to puts (put-call IV spread) → outperform. Use as an overlay that confirms or vetoes PEAD setups. | Steepest smirk underperforms by 10.9%/yr ([Xing, Zhang & Zhao, JFQA 2010](https://econpapers.repec.org/RePEc:cup:jfinqa:v:45:y:2010:i:03:p:641-662_00)). About 50 bp/week, shrinking over the sample ([Cremers & Weinbaum, JFQA 2010](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/deviations-from-putcall-parity-and-stock-return-predictability/D9BA8F97580328AAFD7988B092FE5D50)). | Decaying. About 2/3 disappears after borrow fees ([AEA 2023](https://www.aeaweb.org/conference/2023/program/paper/RsBt64RZ)). | **No history**: `drift.iv_history` has 1,133 ATM rows, for setups only. Yahoo chains going forward (personal-use terms, a caveat the site already carries). DoltHub's free option table, 2019→, could support a backtest (R0). | Daily: about 500 Yahoo chain calls, the heaviest new job. Store a summary row per ticker. | 3 | 2 | 3 | M |
| 6 | **Lazy Prices** (10-K/10-Q text changes) | Short "changers", long "non-changers", by cosine similarity to the same section of the prior filing. Risk Factors carries most of the signal. Monthly rebalance; returns arrive over months. | Up to 188 bp/mo; no announcement effect; not tied to firm size; 1995-2014 ([Cohen, Malloy & Nguyen, JF 2020](https://www.nber.org/papers/w25084)). | Unknown. The 2020 SEC risk-factor summary rule breaks format comparability. | EDGAR full text: the E2 fetcher, pointed at 10-K and 10-Q filings instead of 8-Ks. Public domain. | One-off: about 22k documents (500 firms × 4 a year × 11 years), roughly 10-30 GB raw, parsed and discarded. Incremental: about 2k a year. | 4 | 3 | 2 | L |
| 7 | Analyst revisions | Change in consensus EPS over 30-90 days. Price-target raises and cuts as events. | REV6 rated "clear" by Chen-Zimmermann (R0). Recommendation-change drift ≈ 0 in 2003-2010 (R0). | Likely weak, since large caps are heavily covered. | yfinance `eps_trend` (current vs 7/30/60/90 days ago) is **a snapshot only, with no history**. `upgrades_downgrades` has firm-level grades **and price targets** back to 2012 (MSFT 953 rows, JNJ 390; checked here). How well pre-2020 targets are filled is unverified. Yahoo personal-use terms. | Daily snapshot: 500 cheap calls. One-off price-target backfill. | 3 | 2 | 4 | S (collect) |
| 8 | 52-week-high momentum | Long stocks near their 52-week high, monthly. | Explains most momentum profits ([George & Hwang 2004](https://www.bauer.uh.edu/tgeorge/papers/gh5-paper.pdf)). | Fragile: crash risk, not significant outside calm markets (Barroso & Wang, via [Brunel](https://bura.brunel.ac.uk/bitstream/2438/31239/1/FullText.pdf)). | `raw.daily_prices` | Matview | 2 | 5 | 5 | S |
| 9 | Same-month seasonality (Heston & Sadka) | Long stocks that did well in this calendar month in past years. | 1963-2002 ([JFE 2008](https://econpapers.repec.org/RePEc:eee:jfinec:v:87:y:2008:i:2:p:418-445)). Mostly factor seasonality (Keloharju, Linnainmaa & Nyberg). | Unknown | Prices only start in 2015, so ≥ 5 years of lags exist only from 2020. | Matview | 2 | 3 | 5 | S |
| 10 | Morning analyst brief | Not a signal: one ranked page combining every live signal, plus today's Alpaca headlines for flagged tickers. | n/a | n/a | Whatever passes | Daily matview, < 100 KB | – | 5 | 5 | M |
| 11 | Pre-FOMC / macro drift | Long the index into FOMC announcements. | 49 bp in the 24 h before the announcement, 1994-2011 ([Lucca & Moench](https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr512.html)). | **Gone after 2015** ([Kurov, Wolfe & Gilbert](https://www.skidmore.edu/economics/documents/KurovWolfeGilbert-TheDisappearingPre-FOMC-Announce-Drift-200914.pdf)). Index-level only. | FRED / Fed calendar | Tiny | 1 | 5 | 5 | S |
| 12 | 13F crowding | Avoid crowded hedge-fund names. | Mostly predicts tail risk, not mean returns ([Brown, Howard & Lundblad, RFS 2022](https://ideas.repec.org/a/oup/rfinst/v35y2022i7p3231-3271..html)). | Not tested | EDGAR 13F information tables for thousands of filers; quarterly, 45-day lag. | Heavy one-off | 2 | 2 | 1 | L |
| 13 | Buyback announcements | Long after an authorisation. | Gone in 2003-2012 ([Fu & Huang](https://pubsonline.informs.org/doi/abs/10.1287/mnsc.2015.2150)). | No | 8-K / XBRL `PaymentsForRepurchaseOfCommonStock` (covered by #2) | – | 1 | 4 | 4 | – |
| 14 | S&P index adds/deletes | Trade the inclusion effect. | Disappeared ([Greenwood & Sammon](https://www.nber.org/system/files/working_papers/w30748/w30748.pdf)). | No. Our survivor universe also has no deletions. | Wikipedia | – | 1 | 2 | 5 | – |

Recommended order: **1 → 2 → 3** as research scripts in the E1 style, all in parallel with
news-drift E2-E7. Start the cheap collectors for **5 and 7 now**, because history can't be bought
later for free. Build **10** once at least one signal passes.

## 2. Implementation specs for the top 6

Every study follows the same rules:
- A read-only research script in the `event_drift.py` style. Reuse `attach_paths`, `summarize`,
  `breakpoints` and `drift.clustered_se`.
- Hypotheses are fixed in the plan before any results are seen.
- One **primary** metric each. Pass = **|t| ≥ 3** (quarter-clustered), the expected sign, and n ≥ 300
  events (or ≥ 30 quarters for calendar-time sorts).
- Secondary, descriptive only: the same sign in both 2015-2020 and 2021-2026.
- Benchmark: the equal-weighted universe mean over the same window ("vs average stock"), not ^GSPC.
- Event paths stop at the next earnings report's day −2 close (the E1.1 rule), unless the earnings
  day is itself the payoff (study A).
- Each new script gets a `tests/test_<name>.py` with synthetic frames covering no look-ahead, the
  bucket logic, and one hand-computed example.
- Branch per study: `research/<name>`. Schema only after the user signs off, in a `drift`-schema
  migration (pre-approved for drift-only migrations; dry-run first).

### A. Earnings-calendar signals (`python-api/calendar_drift.py`) — S, no new data

- **Events.** For each `(ticker, report_date)` in `raw.earnings` from 2012 on:
  - `expected = prior-year report_date + 364 days`, using only the report four quarters back (the
    300-430 day rule from `drift.double_events`).
  - `seasonality_rank` = rank of the year-ago quarter's `reported_eps` among the previous 20
    quarters' EPS. This is Chang et al.'s measure, known well before the report.
- **H-A1, announcement premium (primary).** Abnormal return from the close of `expected − 6`
  sessions to the close of the actual report day +1, vs the universe mean.
  - Primary metric: mean, quarter-clustered t.
  - Day 0 is included on purpose: the payoff is the announcement.
- **H-A2, seasonality (secondary to A1, its own primary).** Same window. Top minus bottom
  seasonality quintile, using previous-quarter breakpoints.
- **H-A3, late reporters.** Event = `expected + 5` sessions pass with no report. Drift from there to
  the report day +1.
  - Primary metric: mean vs the universe.
  - Its n will be small. If n < 300, report it as descriptive only.
- **Tables after sign-off.**
  - `drift.calendar_events`, a matview: `ticker, report_date, expected, seasonality_rank, ret_pre, ret_window`.
  - `drift.calendar_upcoming`: tickers whose yfinance next date falls within 10 sessions, with
    their ranks. Under 50 rows.
  - Both are refreshed in `drift.refresh()`.
- **Option fit.** Poor for long calls, because IV runs up into the report. A stock trade or a
  calendar spread is the natural expression. The setup engine can price it later.

### B. XBRL revenue surprise (`python-api/xbrl.py` + `drift_revenue.py`) — M

- **Fetcher.**
  - `companyfacts/CIK{cik:010d}.json` for the universe CIKs. Reuse E2's ticker→CIK map, throttle and
    403 back-off.
  - Cache the gzip files in `python-api/data/xbrl/` (gitignored).
  - Extract a fixed tag list into a long frame: `ticker, tag, fy, fp, start, end, val, filed, form, accn`.
  - Revenue tag priority: `RevenueFromContractWithCustomerExcludingAssessedTax`, `Revenues`,
    `SalesRevenueNet`, `RevenueFromContractWithCustomerIncludingAssessedTax`.
  - Also extract `NetIncomeLoss`, `NetCashProvidedByUsedInOperatingActivities`, `Assets`,
    `GrossProfit`, `PaymentsForRepurchaseOfCommonStock`.
  - Quarterly value = 3-month duration rows. Q4 = FY − (Q1+Q2+Q3). Keep the **first** `filed`
    value per period (point-in-time; later restatements are ignored).
- **Join.** Match a quarter to `drift.events` when its first `filed` date is ≤ day0 + 3 sessions.
  The 10-Q often lags the earnings release; if it isn't filed by then, the event has no SURGE.
  Report the coverage share.
- **SURGE** = (rev_q − rev_q−4) / sd(rev changes over the prior 8 quarters), as Jegadeesh & Livnat define it.
- **Primary metric (H-B1).** Drift_60 from the close of day +1. Compare SUE top fifth ∩ SURGE top
  fifth against SUE top fifth ∩ SURGE not top fifth. Quarter-clustered t on the quarterly differences.
- **Secondary.** The same comparison on the bottom side. Accruals and gross-profit decile spreads
  over 60 days (descriptive, expected ≈ 0).
- **Tables after sign-off.**
  - `raw.xbrl_quarterly`: about 515 × 7 tags × 70 quarters ≈ 250k rows.
  - Add `surge, surge_q` to the `drift.double_events` pattern, so `/anomalies` gets a third sort axis.
  - Pipeline: inside the existing `fundamentals` stage, not a new job name. The `public.job_runs`
    check constraint allows only `prices, factor_returns, fundamentals, refresh`.
  - Refetch only tickers whose EDGAR submissions show a 10-Q or 10-K newer than their last `filed`.
- **This also fixes** the gap in `raw.statement_items`, which only runs from 2025.

### C. Opportunistic insider buys (`python-api/insiders.py` + `insider_drift.py`) — M

- **Backfill.**
  - Download the quarterly zips, 2006q1→, to `python-api/data/form345/` (gitignored).
  - From SUBMISSION, REPORTINGOWNER and NONDERIV_TRANS, keep issuer CIK ∈ universe and
    `TRANS_CODE ∈ {P, S}`.
  - Keep: `accession, filing_date, owner_cik, is_director, is_officer, trans_date, code, shares, price, acquired_disposed`.
  - Accepted time: the daily index plus the filing index page for the 2-3k purchase filings. Don't
    fetch sales filings.
- **Classification (CMP 2012).**
  - Consider an insider in year Y only if they traded in each of years Y−3 to Y−1.
  - **Routine** = traded in the same calendar month in all three of those years.
  - **Opportunistic** = the rest.
  - Classifications are known at the start of Y, so there is no look-ahead.
  - The first usable year is 2009. Prices start in 2015, so the study runs 2015-2026.
- **Events.**
  - Day 0 = first session after acceptance. Merge same-ticker purchases within 5 sessions into one
    event, with `n_insiders` and dollar size.
  - Grade 1: opportunistic vs routine vs unclassified.
  - Grade 2: cluster (≥ 2 insiders) vs solo.
- **Primary metric (H-C1).** Drift_20 from the close of day +1 for opportunistic purchases, vs the
  universe mean. Quarter-clustered t.
- **Secondary.** Routine purchases (expected ≈ 0), clusters, opportunistic sales (expected weak),
  drift_60.
- **If n < 300**, the study is descriptive. That is likely in the S&P 500, so count n first; it is
  a 5-minute check once the backfill exists.
- **Tables after sign-off.**
  - `raw.insider_trades`: about 300k rows.
  - `drift.insider_events`: a matview.
  - The setup engine gets `event_type = 'insider'`, the generalisation step already listed in
    `announcement-drift.md` §8.
  - Live updates: the daily index for Form 4s filed by universe CIKs, added to the `fundamentals` stage.

### D. Short interest and days-to-cover (`python-api/short_interest.py`) — S

- **Fetch.**
  - POST `https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest`, filtered by
    `settlementDate` (equal), paging by offset.
  - Keep: `symbolCode, settlementDate, currentShortPositionQuantity, averageDailyVolumeQuantity, daysToCoverQuantity`.
  - FINRA's `daysToCoverQuantity` is rounded to whole days. Compute DTC = short shares /
    20-day average volume from our own prices instead.
  - Short ratio = short shares / `raw.shares_outstanding` (point-in-time).
  - Public data **lags settlement by about 8 business days**. Signal date = FINRA's publication date
    (settlement + 8 business days, a stated shortcut), never the settlement date.
- **Primary metric (H-D1).** Calendar-time sort on each publication date into DTC quintiles.
  Forward 10-session return of top minus bottom vs the universe mean. t on the per-date spreads
  (about 200 dates, Newey-West with 1 lag, since 10-session holds overlap the 2-week spacing).
- **Secondary.** As a PEAD veto: top-fifth PEAD drift_20 with DTC in the top quintile vs the rest.
- **Tables.**
  - `raw.short_interest`: about 100k rows.
  - Latest DTC quintile joined into `drift_setups` as a column. Display is derived only.

### E. Options-implied skew and IV spread (collector now, test in about 12 months) — M

- **Collector.** Runs in the refresh stage after the setups snapshot.
  - For every universe ticker, take one Yahoo expiry nearest 30 DTE.
  - Solve IVs with the existing `drift.implied_vol` and store one row per ticker per day in
    `drift.iv_surface_daily`: `ticker, date, expiry, spot, atm_call_iv, atm_put_iv, otm_put_iv (K/S≈0.95), otm_call_iv (K/S≈1.05), call_oi, put_oi, call_vol, put_vol`.
  - About 500 rows a day, about 130k a year. **Never store full chains.**
  - Four workers like `SETUP_WORKERS`, about 5 min. A failure marks the run partial.
- **Signals.**
  - Skew = otm_put_iv − atm_call_iv (Xing, Zhang & Zhao).
  - IV spread = atm_call_iv − atm_put_iv (Cremers & Weinbaum).
- **Primary metric (H-E1, fixed now, run once ≥ 50 weekly observations exist).** Weekly skew
  quintile. Next-week return of bottom minus top skew vs the universe mean. t on the weekly
  spreads, |t| ≥ 3.
- **Optional earlier test.** The DoltHub 2019→ option table, read-only and downloaded once, to run
  H-E1 on 2019-2026 history. Check its licence first (R0 found DTE ≤ 60 and strikes within ±20%,
  which is enough for 30-DTE skew).
- **Immediate use without a test.** Show skew and the IV spread as context columns on
  `/anomalies` setups, labelled "not validated".

### F. Lazy Prices (`python-api/lazy_prices.py`) — L, after E2 lands

- **Fetch.** Extend the E2 fetcher with `form ∈ {10-K, 10-Q}` and the primary document only.
  - Extract Item 1A (Risk Factors) and MD&A by heading regex, with whole-document similarity as the
    fallback.
  - Store only `ticker, accession, filed, section, n_words, sha256, tf vector` (sparse, about 2k
    terms, or a hashed 2^18 vector) in a parquet cache. Discard the raw HTML once it is parsed, to
    stay under about 1 GB on disk.
- **Signal.** Cosine similarity to the same section of the same fiscal quarter a year earlier, the
  CMN comparison. Signal date = filing acceptance + 1 session.
- **Primary metric (H-F1).** Monthly sort on the latest similarity (filings in the previous 3
  months). Quintile 5 (non-changers) minus quintile 1 (changers), next-3-month return vs the
  universe mean. t on the monthly spreads with Newey-West (2 lags), |t| ≥ 3, about 120 months
  (2016-2026).
- **Secondary.** Risk Factors only. A pre/post-2021 split (the format break from the SEC's 2020
  risk-factor summary rule).
- **Tables after sign-off.** `drift.filing_similarity`: about 22k rows. A monthly quintile
  snapshot goes into the brief.

## 3. Architecture for computational leanness

The rule: **precompute everything that depends only on settled data, once a day, in SQL. Fetch
live only what changes intraday, for one ticker, on demand.** This is already the pattern of
`warehouse.refresh()` → `drift.refresh()` → `drift.snapshot_setups()`. Extend it rather than
adding services.

**Precompute daily** (Cloud Run pipeline, `refresh` stage; total budget under 10 min):
- **Raw tables**, append-only and incremental:
  - `raw.xbrl_quarterly`, `raw.insider_trades`, `raw.short_interest`.
  - `drift.iv_surface_daily`, the one-row-per-ticker summary.
  - Each loader asks "what is new since my max(date)?" Never re-pull history daily.
- **Small matviews**, one per signal, each refreshed `concurrently` where a unique index allows:
  - `drift.calendar_upcoming`, `drift.insider_events`, the SURGE columns, the DTC quintile.
  - Each has a `public.*` security-invoker view selecting **only the columns the page draws**.
- **One `drift.brief` matview**, the morning brief:
  - One row per (ticker, signal) where a signal is active, with `as_of, signal, grade, direction, expected_drift, t_of_study, link`.
  - Ranked by evidence (whether the study passed) × grade. Expected size: under 300 rows, under 100 KB.
  - Alpaca headlines join at render time and are limited to flagged tickers.
- **Job names.** Add the new fetches inside the existing `fundamentals` and `refresh` stages.
  Otherwise each new name needs a migration to the `job_runs` check constraint.

**Compute live, on demand, briefly cached:**
- **A single ticker's full option chain and live quote** (the Option Lab, the setup detail page).
  - The Python endpoint fetches it from Yahoo and keeps it in an in-process TTL cache, 60-300 s,
    like `market.PRICE_CACHE_TTL_SECONDS`.
  - Next reads it with `cache: 'no-store'`. Chains are what broke the data cache. Keep them out of
    `unstable_cache` / `use cache`, or cache a **trimmed** chain: ±25% strikes (`STRIKE_BAND`), ≤ 3
    expiries, only `strike, bid, ask, iv, oi`. That is about 20-60 KB per ticker.
- **Payoff, Kelly and CRRA maths** stay client-side in `lib/option-lab.ts`, from that payload.

**Payload budgets.**
- Any cached item ≤ 500 KB, which leaves 4× headroom under Next's 2 MB data-cache cap.
- Per-page RSC payload ≤ 300 KB gzipped.
- Enforce both with the existing pattern in `lib/drift.ts`:
  - Large aggregate reads use `fresh` (`revalidate: 0`) and are **reduced before caching**:
    `readToday` caches the mapped `TodaySetup[]`, not the raw rows.
  - Prefer projecting in the `public.*` view (no `select=*` on wide tables) to trimming in TypeScript.
  - Curves and paths go to the client as arrays of numbers, not arrays of objects.
- Add a test that serialises each cached loader's output from a fixture and asserts it is under
  500 KB.

**Previous-close fallback.**
- Every snapshot table is keyed by `(as_of, …)` and keeps the last N sessions: 10 for setups, all
  for `iv_surface_daily`.
- The `public.*_latest` views select `max(as_of)`, so the page always has the last good snapshot
  even when today's run failed. `job_runs` drives the freshness strip that already shows staleness.
- Live endpoints read through: try Yahoo; on error or timeout (≤ 3 s), return the stored
  `as_of` row with `stale: true`. The page shows "as of <date> close" instead of an error.
- Write-through stays the pipeline's job. Request handlers never write, so a traffic spike can't
  hammer the DB or Yahoo.
- Cache invalidation stays on the existing `VALUATIONS_CACHE_TAG`, revalidated after the
  pipeline's refresh completes.

**One-off backfills run locally, never on Cloud Run.**
- Each is a resumable script that caches raw downloads under `python-api/data/<source>/`
  (gitignored), then bulk-upserts the extracted rows with `copy`.
- XBRL is about 2 min. Form 345 is about 80 zips. FINRA is about 210 requests. Lazy Prices is
  about 22k documents, roughly 1 h at 8 req/s.
- SEC limits: 10 req/s, with the `SEC_USER_AGENT` already in `python-api/.env`.

## Sources checked live during this review (2026-12-06)

- SEC companyfacts for AAPL (CIK 320193) and KO (CIK 21344): first `filed` 2009-07; `SalesRevenueNet`
  ends in 2018, after which other revenue tags take over.
- FINRA `consolidatedShortInterest`: AAPL has rows on 2018-01-12, 2019 and 2020 dates; 2015-01-15,
  2016-01-15, 2017-01-13 and 2017-06-15 return nothing.
- yfinance 1.8.0: `eps_trend` and `eps_revisions` are current snapshots. `upgrades_downgrades`
  columns are `Firm, ToGrade, FromGrade, Action, priceTargetAction, currentPriceTarget, priorPriceTarget`,
  starting 2012.
