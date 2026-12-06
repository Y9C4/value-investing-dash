# Q9: TF-IDF + L2 logistic regression vs SESTM

**Decision:** keep TF-IDF (1-2 gram) + L2 logistic regression as the main model. Add SESTM as a cheap second model: about 40 lines of numpy, and it uses the same splits. Compare the two, and their rank average, on walk-forward validation. Confidence: moderate that LR is at least competitive. **We found no peer-reviewed head-to-head of SESTM against TF-IDF + LR.** Confidence is high that SESTM is quick and safe to add.

## Evidence
- SESTM (Ke, Kelly & Xiu, NBER WP 26186; widely cited, not yet in a journal) is benchmarked only against **dictionaries** (LM, tf-idf weighted) and **RavenPack**. It beats both: one-day EW long-short returns of 33 bp vs 18 bp (RavenPack) vs 12 bp (LM). It was not compared with a supervised linear text classifier.
- Chen, Kelly & Xiu, "Expected Returns and Large Language Models" (working paper; slides: https://jacobslevycenter.wharton.upenn.edu/wp-content/uploads/2024/09/Kelly-WhartonJL.pdf). They fit ridge on LLM embeddings and compare it with SESTM, LM and word2vec. LLM embeddings win, the word-based methods trail, and **an ensemble of models beats the best single model**.
- Frankel, Jennings & Lee (2022, Mgmt Sci, https://doi.org/10.1287/mnsc.2021.4156): supervised ML on full bags of words beats dictionaries at explaining disclosure-date returns.
- Wang & Manning (2012, ACL, https://aclanthology.org/P12-2018/): naive-Bayes-like generative scoring wins on short snippets, while discriminative LR/SVM wins on longer documents. SESTM is close to a two-class multinomial naive Bayes on a screened vocabulary, with shrinkage toward neutral. 8-K press releases are long, which favours LR. SESTM has lower variance, which helps with our small sample: about 15-35k training filings per fold, against millions of articles in SESTM.
- Gentzkow, Kelly & Taddy (2019, JEL, "Text as Data", https://doi.org/10.1257/jel.20181020) recommend penalised linear models on word counts as the standard supervised baseline.
- SESTM's 2021 draft found that adding bigrams did not change performance. Use unigrams for SESTM.

## SESTM algorithm (Algorithms 1-3 of the paper)
Inputs: training filings with their AR labels y. Use the same banded training set as LR, so the two are comparable. The validation and test sets keep every filing.

0. **Tokens.** Lowercase; drop numbers and punctuation; remove stop words; lemmatise or stem. The paper removes proper nouns. For us, remove company names and tickers, or the model learns firm identity. Build a unigram count matrix D (n x m) with CountVectorizer.
1. **Screen.** k_j = number of filings containing word j. f_j = (number of filings containing j with y > 0) / k_j. Keep words with k_j >= kappa, where kappa is the q-quantile of the k_j distribution over the training vocabulary.
   The set S is the **top N** words by f_j (positive) plus the **bottom N** (negative). This is how the paper sets alpha+ and alpha-, so the 1/2 centre does not matter.
2. **Return ranks.** p_i = rank(y_i) / n over the training filings, with continuous AR, not its sign.
3. **Topic matrix.** Restrict counts to S. s_i = sum of those counts; drop filings with s_i = 0. Set d~_i = d_{i,S} / s_i (columns of D~, |S| x n), and W = [p; 1-p] (2 x n).
   Then O = D~ W' (W W')^-1, which is |S| x 2. Set negative entries to 0 and rescale each column to sum to 1, giving O+ and O-. Drop any word whose row is all zero.
4. **Score a new filing.** Take its counts d over S, with s = sum(d). If s = 0, p_hat = 0.5. Otherwise:
   p_hat = argmax over p in (0,1) of (1/s) * sum_j d_j * log(p O+_j + (1-p) O-_j) + lambda * log(p(1-p)).
   The objective is concave, so a vectorised grid over p in [0.001, 0.999] (step 0.001) or `scipy.optimize.minimize_scalar(bounds=...)` is enough.
5. **Tune** on a validation block. Loss = mean |p_hat - rank-normalised y|, the paper's L1 loss. The paper's grid is 45 combinations:
   - N in {25, 50, 100} words per side
   - kappa quantile in {0.86, 0.88, 0.90, 0.92, 0.94}
   - lambda in {1, 5, 10}

   The paper rolls 10 years of training, 5 years of validation and 1 year of test. For us, use the last ~25% of each training window as the validation block, then refit on the whole window with the chosen parameters.
6. **Signal.** Use p_hat in the same ranking and evaluation as LR's predicted probability.

Caveat: the paper's kappa quantiles were set on a vocabulary of about 40k English words. On a CountVectorizer vocabulary with a low min_df they mean a lower absolute count. If the selected words look noisy, widen the grid or use an absolute minimum filing count instead.

## Sources
- Ke, Kelly & Xiu, NBER WP 26186: https://www.nber.org/papers/w26186 (Appendix A, Algorithms 1-3; footnote 15 gives the grid). 2021 draft: https://par.nsf.gov/servlets/purl/10289824
- Other sources are linked inline above.
