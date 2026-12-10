# Retail transaction costs in US single-stock equity options vs quoted spread

Scope: what a retail-style trader pays to trade listed US single-stock options, relative to the quoted half-spread. Evidence weighted to 2010-2026 where available. Search access was limited: most primary PDFs were paywalled and several numbers below come from abstracts or secondary summaries. Each number is tagged VERIFIED (read in a retrieved source), SECONDARY (from a summary of the paper, not the paper), or UNVERIFIED (could not confirm).

## Bottom line for the demonstrator

The current model charges 1.0 x quoted half-spread per leg, each way. That is more pessimistic than the evidence for a marketable retail order, and far more pessimistic than for a patient or timed order.

- Conventional effective spread (trade vs quote midpoint, averaged over trades) is about 0.75 x the quoted spread for a typical trade. Muravyev & Pearson's 2015 working paper reports 6.2c effective vs 8.1c quoted (SECONDARY, CXO summary). That implies about 0.77 x quoted for all trades.
- Muravyev & Pearson (RFS 2020) say the overall average effective spread is one-quarter smaller than conventional estimates (VERIFIED, abstract). That is about 0.75 x conventional, or about 0.58 x quoted.
- Timed trades pay far less. Their effective spread is below 40% of the conventional measure (VERIFIED, abstract). In the 2015 working paper, timed trades cost 1.3c vs 8.1c quoted (SECONDARY).

**Recommended default: charge 0.75 x the quoted half-spread per leg, each way.** This matches the conventional effective-spread ratio that a marketable retail order realistically pays. It is 25% below the current model.

Reasonable disagreement range: 0.5 (patient or mid-seeking orders, or a model that assumes timing skill) to 1.0 (a marketable order that always takes the quote, or a stress case with worse fills in illiquid names). Confidence: moderate on the direction (the model is pessimistic for retail marketable orders), low-to-moderate on the exact 0.75, because the ratio varies by sample, era and order type and no 2010-2026 options-specific ratio was verified.

## Key question 1: effective-to-quoted ratio

### Takeaway
Effective spreads for listed equity options are materially below quoted spreads. The ratio is about 0.75 for a conventional average trade, and much lower for timed or patient orders. A full-quoted-half-spread charge overstates what a marketable retail order pays.

### Cited findings
- Muravyev & Pearson (RFS 2020, "Options Trading Costs Are Lower than You Think"): effective spreads of traders who time executions are "less than 40% of the size of conventional measures"; "the overall average effective spread is one-quarter smaller than conventional estimates." VERIFIED (abstract, [RePEc/EconPapers](https://econpapers.repec.org/RePEc:oup:rfinst:v:33:y:2020:i:11:p:4973-5014.)). Sample and full quoted-spread table not accessible.
- Muravyev & Pearson (2015 working paper version, 37 US stocks and 2 ETFs, Apr 2003-Oct 2006): adjusted effective spread about two-thirds of conventional effective spread and about half of quoted spread; timed trades 1.3c vs 8.1c quoted and 6.2c conventional effective; 40% of trades exploited quote-change predictability over the sample, 54% in the final month. SECONDARY ([CXO Advisory summary](https://www.cxoadvisory.com/equity-options/timing-option-trades-to-suppress-trading-frictions/)). The 2015 and 2020 numbers differ (two-thirds vs three-quarters for the conventional-to-adjusted step); cite the 2020 published version for the headline.
- Muravyev & Pearson: the 2015 summary says the conventional effective spread overstates options price impact by more than a factor of two. SECONDARY (same CXO source).
- Battalio, Hatch & Jennings (JF 2004, "Toward a National Market System for U.S. Exchange-listed Equity Options"): abstract found, spread figures not retrieved. UNVERIFIED for ratio. Source: [econbiz record](https://www.econbiz.de/Record/toward-a-national-market-system-for-u-s-exchange-listed-equity-options-battalio-robert/10005334328).
- De Fontnouvelle, Fishe & Harris (JF 2003, vol 58 no 6, pp 2437-2463): effective and quoted spreads both fall significantly after multiple listing in 1999, and stay lower a year later. Ratio not retrieved. VERIFIED on direction (abstract, [RePEc](https://econpapers.repec.org/RePEc:bla:jfinan:v:58:y:2003:i:6:p:2437-2463)). Sample is pre-2010, so weight low.
- Mayhew (JF 2002, vol 57 no 2, pp 931-958; data 1986-1997): quoted spreads are narrower under DPM than the crowd. Effective spreads are only slightly narrower under DPM, and only since 1992 and only on low-volume options. SECONDARY ([RePEc](https://ideas.repec.org/a/bla/jfinan/v57y2002i2p931-958.html), and a citing summary). Pre-2010 and the effective-quoted gap is small, so this suggests the effective/quoted ratio is not far from 1 for thin options. Weight low.
- Christoffersen, Goyenko, Jacobs & Karoui (RFS 2018, "Illiquidity Premia in the Equity Options Market"): risk-adjusted return gap of illiquid over liquid options is 3.4% (ATM calls) and 2.5% (ATM puts) per the published version; working-paper figures are much smaller (23 bp and 13 bp, per a CBS listing). Uses intraday effective spreads, not quoted spreads. The published frequency and version need checking before citing. SECONDARY ([EconPapers](https://econpapers.repec.org/RePEc:oup:rfinst:v:31:y:2018:i:3:p:811-851.), [CBS](https://research.cbs.dk/en/publications/illiquidity-premia-in-the-equity-options-market-2/)).
- Goyenko, Ornthanalai & Tang (JFE 2015, "Options illiquidity"): not retrieved. Only an indirect citation (Kanne, Korn & Uhrig-Homburg 2020) that links stock illiquidity to option spreads. UNVERIFIED.
- Bryzgalova, Pavlova & Sikorskaya (JF 2023, "Retail Trading in Options and the Rise of the Big Three Wholesalers", DOI 10.1111/jofi.13285; OPRA price-improvement flag from Nov 2019): retail trades in cheap weeklies, average quoted bid-ask 12.3% (conference draft) / 12.6% (published abstract), retail-favoured options; wholesalers execute much retail flow with price improvement. Presenter slides show effective below quoted for SLIM (wholesaler) trades, e.g. calls 6.6% effective vs 13.5% quoted (SECONDARY, slides via search summary). The full table was not accessible. Source: [LBS repository](https://lbsresearch.london.edu/id/eprint/2827). This is the most relevant 2019+ retail evidence and suggests an effective/quoted ratio near 0.5 for wholesaler-executed retail orders in weeklies. Confidence low until the table is read.
- Cao & Han (JFE 2013, vol 108 no 1, pp 231-249): delta-hedged option returns fall with idiosyncratic volatility. Cost treatment not retrieved. UNVERIFIED.
- Cboe complex-book rules: two-leg Customer complex orders eligible for COA may leg into the simple book without restriction (VERIFIED, [Cboe tech spec](https://cdn.cboe.com/resources/techspec/technical-specifications-cboe-titanium-u-s-options-complex-book-process.md)). No cost study found.

### Inferences
- The conventional effective/quoted ratio of about 0.75 is the best single anchor for a retail marketable order in liquid listed options. It is well below 1.0.
- The model's gate (OI >= 100, spread <= 15% of mid) selects fairly liquid contracts. Wider quoted spreads usually show a higher effective fraction for market orders, so a 0.75 ratio may be slightly optimistic at the 15% edge and conservative near the tight end. This is an inference, not a verified result.
- Wholesaler price improvement (Bryzgalova et al.) is a real reason a retail market order can beat the quote. That supports a ratio below 1.0 even without timing skill.

### Gaps
- No verified 2010-2026 ratio for listed US single-stock options from a primary paper. The best dated evidence (Muravyev & Pearson) uses 2003-2006 data.
- Exchange price-improvement statistics for options (Cboe, Nasdaq, MIAX) were not found. The Cboe search returned only navigation pages. Cboe's market-statistics "Price Improvement" page is the likely source and was not read.
- SEC Rule 605 options disclosure: an industry comment letter says options execution data is thin and that Rule 605 options coverage is not yet in force. The 2024 Rule 605 amendments' compliance status was not confirmed.

## Key question 2: single-leg vs multi-leg, moneyness, maturity, large caps

### Takeaway
No verified source gives a separate cost ratio for vertical spreads. The best available reasoning: each leg pays roughly its own half-spread, but complex-book execution can capture part of that. Verified data on moneyness and maturity effects for the ratio was not found.

### Cited findings
- Bryzgalova et al. (JF 2023): retail flow is concentrated in cheap, short-dated weeklies, which have the widest quoted spreads (12.3-12.6% average). Confidence high on this descriptive fact, from the abstract/draft. Source: [LBS repository](https://lbsresearch.london.edu/id/eprint/2827).
- Cboe: about 45% of volume executed as complex spreads (2016); execution quality is improved by a combined leg/spread routing. BLOOMBERG practitioner piece, dated 2016, not a controlled study. Source: [Bloomberg](https://www.bloomberg.com/professional/?p=47001).
- Muravyev & Pearson (2020, abstract): the one-quarter reduction in effective spreads is stated for all options, not split by moneyness or maturity in the abstract. Split not verified.

### Inferences
- A two-leg vertical pays two half-spreads at most. A complex-book execution can pay less than the sum of the two quoted half-spreads, because the spread is priced as one package. Use the same per-leg fraction (0.75) for both single-leg and vertical orders in the default, and note that the vertical is probably slightly cheaper in practice, not more expensive. This is an inference from market structure, not a measured result.
- Large-cap S&P 500 names generally have tighter quoted spreads and higher OI, so the gate largely removes the widest-spread names. The ratio on these names is not verified.

### Gaps
- Verified ratio by moneyness, maturity, and single vs multi-leg for listed equity options: not found.

## Key question 3: timing, limit orders, mid-peg, and retail marketable cost

### Takeaway
The cost depends on how the order is placed. Marketable orders pay about the conventional effective spread (about 0.75 x quoted). Timed or patient orders pay much less (about 0.3 x quoted, per the 2015 working paper's timed-trade figures). The model assumes the marketable case.

### Cited findings
- Muravyev & Pearson (RFS 2020 abstract): timed trades pay under 40% of the conventional effective spread. Source: [RePEc](https://econpapers.repec.org/RePEc:oup:rfinst:v:33:y:2020:i:11:p:4973-5014.)
- Muravyev & Pearson 2015 WP (secondary): timed trades 1.3c vs 6.2c conventional effective and 8.1c quoted, i.e. about 0.16 x quoted spread. Source: [CXO summary](https://www.cxoadvisory.com/equity-options/timing-option-trades-to-suppress-trading-frictions/). The 0.16 figure is the timed-trade ratio, from the 2015 sample.
- A 0DTE study (search summary, UNVERIFIED as to venue and numbers) finds customer cost measured from the fill to the bid/offer midpoint at submission is low when trading with non-marketable limit orders. No source retrieved.
- Payment for order flow: one RFS paper finds an average retail option trade earns about 40 cents per 100 shares for the broker vs 20 cents for stock (SECONDARY, search summary). Shows the broker takes a share of the spread, but does not measure the trader's cost. UNVERIFIED venue.

### Inferences
- A retail trader placing a market order at the ask (or bid) pays the conventional effective spread, roughly 0.75 x quoted half-spread on average. Price improvement from a wholesaler can lower this, but it is not guaranteed.
- A limit order at mid, or a mid-peg, can capture much of the timed-trade savings. But it has fill risk, so the realised cost includes non-fills. The model's 1-60 day hold and exit are not modelled for non-fills.

### Gaps
- No verified retail-specific estimate of fill rates for mid-peg options orders.

## Key question 4: what option-anomaly papers assume

### Takeaway
The main anomaly papers were found but their cost assumptions could not be verified from retrieved text. Santa-Clara & Saretto (2009) is the one clearly cited for costs: frictions remove most of the apparent profit from short index-option strategies.

### Cited findings
- Santa-Clara & Saretto (JFM 2009, "Option Strategies: Good Deals and Margin Calls"): transaction costs (driven mostly by bid-ask) and margin requirements greatly reduce profitability; example Sharpe ratio for short near-maturity OTM strangles falls from 1.83 to 0.16 with transaction costs and margin calls. SECONDARY (abstract and summary, [EconPapers](https://econpapers.repec.org/RePEc:eee:finmar:v:12:y:2009:i:3:p:391-417)). The exact cost assumption (midpoint, half-spread, or full spread) was not verified.
- Goyal & Saretto (2009, JFE "Cross-section of option returns and volatility"): the cost treatment was not retrieved. A 2022 Dallas Fed paper by the same authors reports a 3.5% monthly return on the volatility-gap sort; the stated gains disappear with real-time implied volatility (SECONDARY). Cost sensitivity unverified.
- Cao & Han (JFE 2013): effect falls about 40% with limits-to-arbitrage controls; later work disputes whether it survives frictions. Cost treatment unverified.
- Frazzini & Pedersen (2012) and Muravyev & Pearson (2020) on anomaly costs: not searched beyond the Muravyev & Pearson abstract.

### Inferences
- Several anomaly papers use mid-price or conservative half-spread costs. If they use mids, their gross returns are overstated by the effective-to-mid gap. The Muravyev & Pearson result is that the cost gap between naive mids and what a trader pays is partly closed by timing.
- Sensitivity: the Santa-Clara & Saretto example shows that a cost change of this size can erase most of a strategy's Sharpe ratio. So the choice of cost fraction matters for any edge claim near the cost level.

### Gaps
- Exact cost assumptions and sensitivity tables in Goyal & Saretto, Cao & Han, and Frazzini & Pedersen: not verified.

## Key question 5: recommended default and wording

### Takeaway
Charge 0.75 x quoted half-spread per leg, each way, for marketable orders. Use the same fraction for verticals and single legs. Show a sensitivity range of 0.5 to 1.0.

### Recommendation
- Entry and exit, single-leg: 0.75 x quoted half-spread per leg, each way. Current model: 1.0. This is about a 25% reduction in the cost charged.
- Verticals: same 0.75 per leg, as the default. Note that complex-book execution may do better, but no verified number supports a lower figure.
- Sensitivity: run 0.5 (patient or timed fills) and 1.0 (current, always-take-the-quote). Report the edge at both ends.
- Confidence: moderate that the current model is too pessimistic for marketable orders; low-to-moderate on the exact 0.75.

### Plain-language wording for the page
"We assume you pay about three-quarters of the gap between the bid and ask on each trade, both when you buy and when you sell. Research on US stock options finds that trades usually execute inside the quoted spread, but not always. If you can place patient limit orders, you may pay less. If you always pay the full quoted gap, the result is more conservative."

## Verification flags
- Not verified: Battalio-Hatch-Jennings spread numbers; Mayhew effective-spread numbers; Goyenko-Ornthanalai-Tang (JFE 2015) entirely; Cboe/Nasdaq/MIAX price-improvement statistics; SEC Rule 605 options status; Cao-Han and Goyal-Saretto cost treatments; Bryzgalova et al. full spread table.
- Conflicting: the Muravyev & Pearson 2015 working paper and 2020 RFS abstract give different conventional-to-adjusted steps (two-thirds vs three-quarters). Cite the 2020 published numbers.
- Conflicting: Christoffersen et al. (2018) published vs working-paper premia differ by roughly an order of magnitude.
- The 2015 Muravyev & Pearson sample is 2003-2006, pre-penny-pilot expansion and pre-PIP. Its era is older than the 2010-2026 target.
