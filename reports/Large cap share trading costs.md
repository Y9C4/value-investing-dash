# Default to 7 bp round trip, plus borrow

Charge about **7 bp round trip** for a hedged S&P 500 trade (stock legs plus index hedge), with a cautious case of **15 bp**. Charge borrow separately at **0.5% a year** for ordinary large caps and **3.0% a year** for heavily shorted names, cautious 1.0% and 5.0%. Over a 60-day hold (252 trading days a year), that is about 12 bp and 71 bp. Sourced inputs are the SEC Section 31 fee, the price-improvement share of spread, the SPY cost and a 2000 to 2001 loan-fee distribution. Spread, impact, commission and borrow tiers are judgments.

## Stock spreads are judgment, anchored by price improvement

Retail orders in S&P 500 stocks received about **44% of the quoted spread** as price improvement, while exchanges gave about 6% ([NBER Rule 605 analysis](https://conference.nber.org/conf_papers/f187847/f187847.pdf)). A retail buyer therefore pays well under the quoted half-spread. The default of 2.5 bp per side after improvement, plus 0.5 bp impact for a $10k to $100k order, is an assumption. 

Section 31 is sourced: **$20.60 per million dollars of sales** from 4 April 2026 ([SEC](https://www.sec.gov/rules-regulations/fee-rate-advisories/2026-2)), about 0.2 bp per sale. FINRA's fee is negligible at retail size, though sources disagree on its 2026 rate. Commissions were not checked, so $0 is an assumption.

## The index hedge adds under 2 bp

SPY's execution cost is **0.07 bp**, per a State Street page with no date ([SSGA](https://www.ssga.com/us/en/institutional/insights/spy-liquidity-flexibility-to-navigate-any-market)). One E-mini tick is about 0.4 bp of notional, implying a half-spread near 0.2 bp (my calculation). Defaults are 1 bp round trip for E-mini or micro E-mini and 1.5 bp for SPY, cautious 2 bp. The notes' SPY line items sum to about 0.9 bp, so 1.5 bp is a conservative choice, not a reconciled figure. Holding cost is excluded. SPY's expense ratio, roughly 9 bp a year and unverified, adds about 2 bp over 60 days.

## Borrow: cheap for most names, expensive for specials

D'Avolio's study of one lender in 2000 to 2001 finds about **9% of stocks** above a 1% fee, and specials averaging **4.3%** ([AQR listing](https://www.aqr.com/Insights/Research/Journal-Article/The-Market-for-Borrowing-Stock), via secondary summary). These figures are old and not S&P 500 specific. The stronger recent evidence is Muravyev, Pearson and Pollet: after borrow fees, the average anomaly long-short return falls from about **0.15% to -0.02% a month** ([NBER paper](https://conference.nber.org/conf_papers/f184100/f184100.pdf)).
Brokers pay rebates on short proceeds, but Interactive Brokers' rate page returned HTTP 403, so no rebate was read. The default assumes no credit on specials. The 0.5% ordinary rate and 3.0% special rate are judgments: the special rate discounts the 4.3% mean because the sample is old.

## Default and cautious values

| Component | Default | Cautious | Basis |
|---|---|---|---|
| Stock half-spread per side, after improvement | 2.5 bp | 5 bp | Judgment; 44% improvement sourced |
| Stock impact per side | 0.5 bp | 1 bp | Judgment |
| Stock commission and TAF | 0 bp | 0.5 bp | Judgment; commissions unchecked |
| Section 31, per sale | 0.2 bp | 0.2 bp | Sourced (SEC) |
| Stock round trip | 6.2 bp | 12.7 bp | Derived |
| Hedge round trip, E-mini or micro | 1 bp | 2 bp | Judgment; tick calculation |
| Hedge round trip, SPY | 1.5 bp | 2 bp | Judgment; SPY cost sourced (secondary) |
| **Whole trade, round trip, excl. borrow** | **about 7 bp** | **about 15 bp** | Derived |
| Borrow, ordinary large cap | 0.5% a year (about 12 bp over 60 days) | 1.0% a year (about 24 bp) | Judgment; cautious is my addition |
| Borrow, heavily shorted | 3.0% a year (about 71 bp) | 5.0% a year (about 119 bp) | Judgment from sourced 4.3% mean |