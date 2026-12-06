# Firm-level news sentiment and subsequent returns: evidence, horizon, and non-LLM methods

Scope: firm-specific US equity news (not earnings announcements per se). Numbers below were read from the papers' full text where a URL to the PDF is given (SESTM, Heston-Sinha, Tetlock et al. 2008, FinBERT, Lopez-Lira & Tang). Otherwise they come from abstracts or secondary summaries, and that is flagged.

## 1. Does firm-level news sentiment predict returns, and over what horizon?

### Takeaway
Yes, but most of the price move happens on the news day itself. The drift you can actually trade is small and short: from 1-2 days to about 4 days for daily signals. Heston-Sinha find it can last up to about a quarter when sentiment is summed over a week, and almost all of that long tail comes from negative news.

### Cited Findings
**Ke, Kelly & Xiu, "Predicting Returns with Text Data" (SESTM; NBER w26186, 2019; 2021 version)**
- Data: Dow Jones Newswires, Jan 1989 to Apr 2020. 25.7M unique articles, 11,988,392 after keeping only single-firm-tagged articles. Out-of-sample test Feb 2004 to Apr 2020, with a rolling 10-year training window, 5-year validation window and 1-year test, re-estimated 17 times — [Ke, Kelly & Xiu 2021 PDF](https://par.nsf.gov/servlets/purl/10289824); [NBER w26186](https://www.nber.org/papers/w26186)
- Implementable strategy: buy at the open on day +1 after news, hold one day open to open, 50 long and 50 short. Equal-weighted long-short: annualised Sharpe 4.21, 32 bps/day, daily turnover 94.4%, max drawdown 26.3%, FF5+MOM alpha 31 bps/day. Value-weighted long-short: Sharpe 1.24, 9 bps/day. EW long leg Sharpe 1.76 vs short leg 1.33. The VW short leg has Sharpe -0.07 (Table 2) — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Price response by day (EW L-S, Table 4). Day -1 (not tradable, news lags prices): 50 bps, "Sharpe" 5.98. Day 0 (not tradable): 108 bps, "Sharpe" 11.08. Day +1 (tradable): 32 bps, Sharpe 4.21. So most of the news is priced before or on the day it arrives — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Speed of assimilation: the long-short signal is "essentially fully incorporated into prices by the start of Day +3". The long leg is fully priced within two days; the short leg takes one more day — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Excluding stocks with earnings announcements on days t-1 to t+1 barely changes results (EW Sharpe 3.59, VW 1.20). So the signal mostly does not come from earnings news. Trading 200 stocks instead of 100 gives EW Sharpe 3.68 (Table 3) — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Net of costs: assumed costs are 10 bps/day for large stocks and 20 bps for small ones (below the NYSE 20th percentile). With exponentially decaying "EWCT" weights to cut turnover, the best net Sharpe is 1.05 (at turnover parameter γ = 0.6-0.7), against gross Sharpe 3.77-4.13. Net return is about 6.0-6.2 bps/day (Table 6) — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)

**Heston & Sinha, "News vs. Sentiment: Predicting Stock Returns from News Stories" (FEDS 2016-048; FAJ 2017)**
- Data: 900,754 firm-tagged Thomson Reuters articles, 2003-2010, scored by the proprietary Thomson Reuters neural-network sentiment engine (probabilities positive, negative and neutral) — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- Daily quintile long-short (Table 3). Day 0 = +1.99% (t = 63.9). Day -1 = +0.50% (t = 22.4); news follows returns. Day +1 = +0.17% (t = 9.8), day +2 = +0.04% (t = 2.5), and about zero after that. "Daily news predicts stock returns for only 1 to 2 days." — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- Weekly aggregation, decile long-short (Table 4A). Week 0 = 3.75%, week 1 = 0.32% (t = 3.9), week 2 = 0.20%, week 3 = 0.26%, week 13 = 0.21% (t = 2.6). Predictability lasts up to 13 weeks and survives size and 26-week momentum adjustment, though individual weeks lose significance after adjustment. Results are similar with biweekly and monthly aggregation — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- Why weekly works better: daily sentiment cutoffs are noisy. On some days the 20th and 80th percentiles of sentiment almost touch, so a stock in the top quintile one day could be in the bottom quintile the next. Weekly cutoffs are much more stable — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- Single-article weeks also predict returns (week 1: 0.19%, t = 3.13), so the effect is not driven only by heavily covered firms (Table 4B) — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)

**Tetlock, Saar-Tsechansky & Macskassy, "More Than Words" (JF 2008)**
- Data: over 350,000 DJNS and WSJ stories about S&P 500 firms, 1980-2004. Sentiment is the fraction of negative words from the Harvard GI dictionary — [JF 2008 PDF](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- A one-standard-deviation rise in negative words in DJNS stories predicts next-day abnormal returns 3.20 bps lower. WSJ-only coefficients are less than half as large and insignificant (WSJ stories are a day stale) — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- Negative words also forecast low earnings ("fraction of negative words in firm-specific news stories forecasts low firm earnings") — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- Daily long-short strategy (long firms with positive DJNS stories, short negative ones, hold one day): 21.1%/yr raw and 23.17%/yr abnormal at zero cost. Fama-French alpha is 9.2 bps/day (1980-94) and 11.8 bps/day (1995-2004). Break-even is about 8-9 bps round trip: at 9 bps the abnormal return is -0.39%/yr, at 10 bps it is -2.71%/yr (Table IV) — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- Delayed reaction is small relative to the total move. For DJNS the day-1 delayed reaction is 10.6 bps, 17.2% of a roughly 61.6 bps 12-day reaction. WSJ underreaction is 7.5 bps after day 1 and 2.4 bps after day 2 — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- Fundamentals stories matter most. Negative words in stories that mention earnings ("earn" stems) have a day-0 coefficient of -39.84 bps, vs -8.57 bps for other stories. Day 1 is -11.97 bps vs -1.61 bps — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)

**Lopez-Lira & Tang, "Can ChatGPT Forecast Stock Price Movements?" (an LLM contrast)**
- Data: 159,137 firm-headline-days covering 4,123 US stocks, Oct 2021 to May 2024 (after GPT-4's training cutoff). 82% of the news is overnight — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- GPT-4 overnight-news strategy. Initial reaction: 93.3% hit rate, 3.06%/day. Next-day drift: 58% hit rate, 0.34%/day, Sharpe 2.97. Regression coefficient on next-day drift 0.161 (t = 6.80), about 32 bps from a negative to a positive score — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)

**Other firm-level evidence (abstract or secondary level)**
- Chen, De, Hu & Hwang (RFS 2014) measure the negative-word fraction in Seeking Alpha articles and comments on more than 7,000 firms, 2005-2012. It predicts future returns and earnings surprises. Secondary summaries put the effect at about -0.38% (articles) and -0.19% (comments) abnormal return per one-percentage-point rise in negative words over about 3 months — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v27y2014i5p1367-1403..html); [Alpha Architect summary](https://alphaarchitect.com/2018/01/academic-research-insight-surprise-seeking-alpha-opinions-have-investment-value/)
- Garcia (JF 2013), using NYT financial columns 1905-2005 (aggregate market, not firm-level): during recessions, a news-sentiment shock predicts a 12 bp one-day change in DJIA returns. Predictability is concentrated in recessions — [Garcia working paper](https://leeds-faculty.colorado.edu/garcia/media_v33.pdf). A later thesis found no difference across the business cycle — [EUR thesis](https://thesis.eur.nl/pub/36948/Duivenvoorden-B.-348874-.pdf)

### Inferences
- For a dashboard aimed at retail users, the realistic tradable window is days +1 to about +4 after a story. A longer window is plausible only for negative news, aggregated over a week. A one-day-delay rule like SESTM's (enter at the next open, exclude 9:00-9:30 news) is the standard way to avoid look-ahead bias.
- Most of the edge sits in small, volatile stocks and in equal-weighted portfolios. A "top stories" feed from a news API will be biased toward large caps, where the drift is about 11 bps and lasts one day (see section 2). The expected edge for big-news large caps is therefore small relative to option spreads and bid-ask costs.
- For an options product, the move worth capturing is mostly the day-0 jump, which is already gone by the time a daily pipeline scores the story. Only the residual drift is a candidate.

### Gaps
- I did not extract Heston-Sinha's Figure 1 comparison of methods (the text says it "contrasts these methods"; whether it includes dictionaries is unclear from the extracted text).
- I could not verify Chan (2003) magnitudes beyond the abstract (see section 2).

## 2. Underreaction (drift) or overreaction (reversal)? Where is drift concentrated?

### Takeaway
After real, firm-specific, fundamental news, prices underreact: the move continues. Extreme moves with no news, or market-level "sentiment" columns, tend to reverse. Drift is concentrated in negative news, small and volatile stocks, fresh (novel) news, and stocks needing more processing. Media-driven momentum, though, eventually reverses (Hillert et al.).

### Cited Findings
- Chan (JFE 2003): stocks with public news show momentum; stocks without news do not. Bad-news stocks drift negatively for up to 12 months, with less drift after good news. Reversal follows extreme price moves without public news. The effects are mainly in smaller, illiquid stocks — [EconPapers abstract](https://econpapers.repec.org/RePEc:eee:jfinec:v:70:y:2003:i:2:p:223-260)
- Boudoukh, Feldman, Kogan & Richardson: on "identified" fundamental-news days, extreme moves continue; on no-news days they reverse (NBER WP "Which News Moves Stock Prices?"). Volatility on identified-news days is more than double other days — [NBER w18725](https://www.nber.org/papers/w18725); [NBER Digest](https://www.nber.org/digest/jun13/which-news-moves-stock-prices). In the published RFS 2019 version, identified news explains 49.6% of overnight idiosyncratic volatility vs 12.4% during trading hours — [RFS 2019 / EconPapers](https://econpapers.repec.org/RePEc:oup:rfinst:v:32:y:2019:i:3:p:992-1033.)
- Tetlock (JF 2007): pessimism in WSJ's "Abreast of the Market" column (market level) predicts downward pressure on prices followed by reversion to fundamentals. This is consistent with noise-trader models, not with new information — [SSRN abstract](https://papers.ssrn.com/abstract=685145)
- Tetlock et al. (2008): firm-specific negative words produce brief underreaction (one-day delay), not reversal — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- Heston-Sinha: positive news is priced within about one week (weekly lag-1 coefficient 0.0017, t = 2.0, insignificant after that). Negative news has a negative coefficient at all 13 weekly lags, significant at lags 1-6 and 10 (lag 1: -0.0037, t = -3.7). They attribute this to short-sale constraints ("bad news travels slowly") — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- Heston-Sinha: much of the delayed response arrives at the next earnings announcement. The 13-week cumulative decile spread is 0.25% (insignificant) before earnings, 5.57% (t = 2.7) in earnings weeks, and 1.83% (t = 2.1) after earnings — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- SESTM, size: the day +1 response is 11 bps for large stocks (above the NYSE median), complete after one day, and 46 bps for small stocks, which take three days. Volatility: 17 bps for low-volatility stocks (one day) vs 47 bps for high-volatility stocks (three days). The largest differences are on the short side — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- SESTM, novelty: fresh news (novelty ≥ 0.75, where novelty is 1 minus the max cosine similarity to the stock's prior-week articles) moves 36 bps on day +1 and takes 4 days to be absorbed. Stale news moves 22 bps and takes 2 days — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Lopez-Lira & Tang: next-day drift is stronger on the short leg (26 bps/day, Sharpe 2.01) than the long leg (8 bps/day, Sharpe 0.78). The interaction with small firms is large (0.404, t = 4.75, vs a 0.087 base coefficient). Excluding stocks priced at $5 or less and stocks below the NYSE 20th size percentile still leaves cumulative returns above 300% before costs — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- Tetlock et al. 2008 is a counterpoint on sign asymmetry: the DJNS day-1 delayed reaction is slightly larger for positive stories (6.6 bps) than negative ones (4.0 bps) — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- Hillert, Jacobs & Müller (RFS 2014): 2.2M articles from 45 US newspapers, 1989-2010. Firms with heavy media coverage show significantly stronger momentum. The effect depends on article tone, reverses in the long run, and is stronger under high uncertainty. They read this as media-driven overreaction — [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2023442); [IDEAS](https://ideas.repec.org/a/oup/rfinst/v27y2014i12p3467-3501..html)
- Jegadeesh & Wu (JFE 2013), 10-Ks: the market initially underreacts to tone, and the underreaction corrects within about two weeks (CFA digest summary) — [CFA Institute digest](https://rpc.cfainstitute.org/research/cfa-digest/2014/02/word-power-a-new-approach-for-content-analysis-digest-summary)
- Overnight vs intraday: Lopez-Lira & Tang find drift Sharpe 2.97 for overnight news vs 2.63 for intraday (0.50%/day intraday mean) — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6). For context, Boudoukh et al. find news explains far more of overnight volatility than intraday — [EconPapers](https://econpapers.repec.org/RePEc:oup:rfinst:v:32:y:2019:i:3:p:992-1033.)

### Inferences
- A feature that flags "drift trades" should prefer: (a) negative-sentiment stories (a bearish spread), (b) smaller or more volatile names, (c) novel stories (low cosine similarity to that ticker's last week of articles), and (d) fundamentals-related stories. Each of these is backed by at least one source above.
- A useful split is "big move without news means fade, big move with news means follow" (Chan; Boudoukh et al.). The sentiment score acts as a gate on the direction of a price-move signal.
- Because Heston-Sinha's long horizon routes through the next earnings date, a news-sentiment flag could plausibly feed the existing post-earnings-drift feature as a prior. This is an inference, not a tested result.

### Gaps
- I did not obtain Chan (2003) exact monthly drift figures (only the abstract).
- I found no firm-level paper isolating "low attention" as a sorting variable for news-sentiment drift, beyond size and coverage proxies. Hillert et al. use coverage, and RavenPack uses buzz.

## 3. Which simple, non-LLM methods work? Accuracy, Sharpe, return spreads

### Takeaway
A supervised bag-of-words model trained on returns (SESTM) beats a commercial vendor (RavenPack), word-power regression and the LM dictionary in return prediction (EW Sharpe 4.21 vs 3.26, 2.92 and 2.32). Every one of these simple methods earns significant out-of-sample alpha. On human-labelled sentence classification, FinBERT clearly beats dictionaries (86% vs about 71% accuracy on Financial PhraseBank). But FinBERT's accuracy on labels did not translate into return prediction in the one head-to-head found (drift Sharpe -0.33). A return-supervised linear text model is the "good enough", non-LLM choice best supported by evidence.

### Cited Findings
**Return-prediction comparison (Ke, Kelly & Xiu, Table 5; EW and VW long-short, 50/50, day +1, 2004-2020)**

| Method | EW Sharpe | EW bps/day | VW Sharpe | VW bps/day | EW turnover |
|---|---|---|---|---|---|
| SESTM (screening + topic model, supervised by returns) | 4.21 | 32 | 1.24 | 9 | 94.4% |
| RavenPack CSS (commercial) | 3.26 | 19 | 0.73 | 5 | 94.7% |
| Word power (Jegadeesh-Wu regression weights) | 2.92 | 21 | 0.79 | 5 | 96.3% |
| Loughran-McDonald dictionary (tf-idf weighted, pos minus neg) | 2.32 | 15 | 0.86 | 5 | 96.1% |

Source: [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- All four strategies keep significant alpha after controlling for each other plus FF5+UMD. Their spanning-regression R² is low (about 1-12%), so they capture partly different information. With SESTM as a control, the LM EW alpha is 10 bps (t = 6.69) — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- WP, RavenPack and LM signals are fully priced within 2-3 days; SESTM needs at least 4 days — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- SESTM is 44% higher Sharpe than word power with equal weights and 57% higher with value weights; 30% / 70% higher than RavenPack — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- SESTM implementation details (useful for building a version):
  - Preprocessing: lowercase, lemmatise and stem, remove stop words, bag of words. Vocabulary is 39,673 terms.
  - Screening: keep terms whose frequency of co-occurring with positive returns is far from neutral, and that appear in more than a κ-quantile (86-94%) count threshold. Keep 25, 50 or 100 words per side.
  - Then a 2-topic (positive/negative) model and a penalised-likelihood article score with penalty λ ∈ {1, 5, 10}.
  - Tuning by L1 loss against standardised return ranks.
  - Bigrams add little (EW Sharpe 4.07 vs 4.21).
  
  Source: [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- The SESTM word lists are stable. Of the top 50 positive words, 25 are selected in at least 8 of 17 training windows; of the top 50 negative words, 26 are selected in at least 12 of 17 — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Jegadeesh & Wu: weighting terms by past market reactions beats other weighting schemes even on the same LM word list. They argue term weighting is "at least as important as" building a complete word list — [IDEAS](https://ideas.repec.org/a/eee/jfinec/v110y2013i3p712-729.html); [Nomura slides](https://www.nomura.com/events/global-quantitative-equity-conference/resources/upload/Word%20Power.pdf)
- Tetlock et al. 2008 show that even a plain Harvard GI negative-word fraction earns about 21%/yr gross (daily, S&P 500, 1980-2004), but the profit disappears at about 9 bps round-trip costs — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)

**Sentence-classification accuracy (Financial PhraseBank; Araci 2019, FinBERT, Table 2)**

| Model | Acc (all data) | F1 (all) | Acc (100% agreement) | F1 (100% agreement) |
|---|---|---|---|---|
| LPS (Malo et al. 2014; lexicon/phrase-structure based) | 0.71 | 0.71 | 0.79 | 0.80 |
| HSC (earlier ML method) | 0.71 | 0.76 | 0.83 | 0.86 |
| LSTM | 0.71 | 0.64 | 0.81 | 0.74 |
| LSTM + ELMo | 0.75 | 0.70 | 0.84 | 0.77 |
| FinSSLX | – | – | 0.91 | 0.88 |
| ULMFit | 0.83 | 0.79 | 0.93 | 0.91 |
| FinBERT | 0.86 | 0.84 | 0.97 | 0.95 |

- Financial PhraseBank has 4,845 English sentences labelled positive (28.1%), negative (12.4%) or neutral (59.4%), with an annotator-agreement split. 2,262 sentences have 100% agreement. LPS and HSC accuracies were computed by Araci from published class recalls — [FinBERT, arXiv 1908.10063](https://arxiv.org/pdf/1908.10063.pdf)
- I found no peer-reviewed Financial PhraseBank number for plain TF-IDF + logistic regression or naive Bayes. Informal or other-dataset results:
  - A student project on about 4,000 headlines reports TF-IDF + LR macro-F1 0.609 vs FinBERT 0.561 (non-peer-reviewed) — [report](https://joshlg18.github.io/PortfolioWebsite/attachments/Report.pdf)
  - A 2024 preprint on financial news (a different dataset) reports LR at 81.83% accuracy vs FinBERT at 63.33%. I attribute this only via a search summary and did not verify it in the full text — [arXiv 2412.06837](https://arxiv.org/pdf/2412.06837)
- Naive Bayes history: Antweiler & Frank (2004) used naive Bayes to classify message-board text (cited in Heston-Sinha) — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)

**LLM and transformer contrast (Lopez-Lira & Tang, overnight next-day drift Sharpe, Oct 2021 to May 2024)**
- GPT-4: 2.97. GPT-3.5: 1.66. Supervised OpenAI embeddings (rolling 6-month window): 2.53. Supervised MiniLM embeddings: 1.42. DistilBART-MNLI: 1.26. BART-large: 1.05. Llama2-70B: 0.97. FinBERT: -0.33, despite 90% initial-reaction accuracy; it takes a position on only 25% of news. GPT-1, GPT-2 and BERT have negative Sharpe — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- With both scores in the regression, RavenPack's drift coefficient becomes insignificant while GPT-4's stays significant — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- Chen, Kelly & Xiu, "Expected Returns and Large Language Models", compare LLMs (ChatGPT, LLaMA, RoBERTa, BERT) with word-based models (Word2vec, SESTM, LM dictionary) and classical ML. A discussant's summary says LLM embeddings outperform word-based models and that returns respond slowly to news. I did not obtain exact Sharpe figures — [discussion slides](https://jacobslevycenter.wharton.upenn.edu/wp-content/uploads/2024/09/ExpectedReturnAndLLM_Discussion_SophiaZhengziLi_NoPause.pdf)

### Inferences
- For a non-LLM build, the ranking the evidence supports is: return-supervised linear model on bag of words (SESTM, or a simpler logistic or ridge regression on word counts labelled by next-day abnormal-return sign) > LM dictionary > Harvard GI. LM is the natural transparent baseline; it is about half SESTM's EW Sharpe but still significant.
- Accuracy on human sentiment labels (PhraseBank) is not the right target metric. FinBERT wins on labels but loses on returns (Lopez-Lira & Tang). The backtest metric should be long-short return or Sharpe on next-day returns, not classification accuracy.
- A logistic regression on TF-IDF features trained on return-sign labels is conceptually close to word power and SESTM (supervised word weights). Expect performance somewhere between LM and SESTM. This is an inference; no paper benchmarks exactly this.

### Gaps
- No rigorous Financial PhraseBank benchmark of TF-IDF + logistic regression or naive Bayes was found. VADER and Harvard GI vs LM accuracy on PhraseBank were not found either.
- Chen-Kelly-Xiu's exact Sharpe ratios (LLM vs SESTM vs LM) were not obtained.
- Lopez-Lira & Tang's visible text reports no LM-dictionary benchmark.

## 4. Labelling training data without an LLM

### Takeaway
There are two proven routes: (1) supervise on market reactions, using the sign or rank of the subsequent or surrounding return as the label (SESTM, word power); (2) use the human-labelled Financial PhraseBank. Route 1 matches the actual objective (return prediction) and is robust to the exact return definition used.

### Cited Findings
- SESTM trains on each article's three-day return from close t-2 to close t+1, which straddles publication. This label is only for learning word sentiment; tradable tests use only future returns. The tuning loss is the L1 distance between article scores and standardised return ranks — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Labels are robust: using CAPM, FF3 or CAPM+17-industry residual returns instead of raw returns gives EW Sharpe 4.21, 4.27 and 4.42 (VW 1.37, 1.51, 1.47) — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Jegadeesh & Wu derive word weights from the market's reaction to 10-K filings (regression of filing-period returns on word counts) — [IDEAS](https://ideas.repec.org/a/eee/jfinec/v110y2013i3p712-729.html); [Nomura slides](https://www.nomura.com/events/global-quantitative-equity-conference/resources/upload/Word%20Power.pdf)
- Heston-Sinha mention that Akbas, Boehmer, Erturk & Sorescu (2013) classify article tone by the observed stock return — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- Lopez-Lira & Tang's supervised-embedding baseline (rolling 6-month training on returns) reaches Sharpe 2.53 with OpenAI embeddings and 1.42 with MiniLM. This is a precedent for "features plus return labels, no generative LLM" — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- Financial PhraseBank: 4,845 sentences with agreement levels (2,262 at 100% agreement) — [FinBERT paper](https://arxiv.org/pdf/1908.10063.pdf)

### Inferences
- Practical design: label each historical (ticker, day) story by the sign of its [t-1, t+1] market-adjusted return. Train LR or NB on counts or TF-IDF over a rolling window. Score new stories and trade on the day +1 open. Keep PhraseBank only as a sanity check of the polarity of learned word weights.
- Labels that include the day-0 return will mostly learn "what moved the price today". That is fine for scoring, but the backtest must measure only returns after the story timestamp.

### Gaps
- No paper found that directly compares return-labelled vs PhraseBank-trained classifiers on the same return backtest.

## 5. Does "news surprise" need to be relative to expectations? Abnormal news volume and attention

### Takeaway
Yes, in several ways. Novelty (fresh vs stale) raises the response by about 64% and doubles its duration. Aggregation and cross-sectional ranking choices matter a lot (weekly beats daily). Abnormal news volume ("buzz") reportedly improves sentiment strategies. Controlling for the mere presence of news matters too, because news firms differ from no-news firms.

### Cited Findings
- SESTM novelty: fresh-news response 36 bps vs stale 22 bps on day +1. Fresh news takes 4 days to be absorbed, stale news 2 — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Heston-Sinha: daily cross-sectional quintile cutoffs are unstable; weekly ranking is more stable and predicts for 13 weeks. Firms with neutral news outperform no-news firms, so a sentiment test should compare with neutral news, not with no news. No-news firms show a -1 to -6 bps/week intercept (insignificant). Smallest-decile firms average -0.14%/week, but small firms with news average +2.00% the following week — [FEDS PDF](https://www.federalreserve.gov/econresdata/feds/2016/files/2016048pap.pdf)
- RavenPack "Event Buzz" (abnormal media attention, vendor research, 2018). Adding a buzz filter to a sentiment strategy raises annualised return from 9.6% to 15.5% and information ratio from 1.74 to 2.04 in large/mid caps; 25.2% to 45.5% and IR 2.73 to 3.68 in small caps. High-buzz extreme-sentiment names give up to 2x per-trade returns and are more volatile. Self-reported by the vendor, using Barra-specific returns — [RavenPack](https://www.ravenpack.com/research/abnormal-media-attention-impacts-stock-returns); [ResearchGate copy](https://www.researchgate.net/publication/351357947_Abnormal_Media_Attention_Impacts_Stock_Returns_The_RavenPack_Data_Science_Team)
- A 2025 Economics Letters paper (RavenPack, US equities 2000-2023): short-term sentiment momentum predicts positive abnormal returns, while long-term persistence of sentiment signals reversals (abstract-level) — [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S0165176525006408)
- Hillert et al.: high media coverage amplifies momentum, which later reverses — [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2023442)
- Common RavenPack filters in academic use: relevance score ≥ 90, Event Novelty Score = 100 (first story only); ESS runs 0-100 with 50 neutral — [search summary of RavenPack-using papers; e.g. Springer RAST 2025](https://link.springer.com/article/10.1007/s11142-025-09897-1)

### Inferences
- The analogue of "earnings-surprise percentile" that the evidence supports is a cross-sectional percentile of novelty-filtered sentiment, preferably aggregated over a rolling week, with the stock's abnormal story count as a second dimension. A z-score vs the stock's own sentiment history is a reasonable design choice but was not directly tested in the sources found.
- Story novelty can be computed without an LLM: cosine similarity of the TF-IDF vector to the ticker's prior five trading days of stories, as in SESTM.

### Gaps
- I found no academic paper that directly tests "sentiment percentile relative to the firm's own history" vs cross-sectional ranks.
- The Fang & Peress (2009) no-media premium was not retrieved directly; it is cited only via Heston-Sinha.
- Evidence on social-media sentiment as a cross-check is limited to Chen et al. 2014 (Seeking Alpha) in this pass. Twitter/StockTwits studies were not covered.

## 6. Has news-sentiment alpha decayed?

### Takeaway
There is suggestive evidence of decay for widely sold or easily copied signals. The RavenPack strategy flattened after 2008 and especially mid-2014, while the proprietary SESTM stayed stable through 2020. The GPT-4 headline strategy's Sharpe fell from 6.54 (2021Q4) to 1.22 (Jan-May 2024). Net of realistic costs, daily news-sentiment strategies were already thin.

### Cited Findings
- Ke, Kelly & Xiu: "Following 2008, and especially in mid 2014, the slope of the RavenPack strategy noticeably flattens", plausibly because subscriptions grew (anecdotal). The SESTM slope stays generally stable through April 2020 — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)
- Lopez-Lira & Tang: ChatGPT strategy annualised Sharpe 6.54 (2021Q4), 3.68 (2022), 2.33 (2023), 1.22 (Jan-May 2024). The authors offer this as suggestive of rising LLM adoption, not a formal test — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- Lopez-Lira & Tang costs: about 700% gross cumulative return. Above 300% at 5 bps round trip, above 100% at 10 bps, unprofitable at 20 bps. Turnover is about 190%/day; at 10 bps the Sharpe is 1.29 (full rebalancing) and 1.34 (25% partial rebalancing) — [arXiv 2304.07619v6](https://arxiv.org/html/2304.07619v6)
- Tetlock et al. 2008 found no decay within their sample: alpha 9.2 bps/day in 1980-94 and 11.8 in 1995-2004. Profitability vanishes at about 9 bps round trip — [JF 2008](https://www.uts.edu.au/globalassets/sites/default/files/adg_cons2015_tetlock-saar-tsechansky-macskassy-jf-2008.pdf)
- SESTM net Sharpe is about 1.05 at best under 10/20 bps costs, vs 4.21 gross — [Ke, Kelly & Xiu 2021](https://par.nsf.gov/servlets/purl/10289824)

### Inferences
- A dashboard backtest on recent data (for example 2020+) should expect much weaker results than the published 1989-2020 Sharpe ratios, especially for large caps and simple public dictionaries. It should report results net of costs and split by year to show any decay.
- For option spreads, costs are larger than the 5-20 bps equity assumptions above. The published drift magnitudes (about 10-50 bps over 1-3 days) are small next to option bid-ask spreads. A backtest should test whether the drift covers spread costs before claiming a strategy exists.

### Gaps
- No systematic post-2020 academic study of decay for dictionary or supervised bag-of-words news strategies was found.
- RavenPack's own decay analysis was not available on the page retrieved.
