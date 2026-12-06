# Data sources and costs for event-driven and news-sentiment drift (US equities), as of Dec 2026

Research date: 2026-12-05. Prices and free-tier limits change often. Many figures below come from third-party aggregators because some official pricing pages (Finnhub, Massive) render client-side and could not be fetched. Each such figure is flagged. Re-check the linked official page before relying on any number.

## Summary comparison table

Legend for "Backtest?": Y = several years of timestamped history at the stated tier; Partial = limited depth, sample only, or must be accumulated going forward; Live = good only for live signals.

| Source | Data | Historical depth (free / cheapest) | Rate limit (free) | Cost tier | Licence / ToS notes | Backtest? |
|---|---|---|---|---|---|---|
| SEC EDGAR APIs + bulk zips | Filings index, submissions JSON (all forms incl. 8-K, 4, SC TO-I), XBRL facts | Full EDGAR history | 10 req/s per user | Free, no API key | Public data; fair-access policy | Y |
| SEC Insider Transactions Data Sets (Forms 3/4/5) | Flattened, as-filed Form 3/4/5 XML tables, quarterly | Quarterly files (start year not verified, see Gaps) | Bulk download | Free | SEC does not guarantee accuracy | Y |
| FNSPID (HF / GitHub) | 15.7M news records + 29.7M prices, 4,775 S&P 500 companies | 1999-2023 (static) | Download | Free | CC BY-NC 4.0 on HF mirror (non-commercial) | Y (to 2023) |
| GDELT GKG (BigQuery) | Global news, themes, dictionary tone -10..+10 | 2015+ | BigQuery quotas | Free dataset, BigQuery billed past free tier | Open | Y, but not ticker-tagged |
| Finnhub | Company news; news-sentiment; upgrades/downgrades; insider txns | Free: company news 1 yr; All-In-One: 20 yrs | 60 calls/min | Free / paid (All-In-One) | Personal-use terms likely (unverified) | Free: Partial (1 yr) |
| Alpha Vantage NEWS_SENTIMENT | News with per-ticker sentiment scores; topics; time_from/time_to | Historical supported; start date unverified | 25 req/day | Free / premium (no daily cap) | | Partial (25/day cap) |
| Massive (ex-Polygon.io) | Stocks, options, news (Benzinga add-on), flat files | Stocks Advanced: 20+ yrs | n/a | Stocks plans from $0 to $199/mo; options billed separately | Individual vs business pricing | Paid: Y |
| Tiingo News | Curated news, tickers/tags | Free: none; paid: 3 months; Enterprise: back to 1995 | 1,000/day, 50/hr | Free (internal use) / paid | Internal use only on free | Live (free) |
| Marketaux | News with per-entity sentiment (-1..1) | Free-tier history unclear | 100 req/day, 3 articles/request | Free / paid | | Partial |
| NewsAPI.org | General news search | 1 month back, 24 h delay | 100 req/day | Free dev; Business ~$449/mo (5 yrs) | Free = development/testing only, not production | No |
| EODHD news + sentiment | News full text, tickers, tags, daily sentiment -1..1 (news + social) | Depth not verified | n/a | From ~$19.99/mo (undated); some sentiment on free | | Unverified |
| Alpaca News API | Benzinga news | Back to 2015 | Free with account (limits not checked) | Free with Alpaca account | | Y (headlines) |
| yfinance | Prices, dividends, splits, `upgrades_downgrades`, news | upgrades_downgrades depth not verified; news = recent only | Unofficial, throttled | Free | Unofficial Yahoo scraper; research/personal use | Partial |
| FMP | Upgrades/downgrades, transcripts, calendars, news | Free: 5 yrs EOD, 250 calls/day | 250/day | Free; Starter $29, Premium $69, Ultimate $139 /mo | Personal-use plans | Paid: Y |
| Reddit official API | Posts/comments | Live | | Free non-commercial; commercial ~$0.24/1K calls (vendor claim) | Approval gate | Live |
| Arctic Shift (Pushshift successor) | Reddit dumps + API | Dec 2005 to current month (monthly) | API: no SLA | Free | Reddit ToS grey area for use of dumps | Y |
| X API | Posts | Pay-per-use credits; Basic $200/mo, Pro $5,000/mo (legacy fixed tiers) | 2M-3M post reads/mo cap | Paid | Strict ToS | Live, costly |
| StockTwits API | Messages + bull/bear tags | | | Registration status unclear; API access removed for some partners in 2024 | | Live / unclear |
| DoltHub post-no-preference/options | EOD option chains with IV and greeks; volatility history | ~2019 onward, ~2,100-2,300 symbols, near-dated expiries only | SQL API, no key | Free | | Y (limited chain) |
| ThetaData | Options/stocks EOD, quotes | Free: 1 yr EOD, 1-day delay | 20-30 req/min (docs conflict) | Free; paid ~$40-160/mo (unverified) | | Partial free, Y paid |
| OptionsDX | Full EOD chains for indices/ETFs | 2010+ | Manual download (free account) | Free | Account required | Y (index/ETF only) |
| ORATS | Historical options + IV, ~6,000 symbols | 2007+ | | $599 one-time backfill; $99/mo recurring (individual) | | Y (cheap-ish) |
| iVolatility / CBOE DataShop | EOD options with calcs | Long history | Pay per use | Paid per file; free samples | | Y (paid) |

## News APIs: which give multi-year timestamped history for free?

### Takeaway
Only static datasets give free multi-year, ticker-tagged, timestamped news for a backtest: FNSPID (1999-2023, non-commercial licence), Alpaca's Benzinga feed (2015+ with a free account) and GDELT (2015+, but not ticker-tagged and dictionary tone only). The commercial free tiers (Finnhub 1 yr, Alpha Vantage 25 calls/day, Tiingo none, NewsAPI 1 month) suit live signals, or slowly building your own archive, not a backtest.

### Cited Findings
- Finnhub's free plan gives company news with "1 year and real-time updates", versus "20 years and real-time updates" on All-In-One — [Finnhub pricing](https://finnhub.io/pricing) (via search snippet; page did not render for fetch); corroborated by [NexusFi](https://nexusfi.com/d/data-providers/finnhub/) and [Python in Plain English](https://python.plainenglish.io/access-historical-financial-news-headlines-with-python-be1b8faaea9f)
- Finnhub's free rate limit is 60 calls/min, with HTTP 429 above it — [Finnhub API docs](https://www.finnhub.io/docs/api); an older post says 50/min — [Robot Wealth](https://robotwealth.com/finnhub-api/)
- Finnhub's pricing page lists an Upgrade/Downgrade row with "20 years and real-time updates", but which plan columns include it was not visible — [Finnhub pricing](https://finnhub.io/pricing)
- Finnhub's news-sentiment endpoint (`/news-sentiment?symbol=`) is described as "company's news sentiment and statistics, only for US companies"; tier not confirmed — [hexdocs finnhub_api](https://hexdocs.pm/finnhub_api/FinnhubAPI.Api.Default.html)
- Alpha Vantage's free tier is 25 API requests/day (premium tiers have no daily cap and differ by per-minute limit) — [Alpha Vantage API key page](https://www.alphavantage.co/support/api-key); [Alpha Vantage premium](https://www.alphavantage.co/premium). An older figure of 500/day is outdated — [Macroption](https://www.macroption.com/alpha-vantage-api-limits/)
- Alpha Vantage NEWS_SENTIMENT returns "live and historical market news & sentiment data" and takes `time_from`/`time_to` in YYYYMMDDTHHMM form — [Alpha Vantage docs](https://www.alphavantage.co/documentation/); [QVeris tool listing](https://qveris.ai/tools/alphavantage.news_sentiment.query.v1.467a92c0)
- A 2022 Wealth-Lab post treated Alpha Vantage's sentiment labels (bearish to bullish bands) as a backtestable signal and said the endpoint was free at that time — [Wealth-Lab blog](https://wealth-lab.com/blog/news-sentiment)
- Alpaca's News API provides historical news back to 2015 — [Alpaca historical news docs](https://docs.alpaca.markets/docs/historical-news-data); [Alpaca blog](https://alpaca.markets/blog/introducing-news-api-for-real-time-fiancial-news)
- Tiingo News free plan: News History "N/A", 1,000 requests/day, 50/hour, 1 GB/month, internal use only; paid tiers 3 months of history; Enterprise up to 20+ years from 1995 — [Tiingo News API](https://api.tiingo.com/products/news-api)
- Marketaux free plan: 100 requests/day, 3 articles per news request; free-tier history not stated on the official page — [Marketaux pricing](https://marketaux.com/pricing). Entity sentiment = average sentiment of highlighted text for the entity — [Marketaux docs](https://www.marketaux.com/documentation). Third parties conflict on whether free includes history — [freeapihub](https://freeapihub.com/apis/marketaux) vs [apis.io](https://apis.io/plans/marketaux/marketaux-plans/)
- NewsAPI.org Developer (free): 100 requests/day, 24-hour delay, search back one month, for development/testing only, not staging or production; Business ~$449/mo adds real-time articles and 5 years of history — [NewsAPI pricing](https://newsapi.org/pricing); [apiserpent](https://apiserpent.com/blog/newsapi-org-alternatives)
- EODHD sentiment scores combine news and social media, normalised -1 to 1; an EODHD page says sentiment/news are available on free subscriptions; the news endpoint returns full text, symbols, tags and a sentiment score — [EODHD sentiment API](https://eodhd.com/financial-apis/sentimental-data-financial-api); [EODHD news API](https://eodhd.com/financial-apis/financial-news-api); [EODHD academy](https://eodhd.com/financial-academy/financial-apis-manuals/newstweets-sentiment). Start price ~$19.99/mo (undated) — [NexusFi](https://nexusfi.com/d/data-providers/eodhd-eod-historical-data/)
- Polygon.io rebranded as Massive; one source dates it to 30 Oct 2025, existing APIs and keys reportedly still work — [apicostcalc](https://apicostcalc.com/blog/polygon-massive-rebrand-api-pricing.html)
- Massive's official pricing page shows Stocks Advanced at $199/mo (20% off annually) with "20+ years of history", plus Financials & Ratios at $29/mo — [Massive pricing](https://massive.com/pricing). Third-party list: Basic $0, Starter $29, Developer $79, Advanced $199 for stocks; options billed as a separate subscription — [QVeris, verified May 2026](https://try.qveris.ai/polygon-pricing-optimized/). Commercial/redistribution use may not qualify for individual pricing — [apis.io FinOps](https://apis.io/finops/massive-com/polygon-finops/)
- FNSPID: 29.7M stock prices and 15.7M financial news records for 4,775 S&P 500 companies, 1999-2023, from four news websites — [FNSPID GitHub](https://github.com/Zdong104/FNSPID_Financial_News_Dataset); paper [arXiv:2402.06698](https://arxiv.org/abs/2402.06698) (Feb 2024). The HF mirror card lists CC BY-NC 4.0 — [khaihernlow/fnspid](https://huggingface.co/datasets/khaihernlow/fnspid/blob/main/README.md); one mirror says "over 10 million entries" (conflict); a reduced version exists — [FNSPID_reduced](https://huggingface.co/datasets/simon-mellergaard/FNSPID_reduced/blob/main/README.md)
- GDELT is free via Google BigQuery; GKG tone is dictionary-based, -10 to +10; GKG has drawn on >1B articles since 2015 — [arXiv 2107.07155](https://arxiv.org/pdf/2107.07155); [GDELT Wikipedia](https://en.wikipedia.org/wiki/GDELT_Project). A study built daily tone, optimism and attention measures from GKG "Stock Market" themes and found predictive power for returns and volatility (Chinese stocks) — [BBVA Research](https://www.bbvaresearch.com/wp-content/uploads/2022/07/News-Media-Sentiments-from-Big-Data-with-author-info.pdf)

### Inferences
- Cheapest real backtest of news-sentiment drift: FNSPID headlines (to 2023) scored with a local model (e.g. FinBERT), joined to the dashboard's existing daily prices. Licence is non-commercial, which fits a personal dashboard.
- Alpaca News (2015+) is probably the best free source for an up-to-date, ticker-tagged archive. Its exact free rate limits and ToS were not checked.
- For live signals, Finnhub free (60/min, 1 yr) is the most generous. Alpha Vantage's 25/day only covers a small watchlist.
- GDELT is better suited to market-wide or sector tone than to single-stock drift, since articles are not mapped to tickers.

### Gaps
- Alpha Vantage NEWS_SENTIMENT earliest date: not found. From memory, coverage starts around early 2022, so it is unverified. Test by calling with `time_from=20200101T0000`.
- Whether Finnhub's `/news-sentiment` and `/stock/upgrade-downgrade` are free or premium: not confirmed. From memory, both are premium.
- Massive's news endpoint (Benzinga-sourced, "insights" sentiment field) tier and history: not verified. The pricing page did not render the plan matrix.
- EODHD news history depth and plan matrix: not verified.
- Yahoo news via yfinance returns only recent articles (from memory, unverified). No historical archive.
- Reuters/Bloomberg academic datasets (e.g. the 2006-2013 Reuters/Bloomberg corpus from Ding et al.) were not researched in this pass.

## Event data: filings, insiders, buybacks, dividends, analyst changes, index changes, FDA, transcripts

### Takeaway
SEC EDGAR is the backbone and fully free. 8-K item codes, Form 4 insider buys (the quarterly SEC data sets) and tender-offer filings can all be backtested over 20+ years at 10 req/s. Dividends and splits come free from yfinance or Polygon/Massive. Analyst rating history is the weakest free category: yfinance `upgrades_downgrades` is free but its depth is unverified, and FMP and Finnhub gate deeper history behind paid plans.

### Cited Findings
- EDGAR APIs: submissions (`data.sec.gov/submissions/CIK##########.json`, filing history and metadata), companyfacts/companyconcept/frames (XBRL). Bulk `submissions.zip` and `companyfacts.zip` are rebuilt nightly around 3 a.m. ET. The APIs "do not require any authentication or API keys" — [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- SEC fair access: no more than 10 requests/second per user, regardless of machines. Daily/quarterly EDGAR index files (HTML/XML/JSON) and daily feed archives under /edgar/Feed/ are also available — [SEC developer resources](https://www.sec.gov/about/developer-resources)
- SEC Insider Transactions Data Sets are built from the XML portion of Forms 3/4/5, updated quarterly, in a flattened as-filed format. The SEC cannot guarantee accuracy. In July 2025 the 2023-2025 sets added the AFF10B5ONE (10b5-1 plan) element — [SEC Insider Transactions Data Sets](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets); [SEC announcement](https://www.sec.gov/structureddata/announcement/osd-announcement-081222-form-345-data-sets); [DERA Data Library](https://www.sec.gov/dera/data)
- Form 4 must be filed within two business days of the transaction; Form 3 within 10 days of becoming an insider; Form 5 within 45 days after fiscal year end — [Investor.gov bulletin](https://www.investor.gov/news-alerts/investor-bulletins/investor-bulletin-insider-transactions-forms-3-4-5)
- Finnhub insider transactions come from Forms 3/4/5, SEDI and filings, covering US and several other markets; one client says the endpoint returns the last 3 months per call — [hexdocs](https://hexdocs.pm/finnhub_api/FinnhubAPI.Api.Default.html); [docs.rs finnhub](https://docs.rs/crate/finnhub/0.2.2/source/src/endpoints/stock/insider.rs)
- yfinance exposes `upgrades_downgrades` (rating-change history: upgrades, downgrades, initiations, reiterations); whether date filters apply is an open GitHub question — [yfinance fork README](https://github.com/uakbr/yfinance); [finmcp wrapper](https://www.mintlify.com/EndlessHoper/finmcp/tools/analysts/upgrades-downgrades); [yfinance discussion #1864](https://github.imc.re/ranaroussi/yfinance/discussions/1864)
- FMP has upgrades-and-downgrades endpoints (all and per company) — [FMP upgrades/downgrades API](https://site.financialmodelingprep.com/developer/docs/upgrades-and-downgrades-api). FMP plans: Basic free, 250 calls/day, EOD, 5-year history; Starter $29, Premium $69, Ultimate $139 per month (300/750/3,000 calls/min) — [FMP pricing (md)](https://site.financialmodelingprep.com/api/pricing-md). The free plan is perpetual and returns 429 past 250/day — [FMP FAQ](https://site.financialmodelingprep.com/faqs). Transcripts are reported to be paid-only, tier unconfirmed — [apis.io](https://apis.io/plans/financial-modeling-prep/financial-modeling-prep-plans-pricing/)
- Alpha Vantage lists an Earnings Call Transcript endpoint under Alpha Intelligence (tier and depth not visible in the fetched section) — [Alpha Vantage docs](https://www.alphavantage.co/documentation/)

### Inferences
- 8-K events: use the EDGAR daily/quarterly indexes or submissions JSON to list 8-Ks, then parse "Item X.XX" from the filing header or text. Free, full history, 10 req/s is plenty for a nightly job.
- Insider buying: the SEC quarterly Form 3/4/5 data sets avoid parsing XML yourself. For live signals, poll the EDGAR daily index for Form 4 (filed within 2 business days, so the signal arrives fast).
- Buybacks: there is no clean free feed. Proxies are (a) tender-offer forms (SC TO-I) in EDGAR, (b) 8-K/press-release text search for "repurchase", (c) quarterly XBRL facts such as treasury stock purchases in companyfacts. Note: (c) is quarterly and lagged, so it suits a slow-drift test, not announcement timing.
- Dividend changes and splits: yfinance (free) or Massive basic are enough. The dashboard may already hold this data.
- S&P 500 index changes: the Wikipedia "List of S&P 500 companies" page has a "Selected changes" table with announcement-free effective dates. Not verified in this pass. Announcement dates must come from S&P Dow Jones press releases.

### Gaps
- Start year and file naming of the SEC Form 3/4/5 data sets: not verified (from memory, 2006 Q1 onward).
- EDGAR full-text search (efts.sec.gov) coverage: from memory 2001+, and it has no official documented API. Not verified.
- yfinance `upgrades_downgrades` depth: not documented. From memory it reaches back to about 2012 for large caps. Measure it directly.
- FDA calendars (BiopharmCatalyst etc.): not researched in this pass. No source found.
- API Ninjas transcripts and Kaggle transcript datasets: not researched.
- The Wikipedia S&P 500 changes table was not fetched.

## Social media sources and ToS

### Takeaway
Free historical social data effectively means Reddit via Arctic Shift dumps (2005 to present). X is pay-per-use and expensive. StockTwits API access is uncertain. Social data is realistic as an optional live confirmation layer, and as a Reddit-only backtest.

### Cited Findings
- Pushshift public access was revoked on 2 May 2023 after Reddit's API pricing change; the Reddit-sanctioned instance is limited to moderators — [redditapis.com](https://www.redditapis.com/answers/what-replaced-pushshift-for-reddit-data)
- Arctic Shift offers monthly dumps via Academic Torrents, a REST API and a web search UI, covering Dec 2005 to the current month. One source says it lags about 36 hours with no uptime guarantee — [Arctic Shift GitHub](https://www.github.com/ArthurHeitmann/arctic_shift); [dev.to](https://dev.to/agenthustler/reddit-data-api-2026-after-the-pricing-change-heres-what-developers-actually-use-4o2h)
- Official Reddit API: free for non-commercial use, ~$0.24 per 1K calls for commercial, with an approval gate (single vendor's claim, not verified against Reddit terms) — [apiserpent](https://apiserpent.com/blog/free-reddit-api); background on the 2023 pricing — [Fortune](https://fortune.com/2023/04/19/reddit-charge-api-access-ceo-steve-huffman-artificial-intelligence-chatgpt/amp/)
- X API: pay-per-use with prepaid credits, no subscription; caps of 2M or 3M post reads/month (docs pages conflict), Enterprise above that — [X API pricing docs](https://docs.x.com/x-api/getting-started/pricing); [X billing docs](https://docs.x.com/x-api/fundamentals/post-cap). Released officially around Feb 2026 after a closed beta from Oct 2025; Basic and Pro remain available — [Gigazine](https://gigazine.net/gsc_news/en/20260209-x-api-pay-per-use); [TechCrunch](https://techcrunch.com/2025/10/21/x-is-testing-a-pay-per-use-pricing-model-for-its-api/). Legacy fixed tiers $200/mo Basic, $5,000/mo Pro — [TechRadar](https://www.techradar.com/pro/x-is-ramping-up-the-cost-of-its-basic-api-tier). Third-party rate ~$0.005/post read (unverified) — [elfsight](https://elfsight.com/blog/how-to-get-x-twitter-api-key-in-2026)
- StockTwits: one integration partner said in Oct 2024 that "Stocktwits has removed their API access" — [OneUp help](https://help.oneupapp.io/en-us/article/does-oneup-support-stocktwits-1fxjlx0/). The official API needs app registration and OAuth with tight rate limits (scraper vendor claim) — [Apify](https://apify.com/brick_joey_yto/stocktwits-scraper). Alpaca offers a Stocktwits integration — [Alpaca blog](https://alpaca.markets/blog/provide-real-time-social-sentiment-to-customers-with-alpacas-stocktwits-integration/)
- yfinance is an unofficial Yahoo scraper whose README says it is for research and personal use (search summary of README; Yahoo's own ToS not fetched) — [yfinance on socket.dev](https://socket.dev/pypi/package/yfinance/overview/0.2.38)

### Inferences
- ToS posture: Reddit (official API terms bar unapproved commercial use; dumps are a grey area), X (scraping prohibited, paid API only), StockTwits (no confirmed public key issuance), Yahoo (unofficial endpoints, personal use). For a personal, non-redistributed dashboard, Arctic Shift + yfinance is the low-risk free path. Do not scrape X or StockTwits.
- WallStreetBets ticker-mention counts from Arctic Shift are a feasible free backtest of social confirmation, mostly for small and meme caps.

### Gaps
- Google Trends via pytrends: not researched in this pass. pytrends is unofficial and was reported to be fragile or archived (from memory, unverified).
- Reddit's current Data API terms text was not fetched directly.

## Historical options data for backtesting spreads

### Takeaway
Free options history exists but is patchy: DoltHub post-no-preference/options (2019+, about 2,100-2,300 symbols, near-dated chains with IV and greeks, free SQL API), OptionsDX (2010+, index/ETF chains, manual download) and ThetaData free (1 yr EOD). ORATS at $599 one-time is the cheapest broad, clean single-stock history (2007+, ~6,000 symbols). For drift spreads on single stocks, DoltHub plus an IV approximation is the practical free route.

### Cited Findings
- DoltHub post-no-preference/options: query through DoltHub's SQL API with no key or account, or clone with the dolt CLI; 2,321 US symbols from 2019 with greeks and IV — [David Arias Finance](https://davidariasfinance.com/scripts/free-options-data/). A separate evaluation reports ~2,100 symbols, chains from ~2019/2020, only ~3 near-dated expirations (DTE ≤ ~60) and strikes within ±20% of spot, no GLD/TLT/EEM — [lambdaclass DATA_NOTICE](https://github.com/lambdaclass/options_portfolio_backtester/blob/master/data/DATA_NOTICE.md)
- OptionsDX: full chains from 2010 for major indices/ETFs, free account required, no automated fetch — [lambdaclass DATA_NOTICE](https://github.com/lambdaclass/options_portfolio_backtester/blob/master/data/DATA_NOTICE.md)
- ThetaData free tier: 1 year of free historical EOD for US stocks and options, 1-day delay; rate limit given as 20/min in one place and 30/min in the tier table; no credit card — [ThetaData subscriptions docs](https://docs.thetadata.us/Articles/Getting-Started/Subscriptions.html); [thetadata.net](https://thetadata.net/). Paid ~$40-160/mo (third party, possibly outdated) — [NexusFi](https://nexusfi.com/d/data-providers/theta-data/)
- ORATS: historical options data for ~6,000 symbols back to 2007; one-time backfill $599, recurring $99/mo (individual licence); archive via AWS S3 — [ORATS historical data](https://orats.com/university/historical-data); [ORATS near-EOD](https://orats.com/near-eod-data)
- iVolatility: pay per use, free registration, free sample file — [iVolatility](https://ivolatility.com/historical-options-data); [iVolatility data download](https://www.ivolatility.com/data-download-intro/)
- CBOE DataShop sells EOD option quotes with calcs — [CBOE DataShop](https://datashop.cboe.com/option-quotes-end-of-day-with-calcs)
- FirstRate Data: EOD options back to Jan 2010 with bid/ask IV (paid bundle) — [FirstRate Data](https://firstratedata.com/b/46/historical-options-data)
- QuantConnect: options data free to use inside its cloud for research/backtesting (not downloadable) — [QuantConnect](https://www.quantconnect.com/data/algoseek-us-index-options)
- Massive sells options as a separate subscription; it has an options business tier — [Massive business options](https://massive.com/business-options); [QVeris](https://try.qveris.ai/polygon-pricing-optimized/)
- OptionMetrics IvyDB via WRDS (academic) gives daily IV per option and a smoothed surface per security — [WRDS OptionMetrics](https://wrds-www.wharton.upenn.edu/pages/about/data-vendors/optionmetrics)

### Inferences
- IV approximation: where no chain exists, price spreads with Black-Scholes using an IV proxy. Options are realised vol scaled by a variance-risk-premium ratio calibrated on the DoltHub overlap (2019+), or the stock's DoltHub ATM IV where available. The existing PEAD feature already uses a vol ratio (see recent commits), so this extends naturally. Expect bias in skew and earnings IV crush, so validate on the DoltHub period.
- DoltHub's ≤60 DTE and ±20% strike limits fit short-horizon drift spreads (vertical spreads 2-8 weeks out) well.

### Gaps
- Philippdubach options data and Kaggle options datasets: not researched.
- Alpha Vantage HISTORICAL_OPTIONS (IV and greeks) tier and depth: not confirmed. From memory it covers 15+ years, but the tier is unverified.
- CBOE DataShop sample-file terms and Massive options plan prices were not verified.

## Ranking: easiest signals to test end-to-end for free

### Takeaway
Ranked by free data completeness (event history + timestamps + options proxy):
1. Insider buying (SEC Form 4 data sets; precise filing dates; 2-day filing lag).
2. Dividend initiations/changes (yfinance/EDGAR 8-K; dashboard already has prices).
3. 8-K item events (EDGAR index + item parsing).
4. Buybacks (EDGAR text/tender offers; noisier).
5. News-sentiment drift (FNSPID to 2023, or Alpaca 2015+).
6. Analyst rating changes (yfinance, depth uncertain; paid FMP/Finnhub for reliable history).
7. S&P index changes (Wikipedia changes table + manual announcement dates; small sample).
8. Social confirmation (Arctic Shift Reddit only; X/StockTwits not free).
Options P&L for all of them: DoltHub 2019+ plus an IV proxy for earlier years.

### Cited Findings
- Ranking rests on the findings above: EDGAR free, keyless, 10 req/s — [SEC developer resources](https://www.sec.gov/about/developer-resources); Form 3/4/5 quarterly data sets — [SEC](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets); FNSPID 1999-2023 — [GitHub](https://github.com/Zdong104/FNSPID_Financial_News_Dataset); Alpaca news 2015+ — [Alpaca](https://docs.alpaca.markets/docs/historical-news-data); Arctic Shift 2005+ — [GitHub](https://www.github.com/ArthurHeitmann/arctic_shift); DoltHub options 2019+ — [lambdaclass](https://github.com/lambdaclass/options_portfolio_backtester/blob/master/data/DATA_NOTICE.md)

### Inferences
- The ordering is my judgement from data availability, not from published effect sizes. Signal strength is a separate research question.
- Biggest single paid upgrade if one is needed: ORATS $599 backfill (options) or FMP Starter $29/mo (analyst ratings + transcripts), depending on which signal survives the free test.

### Gaps
- Survivorship: FNSPID covers S&P 500 names, and yfinance has no delisted tickers. Backtests on these will have survivorship bias unless delisted prices are sourced elsewhere.
- Licence fine print (Finnhub, Alpaca, EODHD terms on storing and displaying data) was not read.
