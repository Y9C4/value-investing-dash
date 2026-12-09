# Share count fallbacks for the 25 S&P 500 names with no vendor share count

Scope: free fallbacks for shares outstanding when yfinance has none (NVDA, AMAT, DE, PAYX, HPQ, ROST, ERIE, ES, CIEN, BF-B, NDSN, P and others). Research was limited by search quality. Several points below are marked as unverified general knowledge, not sourced.

## 1. Cover-page count (dei:EntityCommonStockSharesOutstanding)

### Takeaway
The cover-page count is the right primary source. It is the count "as of" a date near filing, and SEC staff require it to be tagged with dei:EntityCommonStockSharesOutstanding. Use the latest filing's value, not the first one found.

### Cited Findings
- Filers must disclose common shares outstanding on the cover page and on the balance sheet, tagged dei:EntityCommonStockSharesOutstanding and us-gaap:CommonStockSharesOutstanding. Absent post-balance-sheet events, the two should not differ significantly. Staff observed scaling errors (e.g. 555,555,000 tagged as 555,555), filers using us-gaap:CommonStockSharesIssued instead of Outstanding, and filers who did not tag the cover count at all. [SEC OSD announcement 2210](https://www.sec.gov/structureddata/announcement/osd-announcement-2210-dqreminder-entitycommonstocksharesoutstanding) (dated Oct 6, 2022)
- XBRL US rule DQC.US.0095 flags a mismatch when one of the two values is more than 100 times the other. It is a scale check, not an accuracy check. [XBRL US DQC.US.0095](https://xbrl.us/data-rule/dqc_0095/)
- The SEC's frames API "aggregates one fact for each reporting entity that is last filed" and frame data is aligned to calendar periods, so facts in a frame can have different start and end dates. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- Fair access: no more than 10 requests per second per user. Use a 5 req/s cap as the constraint asked for. [SEC Developer Resources](https://www.sec.gov/about/developer-resources)
- The SEC page does not document the companyfacts or frames field meanings (accn, frame, filed, fy, fp) or a User-Agent rule. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

### Inferences
- The repo's `xbrl.py` helper `first_filed()` keeps the earliest `filed` per period, with ties to the higher-priority tag. That is correct for restated revenue (it preserves what was known at the time) but wrong for shares outstanding, where the latest cover count is wanted. Do not reuse it for shares. Write a separate selector: latest `end`, then latest `filed`.
- The repo currently loads shares only through yfinance (`ingest.py` line 395, `ticker.get_shares_full`, stored in `raw.shares_outstanding`). There is no XBRL share-count path in `xbrl.py` or `edgar.py`. That is the gap the fallback fills.
- Unverified general knowledge: the companyfacts JSON omits dimensional facts (facts carrying a `dim` / axis member). If so, a multi-class filer's per-class cover counts (tagged with `dei:ClassOfStockAxis` or `us-gaap:ClassOfStock` members) will not appear there at all. Verify by fetching one such CIK (e.g. BF-B, CIK 14693) before coding around it.

### Gaps
- Could not retrieve the dei taxonomy definition or the SEC EDGAR Filer Manual section on cover-page tagging (filer-manual PDF returned 404). The exact date context rule for the cover count is therefore unsourced here.
- No source found on whether companyfacts includes dimensional facts. See the unverified point above.

## 2. Multi-class companies (BF-B, Berkshire, Alphabet, News Corp, Fox)

### Takeaway
Each class is a separate security with its own cover count and its own price. The sum of class counts is the total share count. Market cap should be sum over listed classes of (class count times class price), with any unlisted class handled explicitly.

### Cited Findings
- Brown-Forman's cover pages report Class A (voting) and Class B (nonvoting) counts separately. Example: FY2009 10-K cover, as of May 31, 2009, Class A 56,589,734 and Class B 93,540,787. [Brown-Forman FY2009 10-K](https://www.sec.gov/Archives/edgar/data/0000014693/000001469309000039/form10k2009.txt). The most recent cover page was not retrieved.
- In CRSP, each share class is a separate security (separate PERMNO) under one PERMCO. Market cap and index weights are computed per class; a company-level cap sums the classes. Alphabet is the example (class A and class C under one PERMCO). [CRSP data descriptions via search, not a primary CRSP document](https://datacenter.safe-frankfurt.de/documents/Data_Description_CRSP_Shumway_20250317.pdf)
- Unverified general knowledge: dimensional cover facts in XBRL use `dei:ClassOfStockAxis` (or `us-gaap:ClassOfStockAxis`) with members like `us-gaap:CommonClassBMember`. Not confirmed by a source in this session.

### Inferences
- Total shares = sum of the class counts on the latest cover page. Market cap = sum(class count times that class's price). For BF-B, both BF-A and BF-B trade, so both prices exist.
- If a class is not traded (e.g. a non-listed class), it has no price. Options: (a) use the listed class price for the total (approximation, which overstates or understates depending on the class price gap), flagged; (b) exclude that class from the market cap and report it. Option (a) is simpler and is what a single-price total implies. Flag it as an approximation.
- Using only the first class count (the common error) understates shares for dual-class names by roughly half, so the 100x scale check will not catch it.

### Gaps
- Could not find the most recent Brown-Forman cover counts or a source for index-provider rules on unlisted classes.

## 3. Fiscal-year and filing-timing causes of missing data (NVDA, DE, AMAT, PAYX)

### Takeaway
Fiscal-year ends (NVDA late January, DE and AMAT late October / early November, PAYX May) mean the latest 10-K cover date can be months behind a vendor's calendar-quarter snapshot. This is an inference, not a sourced finding.

### Cited Findings
- None retrieved. No source on vendor coverage gaps for these names was found.

### Inferences
- A vendor that keys shares to the calendar quarter or to the fiscal-year label can miss a 10-K whose cover date falls outside its window. A fiscal year labelled "2026" for NVDA ends in January 2026, so a naive "fy == calendar year" join misses it. Key on the cover date (`end`) and `filed`, not `fy`.
- The first-found cover fact works only if it is the latest. Companyfacts lists facts in filing order, so "first found" is usually the oldest. Pick by max(end, filed).

### Gaps
- Why exactly each of the 25 names is missing at the vendor is unverified. Check a few against the actual SEC data before assuming a cause.

## 4. Vendor fallbacks (yfinance)

### Takeaway
yfinance share fields are of unknown reliability in this session. Use them only as the last fallback and sanity-check against the cover count.

### Cited Findings
- impliedSharesOutstanding is in the info dict. OpenBB defines it as assuming conversion of all convertible subsidiary equity into common, so it can exceed plain shares outstanding. [OpenBB Equity Info](https://docs.openbb.co/platform/data_models/EquityInfo)
- A QuantConnect forum user found the SharesOutstanding field in a fundamentals dataset appeared constant across history, suggesting staleness (different vendor, not yfinance). [QuantConnect forum](https://www.quantconnect.com/forum/discussion/16515/wrong-values-for-sharesoutstanding/)
- fast_info examples list last_price, market_cap, year_high, year_low; no share field was confirmed. [bthek1 yfinance notes](https://bthek1.github.io/Finances/Stock_Data/yfinance.html)
- Repo: `valuation.py` line ~425 computes equity market value as price times the same share count the fair value divides by, and notes that `company_profile.market_cap` disagreed with it by 13% on CHTR. So an internal cross-check on market cap is already a known issue.

### Inferences
- Order vendor fields: sharesOutstanding first, impliedSharesOutstanding only if nothing else (it includes convertibles), and do not use marketCap to back out shares unless price is known and consistent.

### Gaps
- No source found on yfinance accuracy for sharesOutstanding. The 10% sanity threshold is a practitioner heuristic I could not source; treat it as a choice, not a finding.
- The Ben-David, Drechsler and Moreno share-count paper was not located. The literature pointers found were general CRSP/Compustat data-quality reviews (Rosenberg and Houglet 1974, Bennin 1980, a share-repurchase estimation study that found Compustat-based figures off by more than 30% in about 16% of cases). These are about repurchases and prices, not shares outstanding. [Lit review via search](https://ideas.repec.org/a/bla/jfinan/v29y1974i4p1303-10.html)

## 5. Diluted vs basic count, and weighting

### Takeaway
For per-share value, use shares outstanding (basic, cover count), not diluted weighted-average. Market cap for weighting uses the basic count times price.

### Cited Findings
- us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding is a period average, not a point-in-time count, so it lags. No source found in this session on practitioner convention; this is general knowledge.
- CRSP weights each class by its own market cap. [CRSP data description](https://datacenter.safe-frankfurt.de/documents/Data_Description_CRSP_Shumway_20250317.pdf)

### Inferences
- Use point-in-time basic cover count for market cap and per-share value. Use diluted only if the valuation explicitly models option dilution, and then use treasury-stock-method diluted counts, not the weighted average.

### Gaps
- Practitioner convention on diluted vs basic for valuation was not sourced.

## 6. Recommended ordered rule (for Python against EDGAR)

Ordered, first hit wins. Each step returns (shares, as_of, source, flag).

1. dei cover count, dimensionless: from `https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json`, `facts["dei"]["EntityCommonStockSharesOutstanding"]["units"]["shares"]`. Keep entries with `form` in {10-K, 10-K/A, 10-Q, 10-Q/A} and an `end` date. Pick the max by (`end`, `filed`). If several entries share that max `end` and `accn`, they are per-class values: sum them and set flag `multi_class`. Reject if `end` is more than about 400 days before today.
2. us-gaap balance-sheet count, dimensionless: same structure with `facts["us-gaap"]["CommonStockSharesOutstanding"]`, same selector. Accept only if the 1 and 2 values are within 100x (DQC.US.0095), and prefer step 1 when both exist.
3. Vendor shares: yfinance `sharesOutstanding`; if absent, `impliedSharesOutstanding` with flag `implied`.
4. None: leave the row unvalued and record the reason.

Sanity check: when a vendor market cap is present, compare price times the chosen shares with vendor market cap and flag disagreement beyond 10% (heuristic, not sourced). Do not auto-correct.

Rate limit: at most 5 requests per second to data.sec.gov (the SEC allows 10; stay under). Send a descriptive User-Agent from `SEC_USER_AGENT`, which the existing `edgar.Client` already uses. Do not print it.

Sketch (untested, to be verified against 3 known tickers, e.g. NVDA, BF-B, ROST, before use):

```python
def cover_shares(facts: dict, today) -> tuple[float, str, str] | None:
    """Latest dimensionless cover-page share count from companyfacts JSON; sums classes filed together."""
    forms = {"10-K", "10-K/A", "10-Q", "10-Q/A"}
    rows = [f for f in facts.get("dei", {}).get("EntityCommonStockSharesOutstanding", {})
            .get("units", {}).get("shares", []) if f.get("form") in forms and f.get("end")]
    if not rows:
        return None
    latest = max(f["end"] for f in rows)
    same = {f["accn"]: f for f in rows if f["end"] == latest}  # latest filing wins if it has two values
    accn = max(same, key=lambda a: same[a]["filed"])
    vals = [f["val"] for f in rows if f["accn"] == accn and f["end"] == latest]
    return sum(vals), latest, accn
```

Note on the sketch: `same` keeps one entry per accn and the `vals` line sums all values in that filing, so for dual-class filings the sum is taken. Add the age check (`latest` older than about 400 days from `today`) and the us-gaap cross-check before use. Shortcut: sums all same-filing dei values, assumes they are classes, verify on BF-B.

## Summary of confidence
- Strongly supported: cover count tagged dei:EntityCommonStockSharesOutstanding; DQC.US.0095 scale check; SEC 10 req/s fair access; CRSP per-class market cap.
- Weak or unsourced: yfinance field reliability; 10% threshold; the companyfacts dimensional-fact behaviour; fiscal-year causes for the four names; diluted vs basic convention.
