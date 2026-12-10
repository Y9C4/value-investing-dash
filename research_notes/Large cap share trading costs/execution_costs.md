# Execution costs for a retail S&P 500 share trade hedged with an index future or ETF (2015-2026)

Provenance tags: [primary] = read in the source text; [abstract] = read only the abstract or a search snippet of the source; [secondary] = a summary or aggregator; [inference] = my derivation, not a sourced figure.

Status of this pass: the NBER pages and the Frazzini, Israel and Moskowitz full text could not be read (NBER site down; the AQR/NBER PDF fetch timed out or returned nothing usable). Several figures below are therefore secondary. Commission schedules were not searched and are a gap.

## 1. Effective half-spread on S&P 500 constituents (marketable retail order)

### Takeaway
No primary-source effective half-spread in bps for S&P 500 names was read in this pass. The best retail-specific evidence is about price improvement: wholesalers gave retail orders in S&P 500 stocks a sizeable share of the quoted spread back, while exchanges gave little. A default half-spread must therefore be set as a judgment, not a sourced number.

### Cited Findings
- Retail orders in S&P 500 stocks receive price improvement of about 44% of the quoted spread (full sample of stocks), and about 47% in the AEA version for S&P 500 retail trades, using Rule 605 reports from 14 exchanges and the eight largest wholesalers. Exchanges gave about 3% (full sample) and 6% (S&P 500) — [NBER conference paper, Rule 605 analysis](https://conference.nber.org/conf_papers/f187847/f187847.pdf) [abstract/search snippet, not read in full]; AEA version [https://aeaweb.org/conference/2024/program/paper/5Gtsa7ra](https://aeaweb.org/conference/2024/program/paper/5Gtsa7ra) [abstract/search snippet]. Figures differ slightly between the two versions.
- Industry comment letters cite about $3 billion of 2022 retail price improvement from wholesalers based on Rule 605 data, and argue the SEC's Rule 605 data understates price improvement (one says updating Rule 605 could raise reported improvement about 5x) — [SEC comment letters, S7-29-22 and S7-32-22](https://www.sec.gov/comments/s7-29-22/s72922-20164213-334052.pdf) [secondary; advocacy-adjacent, not verified].
- SEC adopted Rule 605 amendments (Release 34-99679, 2024) — [SEC final rule](https://www.sec.gov/files/rules/final/2024/34-99679.pdf) [primary per search snippet; contents not read].
- Novy-Marx and Velikov (2016, RFS) measure trading costs with the Hasbrouck (2009) effective bid-ask spread — [NBER w20721 PDF](https://www.nber.org/papers/w20721.pdf) [abstract/search snippet; PDF not readable this pass]. Their size-decile spread values were not read, so no bps figure is cited from them.

### Inferences
- Because wholesalers' price improvement on S&P 500 retail flow is large relative to quoted spreads, the realised half-spread for a marketable retail order in a large cap is likely well below the quoted half-spread. A default should therefore be set below the quoted spread, with a higher cautious case for thin or volatile moments.
- [inference] Working default: 2.5 bps per side (quoted-spread-level minus price improvement), cautious case: 5 bps per side. These are not sourced figures and should be labelled as assumptions in the demonstrator.

### Gaps
- No primary-source median effective or quoted half-spread in bps for S&P 500 constituents, 2015-2026, was read. Rule 605 public reports for specific S&P 500 names were not pulled.
- The Novy-Marx/Velikov and Frazzini/Israel/Moskowitz spread tables were not read.

## 2. Price impact for a $10k to $100k retail order

### Takeaway
Not measured directly here. The institutional-size studies (Frazzini, Israel, Moskowitz 2018; Novy-Marx and Velikov 2016) are the wrong size range for retail, so they cannot settle the question. For a $10k-$100k order in a large cap, impact is very likely small against the spread, but this is an inference.

### Cited Findings
- Frazzini, Israel and Moskowitz (AQR / Chicago working paper, later published) argue that actual trading costs for the main anomalies are far below earlier estimates, from a single firm's live trading — [NBER conference PDF](https://conference.nber.org/conf_papers/f68262/f68262.pdf) [abstract/secondary; full text not read]. Novy-Marx and Velikov quote the same authors saying actual costs are "less than a tenth as large as" prior estimates — [Novy-Marx and Velikov, Rochester PDF](https://mysimon.rochester.edu/novy-marx/research/ToAatTC.pdf) [secondary, quoted via snippet].
- A Federal Reserve FEDS paper finds post-2005 trading costs leave anomaly returns much lower, and notes that the other papers find size, B/M and momentum survive costs — [Fed FEDS 2020-039](https://www.federalreserve.gov/econres/feds/files/2020039pap.pdf) [abstract/secondary].
- Novy-Marx and Velikov: most anomalies with monthly turnover under 50% remain significant after costs when designed to limit trading; high-turnover strategies mostly do not — [NBER w20721](https://www.nber.org/papers/w20721) [abstract/snippet].
- Chen and Velikov (2020) add effective spreads and decay; portfolio payoffs fall by about half the effective spread each time a weight is adjusted — [secondary, snippet, not verified in source].

### Inferences
- [inference] The price-impact term for a $10k-$100k order in an S&P 500 stock is likely negligible next to a 2-5 bp half-spread, since such orders are a tiny fraction of daily volume for these names. The default should still include a small impact term (e.g. 0.5 bp per side) to avoid a zero-cost illusion.

### Gaps
- No retail-size impact estimate from a primary source. Needed: a study of small-order impact in large caps (e.g. Rule 605 with order-size bins, or a broker's own execution report).

## 3. Commissions and regulatory fees (US retail equity)

### Takeaway
SEC Section 31 is now a real cost on sales, at $20.60 per million dollars of sale proceeds from 4 April 2026 (about 0.2 bp). FINRA TAF is per share sold and negligible at retail sizes, but the 2026 rate is unresolved between sources (see below). Commissions were not verified this pass.

### Cited Findings
- SEC Section 31 fee: $20.60 per million dollars of covered sales, effective 4 April 2026; $0.00 before that date; stays in force until 60 days after the FY2027 appropriation is enacted — [SEC fee rate advisory 2026-2](https://www.sec.gov/rules-regulations/fee-rate-advisories/2026-2) [primary, read directly]. Federal Register basis: [FR 2026-04233](https://www.govinfo.gov/content/pkg/FR-2026-03-04/pdf/2026-04233.pdf) [search snippet]. Charged on sales only, including ETF sales.
- FINRA TAF on covered equity: the FINRA rulebook Section 1 page lists $0.000166 per share sold, maximum $8.30 per trade — [FINRA Section 1](https://www.finra.org/rules-guidance/rulebooks/corporate-organization/section-1-member-regulatory-fees) [primary, read; version dates list Jan 2026-Sep 30 2026 without showing the rate for that period].
- Search results also report a 2026 rate of $0.000195 per share with a $9.79 maximum, citing a broker help page — [Revolut help](https://help.revolut.com/help/wealth/order-execution-fees-and-limits/trading-regulatory-fees/) [secondary; conflicts with the rulebook page]. Not resolved: the FINRA Information Notice 3/17/26 page read this pass covers only Section 31, so it did not settle the TAF rate ([FINRA Information Notice 20260317](https://www.finra.org/rules-guidance/notices/information-notice-20260317) [primary, partial]).
- FINRA filing SR-FINRA-2026-021 proposes pausing TAF for transactions 1 Oct to 31 Dec 2026; approval status not checked — [FINRA SR-2026-021](https://www.finra.org/sites/default/files/2026-09/SR-FINRA-2026-021.pdf) [search snippet, not read].
- Commission schedules: not searched. Gap.

### Inferences
- [inference] Section 31 on a $10k sale = $10,000 x 20.60 / 1,000,000 = $0.21, about 0.2 bp. Before 4 April 2026 the same sale cost $0.
- [inference] TAF on a 100-share sale = 100 x $0.000166 = $0.017 (or $0.0195 at the higher rate), so about 0.02 bp on a $10k trade. The $8.30 / $9.79 cap only binds for roughly 50,000+ shares, so it is negligible at retail sizes.

### Gaps
- Current broker commission schedules for US listed stocks and ETFs (2015-2026 history, including the 2019 move to zero online commissions) were not verified. Needed before the demonstrator states a commission default.
- Resolve the TAF per-share rate for 2026 against the FINRA fee schedule itself (the rulebook footnote shows the older rate).

## 4. Hedge leg: SPY or E-mini / Micro E-mini S&P 500

### Takeaway
Per-trade hedge costs are very small in bps. SPY's execution cost from the NBBO midpoint is about 0.07 bp (secondary, undated). The E-mini one-tick spread is about 0.4 bp of notional at a 6,000 index level, so the half-spread is about 0.2 bp (my calculation). Holding/financing cost was not sourced.

### Cited Findings
- SPY execution cost from NBBO midpoint: 0.07 bp, versus 0.18 bp for IVV and 0.17 bp for VOO; the page does not give a date — [State Street, SPY liquidity](https://www.ssga.com/us/en/institutional/insights/spy-liquidity-flexibility-to-navigate-any-market) [secondary, snippet].
- E-mini S&P 500: tick is 0.25 index points = $12.50 per contract; CME notes the tick is invariant to index level; average E-mini bid-ask spread is very close to one tick — [CME big-picture report](https://www.cmegroup.com/trading/equity-index/report-the-big-picture-for-the-active-individual-trader.html) [search snippet; page fetch failed] and [Schwab stock index futures tick values](https://www.schwab.com/learn/story/stock-index-futures-tick-values) [snippet only].

### Inferences
- [inference] E-mini notional = index x $50 = $300,000 at 6,000. One tick $12.50 / $300,000 = 0.42 bp round trip per one-tick spread, so a half-spread of about 0.2 bp per side.
- [inference] Micro E-mini (MES) = index x $5, tick $1.25, so the same 0.42 bp per tick; at small sizes it is the practical hedge instrument.
- [inference] Hedge round trip (SPY or MES) = roughly 0.1-0.4 bp of spread plus slippage. Default 1 bp round trip, cautious 2 bp. Section 31 applies to the SPY sale (about 0.2 bp) and is not charged on futures.

### Gaps
- Holding cost. For a 1-60 day hedge, SPY carries no holding cost beyond its expense ratio (about 9 bp per year, not verified here; the expense ratio is about 0.09% per year, so over 60 days about 1.5 bp). For futures, holding cost is the implicit financing in the basis (roughly the risk-free rate minus the dividend yield), which was not sourced. Needed: a source on the ES basis or the carry formula, and the current SPY expense ratio.
- No date-matched quote-level comparison of SPY and ES spreads.

## 5. Recommended defaults (bps)

Provenance is mixed. Cells marked [inference] are judgments and are not sourced values.

| Component | Default | Cautious | Source status |
|---|---|---|---|
| Stock leg, half-spread per side (after price improvement) | 2.5 bp | 5 bp | [inference], based on Rule 605 price-improvement snippet |
| Stock leg, price impact per side (retail size) | 0.5 bp | 1 bp | [inference] |
| Stock leg, Section 31 on the sale | 0.2 bp (from 4 Apr 2026; 0 before) | 0.2 bp | [primary] SEC advisory |
| Stock leg, TAF and commissions | about 0 at retail size; commission not verified | 0.5 bp | TAF [primary, rate unresolved]; commission [gap] |
| **Stock leg round trip** | **about 6.2 bp** (2 x 3.0 + 0.2) | **about 12.7 bp** (2 x 6 + 0.2 + 0.5) | |
| Hedge leg, SPY or MES half-spread per side | 0.2 bp | 0.5 bp | [secondary] SSGA; [inference] tick calc |
| Hedge leg, slippage/roll | 0.3 bp | 1 bp | [inference] |
| Hedge leg, Section 31 on SPY sale | 0.2 bp (SPY only) | 0.2 bp | [primary] |
| **Hedge leg round trip** | **about 1 bp (MES/ES) to 1.5 bp (SPY)** | **about 2 bp** | |

Whole-trade round-trip default: about 7 bp (6.2 stock + 1 hedge); cautious about 15 bp (12.7 stock + 2 hedge). Holding cost (financing, expense ratio) is excluded and needs a sourced figure before the demonstrator uses it.

Recommendation for the demonstrator: use the sourced items (Section 31, FINRA TAF, the price-improvement finding) as hard inputs and label the spread assumptions as judgments until a primary spread series for S&P 500 names is pulled, e.g. the Rule 605 public reports for the largest S&P 500 names, or Novy-Marx and Velikov's Hasbrouck-spread table for large-cap deciles.

## 6. Sources not read in full (to pull next)
- Frazzini, Israel, Moskowitz (2018) "Trading Costs" full text: [NBER conference PDF](https://conference.nber.org/conf_papers/f68262/f68262.pdf) (fetch did not return usable content).
- Novy-Marx and Velikov (2016) RFS tables: [NBER w20721 PDF](https://www.nber.org/papers/w20721.pdf) (NBER site down).
- Rule 605 public reports for S&P 500 retail flow and wholesaler price improvement by size bin.
- Broker commission schedules (2015-2026).
- FINRA TAF 2026 rate: FINRA fee schedule, and approval status of SR-FINRA-2026-021.
