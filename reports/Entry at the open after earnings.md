# Entry at the open after earnings

## Bottom line

The evidence does not support entering a PEAD position at the first regular-session open as a reliable edge for US large caps. Most of the announcement price jump happens after hours, before the open. The post-2010 drift evidence for large caps is weak and contested. No source measures the opening-auction cost for S&P 500 names, so the 15 bp assumption is a judgement.

## Where the reaction happens

For S&P 500 names, the announcement jump is concentrated in the extended session. Christensen, Timmermann and Veliyev (arXiv 2601.08962, 50 large US stocks, 2008 to 2020) find a jump probability of 91% on announcement days in the extended session, against 2.95% in regular hours. More than half of extended-session price variation comes from the jump component. Jiang, Likitapiwat and McInish (JFQA 2012, S&P 500, 2004 to 2008) report that a significant portion of the price change and price discovery occurs right after after-hours releases. Grégoire and Martineau (JAR 2022) find that after-hours moves happen mainly through quotes, and that about 20% of announcements have no after-hours trades.

No source gives the share of the total return reaction that falls before the open. The figures above are jump frequencies and variance shares, not return shares.

## Continuation after the open

- Christensen et al. trade the first post-announcement transaction and exit at 18:30. Average return per trade is 1.80% in trade prices, but 0.72% when paying the spread. With a 10-second delay it is 0.28%, which is insignificant. Trade-price returns fall from 2.30% (2008 to 2015) to 1.11% (2016 to 2020), and the BBO version flattens after 2016 and loses money with latency. These trades are in the extended session, not the regular open.
- The same paper finds "little evidence of elevated returns" at the next day's open.
- Martineau (Critical Finance Review 2022) reports that PEAD for large stocks has been absent since 2006. I could not read the primary text (the PDF came back as binary), so the sample and windows are unverified. A 2025 UCLA Anderson brief reports two accepted papers that argue drift persists. The debate turns on design choices.
- Chordia et al. (FAJ 2009) find drift concentrated in illiquid stocks, with costs absorbing 70 to 100% of long-short profit. This is secondary.

No primary-read source gives open-to-close or 1 to 60 day drift for S&P 500 names entered at the regular open.

## Execution costs

- After-hours quoted spreads are 58.1 bp after the close, against 8.4 bp in regular trading (Christensen et al.). These are not opening-auction spreads and should not be used as the open cost.
- A 2001 NYSE working paper finds the first-trade effective spread is lower than later trades at the open, with savings growing in firm size. It is dated.
- A 2026 study finds closing-auction price impact below continuous trading for all but Nasdaq microcaps. Opening-auction volume is much smaller than closing-auction volume.
- The local cost note's 7 bp default is a close-style assumption. It does not separately model an opening auction. The 15 bp cautious case is the better base for an open-auction fill, with sensitivity above it. Borrow at 0.5% to 3% a year is a larger drag than the round trip on a 60-day hold.

## Status of named sources

- Grégoire and Martineau (JAR 2022): abstract and excerpt read; not about the open.
- Martineau (CFR 2022): PDF unreadable; summary only.
- Jiang et al. (JFQA 2012): abstract read; full text not reached (DOI 10.1017/S002210901200049X).
- Berkman and Truong (JAR 2009): full text not read; only a secondhand citation of about -0.01% post-announcement return.
- Chan and Marsh (2024 overnight drift): Scribd body unavailable; the claim that extreme misses drift overnight is secondary.

Full notes with links and provenance tags are in `research_notes/Entry at the open after earnings/notes.md`.

**Implement: Do not treat first-open entry as a standalone edge for S&P 500 names; if it is tested, charge at least 15 bp round trip plus borrow, and flag the opening-auction cost as unmeasured.**
