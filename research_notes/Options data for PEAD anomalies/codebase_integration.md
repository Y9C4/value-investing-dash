# Codebase integration map for an options-based PEAD feature (value-investing-dash)

Scope: a read-only audit of the repo at `/Users/yajat/Desktop/Projects/value-investing-dash` (branch `master`, HEAD `35a2515`), plus one read-only `SELECT` on the live Supabase project (`huyptcadacrzrzcuauio`) run 2026-12-05. Sources are repo files cited as `path:line`. "Live DB" means that one query. Nothing was modified.

Context the writer needs: the draft plan `.claude/plans/announcement-drift.md` scopes v1 as stock-only drift with no new vendor (lines 23-34) and puts options feeds out of scope (lines 29-31). The owner's new brief (options chains, SUE_AF extremes, liquid options strategies, more anomalies with ML) goes further than that plan, so the plan's §1 "API comparison" and "out of scope" lines need revising.

## 1. Data ingestion: how python-api fetches data, how tightly yfinance is coupled, and where an options stage and vendor abstraction fit

### Takeaway
Ingestion follows ELT. `ingest.py` pulls from yfinance and the Ken French site, upserts the rows untouched into `raw.*` through `dw.upsert` (COPY into a temp table, then one INSERT ... ON CONFLICT), and `pipeline.py` wraps each stage in `_recorded()` so it is logged to `public.job_runs`. Cloud Scheduler sends one synchronous HTTP POST per run, and that POST does everything. yfinance is imported in only three places: `ingest.py`, `membership.py` (through a private yfinance internal) and the local-only `backtest/load.py`. Every other module reads Postgres. A vendor abstraction therefore only has to replace calls inside `ingest.py` and `membership.py`. An options stage would be a new `ingest.options()` plus a `pipeline.options()` wrapper, added to `pipeline.everything()` before the refresh.

### Cited Findings
**Module roles**
- `main.py` contains routes only: `/health`, `POST /backfill/{all,prices,factor-returns,fundamentals,refresh}` (token-gated) and `POST /efficient-frontier` (origin-gated). — [python-api/main.py:1-16, 133-196](python-api/main.py)
- `require_backfill_token` uses `secrets.compare_digest`. It returns 503 if `BACKFILL_TOKEN` is unset and 401 if the token is wrong. — [python-api/main.py:78-96](python-api/main.py); [python-api/config.py:26-30](python-api/config.py)
- `pipeline.py` defines the stages in dependency order: prices → factor_returns → fundamentals (skipped by `skip_fundamentals`) → refresh. A failed stage does not stop the later ones. The refresh is skipped only when every feeder failed. — [python-api/pipeline.py:1-13, 100-134](python-api/pipeline.py)
- `_recorded(job, run)` times a stage, turns an exception into `{"errors":[ExceptionName]}` (it hides the message because job_runs is anon-readable), sets `res["failed"]` from `jobs.status_of`, and calls `jobs.record`. — [python-api/pipeline.py:30-52](python-api/pipeline.py)
- `pipeline.refresh()` calls `warehouse.refresh()` through `dw.refresh`, clears the price and solve caches, then precomputes the default frontier. — [python-api/pipeline.py:67-97](python-api/pipeline.py); [python-api/dw.py:105-111](python-api/dw.py)
- `jobs.py`: the stage names are constants `PRICES="prices"`, `FACTORS="factor_returns"`, `FUNDAMENTALS="fundamentals"`, `REFRESH="refresh"`, which must match a DB check constraint. Status has three values (succeeded/partial/failed). `record()` never raises. Detail JSON holds at most 20 errors. — [python-api/jobs.py:23-33, 36-92](python-api/jobs.py)
- Every stage returns the same `_result` shape: tickers_requested/succeeded/failed, rows_fetched/upserted, duration_seconds, errors, notes. — [python-api/ingest.py:60-82](python-api/ingest.py)
- `dw.upsert(conn, "schema.table", columns, key, rows)` creates `temporary table staging_<name> (like target including defaults) on commit drop`, COPYs the rows in, then runs `insert ... select distinct on (key) ... on conflict (key) do update`. It works for any `schema.table`, so a `drift.*` table can use it unchanged. — [python-api/dw.py:32-86](python-api/dw.py)
- `dw.connect()` uses `DATABASE_URL`, defaulting to local `127.0.0.1:54322`. `dw.fetch()` opens one short connection per call ("pooled endpoint"). — [python-api/dw.py:21-29, 95-102](python-api/dw.py); [python-api/.env.example:1-3](python-api/.env.example)
- `market.py` only reads `public.stock_prices` / `public.market_summary` from Postgres and caches them for 900 s. It has no vendor calls. — [python-api/market.py:16-19, 47, 97-101](python-api/market.py)
- `config.py` holds the universe seed `data/sp500_tickers.json`, the index and rate tickers `^GSPC`, `^IRX`, `^TNX`, the secrets, and `PRICE_WINDOW_DAYS=3*365`. It has no vendor settings. — [python-api/config.py:14-49](python-api/config.py)

**yfinance calls and the tables they write**
- `ingest.prices()`: `yf.download(tickers=chunk, start, interval="1d", group_by="ticker", auto_adjust=False, actions=True, threads=True)` in chunks of 50 (`PRICE_CHUNK_SIZE`), with 3 attempts and exponential backoff from 2 s. — [python-api/ingest.py:51-55, 103-122](python-api/ingest.py)
- Prices are incremental per ticker from that ticker's own newest date minus 5 days of overlap. A new dividend or split in the window triggers a full re-pull from 2015-01-01. Writes go to `raw.daily_prices (ticker,date,close,adj_close,volume)`, `raw.dividends`, `raw.splits`. — [python-api/ingest.py:37-41, 159-293](python-api/ingest.py)
- `ingest.prices()` first runs `membership.sync()` (Wikipedia constituents table) and afterwards `membership.update_exchanges()`. For newly added members it calls `fundamentals(added)` inline. — [python-api/ingest.py:180-193, 273-283](python-api/ingest.py)
- `ingest.fundamentals()`: a `ThreadPoolExecutor(max_workers=8)` (the comment says "8 workers sustained ~0.4 s/ticker against Yahoo with no throttling") over `_fetch_company`. Per ticker it reads `yf.Ticker(...)` `.income_stmt/.balance_sheet/.cashflow` (annual and quarterly), `.info`, `.get_shares_full(start=2015)` and `.get_earnings_dates(limit=40)`. Writes go to `raw.statement_items`, `raw.shares_outstanding`, `raw.earnings`, `raw.company_profile`. — [python-api/ingest.py:51-57, 348-476](python-api/ingest.py)
- Earnings parsing: each Yahoo row is reduced to `pd.Timestamp(idx).date()`, so the time of day is dropped. Rows dated after today ("Yahoo's schedule, not an announcement") are skipped. Only `EPS Estimate` and `Reported EPS` are kept. — [python-api/ingest.py:405-419](python-api/ingest.py)
- `membership.py` calls an undocumented Yahoo quote endpoint through the yfinance internal `YfData().get_raw_json(QUOTE_URL)` in chunks of 200, flagged in the code as `shortcut:` and version-pinned. It also scrapes Wikipedia with `User-Agent: value-investing-dash`. — [python-api/membership.py:16-25, 43-48, 68-77](python-api/membership.py)
- Symbology: share classes are written Yahoo-style with a dash (`BRK.B` → `BRK-B`), and the ticker regex is `[A-Z]{1,5}(-[A-Z])?`. — [python-api/membership.py:47-48, 54](python-api/membership.py)
- `backtest/load.py` makes the same yfinance calls (`yf.download`, `yf.Ticker`, `get_earnings_dates(limit=40)`) into the local `backtest` schema. — [python-api/backtest/load.py:1-58, 135-160, 244-302](python-api/backtest/load.py)
- Full list of yfinance imports: `ingest.py:28`, `membership.py:16`, `backtest/load.py:24`. The pin is `yfinance==1.8.0`. — [python-api/requirements.txt:4](python-api/requirements.txt); grep of repo
- `valuation.py`, `frontier.py`, `factors.py`, `market.py`, `pipeline.py`, `jobs.py` and `dw.py` do not import yfinance. `valuation.py` is no longer imported by the service. — [python-api/README.md:21-39](python-api/README.md)

**Scheduling and timing**
- Three Cloud Scheduler jobs: `margin-daily` `30 18 * * 1-5` America/Toronto → `POST /backfill/all?skip_fundamentals=true`; `margin-weekly` `0 7 * * 6` → `POST /backfill/all`; `margin-warm` `*/5 9-20 * * *` → `GET /health`. All use the `X-Backfill-Token` header and `--attempt-deadline 1800s`, with 1 retry on the backfills. — [docs/deploy-runbook.md:146-184 (lines 226-262 of file)](docs/deploy-runbook.md); [README.md:181-187](README.md)
- "Three jobs, which is exactly the free allowance of three per billing account." The runbook suggests moving the keep-warm ping to UptimeRobot to free a slot. — [docs/deploy-runbook.md (§6, "If you would rather have a fourth job")](docs/deploy-runbook.md)
- Measured durations: full run about 10 min (prices ~30 s, factors ~4 s, quarterly statements ~500 s). The daily run takes "about two minutes". 1800 s is the maximum Scheduler deadline for an HTTP target and must equal Cloud Run's `--timeout`. — [docs/deploy-runbook.md §3 "Why these flags", §6 "--attempt-deadline"](docs/deploy-runbook.md)
- `margin-weekly` "has not yet been observed completing". — [docs/deploy-runbook.md, last item of "What to watch out for"](docs/deploy-runbook.md)

### Inferences
- **Earnings latency matters most for PEAD.** `raw.earnings` is written only by `fundamentals()`, which runs weekly (Saturday) or for newly added members. An announcement on Monday therefore reaches the DB up to 5-6 days later. That is acceptable for a 60-day drift study but not for options strategies entered in the days after an announcement. A daily, earnings-only fetch (cheap: `get_earnings_dates` per ticker, or a vendor calendar) is a prerequisite.
- **The upcoming-earnings calendar is thrown away** (`day > today` rows skipped, ingest.py:412-414). An options strategy page needs the next announcement date (pre-event IV, expiry choice), so future rows should be stored, for example in a `drift.earnings_calendar` table, rather than dropped.
- **Announcement time is thrown away at ingest.** Yahoo's earnings index is a timestamp (by training knowledge; verify against yfinance 1.8.0), and `.date()` discards it. Storing the raw timestamp in a new `drift` table would partly close the BMO/AMC gap the plan lists (announcement-drift.md:19-21) without EDGAR.
- **Where an options stage slots in:** `ingest.options(tickers)` returns the `_result` shape. Add `pipeline.options()` = `_recorded("options", ...)` and append it to `stages` in `pipeline.everything()` (pipeline.py:109-118) before the refresh. Add a `POST /backfill/options` route behind `require_backfill_token` in `main.py`. A thin vendor module (e.g. `providers.py` with `fetch_prices`, `fetch_earnings`, `fetch_chain`) would be called only from `ingest.py`. That respects the "Python loads, Postgres calculates" rule (README.md:171).
- **The time budget is shared.** The daily POST already spends about 2 minutes, all inside one 1800 s request. Chains for about 500 underlyings across several expiries mean thousands of HTTP calls. At yfinance's observed ~0.4 s/ticker with 8 workers, one expiry per ticker is minutes; full chains could approach the ceiling. A separate scheduled endpoint is safer, but a 4th Scheduler job exceeds the stated free allowance unless the warm ping moves to UptimeRobot.
- **Recording in `job_runs` needs a public-schema change.** `jobs.record` inserts into `public.job_runs`, whose check constraint allows only the four stage names (see §2). An `options` stage cannot be recorded without altering a public object, which needs the owner's approval. An alternative is a `drift.job_runs` table or reuse of an existing name (not advisable).
- **Symbology mapping is needed.** OCC/vendor option roots differ from Yahoo's `BRK-B` and `^GSPC` conventions, so any vendor abstraction needs a ticker-mapping function.

### Gaps
- yfinance 1.8.0's `get_earnings_dates` index type and timezone were not verified at runtime. No code was run.
- No options-related code, table or config exists anywhere in the repo (grep found none).
- Real per-ticker latency of yfinance `option_chain` or any vendor was not measured.

## 2. Database: schemas, key tables and views, the serving-layer pattern, grants, refresh, and current size

### Takeaway
The database has four schemas. `raw` holds provider rows, upserted and never deleted. `warehouse` holds SQL transforms as materialised views rebuilt by `warehouse.refresh()`. `public` holds security_invoker views plus `job_runs` and `frontier_snapshot`, and it is the only schema PostgREST exposes. `backtest` is empty on the live DB and used locally. The live DB is **478 MB** (501,050,515 bytes), and two raw tables make up 85% of it. The current "surprise" is (reported − estimate) / *current* price for the latest report within 100 days, ranked by `cume_dist` across today's universe. No `drift` schema exists yet.

### Cited Findings
**Schemas and grants**
- `raw`: `revoke all on schema raw from public, anon, authenticated; grant usage ... to service_role`. Not exposed through PostgREST. — [supabase/migrations/20261117000000_create_raw_schema.sql:13-25, 139](supabase/migrations/20261117000000_create_raw_schema.sql)
- `warehouse`: same revoke and grant pattern. Functions get `revoke execute ... from public, anon, authenticated` and `grant execute ... to service_role`. — [supabase/migrations/20261117000001_create_warehouse.sql:31-36, 1215-1219](supabase/migrations/20261117000001_create_warehouse.sql)
- `backtest`: `revoke all on schema backtest from anon, authenticated`. Raw tables `universe, daily_prices, splits, statement_items, shares_outstanding, earnings_dates, factor_returns, rebalance_dates, load_runs`. — [supabase/migrations/20261112000001_create_backtest_schema.sql:1-40 and table list](supabase/migrations/20261112000001_create_backtest_schema.sql)
- PostgREST exposes only `public` and `graphql_public` (local config). `max_rows = 1000`. Postgres major version 17. — [supabase/config.toml:13-18, 31](supabase/config.toml). Live: `PostgreSQL 17.6` (live DB query).

**Key raw tables**
- `raw.earnings (ticker text, report_date date, eps_estimate double precision, reported_eps double precision, PK (ticker, report_date))`. The comment reads "The earnings-surprise signal is (reported - estimate) / price." It has no timestamp, no estimate count or dispersion, and no fiscal period. — [20261117000000_create_raw_schema.sql:116-124](supabase/migrations/20261117000000_create_raw_schema.sql)
- `raw.daily_prices (ticker, date, close [split-adjusted only], adj_close [split+div], volume, PK (ticker,date))` plus index on `date`. It covers the constituents, `^GSPC`, `^TNX` and `^IRX`. — [20261117000000_create_raw_schema.sql:48-62](supabase/migrations/20261117000000_create_raw_schema.sql)
- `raw.factor_returns (date PK, mkt_rf, smb, hml, rmw, cma, umd, rf)` stored as decimals. — [20261117000000_create_raw_schema.sql:126-137](supabase/migrations/20261117000000_create_raw_schema.sql)
- `raw.company_profile` gained `exchange` later. Anon has column grant `select (ticker, exchange)`. — [supabase/migrations/20261125000000_company_exchange.sql:4, 20](supabase/migrations/20261125000000_company_exchange.sql)
- The draft plan's live check: 23,662 earnings events, 510 tickers, 2007-07 → today, 99.8% with an estimate. Prices from 2015-01. — [.claude/plans/announcement-drift.md:8-16](.claude/plans/announcement-drift.md). The live query's `reltuples` for `raw.earnings` = 23,662 agrees.

**warehouse.signals: how earnings surprise is defined**
- Current definition (the last redefinition, in the principled-spec migration): CTE `surprise` takes `distinct on (ticker)` the latest `raw.earnings` row with `report_date < as_of` and `report_date >= as_of - surprise_window_days`, with both EPS fields non-null, and computes `reported_eps - eps_estimate`. Then `surprise = eps_surprise / nullif(sv.price, 0)`, where `sv.price` is the as-of (latest) price from `warehouse.inputs`. Then `surprise_rank = cume_dist() over (partition by surprise is null order by surprise)`. — [supabase/migrations/20261123000001_principled_spec.sql:445-503](supabase/migrations/20261123000001_principled_spec.sql) (original at [20261117000001_create_warehouse.sql:784-845](supabase/migrations/20261117000001_create_warehouse.sql))
- `surprise_window_days = 100` ("one fiscal quarter plus" slack). — [20261123000001_principled_spec.sql:67-69](supabase/migrations/20261123000001_principled_spec.sql)
- `warehouse.as_of` = max `^GSPC` date in `raw.daily_prices`. — [20261117000001_create_warehouse.sql:62-66](supabase/migrations/20261117000001_create_warehouse.sql)
- The site's label is "Price-scaled earnings surprise (SUE), latest quarter". — [lib/signals.ts:68-70](lib/signals.ts)
- `stock_snapshot` packs `surprise`, `surprise_date` and `surprise_rank` into the `signals` JSON that `public.screener` serves. — [supabase/migrations/20261124000000_split_adjust_ttm_per_share.sql:95-144](supabase/migrations/20261124000000_split_adjust_ttm_per_share.sql)
- `warehouse.signal_history (as_of, ticker, ..., surprise, surprise_rank, PK(as_of,ticker))` is appended on each refresh. — [20261117000001_create_warehouse.sql:1115-1134](supabase/migrations/20261117000001_create_warehouse.sql)

**warehouse.refresh()**
- Current body: `refresh materialized view concurrently` market → price_stats → inputs → signals → stock_snapshot. It then deletes and re-inserts today's `signal_history` rows and returns a jsonb summary. `set search_path = ''`. Execute is revoked from public, anon and authenticated and granted to service_role. — [supabase/migrations/20261117000003_drop_forward_models.sql:120-165](supabase/migrations/20261117000003_drop_forward_models.sql)
- CONCURRENTLY refresh needs a unique index on each matview (e.g. `signals_ticker_idx`). — [20261123000001_principled_spec.sql:505](supabase/migrations/20261123000001_principled_spec.sql)

**The public serving-layer pattern (template for `drift`)**
- Each view is `create or replace view public.X with (security_invoker = true) as select ... from warehouse.Y`. Then: `grant usage on schema warehouse to anon, authenticated`, `grant select on warehouse.stock_snapshot, warehouse.market to anon, authenticated`, a column-level `grant select (ticker,date,close) on raw.daily_prices`, and `grant select on public.screener, public.market_summary, public.stock_prices to anon, authenticated, service_role`. — [supabase/migrations/20261117000002_public_serving_layer.sql:14-18, 24-83](supabase/migrations/20261117000002_public_serving_layer.sql)
- That migration's header: because the views are security_invoker, readers need SELECT on the objects beneath them, and `raw` and `warehouse` stay reachable only through the views. — [20261117000002_public_serving_layer.sql:14-18](supabase/migrations/20261117000002_public_serving_layer.sql)
- Any rebuild of `public.screener` must keep the `company_profile` join. — [20261125000000_company_exchange.sql:22-49](supabase/migrations/20261125000000_company_exchange.sql)

**job_runs**
- `public.job_runs` (identity id, job, status, started_at, finished_at, duration_seconds, rows_upserted, tickers_failed, detail jsonb). RLS is on, with an anon/authenticated select policy and grant. View `public.latest_job_runs` is security_invoker. — [supabase/migrations/20260904010000_track_job_runs.sql:16-89](supabase/migrations/20260904010000_track_job_runs.sql)
- The current constraint is `check (job in ('prices','factor_returns','fundamentals','refresh'))`. The comment says the set is closed on purpose and "adding one is worth a migration". — [20261117000002_public_serving_layer.sql:124-131](supabase/migrations/20261117000002_public_serving_layer.sql); [20260904010000_track_job_runs.sql:18-29](supabase/migrations/20260904010000_track_job_runs.sql)

**Live sizes (read-only query, 2026-12-05)**
- Database total **478 MB** (501,050,515 bytes). — live DB query
- `raw.statement_items` 236 MB (~747k rows). `raw.daily_prices` 161 MB (~1.47M rows). `raw.shares_outstanding` 35 MB (~284k). `raw.factor_returns` 3.6 MB. `raw.earnings` 3.4 MB (23,662). `raw.dividends` 1.6 MB. `warehouse.stock_snapshot` 1.2 MB (503). `warehouse.signal_history` 1.0 MB (~4,024 rows ≈ 8 refresh dates × 503). `public.job_runs` 224 kB (220). `public.frontier_snapshot` 208 kB. — live DB query
- All `backtest.*` tables are 8-24 kB, i.e. empty on live. Schemas present: `raw`, `warehouse`, `backtest`. **No `drift` schema.** — live DB query

### Inferences
- **Storage is the binding constraint.** The repo never states the Supabase plan. The Supabase Free plan's database-size limit is 500 MB (external, from training knowledge; verify on the dashboard). If the project is on Free, it is at about 96% of that limit, and any EOD chain storage is impossible without upgrading. As a scale check: ~500 underlyings × several hundred to a few thousand contracts per day is 10^5-10^6 rows a day. At the ~115 bytes/row implied by `raw.daily_prices` (161 MB / 1.47M), that is tens to over a hundred MB per day for full chains. Options: store filtered contracts only (near expiries, near the money, liquidity screens) or per-underlying aggregates (ATM IV, implied move, skew, OI/volume), or keep full history outside Postgres (e.g. Parquet in GCS) and load only aggregates. The writer should flag the plan decision.
- **The existing surprise is close to, but not quite, SUE_AF.** It matches the analyst-forecast form (actual − consensus) / price. But (a) the price is today's close, not a pre-announcement or quarter-end price, so the scaling moves daily after the event; (b) the consensus is Yahoo's, with no estimate count or dispersion; (c) it is ranked cross-sectionally among stocks whose latest report is within 100 days, not against breakpoints from the prior quarter's distribution, as in standard decile-sort PEAD studies. A `drift.sue_af` should fix the price at a pre-event date (e.g. close on day −1/−2 from `raw.daily_prices`) and assign quintiles and deciles with point-in-time breakpoints.
- **Live signal history is short.** `warehouse.signal_history` holds about 8 dates, so a live archive cannot back an event study. History must be rebuilt from `raw.earnings` + `raw.daily_prices`, which hold 10+ years.
- **`drift` template (following the existing migrations):** `create schema drift; revoke all on schema drift from public, anon, authenticated; grant usage on schema drift to service_role;` then matviews with unique indexes, a `drift.refresh()` function (execute revoked from public and anon), `public.drift_*` security_invoker views, `grant usage on schema drift to anon, authenticated`, and `grant select` on exactly the served drift objects. Refresh it from Python after `dw.refresh` rather than by editing `warehouse.refresh()`, which is a warehouse object and needs the owner's approval to change.
- Adding a `public.drift_*` view is itself a new object in `public`. The plan already prescribes it (announcement-drift.md:53-54), but the "never alter public without asking" rule covers altering `job_runs`'s constraint, not creating new views. Confirm with the owner either way.
- PostgREST caps responses at 1000 rows (`lib/universe.ts` refuses truncated reads). Any served options/drift view must be pre-aggregated or paginated.

### Gaps
- The Supabase plan tier, compute size and remote PostgREST exposed-schema setting are not in the repo. `config.toml` is local only.
- No row counts beyond `reltuples` estimates were taken. Only one read-only query was run.
- The remote migration history was not compared to the local files.

## 3. Backtest and ML code: what exists and what can be reused for event studies and anomaly ML

### Takeaway
The backtest is a monthly cross-sectional rank-IC study, not an event study. Its reusable parts are: point-in-time readers (`pit.py`), a target-only `forward_returns`, leak tests, `rank_by_date` / `winsorize_by_date`, a date-block bootstrap with OOB IC and quintile-spread scoring (`ml/tree.py`), and a static-JSON export of notebook results to the site. All of it is keyed on `rebalance_date` and reads the local `backtest` schema or a parquet export. `backtest/db.py` refuses remote DBs because its loader truncates tables. New research code should read through `dw.connect()`, as the plan says.

### Cited Findings
- `backtest/db.py` `database_url()` raises unless the host is in `{127.0.0.1, localhost, ::1}` or `BACKTEST_ALLOW_REMOTE=1`, because "The loader truncates tables". `replace_rows` does `truncate` or `delete ... where ticker = any(...)` followed by COPY. — [python-api/backtest/db.py:16-33, 56-77](python-api/backtest/db.py)
- The plan says not to set `BACKTEST_ALLOW_REMOTE=1` and that new research code should connect through `dw.connect()` read-only. — [.claude/plans/announcement-drift.md:45-46](.claude/plans/announcement-drift.md)
- `pit.py` is the only sanctioned reader. Each function filters on when a fact became known (`available_from <= as_of`, prices `date <= as_of`, factors window). `forward_returns(start, end)` is marked "TARGET ONLY" and uses adj_close. — [python-api/backtest/pit.py:1-11, 43-158](python-api/backtest/pit.py)
- `test_leaks.py` runs against the real local dataset and skips when the DB is unreachable or the dataset is not loaded. Tests cover publication lag, prices ending on the rebalance date, share counts, factor dates, embargo, and split continuity. — [python-api/backtest/test_leaks.py:1-40 and test list](python-api/backtest/test_leaks.py)
- `report.py` has data-quality sections, including a "publication lag" check that compares annual period ends with the first earnings date after them. — [python-api/backtest/report.py:85-121](python-api/backtest/report.py)
- `ml/data.py` reads `backtest/output/model_data.parquet` (exported by the notebook). Target `fwd_adj_1m` (next-month FF5-adjusted). `surprise` is one of 33 predictors. Helpers: `rank_by_date(d, cols)` gives the percentile within `rebalance_date`, and `winsorize_by_date(d, col, q=0.01)`. — [python-api/backtest/ml/data.py:15-59](python-api/backtest/ml/data.py)
- `ml/tree.py`: `score()` returns OOS R², mean per-date Spearman IC and mean Q5−Q1 spread. `bootstrap()` resamples whole dates with replacement and scores out-of-bag dates (200 rounds). `summarise()` gives the mean and a 5-95% interval. The docstring caveat: the bootstrap ignores time order. — [python-api/backtest/ml/tree.py:1-80](python-api/backtest/ml/tree.py)
- The documented result: the regression tree had negative OOB R² at every depth. — [python-api/notebooks/backtests.md:280](python-api/notebooks/backtests.md)
- Holdout evidence: "Earnings surprise | development IC 0.024 (t 1.45) | holdout IC 0.066 (t 3.31) | 75% months IC>0 | Q5−Q1 +1.62%/month (t 2.67)". Earnings surprise is "the one factor above Harvey-Liu-Zhu's t = 3". — [python-api/notebooks/backtests.md:464-480](python-api/notebooks/backtests.md)
- The notebook defines `surprise = (reported_eps - eps_estimate) / close` at each rebalance and `momentum_surprise` as a percentile blend. — `python-api/notebooks/backtest.ipynb` (grep of cell source)
- Site evidence is static: `app/research/_data/evidence.json` is written by `notebooks/evidence.ipynb`. `notebooks/export_site.py` turns notebooks into `app/research/_data/notebook-<slug>.json` plus figures in `public/research/<slug>/`. The stats shape is ic, t (Fama-MacBeth), hit, spread, spreadT, coverage, months, quintiles[5]. — [lib/evidence.ts:1-40](lib/evidence.ts); [python-api/notebooks/export_site.py:1-10, 27-30, 85](python-api/notebooks/export_site.py)
- The Docker image and the Cloud Run source upload both exclude `backtest/` (and notebooks, tests). — [python-api/.dockerignore:13-15](python-api/.dockerignore); [python-api/.gcloudignore:9-11](python-api/.gcloudignore)
- Dev-only dependencies (jupyterlab, matplotlib, pyarrow, scikit-learn) live in `requirements-dev.txt` and are not in the image. — [python-api/requirements-dev.txt:1-16](python-api/requirements-dev.txt)

### Inferences
- For event studies, reuse `winsorize_by_date` / `rank_by_date` by grouping on an event-period key (e.g. announcement quarter) instead of `rebalance_date`. Reuse `score()` and the date-block `bootstrap()` by blocking on announcement month, which handles cross-sectional correlation of same-period events. `pit.forward_returns` is a close-to-close template, but it reads `backtest.*`, which is empty on live, so a drift module needs its own reader on `raw.daily_prices` (adj_close) and `raw.factor_returns`.
- An event-study module placed in `python-api/` root (as the plan's `drift.py`) **is** deployed to Cloud Run. One placed under `backtest/` is not. If the CAR computation should run nightly on Cloud Run, the plan's Phase 2 moves it into SQL (`drift.events`, `drift.car_by_decile`), which avoids the deployment question.
- ML for later anomalies has a template (features ranked by date, winsorised target, date-block OOB). Its documented failure (negative OOB R²) and its order-blind bootstrap suggest adding a time-ordered walk-forward split for any options or anomaly model.
- No existing bootstrap or t-stat code targets options P&L. Strategy backtests (straddles or verticals around announcements) would need historical option prices, which the DB does not have.

### Gaps
- `notebooks/evidence.ipynb` was not read cell by cell. The Fama-MacBeth and spread t-stat code locations are inferred from `lib/evidence.ts` comments.
- `backtest/load.py`'s calendar logic was only skimmed.

## 4. Frontend: routes, navigation, components, data fetching, caching, and where a new page goes

### Takeaway
This is Next.js 16.3.1 with the App Router and React 19, without `cacheComponents`, so it uses the "previous model" fetch caching. Pages are server components that read Supabase PostgREST with plain `fetch` and the publishable key, through `lib/supabase.ts` (`selectRows`, `selectSnapshotRow`), with `revalidate: 3600` (0 in dev) and tag `VALUATIONS_CACHE_TAG = "valuations"`. A new page would be `app/<route>/page.tsx` reading a new `public.drift_*` view through `selectRows`, linked by adding one entry to `NAV` in `components/app-shell.tsx` and a panel or link in `StockDetail`. `TStat`, `Info`, `Panel` and `DistributionStrip` can be reused as they are. `CumulativeIcChart` is hard-wired to the three backtest strategies and would need a config prop to reuse.

### Cited Findings
- Versions: `next 16.3.1`, `react 19.2.8`, `recharts 3.8.0`, `@base-ui/react`, `@remixicon/react`. Scripts: `lint: eslint`, `test: node --test lib/*.test.ts`. — [package.json:5-36](package.json)
- `next.config.ts` sets only `compress`, `poweredByHeader:false` and redirects (`/about`→`/methodology`, `/stocks`→`/screener`). No `cacheComponents`. — [next.config.ts:1-18](next.config.ts)
- Next docs: with `cacheComponents` off, the guide is `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md`. `revalidateTag(tag)` with one argument is deprecated and needs a profile or `{expire}`. `dynamic` / `revalidate` / `fetchCache` segment configs are removed only when Cache Components is on. — [node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md:25, 32, 58, 139](node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md); [.../02-route-segment-config/index.md:19](node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/index.md)
- Routes: `app/page.tsx` (Overview), `app/screener`, `app/portfolio`, `app/research` + `app/research/[notebook]`, `app/methodology`, `app/data` (local-only maintenance), `app/stocks/[ticker]`. API routes: `app/api/backfill/{all,prices,factor-returns,fundamentals,refresh}`, `app/api/close-history/[ticker]`, `app/api/efficient-frontier`. — git ls-files
- Navigation: `NAV` array of `{href,label,hint,icon}` (Overview, Stock screener, Portfolio optimiser, Backtest results, Methodology). Active state is a prefix match. The `/data` link is shown only when `showDataLink`. — [components/app-shell.tsx:18-29, 76-112](components/app-shell.tsx)
- The root layout is a server component. It calls `loadUniverse()` (with a catch) and renders `AppShell` with the `MarketContext` strip. — [app/layout.tsx:64-124](app/layout.tsx)
- `lib/supabase.ts`: plain PostgREST over `fetch` (not supabase-js) "because Next's persistent cache and revalidateTag are properties of fetch". `cacheOptions` gives `no-store` when revalidate=0, otherwise `force-cache` + `next`. `selectRows` returns null on any failure. — [lib/supabase.ts:1-16, 70-74, 120-140](lib/supabase.ts)
- `lib/universe.ts`: `REVALIDATE_SECONDS = dev ? 0 : 3600`. `VALUATIONS_CACHE_TAG = "valuations"`. It reads `screener`, `market_summary` and `latest_job_runs` in parallel and refuses reads that hit the 1000-row cap. `loadUniverse` is memoised with React `cache`. `DATA_SOURCES` lists the job_runs stages for the freshness readout. — [lib/universe.ts:34-42, 60-65, 303-389](lib/universe.ts)
- In production nothing purges the tag (Scheduler calls Cloud Run directly), so an hour is the true staleness. `proxyBackfill` calls `revalidateTag(VALUATIONS_CACHE_TAG, { expire: 0 })` only on the local /data path. — [lib/universe.ts:34-39](lib/universe.ts); [lib/market-data-service.ts:52-106](lib/market-data-service.ts)
- `lib/closes.ts` `readStoredCloses()` is a template for a per-ticker read: `selectRows("stock_prices", "select=date,close&ticker=eq.X&order=date.desc&limit=252", {revalidate:3600, tags:[VALUATIONS_CACHE_TAG]})`. — [lib/closes.ts:1-36](lib/closes.ts)
- Stock page: `generateStaticParams(){return []}` opts into runtime ISR. The page uses `loadUniverse()` and `readStoredCloses()`, then renders `StockVerdict` and `StockDetail` with blends including "Momentum + earnings surprise composite". — [app/stocks/[ticker]/page.tsx:11-73](app/stocks/[ticker]/page.tsx)
- `StockDetail` renders `KeyStatistics`, a grid of `ImpliedReturnPanel`, `SignalPanel` (wrapping `standing`) and `RatioPanel`, then a `Panel` "Cost of capital". — [components/stock-detail.tsx:16-68](components/stock-detail.tsx)
- The `Stock` type already carries `surprise`, `surpriseDate`, `surpriseRank`. — [lib/valuation.ts:172-176](lib/valuation.ts)
- Reusable components:
  - `TStat({t})`: `*` at |t|≥2, `**` at |t|≥3. — [components/t-stat.tsx:1-15](components/t-stat.tsx)
  - `Info({title, side, children})`: a hover popover. — [components/info.tsx:13-50](components/info.tsx)
  - `Panel, PanelHeader, PanelTitle, PanelMeta, PanelBody, Stat, StatStrip, Details`. — [components/ui/panel.tsx:179](components/ui/panel.tsx)
  - `DistributionStrip({values, alpha, ticker, label, heightClass})`, a generic histogram strip with a marker, in `components/stock-verdict.tsx`. — [components/stock-verdict.tsx:38-60](components/stock-verdict.tsx)
  - Chart primitives `ChartContainer/ChartTooltip/ChartLegend` (shadcn plus recharts). — [components/ui/chart.tsx:16, 367](components/ui/chart.tsx)
- `CumulativeIcChart({rows, holdoutStart, holdoutEnd})` uses the module constant `STRATEGY_CONFIG = STRATEGIES` and draws one line per `STRATEGIES` key (`vm`, `ms`, `value`). `QuintileChart` and `CalibrationChart` live alongside it. — [components/research-charts.tsx:35-117](components/research-charts.tsx); [lib/evidence.ts:120-146](lib/evidence.ts)
- `/research` imports evidence JSON statically and renders tables with `TStat` and the charts. — [app/research/page.tsx:1-60](app/research/page.tsx)
- The service URL is server-only, and the browser never learns the Cloud Run URL. — [docs/deploy-runbook.md "Two rules hold the whole design together"](docs/deploy-runbook.md)

### Inferences
- **New page:** `app/drift/page.tsx` (or `/anomalies` if more anomalies are coming), as a server component with `export const metadata`. Add a `lib/drift.ts` loader that uses `selectRows` against `public.drift_*` views with `{revalidate: REVALIDATE_SECONDS, tags:[VALUATIONS_CACHE_TAG]}`, so its cache window matches the universe. Add a NAV entry (e.g. icon `RiLineChartLine`). A per-stock options or strategy view could be `app/drift/[ticker]` with `generateStaticParams(){return []}`, copying the stock page.
- **StockDetail link:** add a `Panel` (latest announcement, SUE_AF decile, drift so far, a link to `/drift?ticker=` or `/drift/[ticker]`) to the grid in `stock-detail.tsx:46-54`, with data fetched in `app/stocks/[ticker]/page.tsx` and passed down. That keeps `StockDetail` a presentational server component.
- **Generalise `CumulativeIcChart` with care:** to plot decile CAR curves it needs a `config`/`keys` prop instead of the module-level `STRATEGIES`. That is a small refactor of a shared component, and `/research` must keep rendering the same.
- If an options page needs live quotes at request time, it would break the design rule that pages render with Cloud Run scaled to zero (runbook §2). Serving EOD-snapshot aggregates from Postgres keeps that rule.
- The freshness strip (`DATA_SOURCES`) would need an entry for an options ingest stage, which depends on the `job_runs` constraint question in §2.

### Gaps
- `components/ui/chart.tsx`, `signal-panel.tsx` and `app/page.tsx` were not read in full.
- No screenshots or rendering checks were run.

## 5. Platform limits: Cloud Run, Vercel, Supabase, CI

### Takeaway
Cloud Run `margin-solver` runs with 2 vCPU / 2 GiB, concurrency 4, max 2 instances, min 0, a 1800 s timeout, and request-based billing. CPU is throttled between requests, so background threads do little. Cloud Scheduler is at its stated free allowance of 3 jobs, with the 1800 s maximum HTTP deadline. On Vercel, comments refer to the Hobby plan, and `maxDuration = 300` appears only on routes disabled in production plus the frontier proxy. Supabase is at 478 MB with no plan stated in the repo. CI runs lint, typegen, tsc and node tests for the web app, and pytest for the service with only `requirements.txt` + pytest installed.

### Cited Findings
- Deploy command: `gcloud run deploy margin-solver --source python-api/ --region us-central1 --cpu 2 --memory 2Gi --min-instances 0 --max-instances 2 --concurrency 4 --timeout 1800 --cpu-boost --allow-unauthenticated`. "No `--no-cpu-throttling`" (instance billing would charge idle time). — [docs/deploy-runbook.md §3 (file lines ~123-170)](docs/deploy-runbook.md)
- Deployed in project `value-investing-dash`, us-central1, service URL `margin-solver-161934570551.us-central1.run.app`. A build takes about 3.5 min, mostly pip compiling scipy, cvxpy and clarabel. — [docs/deploy-runbook.md "Notes from the first real run"](docs/deploy-runbook.md)
- Dockerfile: `python:3.12-slim`, non-root user, `uvicorn main:app --workers 1` ("a second worker would double the memory and halve the cache hit rate"). It declares no memory or CPU. — [python-api/Dockerfile:1-24](python-api/Dockerfile)
- Request-based billing throttles CPU between requests, so the `lifespan` warm thread "makes progress mainly while some other request is in flight". — [docs/deploy-runbook.md "One honest caveat about the warm cache"](docs/deploy-runbook.md)
- Solver cost guards: `POINT_BUDGET = 12_000`, `SOLVE_BUDGET_SECONDS = 600` per rolling hour, and a per-IP rate limit of 10/min and 60/h. — [docs/deploy-runbook.md "The four cost layers"](docs/deploy-runbook.md); [.env.example:17-19](.env.example)
- Budget alert at $5 with a $1 trigger ("this project should never bill a cent"). — [docs/deploy-runbook.md §7](docs/deploy-runbook.md)
- Vercel: `export const maxDuration = 300` in all five `app/api/backfill/*/route.ts` and in `app/api/efficient-frontier/route.ts` (with `AbortSignal.timeout(280_000)`). The comments say 300 s is "past what Vercel Hobby allows" and is "survivable only because this route is disabled in production". — [app/api/backfill/fundamentals/route.ts:3-7](app/api/backfill/fundamentals/route.ts); [app/api/backfill/all/route.ts:3-9](app/api/backfill/all/route.ts); [app/api/efficient-frontier/route.ts:7, 122](app/api/efficient-frontier/route.ts)
- `ENABLE_DATA_PAGE` and `BACKFILL_TOKEN` are unset on Vercel, so `/data` and the backfill proxies return 404 in production. — [docs/deploy-runbook.md §4](docs/deploy-runbook.md); [lib/market-data-service.ts:30-32, 56-61](lib/market-data-service.ts)
- `DATABASE_URL` is a Cloud Run secret and never set on Vercel. Vercel holds only the publishable key. — [docs/deploy-runbook.md "What lives where"](docs/deploy-runbook.md); [.env.example:4-6](.env.example)
- Supabase: database size 478 MB live. The repo states no plan. PostgREST `max_rows = 1000`. — live DB query; [supabase/config.toml:18](supabase/config.toml)
- Prod deploy flow: Vercel auto-deploys on push to `master`, and Cloud Run deploys are manual `gcloud run deploy`. Migrations: `supabase db push --remote=... --dry-run` first. — [.claude/plans/announcement-drift.md:36-56](.claude/plans/announcement-drift.md)
- CI `.github/workflows/ci.yml`: job `web` (Node 24, pnpm, `pnpm lint`, `pnpm exec next typegen`, `pnpm exec tsc --noEmit`, `pnpm test`) and job `service` (Python 3.12, `pip install -r requirements.txt pytest`, `python -m pytest tests backtest -q`; the leak tests self-skip without a DB). It has no deploy step. — [.github/workflows/ci.yml:1-38](.github/workflows/ci.yml)

### Inferences
- A daily chain ingest added to the existing `margin-daily` POST shares its 1800 s ceiling and its 2 GiB memory. Holding full chains for 500 names in Python lists before one `dw.upsert` (the current pattern buffers everything, e.g. ingest.py:217-271) could pressure 2 GiB. Chunked upserts per batch of tickers would be safer.
- A separate options job means either a 4th Scheduler job (beyond the stated free allowance; cost not in repo) or moving `margin-warm` to UptimeRobot, as the runbook suggests.
- Vercel Hobby-era limits make request-time chain fetching or heavy computation in Next route handlers unattractive. Precompute on Cloud Run or in SQL and serve views.
- Paid market-data API keys would be Cloud Run secrets (Secret Manager), following the runbook's pattern. They must never be set on Vercel.
- Licensing: the plan notes the site is public and says not to add a feed whose terms forbid public display (announcement-drift.md:33-34). That applies directly to options vendors.
- CI installs no dev dependencies (no scikit-learn or pyarrow), so new tests under `tests/` must not import them or need a DB, or must skip themselves like `test_leaks.py`.

### Gaps
- The Supabase plan tier, compute add-on, egress quota and PITR/backups are not documented in the repo.
- Live Cloud Run settings were not checked with gcloud (no deploy or describe was run). The values above are from the runbook, written 2026-09 and updated 2026-11-23.
- The Vercel plan is only inferred from code comments mentioning "Hobby".

## 6. Tests, checks and architecture docs

### Takeaway
Before every commit the plan runs `pnpm lint && pnpm exec next typegen && pnpm exec tsc --noEmit && pnpm test` and `cd python-api && .venv/bin/python -m pytest tests backtest -q`. TS unit tests live in `lib/*.test.ts` and run with Node's built-in runner. Python tests live in `python-api/tests/`, with conftest adding the service dir to `sys.path`, plus the DB-dependent `backtest/test_leaks.py`. Architecture docs are `README.md` (Engineering), `docs/deploy-runbook.md`, `python-api/README.md` and `python-api/notebooks/backtests.md` §17.

### Cited Findings
- The check commands. — [.claude/plans/announcement-drift.md:73-80](.claude/plans/announcement-drift.md); [README.md:244-249](README.md)
- TS tests: `lib/format.test.ts`, `lib/rank.test.ts`, `lib/rate-limit.test.ts`, `lib/ticker-set.test.ts`, run by `node --test lib/*.test.ts`. — [package.json:10](package.json); git ls-files
- Python tests: `tests/test_pipeline.py` (status_of with three states; a stage that saved nothing is failed; exception messages are hidden, via monkeypatch), `tests/test_membership.py`, `tests/test_frontier_limits.py`. `tests/conftest.py` inserts the parent dir into `sys.path`. — [python-api/tests/conftest.py:1-5](python-api/tests/conftest.py); grep of `def test`
- `PageProps` / `RouteContext` / `LayoutProps` are generated globals, and CI runs `next typegen` before tsc. — [.github/workflows/ci.yml:19-21](.github/workflows/ci.yml); [app/stocks/[ticker]/page.tsx:20, 25](app/stocks/[ticker]/page.tsx)
- UI changes are verified with the `run-value-investing-dash` skill (screenshot). — [.claude/plans/announcement-drift.md:80](.claude/plans/announcement-drift.md)
- Git rules: branch `feature/announcement-drift`, never push `master` without approval (a push deploys), commits under the user's identity, no Claude attribution. — [.claude/plans/announcement-drift.md:82-87](.claude/plans/announcement-drift.md)
- Architecture: Website (Vercel) / Data service (Cloud Run FastAPI) / Database (Supabase ELT warehouse). "Python loads, Postgres calculates." — [README.md:157-171](README.md); [python-api/notebooks/backtests.md:382-425](python-api/notebooks/backtests.md)
- The README lists limitations: yfinance is unofficial and restates history, and the backtest has survivorship bias (today's members). — [README.md:189-197](README.md)
- AGENTS.md requires reading `node_modules/next/dist/docs/` before writing Next code, because this Next version has breaking changes. — [AGENTS.md](AGENTS.md)

### Inferences
- New pure-logic modules (SUE_AF breakpoint assignment, a CAR calculator, an options liquidity filter, a strategy selector) should get fast DB-free pytest tests in `python-api/tests/` (CI runs them). Any DB-backed event-study check should follow `test_leaks.py` and skip without a local DB.
- Frontend pure helpers (decile labels, formatting) can get `lib/*.test.ts` tests run by `node --test`.

### Gaps
- The `pnpm lint` ESLint config (`eslint.config.mjs`) was not read.
- `python-api/notebooks/backtests.md` §14-§15 ("Further models, graded by feasibility" and "How each is tested") were not read. They may already list candidate anomalies relevant to step (5).
