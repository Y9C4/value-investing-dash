# Options data vendors for PEAD / announcement-anomaly views (as of 2026-12-05)

Scope: US equity options EOD chains (nightly snapshot for ~500 S&P 500 names or an earnings-window subset) plus a one-time historical backfill (ideally 2015 onward), and the earnings data (point-in-time consensus, actuals, BMO/AMC timing) needed for SUE_AF. All prices were fetched from vendor pages on 2026-12-05 unless a different date is noted. Nothing was signed up for and no vendor was contacted.

## Q1. Which vendors offer EOD and historical options chains, how far back, at what limits and prices?

### Takeaway
For an individual on a budget, the best-value historical sources are ORATS Near-EOD (2007 onward, full chains with IV, Greeks and OI, **$599 one-time**), ThetaData (Standard **$80/mo** gives tick-level data, IV and Greeks from 2016; Value $40/mo has no IV or Greeks), and marketdata.app (historical chains cost only **1 credit per 1,000 contracts**, with unlimited history from the $30/mo Trader plan). Massive's $29 Options Starter does **not** include historical Greeks, IV or OI; that takes Options Advanced at $199/mo, and Massive's historical Greeks/IV only go back to Sept 2022. yfinance, Alpaca, Tradier and Schwab are current-chain sources only, with no usable history before 2024.

### Comparison table (verified figures; sources in the bullets below)

| Vendor / product | EOD chain fields | History start | Price (individual) | Limits / chain cost | Licence |
|---|---|---|---|---|---|
| ORATS Near-EOD history | bid/ask, ORATS theo, smoothed IV, Greeks, vol, OI; snapshot 14 min before close | 2007-01-01, ~6,000 underlyings incl. delisted | $599 one-time full history; $99/mo daily files | S3 bulk download (14-day window), daily FTP | Individual; firm use needs a quote |
| ORATS Data API | Strikes (Greeks, bid/mid/ask IV, smvVol), earnings dates/timing, implied earnings moves | EOD 2007; 1-min Aug 2020 | Delayed $199/mo; Live $299; Live Intraday $599; All-In $899 | 20k / 100k / 1M / 1M requests per month | Firm, redistribution or shared use = institutional quote |
| ThetaData | EOD (all tiers), quote/OI/OHLC (Value+), IV + 1st-order Greeks (Standard+), 2nd/3rd order (Pro) | Free 2023-06-01 (1 yr EOD); Value 2020-01-01; Standard 2016-01-01; Pro 2012-06-01 | Free; Value $40; Standard $80; Pro $160 /mo (annual -20%) | 2/4/8 concurrent requests; free 20–30 req/min; requires local Theta Terminal | Individual = personal only, no redistribution; commercial options $1,600/mo (startups from $500) |
| marketdata.app | bid/ask/mid/last, vol, OI, IV, delta/gamma/theta/vega, underlying price | Free 1 yr; Starter 5 yr; Trader+ unlimited | Free (100 credits/day); Starter $30/mo or $12/mo annual (10k/day); Trader $75 or $30/mo annual (100k/day); Quant $125; Prime $250 | Live/delayed chain = 1 credit **per contract**; historical (`date=`) = 1 credit per 1,000 contracts; cached = 1 credit per call | Free–Prime internal use only; Commercial $333→$666→$999/mo includes a display licence |
| Massive (ex-Polygon) Options | Basic: EOD aggs; Starter: current Greeks/IV/OI, snapshots, flat files; Advanced: quotes + **historical** Greeks/IV/OI | Basic/Starter 2 yr; Developer 4 yr; Advanced 5+ yr; flat files from 2014-06-02 (all history Advanced only); historical Greeks/IV from 2022-09-01 | Basic $0 (5 calls/min); Starter $29; Developer $79; Advanced $199 /mo (annual -20%) | Unlimited calls on paid plans; flat-file day aggregates (OHLCV only, no OI/IV/bid-ask) posted 11:00 ET next day | "Individual use" = personal, non-business |
| Alpha Vantage | HISTORICAL_OPTIONS: full chain for symbol + date; bid/ask/last/mark, vol, OI, IV, delta/gamma/theta/vega/rho | "15+ years" (exact start not confirmed) | Premium $49.99/mo (75 req/min) up to $249.99 (1,200/min); annual ~10x monthly; free 25 req/day | 1 request = whole chain for one date | Options data is "for personal use" |
| Cboe DataShop Option EOD Summary | 15:45 and EOD NBBO + size, OHLC, VWAP, OI; IV/Greeks via "Calcs" add-on | Jan 2012 | Not published (quote builder) | Per-day/month files | Not stated on product page |
| historicaloptiondata.com | EOD US equity/ETF/index options, CSV via FTP; "levels" of Greeks | Since 2002 | 1 yr $215–$295; 5 yr $575–$1,245; 20+ yr $1,075–$1,905; EOD subscription $545–$805 | One-time bulk | Not stated |
| FirstRate Data | bid/ask (+ sizes), bid/ask IV, OI, Greeks, last | Jan 2010; 5,000+ tickers + 4,000 delisted | Not retrieved | CSV bundle | Not retrieved |
| IVolatility Data Cloud | OHLC, vol, OI, IV, Greeks, surfaces, IVR, earnings | "20+ years" | Builder $63; Quant $159; Lab $239 /mo (billed annually) | 20k / 100k / unlimited req/month; 1 req/s; "not designed for bulk downloading" | Personal, non-professional, single use |
| Intrinio EOD Historical Options | close/bid/ask, vol, OI, OI change, IV change, delta/gamma/theta/vega | API from 2021-09-27; bulk to 2008-01-02 (one-time fee, unpriced) | Individual from $150/mo | API/CSV/S3/Snowflake | Not stated |
| Databento OPRA.PILLAR | Raw OPRA: trades, CBBO-1s/1m, OHLCV-1s/1m/1h/1d, Statistics (incl. OI), Definition; **no IV or Greeks** | "13+ years" | Usage-based (per GB, rates not published); $125 free credit | Live Standard $199/mo | Historical data needs no exchange licence |
| EODHD US Stock Options add-on | bid/ask, Greeks, IV, contract details, ~6,000 stocks | Unclear (a tutorial shows Oct 2023 onward) | $29.99/mo add-on (list $39.99) | Call cost for options not stated | Personal vs commercial plans |
| Unusual Whales API | Current trades, NBBO, OI, IV, Greeks | 1–2 yr (older data via Data Shop) | $99 / $150 / $375 /mo | 25k/mo, then unlimited | "Strictly for personal use", no redistribution |
| Alpaca | Bars, trades, quotes, Greeks, chain snapshots; free feed is "indicative" (not real OPRA) | Feb 2024 | Free indicative; OPRA feed paid | — | — |
| Tradier | Chains with Greeks/IV from ORATS | No historical chains found | Free with a brokerage account | Account holders only | — |
| DoltHub `post-no-preference/options` | bid, ask, IV, delta/gamma/theta/vega/rho; **no volume, OI or last** | 2019-02-09 (AAPL first row) | Free | SQL API / clone | Not checked |
| OptionMetrics IvyDB US (WRDS) | Prices, volume, standardized options, volatility surface | Jan 1996, 3,000+ underlyings | Institutional (university) only | Updated yearly on WRDS | Academic |
| yfinance | Current chain: bid/ask/last, vol, OI, IV (no Greeks) | None (current only) | Free, unofficial | — | Yahoo ToS |

### Cited Findings
**Massive (Polygon.io was rebranded to Massive.com on 2025-10-30 per an aggregator)**
- Individual options plans: **Basic $0** (5 API calls/min, 2 yr history, end-of-day, reference data, minute aggregates); **Starter $29/mo** (unlimited calls, 2 yr, 15-min delayed, adds current Greeks & IV, current OI, flat files, WebSockets, snapshots); **Developer $79/mo** (4 yr, adds trades); **Advanced $199/mo** (5+ yr, real-time, adds quotes, **historical Greeks & IV, historical open interest**, GEX/walls). All are labelled "Individual use"; annual billing saves 20% — [Massive Options](https://massive.com/options)
- The summary's "Options Starter $29/mo" is correct, but Starter has no historical Greeks, IV or OI. Its "free EOD 5 req/min" is also correct (2 yr history) — [Massive Options](https://massive.com/options)
- Options flat files (day aggregates) go back to **2014-06-02**. Starter gets 2 yr, Developer 4 yr, and Advanced/Business all history. Columns are OHLC, volume, transactions and window_start only, with **no OI, Greeks, IV or bid/ask**. Files post at 11:00 ET for the previous day — [Massive flat files docs](https://massive.com/docs/flat-files/options/day-aggregates)
- Historical EOD Greeks and IV cover full chains back to **2022-09-01**, available on Options Advanced and on a "Historical Options Analytics Business" plan — [Massive blog via search](https://massive.com/blog/historical-greeks-and-implied-volatility-expand-massives-options-data)
- Business stocks plan is $2,499/mo; options business pricing is not shown on the page. Startups can get 25%+ off the first year — [Massive Business](https://massive.com/business)
- Benzinga partner datasets (incl. Earnings) cost $99/mo each and are "Individual use only" — [Massive Pricing](https://massive.com/pricing)
- Terms: Individual Terms cover "personal, individual, and non-business use of any service or product labeled for 'Individual Use'"; business use falls under the Businesses Terms — [Massive Terms](https://massive.com/terms)

**ThetaData**
- Individual options tiers: **Value $40/mo** (2 concurrent requests, 6 yr history, 1-min), **Standard $80/mo** (4 concurrent, 10 yr, tick-level, chain snapshots), **Pro $160/mo** (8 concurrent, 14 yr). 3-month billing saves 5% and annual 20%. Individual plans are "Personal use only, no redistribution or business use" — [ThetaData pricing](https://www.thetadata.net/pricing)
- Tier start dates: FREE 2023-06-01 (EOD only, 1-day delay), VALUE 2020-01-01, STANDARD 2016-01-01, PRO 2012-06-01. Historical **EOD** is on all tiers; **Open Interest**, Quote and OHLC start at Value; **Implied Volatility and 1st-order Greeks start at Standard**; 2nd/3rd-order Greeks are Pro only. The free tier gives 1 yr of EOD; the page says 20 req/min in one place and 30 req/min in another. "To access any data, you must have the Theta Terminal running" — [ThetaData docs: Subscriptions](https://thetadata.net/docs/Articles/Getting-Started/Subscriptions.html)
- Commercial: Options Data $1,600/mo (startups "as low as $500/mo"); flat-file pricing via sales — [ThetaData commercial](https://www.thetadata.net/commercial-use)

**ORATS**
- Near-EOD history covers 2007-01-01 onward, ~6,000 underlyings including delisted names. Each row is one strike (calls and puts side by side) with bid/ask, theo values, smoothed IVs, Greeks, volume, OI, and rates/dividends. Quotes are taken 14 minutes before the close. Delivery is AWS S3 (14-day download window), with daily FTP files. Prices: **$599 one-time for full history**, **$99/mo** for recurring daily data. These are individual prices; professional/enterprise is quoted separately — [ORATS Near-EOD](https://orats.com/near-eod-data)
- Data API: Delayed $199/mo (20,000 requests/month; Strikes + Near-EOD history, Cores, SMV summaries, IV rank); Live $299 (100k); Live Intraday $599 (1M; 1-min history from Aug 2020); All-In $899. EOD history from 2007 is included with every plan. Fields include Greeks, bid/mid/ask IV, smvVol, earnings dates, release timing and implied earnings effects. Use "on behalf of a firm or clients, redistribution, or shared access" needs an institutional quote. No free trial — [ORATS Data API](https://orats.com/data-api)
- ORATS has a discounted Reddit offer for individual licences — [ORATS (search result)](https://orats.com/reddit)

**marketdata.app**
- Plans: Free $0 (100 credits/day, 1 yr history, 24h-delayed options); **Starter $30/mo or $12/mo on annual** (10,000/day, 5 yr, 15-min delayed options); Trader $75 or $30/mo annual (100,000/day, unlimited history, real-time); Quant $125 (10k/min); Prime $250 (100k/min). Free through Prime are "Internal Use"; real-time is for non-professionals only. The summary's "100 credits/day, 24h delayed, $12/mo annual" is correct — [marketdata.app pricing](https://www.marketdata.app/pricing/)
- Commercial plan: $333/mo for months 1–6, $666/mo for months 7–12, $999/mo from month 13, billed quarterly. It includes a "Commercial Use and Display License", public display, redistribution inside your product, and "no exchange licensing or per-user fees" — [marketdata.app pricing](https://www.marketdata.app/pricing/)
- Credit counting: real-time/delayed chain = **1 credit per option symbol returned** (SPX = 22,718 credits); **historical (`date=`) = 1 credit per 1,000 option symbols**; cached = 1 credit per call. Fields: bid/ask/mid/last, sizes, volume, OI, underlyingPrice, iv, delta/gamma/theta/vega. OI on historical requests reflects the prior session. Filters (expiration, dte, strike range, delta, minOpenInterest, maxBidAskSpreadPct, etc.) reduce the contracts billed — [marketdata.app chain docs](https://www.marketdata.app/docs/api/options/chain)

**Cboe DataShop**
- Option EOD Summary has two snapshots (15:45 ET and EOD) with NBBO + size for every series, OHLC, volume, VWAP and OI. IV/Greeks at 15:45 need the "Calcs" add-on. History from **January 2012**. Pricing is a configurator only (no list prices). Index bid/ask needs a separate Cboe index licence (from $1k/mo) — [Cboe DataShop](https://datashop.cboe.com/option-eod-summary)

**historicaloptiondata.com**
- One-time prices (Level 3 / Level 2 / Bare Bones): 20+ yr $1,905 / $1,375 / $1,075; 5 yr $1,245 / $885 / $575; 1 yr — / $295 / $215; EOD subscription $805 / $575 / $545 (billing period not stated). CSV via FTP, "since 2002" — [historicaloptiondata.com](https://www.historicaloptiondata.com/)

**FirstRate Data**
- EOD options from Jan 2010: bid/ask with sizes, bid/ask IV, OI, Greeks, last; 5,000+ tickers plus 4,000+ delisted; CSV. Price not shown on the page fetched — [FirstRate Data](https://firstratedata.com/options-data)

**IVolatility**
- Builder $63/mo, Quant $159/mo, Lab $239/mo (billed annually) → 20k / 100k / unlimited requests per month at 1 req/s (burst 5). "20+ years" history; fields include IV, Greeks, OI and earnings. "Personal non professional single use"; retail plans are "not designed for bulk downloading", and attempts may lead to suspension — [IVolatility Data Cloud](https://www.ivolatility.com/data-cloud-api/)

**Intrinio**
- EOD Historical Options: standard plan from 2021-09-27; a bulk download back to 2008-01-02 for a one-time fee (unpriced). Fields: close/bid/ask, volume, OI (+change, next-day OI), IV change, delta/gamma/theta/vega. Individual plan "starts at $150/month" (Black Friday 50% off promo at time of fetch). A 3:00 AM ET EOD delivery needs no exchange paperwork — [Intrinio EOD Historical Options](https://intrinio.com/options/eod-historical-options)

**Databento**
- OPRA.PILLAR: "13+ years" of history; schemas include CMBP-1, CBBO-1s/1m, TCBBO, Trades, OHLCV-1s/1m/1h/1d, Statistics, Status, Definition. Historical is usage-based (no per-GB rate shown) and "doesn't require a license". Live Standard $199/mo; Plus $1,500/mo and Unlimited $4,000/mo in licence fees on the catalog page (the pricing page says $1,750 / $4,500, a discrepancy) — [Databento OPRA catalog](https://databento.com/catalog/opra/OPRA.PILLAR); [Databento pricing](https://databento.com/pricing)
- $125 free historical credit, expiring 6 months after signup. Redistribution rights depend on the dataset; "most datasets can be redistributed after 24 hours" — [Databento pricing](https://databento.com/pricing)
- Databento publishes an equity options open-interest example, so OI is available via the Statistics schema — [Databento docs example](https://databento.com/docs/examples/options/equity-open-interest)

**Alpha Vantage**
- Premium monthly: $49.99 (75 req/min), $99.99 (150), $149.99 (300), $199.99 (600), $249.99 (1,200). Annual prices are ~10x monthly ("2 months off"). No daily limits on premium. Free tier: 25 requests/day. Real-time options data is "for personal use" — [Alpha Vantage Premium](https://www.alphavantage.co/premium/)
- HISTORICAL_OPTIONS returns a full chain for a symbol on a date with IV and Greeks, "15+ years" of history — [qveris mirror of AV docs](https://qveris.ai/tools/alphavantage.historical_options.query.v1.467a92c0)
- Verified with the public demo key (IBM, 2026-12-04): 2,156 contracts in one response, fields contractID, expiration, strike, type, last, mark, bid, bid_size, ask, ask_size, volume, open_interest, implied_volatility, delta, gamma, theta, vega, rho — [AV demo endpoint](https://www.alphavantage.co/query?function=HISTORICAL_OPTIONS&symbol=IBM&apikey=demo)
- The summary's "options premium-only from $49.99/mo" matches the price list — [Alpha Vantage Premium](https://www.alphavantage.co/premium/)

**EODHD**
- Core plans: Free 20 calls/day; EOD $19.99; EOD+Intraday $29.99; Fundamentals $59.99; All-in-one $99.99/mo (100k calls/day). US options are a separate **$29.99/mo add-on** (list $39.99), ~6,000 US stocks, bid/ask, Greeks, IV. History depth and per-call cost for options are not stated — [EODHD pricing](https://eodhd.com/pricing)
- A third-party tutorial shows contract history from 2023-10-03 — [EODHD (search result)](https://levelup.gitconnected.com/navigating-historical-options-data-with-the-eodhd-apis-6df76a88005e)

**Alpaca**
- Free "indicative" feed is a derivative of OPRA (not real OPRA quotes; trades 15-min delayed). The OPRA feed is subscribers only. "Currently we only offer historical option data since February 2024." Endpoints cover bars, trades, quotes, Greeks and chain snapshots — [Alpaca docs](https://docs.alpaca.markets/docs/historical-option-data)

**Tradier**
- Greeks/IV are "calculated using the ORATS APIs". Market data is part of an active brokerage account, not sold standalone — [search summary of Tradier docs](https://docs.tradier.com/docs/market-data); [Tradier Greeks doc](https://documentation.tradier.com/brokerage-api/markets/get-realtime-greeks)

**Unusual Whales**
- API Options Starter $99/mo ($85 annual, 25k req/month, 1 yr history); Basic $150 (unlimited, 2 yr); Advanced $375 (2 yr). Older data via a separate Data Shop. ToS: API "strictly for personal use", no redistribution — [Unusual Whales API](https://unusualwhales.com/public-api)

**FMP**
- No options data found. Official FMP pricing (search snippet): Starter $29 / Premium $69 / Ultimate $139 per month (~$19 / $49 / $99 annual), 300 / 750 / 3,000 calls/min. A third-party source instead says annual pricing is $22 / $59 / $149 (verified Aug 2026). Prices are **unresolved**: the official page returned 403 to the fetcher — [FMP pricing-md (search)](https://site.financialmodelingprep.com/api/pricing-md); [apis.io](https://apis.io/plans/financialmodelingprep/financialmodelingprep-plans-pricing/)

**OptionMetrics IvyDB US (WRDS)**
- Every option, every day since January 1996, 3,000+ underlyings — [Imperial library](https://imperial.ac.uk/admin-services/library/subject-support/business/optionmetrics-ivy-db-us)
- Updated on WRDS annually, usually July — [Princeton libguide](https://libguides.princeton.edu/econ-finance/options)
- Access is limited to affiliated faculty and students — [UNC](https://kenanflaglerresearchtools.web.unc.edu/research-resource/ivydb-optionmetrics/)

**DoltHub `post-no-preference/options` (free)**
- Tables `option_chain` and `volatility_history`. option_chain columns: date, act_symbol, expiration, strike, call_put, bid, ask, vol (IV), delta, gamma, theta, vega, rho. **No volume, OI or last.** The earliest AAPL row is 2019-02-09 (queried via the public DoltHub SQL API) — [DoltHub repo](https://www.dolthub.com/repositories/post-no-preference/options)

**Third-party comparison (biased)**
- A June 2026 "Best Options Data APIs 2026" article is written by FlashAlpha's founder. It lists ThetaData from $80/mo, ORATS $99/mo, Tradier free with an account, Intrinio ~$1,000+/mo. FlashAlpha's own minute-level history starts April 2018 (free 5 req/day; $79/$299/$1,499). The article has no reliability data — [dev.to](https://dev.to/tomasz_dobrowolski_35d32c/best-options-data-apis-2026-7-compared-pricing-free-tiers-1lf5)

### Inferences
- **Nightly feed cost per vendor.** marketdata.app per-contract billing makes live/delayed full chains expensive: 500 S&P names × ~1–3k contracts ≈ 0.5–1.5M credits/day, beyond Trader's 100k/day. Pulling yesterday's chain with `date=` (1 credit/1,000 contracts) makes the same nightly job cost roughly 500–1,500 credits, which fits Starter's 10k/day. Because Starter caps history at 5 years, a 2015 backfill needs Trader ($30/mo annual or $75 monthly); at ~1 credit per ticker-day, 500 tickers × ~2,500 days ≈ 1.25M credits ≈ 13 days of Trader quota. This is arithmetic from the published credit rules, not tested.
- **ORATS Delayed API ($199/mo).** 20,000 requests/month covers ~500 tickers × 21 trading days = 10,500 strike requests, if one request returns a ticker's whole chain (likely, not verified). The ORATS $99/mo daily file plus the $599 history file gives a consistent single-source dataset with the same ORATS-smoothed IV for both backtest and live, avoiding vendor mismatch.
- **ThetaData Value vs Standard.** Value ($40) gives EOD + OI from 2020 but no IV/Greeks, so IV would have to be computed yourself (e.g. py_vollib with a rate curve). Standard ($80) adds vendor IV/Greeks back to 2016, which nearly meets the "2015 onward" goal. One or two months of Standard for a bulk backfill, then downgrading or cancelling, is a plausible pattern within personal-use terms, since the data stays local.
- **Massive** is a poor fit for options history on a budget: Starter/Developer lack historical OI/IV/Greeks, flat files are OHLCV only, and historical Greeks start in 2022. It is fine for underlying stock EOD.
- **Databento** gives raw OPRA without IV or Greeks. Usable for ML on raw quotes, but IV must be computed and per-GB cost is unpublished, so it is less turnkey than ORATS or ThetaData.
- **DoltHub** is a viable $0 historical starter (2019+, with IV/Greeks) for prototyping. The lack of volume and OI hurts liquidity filters.

### Gaps
- Massive annual prices, and Massive options Business pricing, were not shown on the pages fetched.
- ThetaData free-tier rate limit is contradictory on its own page (20 vs 30 req/min).
- Cboe DataShop, FirstRate Data, Intrinio's bulk 2008 file, and Databento OPRA per-GB prices are unpublished or were not retrieved.
- Alpha Vantage HISTORICAL_OPTIONS exact start year: "15+ years" per a docs mirror, but I did not retrieve a 2010–2015 sample (the demo key only serves the latest date).
- EODHD options history depth and per-call cost are unconfirmed.
- DoltHub dataset end date, symbol count, update frequency and licence are unconfirmed: queries for the latest date timed out.
- Schwab Trader API: offers chains and price history to individual developers, but no evidence of historical option chains was found ([schwab API summary](https://github.com/api-evangelist/charles-schwab)).
- IBKR not researched (no source retrieved). Nasdaq Data Link: no current options product found; searches returned only NDAQ earnings news.
- Tradier: whether any historical chain endpoint exists, and current account minimums, were not confirmed (the docs page returned 404 to the fetcher).
- No 2025–2026 Reddit/forum reliability reports were retrieved.

## Q2. Licensing: what may be displayed publicly (raw quotes vs derived signals)? OPRA rules

### Takeaway
Almost every cheap tier is personal, internal or non-business use only: Massive Individual, ThetaData Individual, marketdata.app Free–Prime, IVolatility retail, Unusual Whales, Alpha Vantage options, and ORATS individual. The only published self-serve display licence found is marketdata.app Commercial ($333–$999/mo). OPRA charges redistributors $1,500/mo ($650 query-only) for real-time **or delayed** data but exempts historical-only redistribution. OPRA treats derived data as a non-display use, and a 2026 proposal would add explicit derived-data fees. Showing only derived signals (e.g. "liquid enough", implied move, strategy hint), computed from EOD/historical data and not raw quotes, is the lowest-risk posture. It still needs each vendor's own ToS to allow it, and most individual ToS forbid business or redistribution use.

### Cited Findings
- OPRA "nonprofessional" = an individual using data for personal, non-business use; "Information cannot be furnished to any other person or entity" — [OPRA FAQ](https://opraplan.com/faqs)
- OPRA's fee schedule charges any vendor redistributing OPRA data (real-time or delayed) a monthly fee; historical-only redistribution is exempt. Standard redistribution fee is $1,500/mo, with a $650 query-only rate (2025 SEC exhibit) — [SEC 34-104267 ex1](https://www.sec.gov/files/rules/sro/nms/2025/34-104267-ex1.pdf) (as summarized by search)
- Non-display use means use other than display or redistribution. A 2026 SEC filing (Amendment No. 1) proposes derived-data fees, treating derived-data creation as non-display use. Status: proposal — [SEC 34-105125 (2026)](https://www.sec.gov/files/rules/sro/nms/2026/34-105125.pdf); [Federal Register 2026-06463](https://public-inspection.federalregister.gov/2026-06463.pdf) (contents as summarized by search; I did not read the PDFs in full)
- A marketdata.app summary says non-display categories are ~$2,000/mo each and delayed data has no per-user display/non-display charges. This is a third-party vendor summary — [marketdata.app OPRA article (search)](https://www.marketdata.app/?p=10374)
- marketdata.app: Free–Prime "Internal Use only"; Commercial includes "Commercial Use and Display License … public display to your users … no exchange licensing or per-user fees" — [marketdata.app pricing](https://www.marketdata.app/pricing/)
- Massive: "Individual Use" = "personal, individual, and non-business use" — [Massive Terms](https://massive.com/terms)
- ThetaData Individual: "Personal use only, no redistribution or business use"; commercial from $500–$1,600/mo — [ThetaData pricing](https://www.thetadata.net/pricing); [ThetaData commercial](https://www.thetadata.net/commercial-use)
- ORATS: firm/client use, redistribution or shared access needs institutional pricing; underlying values "for internal use only" — [ORATS Data API](https://orats.com/data-api)
- IVolatility retail: "personal non professional single use" — [IVolatility](https://www.ivolatility.com/data-cloud-api/)
- Unusual Whales API: "strictly for personal use", no redistribution — [Unusual Whales API](https://unusualwhales.com/public-api)
- Alpha Vantage real-time US options: "for personal use" — [Alpha Vantage Premium](https://www.alphavantage.co/premium/)
- Databento: historical data needs no exchange licence; most datasets redistributable after 24 hours, subject to publisher restrictions — [Databento OPRA](https://databento.com/catalog/opra/OPRA.PILLAR); [Databento pricing](https://databento.com/pricing)
- Intrinio: 3:00 AM ET EOD delivery needs "no paperwork or additional fees"; exchange fees "probably not" needed for EOD — [Intrinio](https://intrinio.com/options/eod-historical-options)

### Inferences
- A free public hobby dashboard technically involves "furnishing to others". Individual tiers are drafted as personal/non-business, so publicly displaying raw chain values (bid/ask/OI per strike) from them most likely breaches vendor ToS even if the site is free and EOD-only. Safer: show only aggregated or derived outputs (implied move %, IV rank, a liquidity pass/fail flag, backtest statistics) and keep raw chains server-side. Whether a given vendor's ToS lets even derived outputs be shown publicly is not stated by any individual-tier page fetched. Treat it as a grey area and ask the vendor before launch.
- OPRA's historical-only exemption, and the treatment of delayed data, suggest the exchange-fee exposure for next-day EOD derived metrics is low. The binding constraint is the vendor contract, not OPRA.
- If public display of raw options numbers is required, the only priced self-serve route found is marketdata.app Commercial ($333/mo initially, $999/mo long-term).

### Gaps
- Full OPRA Vendor Agreement text on derived data and on the definition of "historical" (e.g. is T+1 EOD "historical"?) was not read; check opraplan.com's document library.
- Massive Individual/Business ToS clauses on derived works and public display were not retrieved (the legal URL 404'd).
- No vendor page explicitly distinguishes derived signals from raw quotes for individual tiers.

## Q3. Earnings data for SUE_AF (point-in-time consensus, actuals, BMO/AMC timing)

### Takeaway
The cheapest verified source is **Alpha Vantage `EARNINGS`**. In one call per ticker it returns reportedDate, reportedEPS, estimatedEPS, surprise and **reportTime (pre-market/post-market)**, back to 1996 for IBM (123 quarters). The free tier's 25 calls/day means a 500-ticker backfill takes 20 days free, or about a day on one month of $49.99 premium. Massive/Benzinga Earnings ($99/mo, from 2010-04-30) adds time, date_status and estimated_eps. **EDGAR's submissions API** gives exact 8-K Item 2.02 acceptance timestamps for free, the best ground truth for BMO/AMC. None of the cheap sources is true point-in-time I/B/E/S. The consensus they store is the final pre-announcement figure, which is what SUE_AF needs, but its vintage and methodology are unknown.

### Cited Findings
- Alpha Vantage `EARNINGS` (demo key, IBM) quarterlyEarnings has fields fiscalDateEnding, reportedDate, reportedEPS, estimatedEPS, surprise, surprisePercentage, **reportTime**. Latest row 2026-10-21 "post-market" (2.95 vs 2.88 est.); earliest 1996-04-17 "pre-market"; 123 quarters — [AV demo EARNINGS](https://www.alphavantage.co/query?function=EARNINGS&symbol=IBM&apikey=demo)
- Alpha Vantage `EARNINGS_ESTIMATES` gives **current** estimates by horizon (average/high/low, analyst count, revisions), plus averages from 7/30/60/90 days ago. It is a revision snapshot, not a historical archive — [AV demo EARNINGS_ESTIMATES](https://www.alphavantage.co/query?function=EARNINGS_ESTIMATES&symbol=IBM&apikey=demo)
- Massive Benzinga Earnings fields: date, **time**, actual_eps, estimated_eps, eps_surprise(_percent), revenue equivalents, date_status, importance, fiscal_period/year, eps_method, last_updated. History from **2010-04-30**. Plan: Benzinga Earnings (individual) — [Massive Benzinga Earnings docs](https://massive.com/docs/rest/partners/benzinga/earnings.md); $99/mo individual — [Massive Pricing](https://massive.com/pricing)
- Finnhub earnings calendar has an `hour` field (bmo/amc/dmh) — [finnhub Rust crate](https://docs.rs/crate/finnhub/0.2.2/source/src/models/calendar.rs)
- Finnhub lists $75/month/market for a plan with 10 years of historical EPS estimates (search snippet of Finnhub estimates pricing page) — [Finnhub estimates pricing](https://finnhub.io/pricing-stock-estimates)
- FMP earnings calendar lists expected and actual EPS with a BMO/AMC time field — [FMP earnings calendar API](https://site.financialmodelingprep.com/developer/docs/earnings-calendar-api); FMP has an earnings-surprises endpoint — [FMP earnings surprises](https://site.financialmodelingprep.com/developer/docs/earnings-surprises-api)
- yfinance `Ticker.get_earnings_dates(limit=12)` returns past and future earnings dates. Column names were not confirmed in docs; a community tool reports a max limit ~400 — [yfinance docs](https://ranaroussi.github.io/yfinance/reference/api/yfinance.Ticker.get_earnings_dates.html)
- ORATS Data API includes earnings dates, release timing and implied earnings effects — [ORATS Data API](https://orats.com/data-api)
- EDGAR submissions API (`data.sec.gov/submissions/CIK##########.json`) exposes `acceptanceDateTime` and `items` per filing. For AAPL, an 8-K with items "2.02,9.01" was filed 2026-11-02 with acceptanceDateTime 2026-11-02T21:30:23.000Z (queried directly) — [SEC submissions API](https://data.sec.gov/submissions/CIK0000320193.json)
- Under Item 2.02, if an earnings call complements a press release, the 8-K must be furnished no later than the start of the call. EDGAR filings are public within seconds of acceptance — [sec-api.io explainer](https://sec-api.io/resources/form-8-k-item-2-02-exhibit-99-earnings-announcements-explained-how-to-get-the-data)
- Estimize: API keys via sales. WRDS lists an Estimize consensus product updated quarterly (last update Oct 2024). Archived 2021 pricing: $325/quarter individual — [WRDS Estimize](https://wrds-www.wharton.upenn.edu/pages/about/data-vendors/vendor-partner-estimize); [restimizeapi](https://search.r-project.org/CRAN/packages/restimizeapi/restimizeapi.pdf)

### Inferences
- SUE_AF = (actual − consensus)/price: Alpha Vantage reportedEPS/estimatedEPS + the stored daily close the project already has = a $0–$50 backfill to 1996. Use EDGAR acceptanceDateTime (8-K with item 2.02) to classify BMO vs AMC and fix the event day (an AMC announcement → day-0 reaction is the next session). Cross-check against AV reportTime.
- AV/Benzinga/FMP "estimated EPS" is usually on the vendor's own "adjusted/street" basis. Pair it with the same vendor's reported (adjusted) EPS, not GAAP EPS from EDGAR XBRL, to avoid a basis mismatch.
- The proper academic standard is I/B/E/S (WRDS). It is only accessible via university WRDS, like OptionMetrics.

### Gaps
- No Zacks, Nasdaq Data Link (Zacks EE/ES tables) or EODHD earnings-estimate pricing was retrieved.
- Finnhub's free-tier history for earnings surprises/calendar was not confirmed.
- AV `EARNINGS` licensing for public display was not checked.
- yfinance earnings column names and history depth are unconfirmed.
- The SEC acceptanceDateTime is shown with a "Z" suffix; whether it is truly UTC or Eastern labelled as Z should be checked against the EDGAR filing index page before relying on it for BMO/AMC.

## Q4. Recommended stacks by budget

### Takeaway
(1) **$0:** keep yfinance for stock prices, Alpha Vantage free + EDGAR for earnings, a nightly yfinance chain snapshot for current data only, and DoltHub (2019+) or ThetaData Free (1 yr EOD) for history. (2) **~$30–80/mo:** marketdata.app Trader at $30/mo annual (nightly `date=` chains at 1 credit/1,000 contracts, unlimited history with IV/Greeks/OI), or ThetaData Standard at $80/mo (IV/Greeks to 2016). Keep AV/EDGAR for earnings. (3) **One-time ~$600:** ORATS Near-EOD full history 2007+ for $599. Optionally add ORATS $99/mo daily files to stay on one consistent source, or pair the history with the cheaper marketdata.app Starter or Trader nightly feed. Every stack must keep public display limited to derived metrics unless a commercial licence is bought.

### Cited Findings
- marketdata.app Trader $30/mo (annual) / $75 monthly, 100k credits/day, unlimited history; historical chain = 1 credit per 1,000 contracts; internal use only — [pricing](https://www.marketdata.app/pricing/); [chain docs](https://www.marketdata.app/docs/api/options/chain)
- ThetaData Standard $80/mo, IV + Greeks + OI from 2016-01-01; Value $40 from 2020 without IV/Greeks; personal use only — [pricing](https://www.thetadata.net/pricing); [subscriptions](https://thetadata.net/docs/Articles/Getting-Started/Subscriptions.html)
- ORATS Near-EOD history $599 (2007+, IV/Greeks/OI) and $99/mo daily feed — [ORATS](https://orats.com/near-eod-data)
- historicaloptiondata.com 5-yr Bare Bones $575 / 1-yr $215 as an alternative one-time dump — [historicaloptiondata.com](https://www.historicaloptiondata.com/)
- Alpha Vantage EARNINGS with reportTime back to 1996; free 25 req/day; premium $49.99/mo — [AV demo](https://www.alphavantage.co/query?function=EARNINGS&symbol=IBM&apikey=demo); [AV premium](https://www.alphavantage.co/premium/)
- Massive Options Starter $29 lacks historical Greeks/IV/OI (Advanced $199) — [Massive Options](https://massive.com/options)

### Inferences
- **$0 stack.** yfinance (prices + current chains, already in place) + Alpha Vantage free EARNINGS (backfill over ~20 days at 25/day, then only tickers reporting that day) + EDGAR submissions for 8-K 2.02 timestamps + DoltHub options for a 2019+ prototype backtest (no OI/volume). Weaknesses: yfinance is unofficial and current-only; DoltHub coverage and continuity are unverified.
- **~$30–80/mo stack (recommended default).** marketdata.app Trader at $30/mo annual. Nightly job pulls `date=<today>` EOD chains for the earnings-window subset (or all 500), filtered by dte/strike to cut payload. A one-time 2015+ backfill costs roughly 1–1.5M credits, spread over ~2 weeks of the 100k/day quota. Alternative: ThetaData Standard $80/mo for one month of backfill (2016+), then Value $40 or marketdata.app for the nightly feed. Earnings via AV + EDGAR, or add AV premium for one month ($49.99) to finish the backfill quickly.
- **One-time historical purchase stack.** ORATS Near-EOD $599 (2007+, ~6,000 underlyings incl. delisted, i.e. survivorship-bias-free for S&P history) as the canonical backtest/ML training set, plus ORATS $99/mo or marketdata.app Starter $12/mo-annual for the nightly snapshot. Using ORATS for both keeps IV methodology identical between training and live features. ORATS's snapshot is 14 min before close vs other vendors' close, a subtle mismatch if mixed. Cheaper but coarser: historicaloptiondata.com 5 yr $575.
- Moving off yfinance for equity prices is not required for options work. EOD stock prices are already bundled in marketdata.app and ThetaData if a single vendor is preferred.

### Gaps
- Real-world reliability, uptime and support quality for marketdata.app, ThetaData and ORATS in 2025–2026 were not verified from forums.
- Whether marketdata.app's `date=` historical chains return delisted underlyings (survivorship) was not checked.
- ORATS one-time-history licence terms for use behind a public site were not retrieved.
