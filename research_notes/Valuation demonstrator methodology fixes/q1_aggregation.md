# Aggregating noisy valuation estimates and flagging low confidence

## Q1. Mean, median, trimmed or winsorised mean with few forecasts and outliers

### Takeaway
The forecast-combination literature favours simple equal-weight combinations over estimated weights, and the median or a trimmed mean over the plain mean when one estimate is an outlier. With 3 to 4 estimates, a trimmed mean collapses to a median, so the median is the practical choice. I found no paper that directly tests median vs trimmed mean vs winsorised mean at n = 3 or 4 for valuation outputs, so the choice rests on the outlier argument, not on a measured result.

### Cited Findings
- Genre, Kenny, Meyler and Timmermann test simple-average benchmarks against trimmed means, principal components, performance weighting, least-squares weights and Bayesian shrinkage on the ECB Survey of Professional Forecasters. Only a few schemes beat the equal-weight average for GDP growth and unemployment; inflation shows stronger gains; after White's reality check the gains may not persist. International Journal of Forecasting 29(1), 108-121 (2013), [IDEAS](https://ideas.repec.org/a/eee/intfor/v29y2013i1p108-121.html); working paper version [ECB WP 1277](https://econpapers.repec.org/RePEc:ecb:ecbwps:20101277).
- Timmermann's chapter abstract: combinations that ignore correlations between forecast errors often dominate more refined schemes that estimate optimal weights. Handbook of Economic Forecasting vol. 1, ch. 4, pp. 135-196 (2006), [IDEAS](https://ideas.repec.org/h/eee/ecofch/1-04.html). Full text is paywalled; the claim is taken from the abstract.
- Clemen (1989), as summarised in secondary sources: a simple average of forecasts is typically a good combination. Cited via [Timmermann's chapter listing](https://ideas.repec.org/h/eee/ecofch/1-04.html) and secondary reviews; I did not read Clemen directly.
- Stock and Watson (2004), Journal of Forecasting 23, 405-430: the mean combination is the least sensitive to recent individual-forecast performance, and combinations beat autoregressive benchmarks on average. [IDEAS](https://ideas.repec.org/a/jof/jforec/v23y2004i6p405-430.html). The abstract does not discuss median or trimmed variants or outlier handling.
- Gode and Mohanram (2003), Review of Accounting Studies 8, 399-431: the abstract notes that cost-of-capital coefficients are sensitive to whether loss firms are included in the industry median ROE. [IDEAS](https://ideas.repec.org/a/spr/reaccs/v8y2003i4d10.1023_a1027378728141.html). Outlier treatment of the implied return itself was not confirmed.
- Hou, van Dijk and Zhang (2012), Journal of Accounting and Economics 53(3), 504-526: model-based implied cost of capital is more reliable than the analyst-based version, and it does not need analyst coverage. [Summary](https://econpapers.repec.org/RePEc:eee:jaecon:v:53:y:2012:i:3:p:504-526). The composite-of-models averaging rule was not confirmed.
- Easton and Monahan (2005), The Accounting Review 80(2), 501-538: they evaluate seven accounting-based expected-return proxies by their link to realised returns and find them unreliable across the full cross-section. DOI 10.2308/accr.2005.80.2.501 (no URL retrieved; the search result cited a different 2016 Abacus paper, which I have excluded). The median-across-measures claim was not confirmed.

### Inferences
- With n = 3 (example 6.3%, 58.5%, 4.3%), the median is 6.3% and the mean is 23.0%. A single loss-firm model can move the mean by about 17 points, so the median is the robust headline.
- With n = 4, the median is the average of the two middle values. A trimmed mean that drops one value at each end, which is the median-like choice, reduces to the same average of the two middle values. Trimming gives no extra protection at n = 4, and the median is simpler.
- Winsorising at fixed bounds keeps every model in the average and so keeps the outlier's influence, bounded but not removed. The median removes it entirely. Clipping is useful only as a sanity guard before the median, not as the headline.

### Gaps
- No source found that compares median, trimmed and winsorised aggregation for valuation or implied-return estimates. This needs a backtest on the dashboard's own data if the choice matters.
- Customary winsorising bounds for implied returns (e.g. -20% to +50%) were not found in any source. The bounds are a practitioner judgement, not a literature value.
- Full texts of Stock and Watson (2004), Gode and Mohanram (2003), Hou et al. (2012) and Easton and Monahan (2005) were not read, so their outlier and composite treatments are unverified.

## Q2. Valuation-model aggregation (Gode and Mohanram, Easton and Monahan, Hou-van Dijk-Zhang)

### Takeaway
These papers test individual implied-cost-of-capital (ICC) proxies against realised returns. I could not confirm how any of them combines several models into one number or how they treat negative or extreme estimates. Do not cite them as support for a particular aggregation rule.

### Cited Findings
- See Q1 citations above for the verified statements about these papers.

### Inferences
- Because the papers evaluate proxies one by one, the literature gives no guidance on composites specifically. The aggregation rule must be justified on the statistical grounds in Q1.

### Gaps
- Composite and outlier handling in Gode-Mohanram, Easton-Monahan and Hou-van Dijk-Zhang was not verified in the sources retrieved.

## Q3. Dispersion as an uncertainty signal (Diether-Malloy-Scherbina, Johnson, Avramov)

### Takeaway
The standard analyst-disagreement measure is the standard deviation of forecasts divided by the absolute mean. Higher dispersion predicts lower returns, which is evidence that dispersion carries information about risk or disagreement. It is not a threshold for a confidence flag, and no source gives a cut-off for n = 3 or 4.

### Cited Findings
- Diether, Malloy and Scherbina (2002), Journal of Finance 57(5), 2113-2141: stocks with higher dispersion in analysts' earnings forecasts earn lower future returns. [IDEAS](https://econpapers.repec.org/RePEc:bla:jfinan:v:57:y:2002:i:5:p:2113-2141).
- Secondary descriptions of DMS: dispersion = standard deviation of analysts' EPS forecasts divided by the absolute value of their mean, computed monthly. When the mean is zero, the stock is placed in the highest dispersion category. [PolyU working paper](https://ira.lib.polyu.edu.hk/bitstream/10397/70811/1/a0801-n18_MS_Dispersion_PolyU.pdf). The original DMS text was not read.
- Johnson (2004), Journal of Finance 59(5), 1957-1978, titled "Forecast Dispersion and the Cross Section of Expected Returns" (the title in my brief was incorrect): dispersion proxies for unpriced information risk. The effect rises with leverage. [Author PDF](https://timothyjohnson.web.illinois.edu/papers/JF_2004.pdf).

### Inferences
- The DMS scale, std divided by |mean|, is unstable when the mean is near zero. For this dashboard, the analogue is the spread of the four implied returns divided by |median|, with a guard for near-zero medians.
- With n = 3 or 4, the sample standard deviation is very noisy. A range (max minus min) is easier to explain and makes no distributional assumption.

### Gaps
- No source found giving a threshold such as range over median or coefficient of variation for n = 3 or 4 model estimates. The threshold in Q4 is a practitioner choice.
- Avramov et al. were not searched in this pass, so their dispersion or uncertainty measure is not covered.

## Q4. A rule that can be coded

### Takeaway
Use the median of valid estimates after clipping each to fixed bounds. Flag the stock as low confidence when fewer than 3 models are valid, when the spread is wide, or when any estimate was clipped. The thresholds are practitioner choices, not literature values.

### Proposed rule
Inputs: `est`, an array of up to 4 numbers in percent. Use `null` or `NaN` for a model that failed.

```ts
const LO = -20, HI = 50;          // practitioner bounds, not sourced
const MIN_N = 3;                  // minimum valid models for a headline
const MAX_RANGE_PP = 15;          // max-min spread, percentage points
const MAX_REL_SPREAD = 1.0;       // (max-min)/|median|

const valid = est.filter(Number.isFinite);
const clipped = valid.map(x => Math.min(HI, Math.max(LO, x)));
const sorted = [...clipped].sort((a, b) => a - b);
const n = sorted.length;
const median = n === 0 ? null
  : n % 2 ? sorted[(n - 1) / 2]
  : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
const range = n ? sorted[n - 1] - sorted[0] : null;
const relSpread = median ? range / Math.abs(median) : Infinity;
const wasClipped = valid.some((x, i) => x !== clipped[i]);
const lowConfidence = n < MIN_N || range > MAX_RANGE_PP
  || relSpread > MAX_REL_SPREAD || wasClipped;
```

Check on the example (6.3, 58.5, 4.3, FCFF failed): n = 3, median = 6.3, range is 58.5 - 4.3 = 54.2 pp, relSpread = 8.6, clipped to 50 so wasClipped is true. Headline is 6.3% and the stock is flagged low confidence. The mean of 23.0% is not shown as the headline.

### Gaps
- All thresholds (-20, 50, 3, 15 pp, 1.0) are judgement calls. Calibrate them on the dashboard's own history: check how often the flag fires and whether flagged stocks have larger forecast errors against realised returns.
- Sign agreement is not in this rule. It would need a hurdle rate, such as the risk-free rate, to define what counts as the same sign, and no source was checked for that.

## Sources
- [IDEAS: Genre et al. (2013), IJF](https://ideas.repec.org/a/eee/intfor/v29y2013i1p108-121.html)
- [ECB WP 1277](https://econpapers.repec.org/RePEc:ecb:ecbwps:20101277)
- [IDEAS: Timmermann (2006) ch. 4](https://ideas.repec.org/h/eee/ecofch/1-04.html)
- [IDEAS: Stock and Watson (2004)](https://ideas.repec.org/a/jof/jforec/v23y2004i6p405-430.html)
- [IDEAS: Gode and Mohanram (2003)](https://ideas.repec.org/a/spr/reaccs/v8y2003i4d10.1023_a1027378728141.html)
- [Summary: Hou, van Dijk and Zhang (2012)](https://econpapers.repec.org/RePEc:eee:jaecon:v:53:y:2012:i:3:p:504-526)
- Easton and Monahan (2005), DOI 10.2308/accr.2005.80.2.501 (no URL retrieved)
- [EconPapers: Diether, Malloy and Scherbina (2002)](https://econpapers.repec.org/RePEc:bla:jfinan:v:57:y:2002:i:5:p:2113-2141)
- [PolyU working paper on DMS dispersion](https://ira.lib.polyu.edu.hk/bitstream/10397/70811/1/a0801-n18_MS_Dispersion_PolyU.pdf)
- [Johnson (2004) author PDF](https://timothyjohnson.web.illinois.edu/papers/JF_2004.pdf)
