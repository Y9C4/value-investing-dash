# Free history extensions: feasibility (checked 2026-12-06)

Read-only research. No files edited, nothing written to any database, no signups. Scratch scripts and test pulls live in the session scratchpad, not the repo. The DB was unreachable (samarmac offline, `ssh -fN dbtunnel` timed out), so nothing below was compared against `raw.earnings` or `drift.events`; every such check is listed as "to run".

Verdicts:

| Item | Verdict |
|---|---|
| A. DoltHub options, H-E1 | GO, via a local `dolt clone` (9.1 GB). The SQL API works but is slow and flaky. |
| B. 2008-2014 prices, yfinance | GO. One batch download, about 90% of names usable. Needs a stitch and a wrong-entity filter. |
| C. 2010-2014 events from EDGAR | GO. 8-K 2.02 dates are reliable from 2005. SRW SUE is computable from 2011, not 2010. |
| D. Seam | Three `load` functions. A new `history.py` plus parquet under `data/history/`. |

## A. DoltHub post-no-preference/options

**Licence.** `dolt_docs` holds `LICENSE.md` (CC BY-SA 4.0, 20 KB) and `AGENT.md`. There is no README. CC BY-SA 4.0 allows redistributing a derived table, even commercially, if we attribute it and share it under the same licence. For private research use that costs nothing. The real risk is upstream provenance: the uploader may not hold rights to the scraped vendor data, and the repo gives no source.

**Size and schema.**
- Size: 9,098,628,051 bytes (DoltHub GraphQL `repo.size`).
- Tables: `option_chain` and `volatility_history`.
- `option_chain` columns: `date, act_symbol, expiration, strike decimal(7,2), call_put ('Call'/'Put'), bid, ask, vol decimal(5,4) (IV), delta, gamma, theta, vega, rho`.
- Primary key is `(date, act_symbol, expiration, strike, call_put)`.
- There is no spot price, no open interest and no volume. Spot must come from `raw.daily_prices` (2015 on, fine).
- `volatility_history` has `iv_current` and `hv_*` per symbol per day.

**Coverage, measured.**
- Last date is 2026-12-04, so the repo is still updated.
- First date is 2019-02-09.
- Cadence changes over time:
  - 2019: weekly, dated Saturday (2019-02-09/16/23 and 2019-06-08/15/22 all seen) (the data is the Friday close: a strike-170 AAPL call showed delta 0.54, and AAPL closed 170.41 on Fri 2019-02-08, 42.6025 times 4 for the 2020 split, per yfinance). Map a Saturday date to the previous session.
  - 2020-2023: Mon, Wed, Fri.
  - 2025: daily.
- A weekly Friday panel therefore exists for the whole span, about 400 weeks.
- Only about 3 expiries per ticker per date. AAPL on 2024-06-14 had 14, 28 and 49 DTE.
- AAPL had 66 rows on 2019-02-09 and 154 on 2024-06-14.
- Historical tickers appear as-of: FB and COG, later META and CTRA. A ticker map is needed.
- Tested names (AAPL, KO, JPM, XOM, BRK.B, BF.B, GOOGL, HD, ALB, NVDA, ABNB, CTRA, META) were all present.
- Thin chains: BF.B has 16-24 rows and ALB 24 rows in 2019. Their OTM put IV will be noisy or missing.

**How to read it for free.**
1. Dolt SQL API (`https://www.dolthub.com/api/v1alpha1/post-no-preference/options?q=...`), no key.
   - No published rate limit (the docs page says only "Alpha").
   - Server timeout is about 55 s. Past it, the response is `context deadline exceeded` with partial rows, or a 504 after 60 s.
   - `min(date)`, `count(distinct ...)` and whole-date queries over all tickers time out.
   - The primary key leads with `date`, so filter on `date` first.
   - Tested: `date = X and act_symbol in (50 tickers) and expiration between X+21d and X+42d and abs(delta) between 0.15 and 0.6` returned 452 rows in 13 s, complete. 15 tickers over all strikes took 10 s.
   - One Friday for 503 tickers is about 10 batches, so 2-3 minutes. 400 weeks is about 4,000 requests and 15-20 hours serial.
   - That is feasible overnight but fragile: it needs retry, resume and a politeness sleep.
2. `dolt clone post-no-preference/options`. No account is needed for public data.
   - Download is about 9.1 GB, plus working space.
   - `dolt` is not installed (`brew install dolt`).
   - The Mac has 20 GB free at 90% full, which is tight. Clone to the samarmac host or an external disk.
   - Then query locally with `dolt sql -r csv -q ...`. A full-history lean query takes minutes, with no timeouts.
   - Recommended.
3. CSV export. Not seen offered for this repo. The SQL API accepts `.csv` only per query. Skip.

**Lean pull.** One row per ticker per Friday, 503 tickers, 2019-02 on, about 200k rows.
- Pick the expiry nearest 30 DTE inside 14-49 DTE.
- Use K/S as H-E1 is registered (ATM, 0.95, 1.05). Spot is in `raw.daily_prices` for all of 2019+, so the Friday close gives K/S. The server-side delta filter (`abs(delta) between 0.15 and 0.6`) is only a row-count reducer for the pull, not the definition. Using delta instead would be a deviation from the registered test.
- Output: `atm_call_iv, atm_put_iv, otm_put_iv, otm_call_iv, expiry, dte`.

**Quality caveats.**
- `vol` is vendor IV with 4 decimals. There is no source documentation, and ITM IVs are noisy: AAPL 180C showed 0.33 against 0.30 for the 180P.
- Bid/ask can be 0.
- No open interest or volume, so no liquidity filter.
- Dated by scrape day: the 2019 Saturday rows are the Friday close. Use the signal from the next session's close to avoid look-ahead.
- No dividends or borrow data.
- 3 expiries mean the "nearest 30 DTE" is really 21-42 DTE, which varies.
- Survivor universe is unaffected, since the option table is as-of.

**H-E1 now?** Yes, as specified.
- About 400 weekly observations against the 50 required, 2019-2026.
- The skew is `otm_put_iv − atm_call_iv` and the spread is `atm_call_iv − atm_put_iv`.
- Weekly quintile sort. Next-week return of bottom minus top, versus the universe mean, with t on weekly spreads and |t| ≥ 3.
- The needed new code is only the lean pull (about 60 lines). The returns come from the existing price frames.
- Caveats: the Friday close IV is stale for the Monday trade (use Friday signal, Monday close entry), and the effect is documented as decaying (roadmap §1 row 5).

## B. Free 2008-2014 prices for today's S&P 500 constituents

yfinance 1.8.0 is installed in `.venv`. Tested on 2007-12-31 to 2015-01-05 with `auto_adjust=False`.

**Speed.** 17 tickers plus ^GSPC took 1.3 s in one `download` call. 503 tickers should take 1-3 minutes, about 500 requests under the hood. Chunk by 50 with a 2 s sleep, and cache per-ticker parquet for resume. This is a one-time pull.

**Quality.** All 10 long-history names tested (AAPL, MSFT, JPM, XOM, BRK-B, NVDA, KO, GE, GOOGL, plus V from 2008-03) had every ^GSPC session (1,766) with 0 missing versus ^GSPC, 0 zero-volume days, and the splits present (AAPL 7:1, KO 2:1, BRK-B 50:1, GOOGL). Jumps over 25% (JPM 2009-01-21, NVDA 2008-07-03, META 2013-07-25) are real moves. `Close` is split-adjusted to today (AAPL 2008-01-02 is 6.96, which is 194.84/28). `Adj Close` is also dividend-adjusted as of the fetch date.

**Random 60 of the 503 tickers (seed 7).**

| Class | Count | Examples |
|---|---|---|
| Full history (1,750+ sessions from 2008) | 50 | |
| Legitimately later listing | 5 | VEEV 2013, HCA 2011, SYF 2014, ALLE 2013, LYB 2010 |
| Not yet listed | 2 | CVNA, GEHC |
| Broken or wrong entity | 3 | AVB (yfinance returns 0 rows for the range and 1 row for `period=max`), SW (price 8.15 to 22.52 with 0 volume since 2008-06, not the current company), AMCR (price 38-56, 0 volume since 2012) |

Earlier probes: CTRA (ex-COG), FOXA (21CF to new Fox in 2019), ABNB and PYPL had no data for the range. Extrapolated to 503: about 80% full, about 10% partial or not yet listed, about 5% broken (95% interval roughly 1-14%).

Failure modes:
- A reorganised or renamed ticker loses history (CTRA, FOXA).
- A reused ticker carries another security's prices (SW, AMCR). The signature is `Volume == 0` for the whole pre-period.
- Some names are simply blank (AVB).

**Stitching.** yfinance's `Adj Close` is rebased to the fetch date, so a dividend after 2015 changes the factor.
- Fetch through 2015-01-06, so there is an overlap with `raw.daily_prices`.
- Rescale `adj_close` by `db_adj(first overlap date) / yf_adj(same date)`.
- Check the factor is near 1 for non-dividend names, and that returns across the boundary agree.
- Drop a ticker if the overlap return differs by more than 1% or if its pre-period volume is zero.

**Stooq.** `stooq.com/q/d/l/` and `stooq.pl/q/d/l/` returned HTTP 200 with a "requires JavaScript to verify your browser" page, not CSV. It is not scriptable now. Other free sources (Alpha Vantage, Tiingo, Polygon) need signup or are rate-limited to tiny budgets, so they were not tried.

**Delisted names.** None verified free. The universe stays survivors only. Pre-2015 survivorship is stronger than in the 2015+ sample, since names that dropped out of the S&P 500 between 2008 and 2014 are missing. Benchmarking to the equal-weighted universe mean removes level bias but not the cross-sectional selection (winners-only).

## C. Pre-2015 earnings events without paid data

### C1. Report dates from 8-K Item 2.02
Tested the submissions API (`data.sec.gov/submissions/CIK….json` plus `filings.files[]` older pages) for 10 tickers.
- **2.02 per year per ticker:**
  - 2004: 0-2 (Item 2.02 took effect Aug 2004).
  - 2005: 4-5 (AAPL, MSFT and GE at 5, others 4).
  - 2006-2014: 4 a year for nearly every ticker-year tested, with exceptions of AAPL (7 in 2006, 5 in 2008), ORCL (5 in 2006, its first year) and single extras (JPM 2012, CAT 2009).
  - ORCL starts in 2006 and XOM is empty: both changed CIK (ORCL 1341439, XOM 2115436). Old CIKs are needed. `edgar.OLD_CIKS` has XOM only. Run `python edgar.py gaps` for the rest.
- **`items` field:** populated for every 8-K from 2001 on in the tested names.
- **Reliable range:** from 2005. Before Aug 2004 it was Item 12, which this field does not label 2.02.
- **Same cache for 2015 on:** 1,895-2,079 2.02 filings a year across about 500 tickers. 82% of tickers had 3-5 in 2015, 97% by 2026. The pre-2015 share of tickers with 3-5 per year is untested beyond the 10.
- **Timestamp:** `acceptanceDateTime` is in the submissions JSON, so the report time needs no index-page fetch. 8-K filing date is the report date, or the next day for some. The match rate against `raw.earnings` is a to-run check (the E4 pipeline's bar is `MATCH_BAR` = 80% within ±1 session).
- **Cost, dates only:** about 515 CIKs × 2-14 pages is about 1,500 requests, 3-5 minutes at 8 req/s.
- **Cost, with exhibits (needed only for tone studies H5/H6):** about 31k filings 2010-2014 (the 75k from 2015 on is 6.3k a year), 2 requests each. About 2-3 hours at 8 req/s, about 0.5 GB.

### C2. Quarterly EPS from companyfacts
Fetched the 12 CIKs (AAPL, KO, JPM, MSFT, HD, PFE, CAT, GE, ORCL, DHR, ALB, TXN).
- **Units and tags.** EPS is unit `USD/shares`. `xbrl.py` keeps only the `USD` unit and a fixed tag list, and discards the JSON, so it has no EPS. Tags are `EarningsPerShareDiluted` (every ticker), then `EarningsPerShareBasicAndDiluted`, then `EarningsPerShareBasic`. Each fact has `filed`, `form`, `fp`, `fy`, `start` and `end`, so it is point-in-time.
- **How far back.**
  - Large accelerated filers: the first 10-Q with XBRL is filed 2009-07 to 2009-10 (AAPL 2009-07-22, MSFT 2009-10-23). Its prior-year comparative column gives quarter ends from 2008-06 (MSFT 2007-09).
  - Phase-in for smaller filers is mid-2010 (ALB's first filing 2010-08-06, first period 2009-06).
- **Q4.** Q4 is not tagged. Derive it as FY minus the 9-month YTD (both are tagged), as `quarterly_revenue` does for revenue, but with the YTD instead of the sum of three. EPS is not strictly additive with share-count changes, which is a small error.
- **Restatement and splits (a trap, verified).** Per-share EPS is restated for splits in later comparatives, so the revenue rule (earliest `filed` per period) is wrong here. AAPL's June-2013 quarter is 7.47 in the 10-Q filed 2013-07 and 1.07 in the 10-Q filed 2014-07 (after the 7:1 split of 2014-06); its June-2014 quarter is 1.28. A first-filed series would give a seasonal difference of 1.28 − 7.47. KO Sept-2011 is 0.95 first filed and 0.48 after the 2012 2:1 split. Rule: take EPS_q and EPS_{q-4} from the same 10-Q (it carries both columns on one share basis), so each difference is split-consistent. The standard deviation window and the H-A2 20-quarter rank mix filings, so rescale each past difference or EPS by the splits between its filing and the event date (yfinance `Stock Splits`, cached in `yf/`).
- **Event to quarter join.** The 10-Q is filed weeks after the 8-K 2.02, so `filed` cannot be the look-ahead guard (it would drop nearly every event). Join each 2.02 to the fiscal period ending 10-75 days before it (Q4: the 10-K period), and use `filed` only to check that the 10-Q arrived within about 60 days. The EPS is known from the release itself, which is the 8-K.
- **Basis.** XBRL gives GAAP EPS, but `raw.earnings.reported_eps` and the `drift.events` surprise are Yahoo's analyst-basis EPS against consensus. These are different signals.

### C3. Seasonal random walk SUE
SUE = (EPS_q − EPS_{q−4}) divided by the standard deviation of the previous 8 such differences, with a minimum of 6.
- Computed on the 12 sample tickers, from the first quarter with 6 or more prior differences (dates only: the SUE values were not computed or checked, and the split trap above was found afterwards):
  - 2010-03 (MSFT), 2010-12 (AAPL, CAT, GE, JPM, PFE, TXN), 2011-01 (HD), 2011-02 (ORCL), 2011-04 (KO), 2011-12 (ALB), and 2012-03 (DHR, which had a gap).
  - So the earliest SUE reports are Jan-Feb 2011 for most large caps, and 2012 for the phase-in names.
- **Not computable for 2010 events** except MSFT. Relaxing to 4 prior differences gives about 2010 Q3.
- **Event counts.**
  - 2.02 events 2010-2014: about 5 × 1,800 = 9,000 (4 per ticker verified in the sample, 1,895 in 2015 as the upper bound, minus the ~5% broken-price names).
  - SUE-eligible 2011-2014: about 16 quarters × 430 = about 6,500-7,500 (about 5,500 if 8 differences are required).
  - That adds about +30% to the 22,972 existing events (63 quarters instead of 47 for clustered t).
  - Calendar H-A1 and H-A3 need only 2.02 dates and prices, so they extend back to 2009 (about 1,800 more events).
- **Rank for H-A2** needs 20 quarters of EPS, so the 2008-Q3 start gives a rank only from 2013.
- **To keep one definition,** also compute SRW SUE for 2015 on from the same cache, and report the correlation with the analyst decile on the overlap (to run, needs the DB).

## D. Minimal design

### D1. What loads from the DB today
Read: `event_drift.py`, `calendar_drift.py`, `filing_drift.py`, `edgar.py`.

| Where | Reads | Used by |
|---|---|---|
| `event_drift.load(conn)` | `raw.daily_prices` (universe plus ^GSPC), `raw.earnings`, `raw.dividends`, filtered by `raw.company_profile.in_universe` | `event_drift.main`, `filing_drift.main` |
| `calendar_drift.load(conn)` | `raw.daily_prices`, `raw.earnings` (`reported_eps`) | `calendar_drift.main` |
| `filing_drift.load_events(conn)` | `drift.events` (`ticker, report_date, day0, quarter, surprise, decile, reaction, drift_60`) | `filing_drift.main` (H5 only) |
| `edgar.universe()` | `raw.company_profile` | `edgar.py fetch` default tickers (pass `--tickers` instead) |

Everything else is pure DataFrame code: `abnormal_returns`, `attach_paths`, `calendar.windows`, `filing_drift.run(root, prices, earnings, devents)`. `filing_drift.run` reads the EDGAR cache from `root` (`EDGAR_CACHE_DIR` overrides it).

**Smallest seam:** the three loaders return frames, so splice the parquet part into their return values. The 2015+ part still comes from the DB, so `conn` stays.

### D2. Files and functions
New `python-api/history.py`, about 200 lines, command line like `edgar.py`:
- `history.py prices`
  - yfinance in chunks of 50.
  - Writes `data/history/yf/{ticker}.parquet`, then `prices_pre2015.parquet` with `ticker, date, close, adj_close, volume`, plus ^GSPC.
  - Drops zero-volume tickers.
  - The stitch factor is applied at load time, from the DB's first rows.
- `history.py dividends`: from yfinance actions, `dividends_pre2015.parquet`.
- `history.py filings`
  - Reuses `edgar.list_filings(client, ticker, cik, "2005-01-01")` and keeps the 2.02 rows.
  - Writes `report_dates.parquet` with `ticker, cik, accession, filing_date, accepted_et`.
  - One report per quarter, by dropping a 2.02 within 45 days of the previous one.
- `history.py eps`
  - Reuses `edgar.Client` and `Limiter`.
  - Fetches companyfacts, keeps the EPS tags (unit `USD/shares`), and writes `eps_q.parquet` with `ticker, end, eps, eps_prior_year, filed, accn, tag, derived` (both EPS values from the same filing), derived Q4 included. (Or extend `xbrl.extract` with a second unit, but that function discards the raw JSON, so a refetch is needed either way.)
- `history.py events`: `srw_sue(eps_q)` (same-10-Q differences, split-rescaled), `decile on the previous quarter's breakpoints` (the same rule as the migration, at least 100 events), then `ed.attach_paths` for `reaction` and `drift_60`. Writes `events_srw.parquet` in the `drift.events` column shape.
- Loaders:
  - `splice_prices(prices)`: rebase `adj_close`, concat before the DB's first date per ticker.
  - `splice_earnings(earnings)`: concat `report_dates` before 2015-01-01, with `reported_eps` from `eps_q`.
  - `splice_divs(divs)`: concat.
  - `splice_events(devents)`: with `--extend`, replace `drift.events` entirely by `events_srw.parquet` for the whole 2011+ sample (2015 on included), so one sorting variable is pooled. The analyst decile is kept only for the unchanged 2015+ reproduction run (`--extend` off).

Edits in existing files, a few lines each:
- Each of the three `load` functions ends with `return history.splice_*(...) if EXTEND else ...`. `EXTEND` is a `--extend` flag or `HISTORY_EXTEND=1`.
- `filing_drift.main`: pass `EDGAR_CACHE_DIR` as is.
- Run `python edgar.py fetch --since 2010-01-01 --tickers ...` once to fill the same manifest. It skips filings already `ok`, so no new reader is needed. Only needed for the tone studies; item-only H3 and H6 can use `report_dates` and the submissions `items`, but `filing_drift` expects exhibit text, so for those first drop the tone join or accept the 2-3 h fetch.

Cache layout, all gitignored:

```
python-api/data/history/
  yf/{ticker}.parquet           raw yfinance per ticker (resume)
  prices_pre2015.parquet
  dividends_pre2015.parquet
  report_dates.parquet          8-K 2.02 per ticker
  eps_q.parquet                 quarterly EPS and its year-ago value, same filing
  events_srw.parquet            drift.events-shaped, SRW SUE
  manifest.json                 fetch dates and counts
```

### D3. Study by study
- `calendar_drift`
  - H-A1 and H-A3: prices plus `report_date`. Extends to 2009. `calendar()` needs a report 300-430 days back, so the first events are 12 months after the first 2.02.
  - H-A2: needs `reported_eps` for 20 quarters, so from 2013 only. Use the XBRL EPS for both halves so the rank has one definition.
  - `SPLIT = 2021-01-01` could add a 2009-2014 sub-period.
- `event_drift`
  - E1 dividends: needs `dividends_pre2015`. `INIT_AFTER` stays 2016, so pre-2015 initiations are not flagged.
  - E2 shocks: prices plus report dates for the ±3 session exclusion.
  - The `^GSPC` benchmark is in the price splice.
- `filing_drift`: H3 and H6 use filings (cache) plus prices plus reports. H5 uses `devents` (SRW decile) plus release text.
- `short_interest` is not applicable (FINRA starts 2018).

### D4. Checks before trusting any result
1. Stitch: the pre- and post-2015 return on 2015-01-02 for a sample of tickers, and the factor distribution.
2. Report-date match: 2.02 filing dates against `raw.earnings` for 2015-2024, at least 80% within ±1 session.
3. SRW decile against the analyst decile on the overlap: report the rank correlation.
4. Pre- and post-2015 numbers reported separately next to the pooled number, the way P3 splits the sample.
5. Existing 2015+ results must reproduce exactly when `--extend` is off.

## Ordered plan
1. **B first**, 30 minutes of code plus a 3-minute pull: `history.py prices` and `dividends`. It unblocks calendar H-A1, A3 and E1/E2.
2. **C1**, `history.py filings`: dates only, about 4 minutes. This gives calendar and E2 their report dates for 2005 on.
3. **C2 and C3**, `history.py eps` and `events`: about 10-15 minutes of fetch. Gives the SUE and H5.
4. **D loaders and the checks** above, then rerun the three studies with `--extend`.
5. **A in parallel**: install dolt on samarmac or an external disk, clone, run the lean query, and run H-E1.
6. **Last, optional:** 2010-2014 exhibit fetch (2-3 hours) for H5/H6 tone.

Not checked: the DB-side comparisons, Stooq through a browser, the DoltHub row count (count queries time out), and the 2.02 reliability beyond 10 tickers.
