# Borrow costs for shorting S&P 500 (large-cap US) shares, 1 to 60 trading days

Tags: [P] = read in primary text; [A] = read in abstract or search-snippet abstract; [S] = secondary summary (aggregator, blog, or another paper's description). [N] = no figure obtained.

Research limits up front: IBKR's Short Sale Cost page returned HTTP 403 and the D'Avolio PDF was binary-only, so no retail broker rate was read from a primary page. The NBER Hong et al. page was unavailable. The figures below are weaker than the objective asked for, and the default rates in the last section are analyst assumptions, not sourced measurements.

## 1. General-collateral (easy-to-borrow) loan fees for large caps

### Takeaway
Easy-to-borrow loan fees are small, and the sources I reached give no clean annualised figure for large caps. The best available anchor is D'Avolio's share of stocks with fees above 1%, which implies that the large majority of stocks, including most large caps, sit below 1% p.a.

### Cited Findings
- D'Avolio (2002, JFE 66, 271-306) uses 18 months of data (4/2000 to 9/2001) from one large institutional lending intermediary, covering supply, fees ("specialness") and recalls. [S] — the sample period and data source come from a search snippet describing the paper (search result text, not the paper's abstract), and the JFE citation is in the same snippet. Source: https://pure.uva.nl/ws/files/276337956/ssrn-5673691.pdf (search index listing for the paper; no page-level text read)
- Only about 9% of stocks (about 206 per day) have loan fees above 1% p.a. Specials (fee above 1%) have a mean fee of 4.3% p.a. Fewer than 1% of stocks on loan become extremely special, with negative rebates. [S] — quoted by later papers as D'Avolio's findings; I could not read D'Avolio's text itself. Source: https://www.aqr.com/Insights/Research/Journal-Article/The-Market-for-Borrowing-Stock (listing only; figures attributed through the search summary).
- Muravyev, Pearson and Pollet (JF, 2025; DOI 10.1111/jofi.13501 per a listing) say that borrow-fee data starts in July 2006, so most of their 162 anomalies are tested out of sample. [A] — from the NBER paper page and a secondary summary. Source: https://conference.nber.org/conf_papers/f184100/f184100.pdf
- Daniel, Klos and Rottke (2025, preliminary, "Inefficiencies in the Securities Lending Market") report that borrowing costs for short sales have risen sharply over several decades. They use Markit borrow-cost data. [A] — abstract snippet only, with no figures. Source: https://pure.uva.nl/ws/files/276337956/ssrn-5673691.pdf

### Inferences
- A large-cap GC fee on the order of tens of basis points p.a. is consistent with D'Avolio's tail statistic (about 9% of stocks above 1%), but no source I read states the large-cap median directly. This is an inference, not a measurement.

### Gaps
- No primary-source median or mean GC fee for S&P 500 names in 2015 to 2026. The D'Avolio figures are for 2000 to 2001. Muravyev et al. and Daniel et al. have post-2015 data, but I did not get their tables.
- Need a Markit or S&P Global Market Intelligence (DataLend) summary for the GC median by year.

## 2. Loan fees for heavily shorted ("special") stocks, and how often S&P 500 members are special

### Takeaway
Special stocks cost much more to borrow, but I could not find an S&P 500-specific share of names that are special. The strongest figure I have is from D'Avolio's 2000 to 2001 sample.

### Cited Findings
- Specials (fee above 1%) average 4.3% p.a., and about 9% of stocks are above 1%. [S] — as in section 1, D'Avolio as summarised by later papers; sample 2000 to 2001, not S&P 500-specific.
- Beneish, Lee and Nichols (JAE 60(2), 2015, 33-57) use lendable-supply data. Shares are scarcest when short sellers most want them. Short-side returns to nine well-known anomalies appear solely in "special" stocks, and loan fees significantly reduce short-side profitability. [A] — read from the EconPapers and abstract pages. Source: https://econpapers.repec.org/RePEc:eee:jaecon:v:60:y:2015:i:2:p:33-57
- Muravyev, Pearson and Pollet: high-fee observations, about 12% of stock-dates, drive the anomaly profits. Excluding them, the anomalies are not profitable even before fees. [A] — from a secondary summary of the paper and an NBER-hosted copy. Sources: https://conference.nber.org/conf_papers/f184100/f184100.pdf ; https://www.wealthmanagement.com/equities/do-short-sale-costs-explain-anomaly-returns-

### Inferences
- Heavily shorted names are much more likely to be special. The 12% high-fee stock-dates figure is a sample-wide frequency across all stocks, not a large-cap or S&P 500 figure, so it cannot be used as the S&P 500 special share without further checking.

### Gaps
- No share of S&P 500 members that are special, by year. Needed for the default quintile assumption.
- No number for the fee in the highest days-to-cover quintile for S&P 500 names.

## 3. Retail broker borrow charges and rebates on short proceeds

### Takeaway
Interactive Brokers says it charges a per-stock borrow fee for hard-to-borrow names and pays interest on short-sale proceeds, benchmark-linked and tiered. When the borrow fee exceeds the proceeds rate, the rebate turns negative. I did not read a single numeric IBKR rate, and I found nothing on Schwab or Fidelity.

### Cited Findings
- IBKR: hard-to-borrow securities attract a higher fee to compensate the lender. Short-sale proceeds can earn interest that can offset the fee. Negative rebate rates arise if the borrow fee rate exceeds the proceeds interest earned. [S] — IBKR campus and pricing text via search snippets. Sources: https://www.interactivebrokers.com/campus/traders-insight/securities/futures/the-risks-of-shorting-series-part-ii-borrow-fees/ ; https://investors.interactivebrokers.com/en/pricing/short-sale-cost.php (not fetched, HTTP 403)
- IBKR rebate rates are benchmark-linked and tiered by account size, with lower rates for smaller balances. Clients introduced by another broker may pay a different borrow fee. [S] — search-snippet text from IBKR pricing pages (not fetched).
- Schwab and Fidelity: [N] — no source retrieved.

### Inferences
- For a retail hedged short, the net carry is the borrow fee minus the proceeds rebate. For most large caps the rebate is a credit, but for specials it can go negative. Modelling a retail account with a flat rebate would overstate the offset.

### Gaps
- Numeric IBKR borrow fee tiers and rebate benchmark for 2015 to 2026. Need the live table (ibkr.com short-sale-cost page, which needs a browser or non-403 access) and a dated snapshot.
- Schwab and Fidelity short-proceeds and hard-to-borrow policies.
- Whether retail accounts receive the same proceeds rebate as institutional lenders.

## 4. Does short interest or days-to-cover predict returns net of borrow fees?

### Takeaway
Days to cover predicts returns on a gross basis. Whether the spread survives borrow fees is disputed. The best-supported net-of-fee result is that fees erase most of the shorting anomaly returns, with the short leg's net return near zero in Muravyev et al.

### Cited Findings
- Hong, Li, Ni, Scheinkman and Yan, "Days to Cover and Stock Returns" (NBER w21166): days to cover predicts poor returns better than the short ratio. Their long-short strategy earns 1.2% per month. [S] — from a CXO Advisory summary and a search snippet. The NBER page was unavailable to me (NBER site notice), so this is not read from the paper. Source: https://www.nber.org/papers/w21166.pdf (unavailable); https://www.cxoadvisory.com/short-selling/days-to-cover-short-interest-as-a-stock-return-predictor
- CXO Advisory says the 1.2% figure in the draft is gross, not net of trading and shorting costs. [S]
- A CAIA commentary argues the days-to-cover effect cannot be explained away by lending fees. [S] — not verified.
- Muravyev, Pearson and Pollet: across 162 anomalies, the average long-short return is about 0.15% per month before short-sale costs and about -0.02% after borrow fees (2023 working paper). The earlier 2022 version reports -0.01%. Also: returns to shorting net of borrow costs are less than one-third of gross returns and not significant. Option-implied borrow fees predict returns net of quoted fees. [A/S] — NBER paper and a Wealth Management summary. Sources: https://conference.nber.org/conf_papers/f184100/f184100.pdf ; https://www.wealthmanagement.com/equities/do-short-sale-costs-explain-anomaly-returns-
- Beneish, Lee and Nichols: higher loan fees cut into short-side profits, and some anomalies stop being profitable. [A]
- Da, Fu, Lin and Lu (2026): short-selling costs reduce anomaly profitability by about half on average, and anomalies remain significant among high-SSP stocks when lenders have little market power. [S] — search summary only.

### Inferences
- Days-to-cover and short-interest signals are probably weaker net of borrow costs than gross. The gap is largest for specials, which are the names a days-to-cover quintile selects.

### Gaps
- Net-of-fee return numbers for the days-to-cover quintile from Hong et al. (paper not read).
- Net-of-fee spreads for large caps only, 2015 to 2026.

## 5. Recommended defaults (analyst assumptions, not measured figures)

These are judgments built on the figures above and are not sourced measurements. Treat them as placeholders until a dated IBKR snapshot or a DataLend/Markit summary is read.

- (a) Ordinary large caps (GC, easy to borrow): 0.5% p.a. Basis: D'Avolio's tail statistic (about 9% of stocks above 1%) and the fact that most large caps are GC. [S + assumption]
- (b) Heavily shorted quintile (high days to cover): 3.0% p.a. Basis: the D'Avolio special mean of 4.3% p.a. discounted because the sample is 2000 to 2001 and not all quintile members are specials. [S + assumption]
- Cautious alternative for (b): 5.0% p.a., to cover the upper tail where fees exceed 4% and the rebate turns negative. [assumption]
- Retail rebate: assume no rebate credit on specials. For ordinary large caps, a modest credit may apply, but I have no rate to support it. [N + assumption]

## Sources used
- https://pure.uva.nl/ws/files/276337956/ssrn-5673691.pdf (search index of the D'Avolio / Daniel et al. papers)
- https://www.aqr.com/Insights/Research/Journal-Article/The-Market-for-Borrowing-Stock (listing)
- https://econpapers.repec.org/RePEc:eee:jaecon:v:60:y:2015:i:2:p:33-57 (Beneish, Lee, Nichols abstract)
- https://conference.nber.org/conf_papers/f184100/f184100.pdf (Muravyev, Pearson, Pollet)
- https://www.wealthmanagement.com/equities/do-short-sale-costs-explain-anomaly-returns-
- https://www.cxoadvisory.com/short-selling/days-to-cover-short-interest-as-a-stock-return-predictor
- https://www.interactivebrokers.com/campus/traders-insight/securities/futures/the-risks-of-shorting-series-part-ii-borrow-fees/
- https://investors.interactivebrokers.com/en/pricing/short-sale-cost.php (not fetched; HTTP 403 on the main page)
