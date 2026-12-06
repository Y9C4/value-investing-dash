# Q2: Loughran-McDonald Master Dictionary, licence and download

**Decision:** use the dictionary for research and show only derived tone scores on the site. Credit LM 2011 and the SRAF page. Do not redistribute the CSV or the word lists (no public repo copy, no download link, no per-word display). Email the authors before any commercial use. Confidence: high on the terms as written, medium on whether a public non-commercial site counts as "academic research".

## Licence (primary source)
SRAF page (https://sraf.nd.edu/loughranmcdonald-master-dictionary/, "Updated: March, 2026"):
- "The dictionary/sentiment lists are free for use in academic research."
- "For commercial licenses, please contact us at loughranmcdonald@gmail.com".
- The page has no other terms: no open licence, no redistribution clause, no attribution clause. Copyright is University of Notre Dame.

The terms do not mention a public, non-commercial site that shows scores. Showing aggregate scores is not redistributing the lists. A site with no revenue sits nearest to "research use", but that is our reading, not a grant. If the site ever earns money (ads, subscriptions), or we are unsure, email the address above.

Citation to show: Loughran, T. and McDonald, B. (2011), "When Is a Liability Not a Liability? Textual Analysis, Dictionaries, and 10-Ks", *Journal of Finance* 66(1), 35-65, https://doi.org/10.1111/j.1540-6261.2010.01625.x. Data: https://sraf.nd.edu/loughranmcdonald-master-dictionary/

## Files (latest as of Dec 2026: the 1993-2025 edition)
Files listed on the page, all hosted on Google Drive:
- CSV `Loughran-McDonald_MasterDictionary_1993-2025.csv`: https://drive.google.com/file/d/1iq2RUf8qGFEAk1g8wQntP3habOnR3fXF/view?usp=sharing
- XLSX `Loughran-McDonald_MasterDictionary_1993-2025.xlsx`: https://docs.google.com/spreadsheets/d/1P3KtWuDyQT2Eu_VwTU3D2sEeQxR9dWCS/edit?usp=sharing&ouid=116301805707217204647&rtpof=true&sd=true
- Documentation: https://drive.google.com/file/d/1qMZ4WTDv9bq2iYOxmMP5h_JgdLb46z_h/view?usp=sharing
- Python loader: https://drive.google.com/file/d/18jbZ3o17PRI_s4xG9UslKnGMpnC1ZoLM/view?usp=sharing

There are no separate sentiment word-list files. The categories are columns of the master dictionary: Negative, Positive, Uncertainty, Litigious, Strong_Modal, Weak_Modal, Constraining, Complexity. A cell holds the year the word was added to the category, 0 if it was never in the category, and a negative year if it was later removed. **A word is in a list only if its value is > 0.**

## Programmatic download (tested 2026-12-05)
- Direct download of the CSV file (`drive.google.com/uc?export=download&id=1iq2RUf8...` or `drive.usercontent.google.com/download?id=...`) **failed**. It returned an HTML "Google Drive - Quota exceeded" page with HTTP 200, so check the content type and the header row.
- **Works:** a CSV export of the XLSX:
  `https://docs.google.com/spreadsheets/d/1P3KtWuDyQT2Eu_VwTU3D2sEeQxR9dWCS/export?format=csv`
  This returned text/csv, 6.4 MB and 86,553 rows. The header starts `Word,Seq_num,Word Count,...,Negative,Positive,Uncertainty,...`. 2,345 words are active Negative and 347 active Positive. sha256 `147cb24a1687ccde60363a0fa29c62be4097debcc698c01a83e51bb8a176dbb3`.
- The Drive IDs change with each annual edition. Fetch the file once, cache it privately (gitignored), and pin it by its hash. Do not fetch it on every request.
