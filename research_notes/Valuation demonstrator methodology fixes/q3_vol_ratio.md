# Realised-to-implied volatility ratio for single US stocks, and the default for the options-setup tool

Scope: is the 0.90 default (realised = 0.90 × implied, i.e. a 10% volatility risk premium on every single name, including the post-earnings window) supported, and what default applies when no calibration sample exists. About 17 tool calls were used. Two PDFs (Carr and Wu 2009, DMV 2013 companion) were read as text with pdftotext. The Dubinsky et al. paper and the Goyal-Saretto paper were only available as abstracts or search snippets.

Sign convention used throughout: the ratio is **realised / implied**. Values below 1 mean realised volatility came in under implied (a positive variance risk premium for the seller). Carr-Wu write their premium as ln(RV/SW), and DMV write theirs as implied minus realised, so their signs are flipped in the source. All figures below are restated in realised/implied terms.

Basis matters. Academic studies compare realised variance with a **model-free variance-swap rate**, which sits above ATM implied variance when skew is steep. A ratio against model-free implied is therefore lower than the same ratio against ATM IV. Two averages are also used: the RMS ratio √E[RV/IV²] (mean-variance based, the one the internal report argues for, see `/Users/yajat/Desktop/Projects/value-investing-dash/research_notes/Option trade ranking and vol ratio/vol_ratio.md`) and the median ratio. They differ by several percent.

## Key Question 1: Index vs single-name variance risk premium

### Takeaway
The index shows a clear premium, with realised below implied at 30 days (ratio about 0.90 on a pooled RMS basis). Single names show a much smaller premium, close to zero on the RMS basis at 30 days, and the premium disappears or reverses at 90 days. A uniform 0.90 for every stock overstates the single-name premium.

### Cited Findings
- DMV (JF 2009) argue that priced correlation risk generates the index variance premium, and that individual variance risk is not priced on average. Their abstract says correlation risk is priced and explains individual option returns. — [DMV JF 2009 (EconPapers)](https://econpapers.repec.org/RePEc:bla:jfinan:v:64:y:2009:i:3:p:1377-1406); unpriced-individual-variance assumption — [DMV 2013 Netspar WP 061](https://www.netspar.nl/wp-content/uploads/061_Driessen.pdf)
- DMV 2013 companion, S&P 500 sample 1996–2012, 30-day: average realised index volatility 20.69% vs model-free implied 23.09% (ratio 0.896). Constituent aggregate: 41.99% realised vs 43.38% implied (ratio 0.968). Zero VRP is not rejected at 5% for 503 of 919 constituents. — [DMV 2013 Netspar WP 061](https://www.netspar.nl/wp-content/uploads/061_Driessen.pdf) (Tables 3–4 text)
- DMV 2013: at 91 days the individual-stock aggregate realised variance **exceeds** implied (ratio above 1), and the index ratio is stable across horizons. In the crisis-inclusive subsample, every individual-stock point estimate has realised above implied at all horizons. — [DMV 2013 Netspar WP 061](https://www.netspar.nl/wp-content/uploads/061_Driessen.pdf)
- Carr and Wu (RFS 2009): 5 indexes and 35 individual stocks, comparing realised variance with a model-free variance-swap rate. Per-stock mean of ln(RV/SW) across the 35 stocks is −0.136 (34 of 35 negative; 21 significantly so). The S&P 500 value is −0.594. For individual stocks the level premium is insignificant for all but 3 of 35. Carr and Wu conjecture that the market prices only the stock-market component of single-name variance. — [Carr & Wu RFS 2009, EconWPA](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf) (Table 5)
- Converting Carr-Wu's variance log-ratios: applying the per-stock formulas to their Table 5 (m = mean ln(RV/SW), s = std of ln(RV/SW)), for the 35 stocks: median-basis volatility ratio exp(m/2) has a cross-stock median of **0.937**; RMS-basis √E[RV/SW] = exp(m/2 + s²/4) has a cross-stock median of **1.003**. Index rows: S&P 500 RMS 0.805, median 0.743. These are my calculations from the published table, not a figure in the paper. — [Carr & Wu, EconWPA](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- BTZ (RFS 2009): implied-minus-realised variance predicts aggregate market returns at quarterly horizons. Index result only. — [BTZ RFS 2009 (EconPapers)](https://econpapers.repec.org/RePEc:oup:rfinst:v:22:y:2009:i:11:p:4463-4492) (abstract via search snippet)
- Bakshi and Kapadia (RFS 2003): delta-hedged gains on S&P 500 index options are negative, consistent with a negative market VRP. Index only. — [BK RFS 2003 (EconPapers)](https://econpapers.repec.org/RePEc:oup:rfinst:v:16:y:2003:i:2:p:527-566) (abstract via snippet)
- Cao and Han (JFE 2013): delta-hedged single-stock option returns fall monotonically with idiosyncratic volatility, not explained by standard factors. Suggests the premium is larger, i.e. realised lower relative to implied, for high-idiosyncratic-vol names. — [Cao & Han JFE 2013 (EconPapers)](https://econpapers.repec.org/RePEc:eee:jfinec:v:108:y:2013:i:1:p:231-249) (snippet)
- Bali and Hovakimian (MS 2009): the realised-minus-implied spread is negatively related to expected stock returns, read as a volatility-risk proxy; levels of either volatility do not predict returns. — [Bali & Hovakimian MS 2009 (EconPapers)](https://econpapers.repec.org/RePEc:inm:ormnsc:v:55:y:2009:i:11:p:1797-1812) (abstract via snippet)
- Goyal and Saretto (JFE 2009): a long-short sort on realised-minus-ATM-implied earns large straddle and delta-hedged returns. Goyal and Saretto (2022, "Are Equity Option Returns Abnormal? IPCA Says No") argue that conditional risk factors explain much of this. — [Goyal & Saretto JFE 2009 (EconPapers)](https://econpapers.repec.org/RePEc:eee:jfinec:v:94:y:2009:i:2:p:310-326) (snippet)

### Inferences
- Index realised/implied at 30 days is about 0.90 (RMS-type, model-free). The 0.90 number is right for the index, not for single names.
- Single-name realised/implied at 30 days is about 0.97 on the pooled RMS basis (DMV) and about 1.00 on the per-stock RMS basis (Carr-Wu). The premium is about zero to 3%. This matches DMV's finding that it is not significantly different from zero for most names.
- The single-name ratio moves up with horizon: DMV shows realised at or above implied by 91 days.
- Cao and Han suggest the ratio is lower for high-idiosyncratic-vol names. This is a plausible adjustment, not a calibrated one.

### Gaps
- Han and Zhou (single-stock VRP) was not located or read.
- No forward-horizon, matched-window single-name study from OptionMetrics was retrieved in full text.

## Key Question 2: Ratio of realised to implied volatility, 30–90 days, S&P 500 constituents

### Takeaway
The only S&P 500 constituent-level figure is a 2021–2025 practitioner median of IV/HV20 = 1.116. Its reciprocal gives a median HV20/IV30 of about 0.896. But it is trailing realised (not forward), on a median basis, and uses a different sample from the academic studies. The academic pooled 30-day figure on an RMS basis is about 0.97.

### Cited Findings
- IVolatility study: 519 S&P 500 constituents, 24 Feb 2021 – 31 Dec 2025, 603,933 stock-days. Ratio = IVX30 (30-day ATM implied, normalised, proprietary weighting) / HV20 (20-day close-to-close historical vol). Mean 1.155, median 1.116, 5th percentile 0.644, 25th 0.917, 75th 1.349, 95th 1.793. The article says the ratio has no predictive power for 20-day forward returns (Spearman ρ 0.006). — [IVolatility IV/HV study](https://www.ivolatility.com/news/3133) (fetched; figures from the fetch summary)
- The reciprocal of the median (HV20/IV30 ≈ 0.896) is a valid median of the reciprocal ratio. The reciprocal of the mean is not the mean of the reciprocal, so no mean figure is derived here.
- DMV 2013 pooled 30-day RMS-type ratio 0.968 (see Key Question 1).
- CFA Institute (2024): S&P 500 index, 1990 onward, average 30-day forward realised 15.50% vs average VIX 19.59%. Ratio of averages about 0.79. Index only, average not median, includes 2008–09. — [CFA Institute, 2024](https://blogs.cfainstitute.org/blog/2024/07/31/how-well-does-the-market-predict-volatility) (snippet)
- No source found gives a median forward 30-day realised/implied ratio across S&P 500 constituents computed over matched windows.

### Inferences
- The median and RMS readings differ. Median basis (trailing) ≈ 0.90, Carr-Wu per-stock median ≈ 0.94. RMS basis (academic pooled, per-stock) ≈ 0.97–1.00.
- The engine uses the ratio to scale expected return volatility, and the internal report argues that the RMS (variance-mean) ratio is the right plug-in. On that basis the evidence sits around 0.97, not 0.90.

### Gaps
- No forward matched-window median for S&P 500 names by horizon.
- IVolatility's annualisation and whether it uses forward RV are not stated.
- CBOE single-name data was not located.

## Key Question 3: Earnings effect on implied volatility and realised-to-implied

### Takeaway
Implied volatility carries a discrete earnings-jump premium before the announcement, and it collapses in the first sessions after. The academic claim that implied earnings-jump volatility exceeds subsequent realised jump volatility comes from DJKS (RFS 2019) conference slides, which I could not open. Beyond the first sessions I found no source documenting continued IV decay or a special realised/implied gap.

### Cited Findings
- DJKS (RFS 2019, 32(2), 646–687): anticipated earnings-announcement price uncertainty is large, varies over time, and helps forecast return volatility. — [DJKS RFS 2019 (EconPapers)](https://econpapers.repec.org/RePEc:oup:rfinst:v:32:y:2019:i:2:p:646-687.) (abstract via snippet)
- DJKS conference slides (secondary, from search snippet, not opened): implied earnings-jump volatility is greater than subsequent return volatility. — [NYU conference slides](https://www.stern.nyu.edu/sites/default/files/assets/documents/NYU%20conference%20Johannes%20final.pdf) (not confirmed)
- Pre-announcement IV rises and post-announcement IV falls (Patell-Wolfson 1979; Dubinsky-Johannes 2006), as cited by later work. Not read in original. — [JFQA straddle paper](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD) (snippet)
- ATM straddles from the day before to the announcement average a 2.3% return; larger for smaller, more volatile, higher-kurtosis names. — [JFQA straddle paper](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/anticipating-uncertainty-straddles-around-earnings-announcements/7B34877AD5E06304BA3C55FBA3219FDD) (snippet)
- IV crush (practitioner): fall at the first quotes after the announcement; front months fall more than back months; Barchart reports the five largest post-earnings IV drops in NVDA since 2021 fell within 10 trading days. — [Nasdaq](https://www.nasdaq.com/articles/understanding-earnings-crush-implied-volatility); [Barchart](https://www.barchart.com/story/news/31484322/ai-earnings-vol-crush-is-real?rand=266) (snippets; no decay curve)

### Inferences
- An earnings jump matters for short expiries much more than for long ones. A 30-day option with 30% vol and a 6% earnings-move sd has the jump at about half of total variance (0.0036 of 0.0074). At 120 days the share falls to about 12%. These shares are my arithmetic with assumed inputs, not sourced numbers.
- Therefore a flat adjustment for any expiry that spans earnings is not justified by the sources. The adjustment should depend on the jump's share of variance, and that magnitude is unsourced.
- Options entered after an announcement with no earnings date inside their life carry no jump, so the default applies with no earnings adjustment.
- Options spanning the next earnings date carry the next jump premium. The sign is known from the slide claim (implied above realised), the size is not.

### Gaps
- The DJKS full text, Patell-Wolfson 1979, Barth and So, Gao-Xing-Zhang and Neumann-Skiadopoulos were not retrieved, so their magnitudes are unconfirmed.
- No source measures realised/implied by days since earnings.
- The post-announcement path of IV in days 4–60 is unquantified in every source found.

## Key Question 4: Default and rule for the tool

### Takeaway
0.90 is not justified for single names as a flat default. It is an index-level number on a median or model-free basis. For single names, the default should be **0.97**, the RMS-basis pooled estimate. Use the earnings adjustment only through an explicit jump term, not a flat multiplier.

### Cited Findings (supporting the default)
- DMV 2013 pooled 30-day constituent aggregate ratio 0.968 (RMS-type, model-free). — [DMV 2013 Netspar WP 061](https://www.netspar.nl/wp-content/uploads/061_Driessen.pdf)
- Carr-Wu per-stock RMS median 1.003, per-stock median 0.937 (my calculation from Table 5). — [Carr & Wu, EconWPA](https://econwpa.ub.uni-muenchen.de/econ-wp/fin/papers/0409/0409015.pdf)
- IVolatility median IV/HV20 1.116 → median HV/IV ≈ 0.896 (trailing, 2021–25). — [IVolatility](https://www.ivolatility.com/news/3133)
- The engine: `lib/option-lab.ts` line 105 sets `rvRatio: 0.9` and line 309 applies it as `A.rvRatio * legs[0].iv`, i.e. to the first traded leg's own IV (strike IV for spreads), not to ATM IV. Model-free-based ratios would be scaled down against ATM, so the basis issue cuts the other way for this engine (a ratio on leg IV is higher than one on model-free variance under put skew).

### The rule (single statement)
**Realised volatility = r × IV, with r = 0.97 (range 0.90–1.02, clamp to [0.85, 1.05]) for every single-name option with no earnings date in its life, at any horizon up to 60 days. For an option whose life contains an earnings date, do not change r; instead add an explicit earnings-jump variance term, or flag the trade as jump-exposed, and do not apply any flat reduction. For expiries beyond ~60 days use 0.97 for the non-earnings part, with the same jump treatment. Index and ETF underlyings: 0.90 (DMV index 0.896).**

Confidence: direction (single-name premium smaller than index) is moderate to high. The point 0.97 is low to moderate (about 40–50%): it rests on two pooled academic estimates from 1996–2012 and 1990s–2000s samples, and on a basis (model-free vs leg IV) the tool does not match exactly. If the team wants the median-basis figure instead, use 0.94 (Carr-Wu per-stock median) and state that it is a median, not an expectation.

The earnings treatment is the weakest part of the rule (confidence low): its sign rests on one slide summary and its size is unsourced.

### Gaps
- No matched forward RV/IV for S&P 500 names by horizon in full text.
- Earnings magnitudes unconfirmed.
- No quantified IV path for days 4–60.
- Han and Zhou, Gao-Xing-Zhang, Neumann-Skiadopoulos, Barth-So, Patell-Wolfson: not read.
