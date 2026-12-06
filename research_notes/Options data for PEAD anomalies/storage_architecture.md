# Storage architecture for EOD options chains and event data (PEAD and later announcement anomalies)

Scope: how to store and warehouse end-of-day options chains plus event/announcement data on the existing stack (Supabase Postgres raw -> warehouse -> public, new `drift` schema; FastAPI on Cloud Run with a nightly Cloud Scheduler run; ~500 S&P 500 tickers; raw.earnings ~23.7k events since 2007; raw.daily_prices from 2015). Researched 2026-12-05.

Headline recommendation (details and sources below): a hybrid. Keep raw options chains in date-partitioned Parquet in a GCS bucket in the same region as Cloud Run, and query them with DuckDB or Polars for backtests and ML. Postgres (`drift` schema) holds only small objects: the events registry, per-ticker-per-day chain features (ATM IV, implied move, skew, liquidity), per-event signals and the serving views. Full chains in Postgres would fit the disk budget (roughly 25-50 GB a year), but they are the wrong fit for a Micro/Small instance that also serves the public site and is shared by dev and prod. Supabase TimescaleDB is deprecated on Postgres 17, so it is not an option.

## Sizing: rows per ticker per day, bytes per row, yearly volume, and Supabase limits

### Takeaway
A typical S&P 500 chain has on the order of 1,000-1,500 contracts, a mega-cap 3,000+. Full chains for 500 names come to about 0.5-0.75M rows a day, or 125-190M rows a year. That is roughly 25-50 GB a year in Postgres and an estimated 3-5 GB a year in Parquet. A -5..+60-day earnings window covers essentially every trading day, so it saves almost nothing. A filtered chain (DTE <= 120, a moneyness band, OI > 0) cuts volume about 4-6x, to roughly 4-8 GB a year in Postgres. Per-ticker-day derived features are trivial at about 126k rows a year.

### Cited Findings
- AAPL: 23 listed expirations and 3,276 contracts (undated snapshot on the page) — [MarketXLS AAPL options](https://marketxls.com/stocks/AAPL/options)
- AAPL open interest across listed expirations totals about 5.7M contracts (late-2026 snapshot) — [OptionCharts AAPL statistics](https://optioncharts.io/options/AAPL/option-chain-statistics)
- CLX, a typical non-mega-cap S&P 500 name: only 8 listed expirations (Dec 2026 to Jan 2029). Total OI is about 89k and daily volume about 4k contracts, so most of the chain has thin or zero volume — [OptionCharts CLX statistics](https://optioncharts.io/options/CLX/option-chain-statistics)
- Unique option securities that traded (unique OSI identifiers in OPRA trade data) rose from 594,488 in 2012 to 4,866,065 in 2025 (+719%). This counts contracts that traded at least once that year across all underlyings, not a daily listed count — [SEC options market structure roundtable](https://www.sec.gov/files/roundtable-options-market-structure.pdf)
- Massive (formerly Polygon) Options Day Aggregates flat files are one gzipped CSV per day (`YYYY-MM-DD.csv.gz`) covering all US options. Sampled sizes run about 2-4.4 MB a day (2021-2025, growing; Dec 2025 about 3.3-3.4 MB) — [Massive day aggregates listings, e.g. 2025/10](https://massive.com/docs/flat-files/options/day-aggregates/2025/10), [2025/12](https://massive.com/docs/flat-files/options/day-aggregates/2025/12)
- The schema of that file is ticker (`O:SPY230327P00390000`, OCC-style), volume, open, close, high, low, window_start (ns) and transactions. It has no bid/ask, OI, IV or greeks, and history goes back to 2014-06-02 — [Massive day aggregates docs](https://massive.com/docs/flat-files/options/day-aggregates.md)
- ORATS one-minute data is one gzip CSV per underlying per date (390 snapshots a day). Its full history is quoted as about 28 TB, growing about 21 GB a day (CSV) or about 12 GB of Parquet a day. ORATS near-EOD is one snapshot a day back to 2007. Note that the figures come from search snippets of ORATS pages and the sources disagree — [ORATS one-minute data](https://orats.com/one-minute-data), [ORATS near-EOD](https://orats.com/near-eod-data)
- Postgres row overhead: the tuple header is 23 bytes (padded to the MAXALIGN multiple) plus a 4-byte line pointer per row, in 8 kB pages with a 24-byte page header — [PostgreSQL storage page layout](https://www.postgresql.org/docs/current/storage-page-layout.html)
- Supabase Free: 500 MB database-size quota per project, a fixed 2 GB disk, read-only mode at 95% disk, and projects pause after 1 week of inactivity — [Supabase database size](https://supabase.com/docs/guides/platform/database-size), [Supabase pricing](https://supabase.com/pricing)
- Supabase Pro: from $25/month with $10/month compute credits (covers Micro: 1 GB RAM at $10/month; Small: 2 GB at $15/month). It includes 8 GB disk per project, then $0.125/GB-month (gp3; io2 $0.195/GB-month from the first byte), 100 GB file storage then $0.0213/GB, 250 GB egress then $0.09/GB, and daily backups kept 7 days. PITR costs $100/month per 7 days — [Supabase pricing](https://supabase.com/pricing), [Supabase disk size usage](https://supabase.com/docs/guides/platform/manage-your-usage/disk-size)
- Pro disk autoscaling: grows by 50% when the disk reaches 90% (at most 200 GB added per step). Expansions happen at most once every 4 hours and at most 4 in a rolling 24 h window. The project goes read-only at 95% once that is exhausted, and the maximum disk is 60 TB. Deleted rows are not reclaimed until VACUUM (VACUUM FULL locks the table) — [Supabase database size](https://supabase.com/docs/guides/platform/database-size)

### Inferences
- **Rows per ticker per day.** AAPL's ~3.3k contracts sit at the top of the range, with names like TSLA, NVDA and AMZN likely similar or higher. Names with CLX's profile (8 expirations, about 15-40 strikes each, x2 rights) land around 250-650 contracts. The working assumption is a blended average of about 1,000-1,500 contracts per ticker, giving **0.5-0.75M rows a day** for 500 tickers. Validate this with one day of real data from the chosen vendor before committing (see Gaps).
- **Cross-check from Massive.** A 3.4 MB gz CSV at about 75 bytes per uncompressed row and about 6x gzip suggests roughly 250-300k *traded* contracts a day across all US underlyings. EOD quote/OI/greeks snapshots include all listed contracts, traded or not, so a chain snapshot is several times larger than a trades-only file.
- **Postgres bytes per row** (lean typed design):
  - Overhead: tuple header padded to 24 bytes plus a 4-byte line pointer, 28 bytes in all.
  - Columns: trade_date date, contract_id int4 (FK into a contracts dimension), bid/ask/last/mid as float4 or int4 cents, volume int4, OI int4, IV float4, delta/gamma/theta/vega float4. That is about 60-70 bytes.
  - Indexes: a PK btree on (trade_date, contract_id) adds about 30-40 bytes.
  - Total: **about 130-150 bytes/row**. A "naive" design (text OCC symbol of ~21 chars, numeric or float8 prices, a second index) is about 220-260 bytes/row.
- **Parquet bytes per row.** Parquet with dictionary encoding (underlying, expiry, right repeat heavily), sorted by underlying/expiry/strike, with zstd, is estimated at **about 15-30 bytes/row**. This is an estimate: I found no vendor-published bytes-per-row figure for EOD chain Parquet.
- **(a) Full chains, 500 tickers, every day.** 0.5-0.75M rows x 252 days = 125-190M rows a year.
  - Postgres: about 17-28 GB a year lean, about 30-50 GB naive. Disk overage is $0.125/GB-month, so each year of history adds about **$2-6/month**. The 2015-2026 backfill (about 1.4-2.1B rows, about 200-500 GB) would add about $25-60/month in disk, plus a larger compute tier to query it.
  - Parquet: about 2-6 GB a year, roughly 30-60 GB for an 11-year backfill. On GCS us-central1 ($0.020/GiB-month) or R2 ($0.015/GB-month) that costs **under $1/month**.
- **(b) Event window only (-5..+60 trading days around earnings).** That is 66 days per event, but quarterly earnings are about 63 trading days apart, so **the windows overlap and cover ~100% of trading days**. This saves essentially nothing over (a). Only narrow windows save space: -5..+20 is 26 days x 4 = 104 of 252 days, about 41% of (a). Since later anomalies (8-K items, guidance, dividends) add more event dates, storing everything daily is simpler and nearly as cheap.
- **(c) Filtered chains** (DTE <= 120, moneyness about 0.8-1.2 x spot or |delta| 0.05-0.95, OI > 0). This plausibly keeps 15-25% of rows, about 150-300 contracts per ticker-day and about 20-40M rows a year. In Postgres that is **about 3-6 GB a year** lean, comfortably inside Pro with modest overage.
- **Derived per-ticker-day features** (ATM IV term points, implied move, skew, liquidity): 500 x 252 = 126k rows a year, about 20-30 MB a year in Postgres. Per-event signals: about 2k earnings events a year, which is negligible.
- **Free plan** (500 MB quota, 2 GB disk): too small even for filtered chains (about 3-6 GB a year). Pro is required for anything beyond derived features.

### Gaps
- No authoritative published "contracts per chain" distribution across the S&P 500 was found. The AAPL figure is undated, and CLX shows expirations but no strike count. Recommended check: pull one day of a full chain for all 500 names from the chosen vendor and record row counts. This takes minutes and replaces the estimate.
- No vendor publishes bytes-per-row for EOD chain Parquet (with quotes, OI, IV and greeks). The 15-30 B/row figure is an engineering estimate.
- No total OPRA listed-series count for 2025/2026 was found, only the SEC count of unique traded OSIs.

## Architecture options and tradeoffs (Postgres partitioning, TimescaleDB, pg_partman, columnar, Parquet + DuckDB hybrid, what practitioners use)

### Takeaway
TimescaleDB is deprecated on Supabase Postgres 17 (and Apache-edition-only on PG15), and Supabase's own migration guide points to native partitioning plus pg_partman. Postgres can hold *filtered* chains in monthly partitions. For the full chain history and for backtests and ML scans, the low-cost, low-ops pattern is Parquet in object storage queried in-process by DuckDB or Polars, leaving only small derived and serving tables in Postgres.

### Cited Findings
- "The `timescaledb` extension is deprecated in projects using Postgres 17." It is still supported on PG15 but must be dropped before upgrading. Supabase ships the TimescaleDB **Apache 2 Edition**: "Functionality only available under the Community Edition is not available." Supabase recommends converting hypertables to native partitioning managed by pg_partman — [Supabase TimescaleDB docs](https://supabase.com/docs/guides/database/extensions/timescaledb)
- Supabase pg_partman setup:
  - `create extension pg_partman with schema partman`
  - `partman.create_parent(p_parent_table, p_control, p_type => 'range', p_interval, p_premake, p_start_partition)`
  - maintenance via `call partman.run_maintenance_proc()` scheduled with pg_cron `@daily`
  
  Caveats: the partition column must appear in every unique index including the PK (e.g. `primary key (sent_at, id)`), and TimescaleDB features such as `time_bucket()` and compression policies have no pg_partman equivalent — [Supabase: migrating to pg_partman](https://supabase.com/docs/guides/database/migrating-to-pg-partman)
- DuckDB `COPY ... PARTITION_BY` writes Hive-style directory trees. PARTITION_BY cannot use expressions (compute year/month in a subquery). Partition columns are read back from the directory names, filters on them prune the files opened, and the `APPEND` option suits daily ingestion — [DuckDB partitioned writes](https://www.duckdb.org/docs/current/data/partitioning/partitioned_writes), [DuckDB Hive partitioning](https://duckdb.org/docs/current/data/partitioning/hive_partitioning)
- Practitioner example: the open-source TradeBlocks project moved its options chain store from `option_chain/date=.../data.parquet` to an underlying-first, then date, partition layout. This is one implementation (a PR description), not a standard — [TradeBlocks PR #604](https://github.com/tradeblocks-org/tradeblocks/pull/604)
- Vendors deliver EOD options history as per-day files: Massive gives one gz CSV per day for all contracts, and ORATS gives per-underlying-per-date files, with a Parquet sample offered — [Massive flat files](https://massive.com/docs/flat-files/options/day-aggregates.md), [ORATS one-minute data](https://orats.com/one-minute-data)
- Object storage cost:
  - GCS Standard us-central1 is about $0.020/GiB-month, with a free tier of 5 GB-months and 5k Class A / 50k Class B ops. Class A costs $0.005 and Class B $0.0004 per 1k ops. Same-location data movement is free, so a Cloud Run service in the same region reads without transfer charges, though operation charges still apply — [GCS pricing](https://cloud.google.com/storage/pricing)
  - Cloudflare R2 is $0.015/GB-month with 10 GB-months free and **zero egress** — [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
  - Supabase Storage on Pro includes 100 GB, then $0.0213/GB — [Supabase pricing](https://supabase.com/pricing)

### Inferences
- **Option 1: everything in Postgres, monthly pg_partman partitions on trade_date.** Disk is affordable (see sizing), but the costs are elsewhere:
  - Bulk loads of 0.5-0.75M rows a night generate WAL and autovacuum work.
  - Multi-year scans of 1-2B rows on a 1-2 GB RAM instance are slow.
  - The same instance serves the public dashboard, and dev and prod share it, so heavy backtests compete with production traffic.
  - Moving data out of Supabase to Cloud Run or a laptop for ML counts against the 250 GB egress quota.
  
  This is acceptable for **filtered** chains (3-6 GB a year) if a SQL-queryable chain is wanted for the site.
- **Option 2: TimescaleDB.** Ruled out: deprecated on PG17, and compression (a Community-edition feature in Timescale's licensing) is unavailable in the Apache build Supabase ships. The project should check its Postgres major version; if it is already on 17, Timescale is simply unavailable.
- **Option 3: columnar Postgres extensions.** I did not verify any columnar extension (Hydra/columnar, pg_mooncake, pg_duckdb) as supported on Supabase in 2026, so do not plan around one.
- **Option 4: hybrid (recommended).** Raw chains go to Parquet on GCS (same region as Cloud Run), one file per trade_date: `options_eod/year=YYYY/date=YYYY-MM-DD.parquet`, sorted by (underlying, expiry, strike, right).
  - Sorted files let DuckDB skip row groups by min/max statistics when filtering by ticker. Per-date files give idempotent nightly writes (overwrite one file).
  - Avoid underlying x date partitioning: 500 tickers x 252 days is about 126k tiny files a year. A periodic compaction can rewrite closed years into per-year or per-month files sorted by (underlying, trade_date) if per-ticker event studies get slow.
  - Storage costs under $1/month for the full history.
  - Postgres keeps `drift.*` small tables: events, chain features, signals and serving views.
- **ClickHouse, QuestDB, ArcticDB.** These are real options for larger shops, but each adds a service or new storage engine to operate. For EOD data of tens of GB, DuckDB over Parquet covers the same analytical need with no server. No sources were gathered on their use for EOD options specifically.

### Gaps
- I did not confirm which Postgres major version the live Supabase project runs (check with `select version();`). This decides whether TimescaleDB is even present.
- I found no citable practitioner write-up comparing ClickHouse, QuestDB or ArcticDB for EOD options at this scale. The recommendation against them rests on operational simplicity, not benchmarks.
- I did not verify whether Supabase Storage's S3-compatible endpoint works well with DuckDB httpfs. GCS (same region, free transfer) or R2 (free egress) are the safer documented choices.

## Schema design (contract identity, snapshot table, derived tables, point-in-time, corporate actions, survivorship)

### Takeaway
Key contracts by OCC symbology (root + YYMMDD + C/P + strike x1000) and store an `available_at` timestamp on every row. Keep raw snapshots immutable and per-date, and compute derived per-ticker-day features (ATM IV term structure, implied move, skew, liquidity) into a small Postgres table. Handle splits through the vendor's adjusted root and deliverable fields rather than rewriting history.

### Cited Findings
- Vendor contract IDs follow the OCC layout, e.g. `O:SPY230327P00390000` (underlying, YYMMDD expiry, C/P, strike x1000 padded to 8 digits) — [Massive day aggregates docs](https://massive.com/docs/flat-files/options/day-aggregates.md)
- Massive EOD files for day T are published at 11:00 ET on T+1. This matters for point-in-time "as of" stamps if the nightly pipeline runs right after the close — [Massive day aggregates docs](https://massive.com/docs/flat-files/options/day-aggregates.md)
- The Massive day-aggregate file lacks IV, greeks, OI and quotes, while ORATS near-EOD provides one clean snapshot per day back to 2007 — [Massive docs](https://massive.com/docs/flat-files/options/day-aggregates.md), [ORATS near-EOD](https://orats.com/near-eod-data)
- Postgres native partitioning requires the partition key in the PK — [Supabase pg_partman guide](https://supabase.com/docs/guides/database/migrating-to-pg-partman)

### Inferences
Proposed layout:

**Parquet (GCS)**

`options_eod/` holds one file per trade_date. Columns:

| Group | Columns |
|---|---|
| Keys | trade_date (date), underlying (str, dict-encoded), occ_symbol (str), root (str), expiry (date), strike (decimal or int milli-dollars), right ('C'/'P') |
| Quotes and trades | bid, ask, last (float32), volume, open_interest (int32) |
| Vol and greeks | iv, delta, gamma, theta, vega (float32) |
| Context | underlying_px (float32), deliverable/multiplier (int16, default 100) |
| Lineage | vendor (str), available_at (timestamp, when we received it), ingest_run_id (str) |

- Keep the vendor's raw file too (`vendor_raw/date=...`) so derived files can be rebuilt.

**Postgres `drift` (small)**

- `drift.option_chain_features_daily`: PK (ticker, trade_date). Columns:
  - Term structure: atm_iv_7d, atm_iv_30d, atm_iv_60d, atm_iv_90d, iv_term_slope
  - Event-driven: front_expiry_implied_move (ATM straddle / spot for the first expiry after the event), event_iv_crush (pre minus post)
  - Skew: skew_25d (25-delta put IV minus call IV), put_call_volume_ratio, put_call_oi_ratio
  - Liquidity: total_volume, total_oi, median_rel_spread (ask-bid over mid for near-ATM), n_contracts, n_contracts_with_oi
  - Lineage: available_at, feature_version
  
  At about 126k rows a year, this is what the site and the ML features read.
- Optionally `drift.option_contracts` (contract_id serial, occ_symbol unique, underlying, root, expiry, strike, right, multiplier, first_seen, last_seen) if a filtered chain is ever stored in Postgres. Keep a filtered-chain table monthly-partitioned via pg_partman, PK (trade_date, contract_id).

**Point-in-time rules**

- Every derived row carries `available_at`. Training joins filter `available_at <= decision_time`.
- For an AMC earnings on day D, the first tradable session is D+1. For BMO it is D. Store `first_tradable_date` on the event, not just `event_date`, and index the event-study windows from it.
- Never overwrite a past snapshot in place. Re-ingests write a new file version (or overwrite the same date idempotently with an `ingest_run_id`), and features record `feature_version`.

**Corporate actions**

- After splits or special dividends, OCC issues adjusted series with a new root (e.g. `AAPL1`) and a non-standard deliverable.
- Keep `root` distinct from `underlying`, keep the deliverable/multiplier, and exclude non-standard deliverables from ATM IV and implied-move calculations rather than adjusting strikes retroactively. Underlying prices for moneyness should come from the same-day unadjusted close.
- This OCC behaviour is from domain knowledge and was not verified with a source in this session.

**Survivorship**

- Store the full daily universe as it was on each date: the project already tracks S&P 500 membership history.
- Never drop history for removed or delisted tickers. Backtests select the universe as of each event date.

### Gaps
- No primary OCC document on adjusted-series and root naming was fetched this session. Verify against the OCC or the vendor's corporate-actions docs before implementing.
- The exact column set depends on the vendor chosen (IV/greeks computed by the vendor vs computed in-house from bid/ask). Vendor choice is outside this note's scope.

## Extensible event modelling (generic events table, per-anomaly signals, event-study windows)

### Takeaway
Use one generic `drift.events` table with typed common columns plus a `payload jsonb` for type-specific fields, a small `drift.event_types` registry, and long-format signal/feature tables keyed by (event_id, signal_name, version). A new anomaly then needs a registry row and a loader, with no new tables. Event-window returns and option features are computed generically from `first_tradable_date`.

### Cited Findings
- DuckDB's ASOF JOIN matches each left row to the most recent right row at or before its timestamp, with equality keys (e.g. ticker). `ASOF LEFT JOIN` keeps unmatched rows, which is exactly the "feature value as of event time" lookup — [DuckDB ASOF join guide](https://duckdb.org/docs/2.0/guides/sql_features/asof_join.html)
- Polars `join_asof` supports backward/forward/nearest strategies, exact-match `by` keys and a `tolerance` (e.g. `"3d"`), and requires sorted keys — [Polars join_asof](https://docs.pola.rs/api/python/stable/reference/dataframe/api/polars.DataFrame.join_asof.html)

### Inferences
Proposed tables:

- **`drift.event_types`** (registry): event_type text PK ('earnings', '8k_item_2_02', 'guidance', 'dividend_change', ...), description, source, timing_rule (how first_tradable_date is derived), default_window_pre (e.g. 5), default_window_post (e.g. 60), payload_schema jsonb (documentation and validation hints), active bool.
- **`drift.events`**: event_id bigserial PK, event_type FK, ticker, event_date, event_ts timestamptz null, timing ('BMO', 'AMC', 'DMH', 'UNK'), first_tradable_date, available_at (when the event became public or was known to us), source, source_id (unique (event_type, source, source_id) for idempotent upserts), payload jsonb (e.g. for earnings: eps_actual, eps_consensus, n_analysts, fiscal_period; for dividends: old/new amount).
  - The existing raw.earnings maps into this via a view or a loader, so the 23.7k-event history is reused, not copied by hand.
- **`drift.event_signals`** (long format): (event_id, signal_name, signal_version) PK, value double, computed_at, plus meta jsonb.
  - SUE_AF for PEAD is just signal_name='sue_af'. A future 8-K anomaly adds its own signal_name rows.
- **`drift.event_window_returns`**: (event_id, rel_day) PK covering -5..+60, with ret, abnormal_ret (vs factor model from raw.factor_returns) and car.
  - About 2k events/yr x 66 days is about 130k rows a year, so it is fine in Postgres.
- **Option features per event** come from `option_chain_features_daily` by an as-of join on (ticker, first_tradable_date - k). No per-anomaly option tables are needed.

How a new anomaly gets added:
1. Insert an event_types row.
2. Write a loader that upserts into drift.events.
3. Write a signal function that writes to drift.event_signals.

Window returns, option features, backtests and ML datasets are generic over event_type.

Typed columns for fields every event shares, with jsonb only for type-specific extras, keep the common filters indexable. If a jsonb field becomes hot, promote it to a generated column.

### Gaps
- I found no citable published "signal registry" or event-study database schema to point to as an established standard. The design above is a synthesis of common practice, not a cited pattern.

## ML/backtesting layer (feature store, dataset versioning, point-in-time joins, walk-forward)

### Takeaway
A dedicated feature store (Feast) is overkill and its Postgres offline store is not fully tested. For one developer, the "feature store" is Parquet offline (raw chains, plus daily feature snapshots exported from Postgres) and the small Postgres `drift` tables online. Datasets are built with DuckDB/Polars ASOF joins on `available_at`, frozen to versioned Parquet with a manifest, and split walk-forward by event date.

### Cited Findings
- The Feast PostgreSQL offline store "does not have full test coverage", so stability is not assured. It supports point-in-time `get_historical_features` but not `offline_write_batch` — [Feast Postgres offline store docs](https://docs.feast.dev/reference/offline-stores/postgres)
- Feast lists Postgres as an online store option, alongside Redis and DynamoDB — [Feast GitHub](https://github.com/feast-dev/feast)
- DuckDB ASOF JOIN and Polars join_asof (with `by` keys and `tolerance`) give point-in-time joins natively — [DuckDB ASOF join](https://duckdb.org/docs/2.0/guides/sql_features/asof_join.html), [Polars join_asof](https://docs.pola.rs/api/python/stable/reference/dataframe/api/polars.DataFrame.join_asof.html)

### Inferences
- **Dataset build.** Take events (as the spine) and run `ASOF LEFT JOIN` on option features, prices and factor exposures, keyed on (ticker, decision_ts). Decision_ts is the first tradable session's open, or the prior close for features. Join only rows with `available_at <= decision_ts`, and the label is the CAR over +1..+60 from event_window_returns.
- **Dataset versioning.** Write each training set to `datasets/<name>/v=<date>-<git_sha>/data.parquet` plus `manifest.json`. The manifest holds the source file list or date range, feature_version values, the query text, the label definition and row counts. That gives reproducibility without DVC or LakeFS. DuckLake or Iceberg are possible later upgrades but are not needed at this size.
- **Walk-forward splits.** Split by event first_tradable_date with expanding or rolling train windows, and leave a purge gap of at least the label horizon (60 trading days) between train end and test start so overlapping labels do not leak. Earnings history since 2007 gives about 19 annual folds for SUE-only models. Option features only go back as far as the purchased chain history.
- **Online serving.** The dashboard reads `public` views over drift.option_chain_features_daily and drift.event_signals, the latest scores for upcoming and just-reported events. These are small, indexed Postgres tables.

### Gaps
- I did not research DuckLake, Iceberg or LakeFS, or a specific purged/embargoed CV reference (e.g. Lopez de Prado). The purge-gap advice is standard practice but uncited here.

## Operational (Cloud Run limits, nightly ingest, idempotency, backfill, retention and compaction)

### Takeaway
A nightly full-chain ingest (about 0.5-0.75M rows, tens of MB) fits easily in a 2-4 GiB Cloud Run job. Jobs allow up to 32 GiB and 168-hour task timeouts, so multi-year backfills can run as parallel per-month tasks. Write each trade_date's file atomically (idempotent overwrite), upsert only the small derived rows into Postgres, and schedule the run after the vendor's EOD file is available, not just after the close.

### Cited Findings
- Cloud Run jobs memory runs from 512 MiB to 32 GiB. CPU tiers are: 1 vCPU up to 4 GiB, 2 vCPU up to 8 GiB, 4 vCPU 2-16 GiB, 6 vCPU 4-24 GiB, 8 vCPU 4-32 GiB — [Cloud Run jobs memory limits](https://docs.cloud.google.com/run/docs/configuring/jobs/memory-limits)
- Cloud Run job task timeout defaults to 10 minutes and can be raised to 168 hours (GPU tasks are capped lower; sources say 1 h vs 12 h). The timeout applies per retry attempt — [Cloud Run task timeout](https://docs.cloud.google.com/run/docs/configuring/task-timeout?hl=en), [Cloud Run quotas](https://docs.cloud.google.com/run/quotas?hl=vi)
- Massive EOD files arrive at 11:00 ET on T+1 — [Massive docs](https://massive.com/docs/flat-files/options/day-aggregates.md)
- pg_partman maintenance (pre-making partitions, retention) runs via pg_cron `@daily` — [Supabase pg_partman guide](https://supabase.com/docs/guides/database/migrating-to-pg-partman)
- Supabase: deleted rows are not reclaimed until VACUUM, autovacuum is on by default, VACUUM FULL locks the table, and disk autoscaling has a 4-hour cooldown — [Supabase database size](https://supabase.com/docs/guides/platform/database-size)

### Inferences
- **Memory.** About 0.75M rows x about 100 B in Arrow/pandas is about 75-150 MB in memory, so 2 GiB/1 vCPU is ample. Per-ticker IV/greek computation (if done in-house) is CPU-bound, so 2-4 vCPU shortens it. Running the job on Cloud Run *jobs* (not the request-serving service) avoids request timeouts.
- **Nightly flow:**
  1. Cloud Scheduler triggers a Cloud Run job (time it for when the vendor publishes, e.g. T+1 morning for Massive flat files, or the evening for API snapshot vendors).
  2. Fetch the chain for each of the 500 tickers (or the vendor's daily file) and validate row counts against the trailing median, with alerts on a >30% drop.
  3. Write `options_eod/date=T.parquet` to a temp name, then rename or overwrite it. Re-running the same date is idempotent.
  4. Compute features, then `INSERT ... ON CONFLICT (ticker, trade_date) DO UPDATE` into drift.option_chain_features_daily (500 rows).
  5. Upsert any new events and signals, keyed by unique (event_type, source, source_id) and the (event_id, signal_name, signal_version) PK.
  6. Record the run in a `drift.ingest_runs` table (run_id, trade_date, rows, status, started_at, finished_at).
- **Backfill.** Use one Cloud Run job execution with N parallel tasks (CLOUD_RUN_TASK_INDEX maps to a month), each writing its own per-date files. Features are then recomputed from Parquet in one pass and bulk-loaded into Postgres with COPY, not row-by-row upserts. Do this off-peak, since the live DB is shared by dev and prod.
- **Retention and compaction.** In Parquet, keep everything (it is cheap) and compact closed years into sorted per-month files once a year. In Postgres, keep only derived tables. If a filtered chain table exists, use pg_partman retention (e.g. 2-3 years) with older data served from Parquet, and drop partitions rather than DELETE to avoid bloat and VACUUM work.
- **Shared dev/prod DB.** Bulk writes should go through a separate role and run outside the dashboard's peak hours. Dev experiments on chain data should run on local Parquet with DuckDB, not on the live DB.

### Gaps
- I did not measure actual vendor API throughput or rate limits for pulling 500 chains a night, which affects job duration more than memory does. This depends on the vendor (covered by other research).
- I did not verify Cloud Run job pricing for the nightly run. At minutes per day on 1-2 vCPU it is expected to be within or near the free tier, but that is uncited.
