# Entry at the open after earnings (PEAD, US large caps)

Scope: whether entering a PEAD position at the first regular-session open after an announcement is supported by the academic evidence. Primary text was read where it was reachable. Where it was not, the source is labelled secondary and the claim is tagged.

Source provenance key: **primary-read** = fetched full text or table; **abstract** = publisher or RePEc abstract; **secondary** = search snippet or another paper's citation; **unreadable** = PDF returned as binary and could not be decoded.

## How much of the announcement reaction happens before the open?

### Takeaway
For S&P 500 names, most of the announcement price jump happens in the after-hours session, not at the regular open. The most direct primary-read source gives a >90% jump probability in extended hours on announcement days, against about 3% in regular hours. No source gave the share of the total reaction (variance or return) that falls before the open, so the share itself is a gap.

### Cited Findings
- Christensen, Timmermann and Veliyev (arXiv 2601.08962, Nov 2024; "Warp Speed Price Moves") use 50 large US stocks from S&P 500 constituents, 2008 to 2020, tick data. Jump probability on announcement days in the extended session exceeds 90% (91.06%), against 2.95% in the regular session and 3.67% in the extended session without announcements. [Christensen et al., arXiv](https://arxiv.org/pdf/2601.08962v1) — **primary-read** (HTML, sections 1, 4.2, 4.3).
- The same paper reports that for extended-session announcement days, more than 50% of total price variation comes from the jump component. [Christensen et al., arXiv](https://arxiv.org/html/2601.08962v1) — **primary-read**.
- Jiang, Likitapiwat and McInish (JFQA 47(6), 2012, pp. 1303-1330) use S&P 500 stocks, 2004 to 2008. After-hours trading is heightened on announcement days, and a significant portion of the price change and price discovery occurs right after the release. [Cambridge JFQA](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/abs/information-content-of-earnings-announcements-evidence-from-after-hours-trading/39171BF13B8D5EE4890B930F2FF4E19C); [DigitalCommons Memphis](https://digitalcommons.memphis.edu/facpubs/11594) — **abstract**. Full text is behind DOI 10.1017/S002210901200049X and was not read.
- Grégoire and Martineau (JAR 60(1), 2022, pp. 261-297): after-hours prices respond mainly through quote revisions, not trades. About 20% of observations have no after-hours trades, and the average is 16 trades in the window. The paper reports that 99.1% of earnings are announced in the after-hours environment. [SSRN abstract](https://papers.ssrn.com/abstract=3060094); [vLex excerpt](https://law-journals-books.vlex.com/vid/how-is-earnings-news-1042471185) — **abstract** and **excerpt**. The SSRN page was fetched and returned no body text, so the 99.1% figure is from the excerpt only.
- Chan and Marsh (working paper, 20 Mar 2024, "Overnight post-earnings announcement drift and SEC Form 8-K disclosures") argue that extreme misses show significant overnight drift, and that post-announcement 8-K information mostly arrives overnight. [Scribd landing page](https://www.scribd.com/document/721180055/SSRN-id4765828) — **secondary**. The Scribd page returned only the title and page count, so the magnitudes are not verified.

### Inferences
- The regular open is not where the announcement price reaction is mostly realised. Any PEAD test that starts at the open is starting after most of the jump, so the drift claim has to be read against a smaller remaining move.
- The announcement jump is the same for every investor. A strategy entering at the regular open is not a strategy that captures the jump.

### Gaps
- No source found gives the share of the total two-day reaction that falls overnight versus during the regular session, for large caps, in return terms. The Christensen figures are jump frequencies and variance shares, not return shares.
- Chan and Marsh's magnitudes, sample, and subsample results were not readable.

## Is there continuation from the open to the close, and over 1-60 days (post-2010, S&P 500)?

### Takeaway
The evidence points toward no reliable drift in large caps after the mid-2000s. The strongest source (Martineau, 2022) finds large-stock PEAD absent since 2006. A direct test from the open (Christensen et al.) finds little elevated return at the next open and a strategy that stops working after 2016 once costs are added. Both are contested or secondary, and no primary-read source covers the open-to-close or 60-day window for S&P 500 names.

### Cited Findings
- Christensen et al. (arXiv 2601.08962) trade the first post-announcement transaction and exit at 18:30 on the same day. Full-sample average return per trade: 1.80% (trade prices), 1.50% (midquote), 0.72% (BBO, which pays the spread), 0.41% (BBO with 5 s delay), 0.28% (BBO with 10 s delay, insignificant). Split by period: trade prices 2.30% for 2008-2015 and 1.11% for 2016-2020; midquote 2.00% and 0.80%. The paper says the BBO strategy is flatlining after 2016 and loses money with latency. [arXiv HTML](https://arxiv.org/html/2601.08962v1), Section 6.2 — **primary-read**. These trades are in the extended session, not the regular open.
- The same paper, Section 6.2: "little evidence of elevated returns" at the opening of trading the next day. [arXiv HTML](https://arxiv.org/html/2601.08962v1) — **primary-read**.
- Martineau, "Rest in Peace Post-Earnings Announcement Drift" (Critical Finance Review 11(3-4), 2022, pp. 613-646): for large stocks, PEAD has been non-existent since 2006, and it has disappeared only recently for microcaps. [IDEAS](https://ideas.repec.org/p/osf/socarx/z7k3p.html); [Scribd summary](https://www.scribd.com/document/626905438/SSRN-id3111607) — **abstract/summary**. The PDF at cfr.ivo-welch.org returned binary data and was **unreadable**, and the Scribd page has no body text. Sample design, windows and table values are therefore unverified.
- The same finding is contested. A 2025 UCLA Anderson brief says two accepted papers (Dickerson, Julliard and Mueller; and Subrahmanyam) argue that PEAD remains, and that the disagreement mostly reflects design choices. [UCLA Anderson brief](https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again) — **secondary**.
- Chordia, Goyal, Sadka, Sadka and Shivakumar (FAJ 2009): drift is concentrated in illiquid stocks. Long-short monthly returns are 0.04% in the most liquid stocks and 2.43% in the most illiquid. Transaction costs absorb 70-100% of the long-short profit. [secondary search snippet](https://rpc.cfainstitute.org/en/research/financial-analysts-journal/2009/liquidity-and-the-post-earnings-announcement-drift) — **secondary**.
- Ng, Rusticus and Verdi (JAR 2008): transaction costs significantly reduce PEAD profits. — **secondary** (search snippet, no figures read).

### Inferences
- For S&P 500 names after 2010, the evidence supports no drift that survives realistic costs, with the caveat that the most direct post-2010 test is in the extended session and the Martineau result is disputed.
- Drift that survives is concentrated in illiquid stocks, which is outside an S&P 500 universe.

### Gaps
- No primary-read source gives open-to-close or 1-60 day drift for S&P 500 names entered at the regular open. Christensen et al. measure the extended session, not the regular open, and Martineau's tables were not readable.
- Berkman and Truong (JAR 47(1), 2009, "Event Day 0? After-Hours Earnings Announcements", pp. 71-103): the paper was found on [IDEAS](https://ideas.repec.org/a/bla/joares/v47y2009i1p71-103.html), but the full text was not read. Aboody, Lehavy and Trueman cite small pre-announcement and about -0.01% post-announcement abnormal returns, and the attribution to Berkman and Truong is unconfirmed — **secondary**.
- Jiang et al. 2012 full text was not read, so their post-announcement drift results are unknown.

## Execution: spreads and impact at the open vs the close

### Takeaway
No source found a direct comparison of opening-auction costs with close or continuous costs for S&P 500 names. The after-hours spread numbers are large (58 bp), and the closing auction is the best-evidenced low-impact venue. The 15 bp round trip is therefore a judgement, not a measured opening-auction figure.

### Cited Findings
- Christensen et al. (arXiv 2601.08962, Section 4.1): average quoted spread is 58.1 bp after the close, against 8.4 bp in regular trading. The median spread on announcement days rises to about 60 bp at announcement time. [arXiv HTML](https://arxiv.org/html/2601.08962v1) — **primary-read**.
- A 2001 NYSE working paper (Darden, "Open 2001 WP") finds effective spreads substantially lower for the first trade on the NYSE, with savings growing with firm size. It also notes temporary price pressures at the open. [Darden PDF](https://www.darden.virginia.edu/sites/default/files/inline-files/Open_2001_WP.pdf) — **abstract/snippet**; the paper is dated and not read in full.
- A 2026 Cambridge paper finds closing-auction price impact lower than in continuous trading for all stocks except Nasdaq microcaps. Opening-auction volume is significantly smaller than closing-auction volume. [Cambridge core](https://www.cambridge.org/core/product/0F72910A79C5B42CF6E85F55164CE846/core-reader) — **snippet**.
- Brooks and Moulton report opening-trade price reversals and conclude the opening process handles information efficiently. — **secondary** (search snippet).
- NYSE research (exchange-produced) reports that most large closing-auction orders have less than 1x spread of impact on standard days. [NYSE data insights](https://nyse.com/data-insights/closing-auction-immediate-market-impact-price-drift-and-transaction-cost-of-trading) — **secondary** (exchange research, not peer reviewed).
- Chordia et al. and Ng et al. (above) show costs eat most of the drift in illiquid names. — **secondary**.
- The local note "Large cap share trading costs" (reports/Large cap share trading costs.md) gives a 7 bp default and 15 bp cautious round trip for a hedged S&P 500 trade. Its spread and impact inputs are judgements anchored by a sourced 44% price improvement from an NBER Rule 605 analysis. It does not model the opening auction separately. — **local, judgement**.

### Inferences
- The regular open auction is not measured for S&P 500 names in anything read. Evidence from the NYSE (2001) suggests the first trade at the open is cheaper than later trades, but this is dated. Evidence from the close suggests auction impact is low for large caps.
- The 7 bp default (a close-like assumption) is not supported for an open-auction fill without a sourced opening cost. The 15 bp cautious case is the better base for an open-auction entry, with sensitivity above it.
- Borrow cost (0.5% a year default, 3% for specials, per the local note) is a larger drag than the round-trip cost on a 60-day hold, so it cannot be dropped.

### Gaps
- No source compares opening-auction spread and impact for S&P 500 names with closing or continuous costs in the post-2010 period.
- The 58 bp after-hours spread is not an opening-auction spread. It is not a valid cost for the regular open and is not used here.
- Participation of the regular open auction in the overall volume (the size of an order that can be filled) was not sourced.

## Candidate sources: status

- Grégoire and Martineau (JAR 2022): located; abstract and excerpt read. Full text not read. The paper is about after-hours quotes, not the open.
- Martineau (Critical Finance Review 2022): located; PDF unreadable (binary). Summary only.
- Jiang, Likitapiwat and McInish (JFQA 2012): located; abstract read. Full text not read.
- Berkman and Truong (JAR 2009): located; full text not read. Figures are secondhand only.
- Opening-auction cost work: located only as 2001 NYSE working paper, a 2026 closing-auction study, and exchange research. No large-cap opening-auction paper found.
- Chan and Marsh (2024 overnight drift): located; Scribd body not available.
- Christensen, Timmermann and Veliyev (arXiv 2601.08962): read in full sections (primary, HTML).

## Summary of evidence strength
- The overnight share of the jump is well documented (primary-read, Christensen et al.). The return share is not.
- Post-2010 large-cap drift: contested. The most cited negative result (Martineau) is not read in primary text.
- Opening-auction cost for large caps: not measured in sources found.
