# Social-Media Investor Sentiment as a Return Predictor, and Combining It with News Sentiment

Scope: US equities. Covers StockTwits, Twitter/X, Reddit/WallStreetBets (WSB), Seeking Alpha, Yahoo message boards and Google search attention. Research done 2026-12-05. Data-access facts are 2025-2026 unless flagged.

## Q1. What does social sentiment predict (direction, horizon, continuation vs reversal, information vs noise)?

### Takeaway
At the stock level, social sentiment predicts returns in the **same direction, but only weakly and briefly**: a few basis points the next day, then gone or reversed. The exceptions are slower, long-form, research-like content: Seeking Alpha articles and comments (about 3 months) and pre-GameStop WSB due-diligence posts (up to 13 weeks). Pre-earnings tweets also predict the earnings surprise and the announcement return. **Attention (message volume, Google searches) predicts negative returns.** At the market level, high sentiment follows past gains and **reverses over about 20 days**. Most of the "information" is concentrated in professional or long-form posts. Short, novice, hype-driven content behaves like noise trading.

### Cited Findings
**Message boards (early evidence)**
- Antweiler & Frank (2004, *Journal of Finance* 59(3), pp. 1259-1294): more than 1.5M Yahoo! Finance and Raging Bull messages on the 45 DJIA firms. Message activity is linked to trading volume and volatility. The return effect is weak. Secondary summaries disagree on the details: some say bullishness has no significant effect on returns, others report a significant negative *contemporaneous* correlation, and one says the small predictability "reversed itself the next trading day." — [EconBiz record](https://www.econbiz.de/Record/is-all-that-talk-just-noise-the-information-content-of-internet-stock-message-boards/10005214323); [working paper PDF](https://wernerantweiler.ca/public/noise-a.pdf); [Investment Executive summary](https://www.investmentexecutive.com/news/good-stock-advice-or-online-noise)

**Seeking Alpha (long-form, most "informational")**
- Chen, De, Hu & Hwang (2014, *RFS* 27(5), pp. 1367-1403), "Wisdom of Crowds": text analysis of Seeking Alpha articles and reader comments, more than 7,000 firms, 2005-2012. Negative-word share in both articles and comments predicts future returns *and* earnings surprises. A 1 percentage-point rise in the negative-word fraction goes with about **-0.379% abnormal return over the next 3 months**. The earnings-surprise test uses articles posted 30 to 3 days before the announcement. — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v27y2014i5p1367-1403..html); [Queen's Smith summary (0.379%)](https://smith.queensu.ca/insight/content/welcome-to-the-age-of-diy-financial-analysis.php); [SSRN PDF copy](https://retirementincomejournal.com/wp-content/uploads/2019/02/SSRN-id1807265.pdf); [Alpha Architect](https://alphaarchitect.com/2018/01/academic-research-insight-surprise-seeking-alpha-opinions-have-investment-value/)

**Twitter**
- Bollen, Mao & Zeng (2011), "Twitter mood predicts the stock market": claimed 87.6% accuracy (86.7% in another version) in predicting daily DJIA up and down moves. — [arXiv](https://arxiv.org/pdf/1010.3003)
  - The replication failed. Lachanski & Pav (2017, *Econ Journal Watch* 14(3), pp. 302-345) could not reproduce the result. The mood effect was significant in the original subsample but not in a backward-extended sample, which is consistent with data snooping. They found **no out-of-sample predictive power**. Derwent Capital, the hedge fund built on the idea, closed in early 2012. — [Econ Journal Watch](https://econjwatch.org/articles/shy-of-the-character-limit-twitter-mood-predicts-the-stock-market-revisited); [PDF](https://econjwatch.org/file_download/1037/LachanskiPavSept2017.pdf)
- Sprenger, Tumasjan, Sandner & Welpe (2014, *European Financial Management* 20(5), pp. 926-957), "Tweets and Trades": about 250,000 stock tweets. Bullishness is associated with abnormal returns, message volume predicts next-day trading volume, and disagreement goes with volatility. A summary of the working paper adds two details: bullishness is not related to next-day returns, though it is weakly related to returns two days later, and **past returns predict bullishness** ("lemmings, not leaders"). That summary is of a working draft, so verify against the published tables. — [RePEc](https://econpapers.repec.org/RePEc:bla:eufman:v:20:y:2014:i:5:p:926-957); [TUM PDF](https://mediatum.ub.tum.de/download/1079371/1079371.pdf); [Alpha Architect summary](https://alphaarchitect.com/2011/04/is-trading-with-twitter-only-for-twits/)
- Bartov, Faurel & Mohanram (2018, *The Accounting Review* 93(3), pp. 25-57): tweets from 2009-2012, in the **9 trading days before** each quarterly earnings release. Aggregate tweet opinion predicts **both the quarterly earnings surprise and the earnings-announcement return**. This holds for tweets with original information and for tweets that only pass on existing information. It is stronger for tweets about fundamentals and trading, and for firms in weaker information environments (small, little analyst coverage). The paper won the AAA's 2022 Notable Contributions award. — [NYU Stern summary](https://www.stern.nyu.edu/experience-stern/faculty-research/bartov-twitter-corporate-earnings); [final-version PDF](https://www.bayes.citystgeorges.ac.uk/__data/assets/pdf_file/0005/373154/Bartov-Faurel-Mohanram-July-18-2017-TAR-FINAL-VERSION.pdf) (403 when fetched; I could not extract coefficients); [ASU blog](https://blogs.wpcarey.asu.edu/20181203-you-can%E2%80%99t-beat-tweets-predicting-corporate-earnings)

**StockTwits**
- Renault (2017, *Journal of Banking & Finance* 84, pp. 25-40): builds a lexicon from StockTwits messages. The change in sentiment over the first half-hour of trading predicts the **last half-hour SPY return**, after controlling for past returns. The effect is driven by **novice** traders, which Renault reads as "sentiment-driven noise trading." — [IDEAS/HAL](https://ideas.repec.org/p/hal/journl/hal-03205113.html); [EconPapers](https://econpapers.repec.org/RePEc:eee:jbfina:v:84:y:2017:i:c:p:25-40)

**Cross-platform comparison: Cookson, Lu, Mullins & Niessner, "The Social Signal" (*JFE* 158, 2024)**
- Data: firm-day observations from StockTwits, Twitter and Seeking Alpha, 2012-2021. — [JFE IDEAS](https://ideas.repec.org/a/eee/jfinec/v158y2024ics0304405x2400093x.html); [working paper PDF (May 2023)](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)
- Next-day abnormal returns regressed on social sentiment and attention, controlling for Dow Jones Newswire sentiment and attention, 8-K and earnings dates, lagged returns, volatility and Google ASVI:
  - **Sentiment:** a 1 SD increase gives **+2.2 bps (Twitter) to +7.8 bps (Seeking Alpha)** next day.
  - **Attention:** negative. Only StockTwits attention is large and significant, at **-14 bps per SD**.
  - **Benchmarks:** DJNW news sentiment is about +8 bps. Log Google ASVI also predicts negative next-day returns. — [PDF](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)
- Correlations with news are low. Sentiment correlations: StockTwits vs Twitter 0.125, StockTwits vs Seeking Alpha 0.038, StockTwits vs WSJ 0.010, StockTwits vs DJNW 0.069. Attention correlates far more (StockTwits vs Twitter 0.595). Social sentiment is therefore **largely orthogonal to news sentiment**, and stays so after residualizing on news. — [PDF](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)
- When StockTwits raised its character limit from 140 to 1,000 (May 8, 2019), sentiment became more predictive, driven by longer messages: +17.8 bps for long vs short messages. Professionals' messages are more informative. After GameStop, informativeness fell by 12.5 bps, fully offsetting the pre-GME 11.1 bps. New users' signal was 10.3 bps less informative. — [PDF](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)
- The JFE abstract says sentiment-informed trades predict positive returns that "quickly revert," while attention-informed trades predict large negative returns. — [search summary of JFE abstract](https://ideas.repec.org/a/eee/jfinec/v158y2024ics0304405x2400093x.html)

**Market-level reversal: Cookson, Lu, Mullins & Niessner, "Market Signals from Social Media" (working paper, Mar 2025)**
- Market-wide sentiment **extrapolates from past returns and then shows a strong reversal over the next 20 days**. Attention predicts negative returns as a continuation of earlier declines. A combined dynamic strategy earns a Sharpe of about 1.2 (2013-2021), against 0.46 and 0.17 for abnormal retail and institutional attention signals. Sentiment rises after high returns, and the pattern is asymmetric, driven by negative market jumps. — [AEA 2026 program / PDF](https://www.aeaweb.org/conference/2026/program/paper/9K6d53DN)

**Reddit / WallStreetBets**
- Bradley, Hanousek, Jame & Xiao (2024, *RFS* 37(5), pp. 1409-1459), "Place Your Bets?": WSB due-diligence (DD) posts predicted returns and cash-flow news **before** the GameStop squeeze, but not after. Buy recommendations, 2018-2020, 1,878 reports, DGTW-adjusted gross returns: **+0.86% same day, +1.45% at 1 week, +3.92% at 1 month, +6.17% at 13 weeks**. The working paper reports a 2-day announcement return of +1.1%. Caveats: returns are gross, bid-ask spreads can be very high, and the authors note the estimates are noisy ("not reliably different from zero" in places). — [IDEAS RFS](https://ideas.repec.org/a/oup/rfinst/v37y2024i5p1409-1459..html); [CXO Advisory](https://www.cxoadvisory.com/investing-expertise/wallstreetbets-contributors-and-users-skilled); [Alpha Architect](https://alphaarchitect.com/wallstreetbets/)
- Hu, Jones, Li, Zhang & Zhang, "The Rise of Reddit" (working paper, Apr 2024 / Feb 2025): r/wallstreetbets, Jan 2020 to Feb 2021, 9.76M comments and submissions. Tone positively predicts returns. In the full sample, 1 SD of "fanatic" tone gives +3.1 bps on day 1 (gone by day 2), and rational or naive tone gives +2.8 to 2.9 bps on day 2. In **high-influence networks the response is +33/+24/+92 bps** (fanatic/rational/naive), still significant over 10 days. In low-influence networks, rational and naive tone predict *negative* next-day returns. Higher tone raises retail flows and deters short sales. Fanatic tone(t-1) coefficient: 0.0089 (t = 1.99). — [ABFER 2024 PDF](https://www.abfer.org/media/abfer-events-2024/annual-conference/papers-investment/AC24P3076-The-Rise-of-Reddit-How-Social-Media-Affects-Belief-Formation-and-Price-Discovery.pdf)
- A later secondary report says WSB tips lost predictive value after 2021 (5,050 DD reports, 2018-2021). Unverified. — [SuchScience](https://suchscience.net/?p=33659)

**Retail trading and attention (context)**
- Eaton, Green, Roseman & Wu (2022, *JFE* 146(2), pp. 502-528): during Robinhood outages, high-retail-interest stocks show lower order imbalances, better liquidity and lower volatility. Outages at traditional brokers show the reverse. The authors' reading: herding by inexperienced (Robinhood) investors harms market quality. — [IDEAS](https://ideas.repec.org/a/eee/jfinec/v146y2022i2p502-528.html); [SSRN](https://papers.ssrn.com/abstract=3776874)
- Da, Engelberg & Gao (2011, *JF*), "In Search of Attention": higher Google search volume (SVI) for a ticker predicts **higher prices over the next 2 weeks and a reversal within the year**. It captures mostly retail attention, and helps explain the IPO first-day pop and long-run underperformance. A later paper finds the pressure-and-reversal is significant only among smaller stocks. — [Engelberg PDF](https://rady.ucsd.edu/faculty/directory/engelberg/pub/portfolios/GOOGLE.pdf); [NBER conference PDF](https://projects.nber.org/confer/2009/mms09/Da_Engelberg_Gao.pdf)

### Inferences
- **Continuation or reversal.** Stock-level social sentiment gives a small positive *continuation* for about 1-2 days (2-8 bps per SD). It then reverts at the stock level and clearly reverses at the market level over about 20 days. Attention (volume and searches) is a *negative* or contrarian signal, consistent with Barber-Odean attention-driven buying and later underperformance. (I did not fetch Barber & Odean (2008) this session; it is cited inside the Social Signal paper.)
- **Information or noise.** The information share rises with post length and effort, and with the poster's professionalism: Seeking Alpha articles, WSB DD posts and long StockTwits posts carry it, while short novice messages behave like noise (Renault; post-GME decay). For a drift-trade feature, sentiment from long-form or professional content is worth far more than raw message counts.
- **Fit to drift horizons.** Options spreads held for weeks need predictability lasting weeks. Only Seeking Alpha (3 months), pre-GME WSB DD (13 weeks) and the market-level 20-day reversal show horizons that long. Daily StockTwits and Twitter sentiment decays too fast to drive multi-week drift by itself.
- **Crowd vs news.** Social sentiment is close to orthogonal to news sentiment (correlations 0.01-0.07). The crowd signal therefore adds incremental information, and "agreement" between crowd and news will be rare enough that a classifier needs plenty of data.

### Gaps
- I could not extract Bartov et al.'s coefficients or hedge returns (PDF returned 403).
- Antweiler & Frank's exact return coefficient: secondary sources conflict.
- Sprenger et al.'s published coefficients: only a working-paper summary was available.
- Whether the post-2021 decay in WSB predictive power has been formally published: only a secondary report found.

## Q2. Studies that combine news and social sentiment, and disagreement or divergence effects

### Takeaway
The closest direct evidence is Giannini, Irvine & Shu (2019, *JFM*). Around earnings, social-media opinion **divergence** goes with **higher** announcement returns and **convergence** with **lower** returns, and both raise volume. Per one search summary, disagreement there is measured by contrasting social sentiment with news sentiment. Related work points the same way: social diffusion speeds up the immediate price reaction and **weakens post-announcement drift** (Hirshleifer, Peng & Wang). Echo-chamber beliefs predict **lower** ex-post returns and more volume (Cookson, Engelberg & Mullins). Social sentiment matters more than news in the US than in other markets.

### Cited Findings
- Giannini, Irvine & Shu (2019, *Journal of Financial Markets* 42, pp. 94-120), "The convergence and divergence of investors' opinions around earnings news: Evidence from a social network": a unique Twitter dataset on how disagreement changes around earnings announcements. **Convergence is associated with lower announcement returns and divergence with higher announcement returns.** Both are associated with a larger volume reaction. — [IDEAS](https://ideas.repec.org/a/eee/finmar/v42y2019icp94-120.html); [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S1386418117300095)
  - **Measurement is unverified.** An extended-search summary says disagreement is measured as the gap between social-post sentiment and news-release sentiment in roughly two-week windows around earnings. The IDEAS abstract does not confirm this (ScienceDirect returned 403). The earlier Giannini (2011) UGA dissertation says it uses "Twitter posts and firm press releases" to measure pre-announcement disagreement, which supports a news-vs-crowd construction. — [UGA dissertation](https://openscholar.uga.edu/record/10153/files/giannini_robert_c_201112_phd.pdf)
- Hirshleifer, Peng & Wang (NBER w30860, rev. 2023), "News Diffusion in Social Networks and Stock Market Reactions": daily StockTwits disagreement measure. Announcements by the most socially central firms (top decile) see **28.6% stronger immediate [0,1] price reactions and 20.1% weaker post-announcement drift**, plus more belief divergence and volume ("social churning"). — [NBER PDF](https://www.nber.org/system/files/working_papers/w30860/w30860.pdf)
- Cookson, Engelberg & Mullins (2023, *RFS* 36(2), pp. 450-500), "Echo Chambers": about 400,000 StockTwits users. Self-described bulls are **5 times** more likely to follow bullish users. Selective exposure is **nearly twice as large around earnings announcements**, exactly when public news should make beliefs converge. Echo-chamber beliefs are associated with **lower ex-post returns**, more siloed information and **more trading volume**. The effect appears even among professionals and is strongest among those who trade on their beliefs. — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v36y2023i2p450-500..html); [paper PDF](https://rady.ucsd.edu/faculty/directory/engelberg/pub/portfolios/ECHO_CHAMBERS.pdf); [CU Boulder](https://www.colorado.edu/business/faculty-research/2025/09/05/echo-chambers-review-financial-studies)
- Zhao, Liu & Chen (2025, *International Review of Financial Analysis*): larger changes in social-media opinion divergence go with **lower price sensitivity to earnings surprises**. — [IDEAS](https://ideas.repec.org/a/eee/finana/v104y2025ipas1057521925003643.html)
- Gan et al. (2024, *Journal of Financial Research*), "Tweets versus broadsheets": across 14 markets, the **US is the only market more sensitive to social-media sentiment than to news sentiment**. — [Wiley](https://onlinelibrary.wiley.com/doi/full/10.1111/jfir.12380)
- "Sentimental showdown: News media vs. social media in stock markets" (*Heliyon*, 2024): social-media sentiment has a stronger effect on US returns than news sentiment. In other markets news is stronger. — [ScienceDirect](https://www.sciencedirect.com/science/article/pii/S240584402406242X)
- In The Social Signal, social sentiment stays predictive *after* controlling for DJNW news sentiment: news gives about +8 bps per SD, social +2 to +8 bps. — [PDF](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)
- Sprenger et al. (2014): disagreement among tweets is associated with volatility. — [RePEc](https://econpapers.repec.org/RePEc:bla:eufman:v:20:y:2014:i:5:p:926-957)

### Inferences
- **The user's "crowd agrees with news" idea is partly supported, with a twist.** Giannini et al. find that *divergence* (crowd disagrees, or disagreement rises) goes with *higher* announcement returns. This fits Miller (1977)-style overpricing under disagreement with short-sale constraints (my theoretical framing; I did not source Miller this session). The prediction for drift: divergence pushes prices up short-term, with possible reversal later, while convergence or agreement means less mispricing and smaller announcement returns. Echo chambers (lower ex-post returns) and the Hirshleifer et al. weaker-drift result point the same way: **heavy social engagement and disagreement around earnings speed up the reaction and reduce, rather than amplify, subsequent drift**.
- **Most promising configuration for a demonstration:**
  1. **Event:** an earnings announcement or major news story, using the existing PEAD event set.
  2. **News sentiment:** headline or press-release tone.
  3. **Crowd sentiment:** StockTwits self-labelled bull/bear share, or WSB/Reddit tone. Use pre-event levels (Bartov's 9-day window) and the change across the event (Giannini's convergence/divergence).
  4. **Features for the logistic regression:** the earnings surprise / SUE (already in the dashboard); news tone; crowd tone; |news - crowd| disagreement; the change in crowd dispersion; abnormal attention (message count or Google ASVI, which predicts negatively); and firm size or analyst coverage (signals are stronger in small, low-coverage firms).
  5. **Label:** drift-window abnormal return sign.
  6. **Hypotheses to test:**
     - (a) Agreement on the surprise direction plus low attention means cleaner continuation drift.
     - (b) Divergence or high attention means a larger immediate move but weaker drift or a reversal, which argues for avoiding or fading the trade.
  The literature supports (b) more firmly than (a).
- **Expect small effects.** Next-day magnitudes are single-digit bps per SD, and the post-GME decay shows the signal is not stable. A demonstration is defensible; a production edge is doubtful.

### Gaps
- **No study found that explicitly conditions *post-earnings drift* (weeks after) on news-crowd agreement.** Giannini et al. focus on announcement-window returns; Hirshleifer et al. look at centrality, not agreement. This is the novel part of the user's idea, and the literature only brackets it.
- Giannini et al.'s exact disagreement construction and magnitudes: full text not accessible.
- I found no published evidence on LLM-free classifier performance for news-crowd agreement trades specifically.

## Q3. Practical data access (2025-2026) and free labels

### Takeaway
**Backtesting cheaply is hard except for Reddit history and Google Trends.**
- **StockTwits:** API registration is closed (confirmed directly, Dec 2026). Historical data is only available from unofficial third parties, which carries terms-of-service risk.
- **X:** moved to pay-per-use (about $0.005 per post read). Historical backfills cost thousands of dollars.
- **Reddit:** the live API needs manual approval since Nov 2025, but the community **Arctic Shift / Pushshift dumps give free WSB history** via torrents and Parquet.
- **Google Trends:** pytrends is archived (Apr 2025); the official API is in limited alpha (Jul 2025).

StockTwits' bullish/bearish self-tags are a well-used free label source, but you need the messages first.

### Cited Findings
**StockTwits**
- The official developer page says Stocktwits "won't be accepting new registrations until we have finished our review" of all APIs, documentation and terms. Contact: developers@stocktwits.com. — [api.stocktwits.com/developers](https://api.stocktwits.com/developers) (fetched 2026-12-05); also reported as of 21 Nov 2026 by [actorstack.dev](https://actorstack.dev/guides/markets/stocktwits-api)
- Third-party vendors advertise multi-year StockTwits message history. Their terms and reliability are unverified. — [stocktwitsapi.com](https://stocktwitsapi.com/); [api.sh](https://api.sh/stocktwits-api)
- **Self-labels:** StockTwits lets users tag messages bullish or bearish.
  - Oliveira, Cortez & Areal used these as a labelled set to build sentiment lexicons (TF-IDF, information gain, class percentage, weighted class probability). — [core.ac.uk PDF](https://core.ac.uk/download/55631396.pdf)
  - A 2023 *Digital Finance* paper trains its ML classifier on user-labelled messages, about **one third** of its sample. It handles bearish under-representation by adding a neutral class. — [Springer](https://link.springer.com/article/10.1007/s42521-023-00102-z)
  - Label biases: bullish outnumbers bearish about **5:1**, and self-disclosed "Hold" labels actually carry positive sentiment. One study reports **76.2%** accuracy for an SVM on balanced unigram features. — [search summary of related papers](https://ar5iv.arxiv.org/html/1811.02886); [arXiv 1406.1137](https://arxiv.org/pdf/1406.1137)
- Cookson et al. use self-labels directly (+1 bullish, -1 bearish) alongside StockTwits' own MarketLex score, and build a separate self-classified series. — [Social Signal PDF](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)

**X / Twitter**
- Pay-per-use became the default (reported launch 6 Feb 2026). Listed rates: about **$0.005 per post read** and $0.010 per user read. Pay-per-use has a monthly read cap: most sources say 3M posts, one says 2M. Above the cap you need Enterprise, at roughly $42k-50k+/month and not publicly priced. Legacy Basic ($100 or $200, depending on source) and Pro ($5,000) were reportedly deprecated (Basic on 21 May 2026, Pro on 14 Aug 2026). **All of these figures come from third-party blogs.** Example cost: 1M reads is about $5,000. — [postproxy.dev](https://postproxy.dev/blog/x-api-pricing-2026/); [dev.to](https://dev.to/xcropio/twitter-x-api-pricing-2026-pay-per-use-rates-enterprise-and-cost-per-tweet-2eam); [twitterapi.io](https://twitterapi.io/blog/x-api-cost-breakdown-2026)

**Reddit**
- Since Nov 2025, the **Responsible Builder Policy** requires explicit approval before any Reddit API data access. Review is manual and can deny without stated reasons. The free tier is about 100 queries/min and non-commercial. The often-quoted "$0.24 per 1,000 calls" comes from 2023 and is not a published self-serve rate card. One unverified vendor claim says new free-tier requests closed 31 Oct 2026. — [redditapis.com](https://www.redditapis.com/reddit-responsible-builder-policy); [data365](https://data365.co/blog/reddit-api-pricing); [TechTarget (2023 pricing)](https://www.techtarget.com/whatis/feature/Reddit-pricing-API-charge-explained)
- **Arctic Shift** (successor to the Pushshift dumps) offers monthly Reddit dumps via Academic Torrents, a per-subreddit download tool, and a query API with no uptime guarantees. A Hugging Face Parquet mirror lists coverage from 2005-12 to 2026-02. The original Pushshift dataset holds 651M submissions and 5.6B comments (2005-2019). — [Arctic Shift GitHub](https://www.github.com/ArthurHeitmann/arctic_shift); [HF Parquet mirror](https://huggingface.co/datasets/Dk587/arctic/blob/main/README.md); [Pushshift paper](https://arxiv.org/abs/2001.08435)
- Academic WSB studies use exactly this kind of submission-level data, e.g. the 9.76M WSB items in Hu et al. — [ABFER PDF](https://www.abfer.org/media/abfer-events-2024/annual-conference/papers-investment/AC24P3076-The-Rise-of-Reddit-How-Social-Media-Affects-Belief-Formation-and-Price-Discovery.pdf)

**Google Trends**
- Google announced the **Google Trends API (alpha)** on 24 Jul 2025. Access is application-based and limited, with no public pricing. — [Google Search Central blog](https://developers.google.com/search/blog/2025/07/trends-api)
- **pytrends** was archived (read-only) on 17 Apr 2025. A third-party test found its Explore/interest-over-time methods still working but trending endpoints returning 404. — [dev.to](https://dev.to/esteban_ortega/pytrends-is-dead-heres-how-to-get-google-trends-data-in-2026-1a18)
- The Cookson et al. construction is a template for abnormal SVI: daily SVI divided by the median over days t-56 to t-35, then logged. Daily data comes from 200-day downloads stitched together with 1-day overlaps. — [Social Signal PDF](https://runi.ac.il/media/bolmq0ci/the-social-signal.pdf)

**Seeking Alpha**
- I found no official public API. Academic work (Chen et al. 2014) used scraped article and comment text. — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v27y2014i5p1367-1403..html)

### Inferences
- **Cheapest credible backtest path:**
  - (1) **Reddit WSB history from Arctic Shift dumps.** Free, covers years, but WSB is concentrated in meme and small-cap names, and the signal decayed after 2021.
  - (2) **Google Trends abnormal SVI** as the attention feature (pytrends while it works, or the alpha API if granted).
  - (3) **News sentiment** from the dashboard's existing news source.
  - StockTwits, the best-labelled and most-studied source, is effectively closed to new developers. Only unofficial vendors or scraping remain, and scraping risks ToS violations.
  - X historical data at $5 per 1k reads is too expensive for a broad backtest; a 3M-read cap is about $15k/month.
- **Forward-looking alternative:** collect live data going forward, e.g. Reddit via an approved app, and use self-labels where available. The demonstration would then validate out-of-sample over months rather than backtest over years.
- **Scraping:** StockTwits, X and Reddit all restrict scraping under their terms. A public dashboard should use official or licensed sources, or the research dumps, with attribution, and stay non-commercial.

### Gaps
- Most X and Reddit pricing figures are from vendor blogs, not official rate cards. Verify on developer.x.com and Reddit's developer terms before budgeting.
- Whether Arctic Shift coverage of 2025-2026 is complete, and the exact current licence terms: not verified.
- Free labelled datasets (e.g. Kaggle StockTwits or tweet sentiment sets): not verified this session.
- StockTwits' own historical archive licensing (commercial "firehose") terms: not found.
