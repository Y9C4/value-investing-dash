# Q7: 8-K/A amendments and filings with only Item 9.01

## Decision
Keep the default and exclude both.
- Drop every form type 8-K/A.
- Classify a filing by its items with 9.01 removed. A filing left with no items (9.01 only) is dropped. A filing with 9.01 plus one item counts as single-item.
- Merge 8-Ks from the same firm on the same filing date into one event, or drop them.

How sure: high. This is what the main 8-K papers do. It also avoids double-counting stale news.

## Evidence
- Lerman & Livnat (2010), footnote 4: "We do not examine amended disclosures by Forms 8-K/A, 10-K/A, 10-Q/A."
  - They count events "excluding item 9.01". 56% of filings are one item plus 9.01, and they treat these as single-event filings.
  - They merge 8-Ks from the same firm filed on the same date.
  - On its own, 9.01 drifts only +0.08% at 30 days.
- Ben-Rephael, Da, Easton & Israelsen (2022, TAR), Appendix A:
  - The first step of sample construction is "Raw 8-K filings excluding 8-K/A".
  - Single-item status is counted "excluding Item 9.01, which is a supplement", because 9.01 "always accompanies another item".
  - Filings that share a filing date or event date with another 8-K from the same firm are dropped.
- Why: most 8-K/As are late exhibits or corrections. The typical one is an 8-K/A for an Item 2.01 deal that adds the acquired firm's audited and pro forma financial statements up to 71 days later.
  - This news was already announced, so including it adds false day-0s to events that already happened.
  - The SEC requires amendments to be filed on 8-K/A, so the form type flag is enough to filter them: https://www.sec.gov/divisions/corpfin/guidance/8-kinterp

Optional robustness check, not needed for v1: keep any 8-K/A that adds a new substantive item absent from the original 8-K. These are rare.

## Sources
- Lerman & Livnat (2010), RAST 15(4). https://doi.org/10.1007/s11142-009-9114-7 . SSRN version: https://archive.nyu.edu/bitstream/2451/27579/2/SSRN-id1126816.pdf
- Ben-Rephael, Da, Easton, Israelsen (2022), TAR 97(5). https://www3.nd.edu/~zda/8k.pdf
