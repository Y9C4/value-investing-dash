# Q2: Fixing in-sample overstatement in the max-Sharpe optimiser

Setup under review: long-only max-Sharpe, 10% position cap, about 500 S&P 500 stocks, about 3 years of daily returns (T = 756, so N/T = 0.66). Displayed: Sharpe 2.26, expected return 25.9%, versus index Sharpe 0.80 and return 16.4%.

Source caveat: the Jorion (1986) and Kan and Zhou (2007) PDFs returned Access Denied or 404, and the Bailey and Lopez de Prado PDF could not be read. Formulas marked [from memory] were not verified against a fetched primary source and must be checked before they go into code or user-facing text. Numbers marked [computed] are my own arithmetic from those formulas.

## Q1. Shrinking expected returns (Jorion, James-Stein, Michaud, Best and Grauer)

### Takeaway
Shrink the sample means toward a single common target (the global minimum-variance mean). Jorion's Bayes-Stein weight is about 0.50 for N = 500 whenever the true means are not distinguishable, and it does not depend on T under that null. Best and Grauer show why this matters: optimal weights move far more than risk or return when means move slightly.

### Cited Findings
- Best and Grauer (1991) find that with nonnegativity constraints, a very small change in one asset's mean pushed about half the securities out of the optimal portfolio, while expected return and standard deviation barely moved. Source: [Best and Grauer 1991, RFS, vol 4 no 2](https://econpapers.repec.org/RePEc:oup:rfinst:v:4:y:1991:i:2:p:315-42); the summary of its results is from a search snippet, not the full paper.
- A secondary source reports Chopra and Ziemba (1993) finding that errors in means are far more damaging than errors in variances. Source: [Frankfurt working paper, citing Chopra and Ziemba](https://publikationen.ub.uni-frankfurt.de/files/3690/182.pdf) (the fetch was blocked; this is from a search snippet).
- Jorion (1986) proposes an empirical Bayes-Stein estimator that shrinks means toward a common value and pulls the portfolio toward the minimum-variance portfolio. Source: [Jorion 1986, JFQA vol 21 no 3](https://econpapers.repec.org/RePEc:cup:jfinqa:v:21:y:1986:i:03:p:279-292_01) (abstract only). Later work reports mixed results for shrinkage: Chopra et al. (1993) and Jorion (1985, 1991) find gains, while Fletcher (1997) and Grauer and Hakansson (1995) do not. Source: [arXiv review 1811.08255](https://arxiv.org/pdf/1811.08255).
- Kan and Zhou (2007) show that plugging in sample estimates can give very poor out-of-sample performance, and that with parameter uncertainty the sample tangency portfolio is never optimal. Their three-fund rule dominates the two-fund rule. Source: [Kan and Zhou 2007, JFQA vol 42 no 3](https://ideas.repec.org/a/cup/jfinqa/v42y2007i03p621-656_00.html) (abstract only; the PDF was not readable).
- Jorion intensity [from memory]: phi = (N+2) / ((N+2) + T * D^2), where D^2 = (mu_hat - mu_g)' Sigma^-1 (mu_hat - mu_g), mu_g = (1' Sigma^-1 mu_hat) / (1' Sigma^-1 1) is the GMV mean, and the shrunk mean is (1 - phi) * mu_hat + phi * mu_g * 1. Not verified against the 1986 paper; the search confirmed only the general form (shrink toward the minimum-variance portfolio).
- James-Stein (1961) [from memory]: mu_js = m + (1 - (N-2) * sigma^2 / (T * ||xbar - m||^2)) * (xbar - m), with m the grand mean. Under the null of equal means, this weight is about 1 - (N-2)/N, which is close to full shrinkage for N = 500. Not verified by a fetched source.
- Michaud (1989) "error maximisation" and resampling [from memory]: no source fetched in this pass.

### Inferences
- Under the null that all true means are equal, E[T * D^2] is about N - 1, so E[phi] is about (N+2)/(2N+1). For N = 500 this is 502/1001 = 0.50 [computed]. For N = 300 it is 0.50 too. The intensity depends on N, not on T, under that null. T only matters through how much real dispersion in means the data show.
- For T = 756 daily observations, a 3-year sample gives a standard error on each stock's annual mean of about 25%/sqrt(3) = 14% for a 25%-volatility stock [computed]. The cross-section of sample means is therefore mostly noise, which is consistent with phi near 0.5. Illustration only: if the common mean were the index's 16.4%, a 25.9% stock mean would move to about 0.5 * 25.9 + 0.5 * 16.4 = 21.2% [computed].
- For T = 36 monthly observations, the sample covariance has rank 35 while N = 500. It cannot be inverted, so Jorion's formula must use a shrunk covariance (see Q2 below), not the raw sample covariance. Daily T = 756 is invertible but badly conditioned (N/T = 0.66).
- Simple James-Stein gives near-full shrinkage (about 99.6% toward the target) for N = 500. That is more aggressive than Jorion's 50% and is designed for mean-squared error of the means, not for portfolio Sharpe. For a demonstrator, Jorion's form is the better-cited choice for portfolio use.

### Gaps
- The exact Jorion 1986 formula and its sample-covariance scaling (the (M-1)/(M-N-2) form in the arXiv review) were not verified against the paper.
- Michaud resampling and its cost for N = 500 (many QPs) were not researched.

## Q2. Covariance shrinkage (Ledoit and Wolf 2003, 2004)

### Takeaway
Use Ledoit-Wolf linear shrinkage toward a scaled identity (or constant correlation) for the covariance. With N/T = 0.66 the raw sample covariance is poorly conditioned, and the optimiser is unlikely to handle that on its own. The 10% cap and long-only constraint help but do not replace it.

### Cited Findings
- Ledoit and Wolf (2004, JMVA vol 88): the sample covariance becomes ill-conditioned when p/n is not small, and inverting it magnifies estimation error. Their estimator is the asymptotically optimal linear combination of the sample covariance and the identity under quadratic loss, with a simple closed form and no distributional assumptions. Source: [Ledoit and Wolf 2004](https://econpapers.repec.org/RePEc:eee:jmvana:v:88:y:2004:i:2:p:365-411) and the [UZH PDF](https://www.uzh.ch/cmsssl/econ/dam/jcr:ffffffff-961c-1dd9-ffff-ffffceb83f14/wellCond.pdf) (search summary; PDF not fetched).
- Ledoit and Wolf later extended this to nonlinear eigenvalue shrinkage, which does better in simulations. Source: [arXiv 1207.5322](https://arxiv.org/abs/1207.5322v1).
- Jagannathan and Ma (2003, JF vol 58 no 4): imposing nonnegativity constraints is equivalent to shrinking the large covariance elements. Once the constraint is imposed, minimum-variance portfolios from the monthly sample covariance do as well as those from factor, shrinkage or daily-data covariance estimates. Source: [NBER w8922](https://nber.org/papers/w8922) and [Econpapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:58:y:2003:i:4:p:1651-1683).
- Marchenko-Pastur [computed, standard theory]: with c = N/T = 0.66, the eigenvalues of the sample correlation matrix for uncorrelated returns spread over (1 - sqrt(c))^2 to (1 + sqrt(c))^2, which is about 0.035 to 3.29. Real stock returns have a dominant market factor, so the spread is distorted further. Eigenvalues ranging over two orders of magnitude means the inverse is dominated by noise.

### Inferences
- The 10% cap is an upper bound, not a nonnegativity rule. Jagannathan and Ma's result is for nonnegativity, so it does not transfer exactly. The cap probably limits the damage, but it should not be relied on in place of covariance shrinkage. This is an inference, not a finding from the sources.
- The optimiser does not handle this on its own. Nothing in a plain sample-covariance max-Sharpe step regularises the inverse.
- A short change: a Ledoit-Wolf estimator (sklearn.covariance.LedoitWolf, if scikit-learn is already a dependency of python-api; I did not check the requirements file) or about 15 lines of the closed form. The shrinkage intensity is data-driven, so do not hard-code a value. I did not compute the intensity for this data, so I do not quote one.

### Gaps
- The constant-correlation target (Ledoit-Wolf 2003, JEF) was not verified from a source in this pass.
- The expected Ledoit-Wolf intensity for N = 500, T = 756 was not computed.

## Q3. 1/N benchmark (DeMiguel, Garlappi and Uppal 2009)

### Takeaway
None of 14 optimal-portfolio models beat 1/N consistently on Sharpe ratio, certainty equivalent or turnover. Display a 1/N benchmark beside the optimised portfolio.

### Cited Findings
- DeMiguel, Garlappi and Uppal (2009, RFS vol 22 no 5): none of the 14 models is consistently better than 1/N in Sharpe ratio, certainty-equivalent return or turnover across seven datasets. Source: [London Business School record](https://london.edu/faculty-and-research/academic-research/o/optimal-versus-naive-diversification-how-inefficient-is-the-1n-portfolio-strategy-p7805) and [RFS record](https://ideas.repec.org/a/oup/rfinst/v22y2009i5p1915-1953.html) (from search summaries, not the full paper).
- Same paper, calibrated to US equity: the estimation window the sample mean-variance strategy needs to beat 1/N is about 3,000 months for 25 assets and about 6,000 months for 50 assets. Source: [London Business School record](https://london.edu/faculty-and-research/academic-research/o/optimal-versus-naive-diversification-how-inefficient-is-the-1n-portfolio-strategy-p7805) (search summary).
- Later work (Li 2016; a 2023 JFQA paper on 1/N under factor conditions) disputes parts of this, so the result is strong but not uncontested. Source: [JFQA 2023 PDF](https://resolve.cambridge.org/core/services/aop-cambridge-core/content/view/4969319F5B1F3E350FB7FC8A73BA9F65/S0022109023001175a.pdf/why-naive-dollar-1n-dollar-diversification-is-not-so-naive-and-how-to-beat-it.pdf) (search summary).

### Inferences
- With N = 500 and T = 756, the sample rule needs thousands of months to beat 1/N, so 1/N is the right baseline to show. Showing it is a cheap, honest comparison.

### Gaps
- The 1/N Sharpe for this specific universe was not computed.

## Q4. Estimating out-of-sample Sharpe (Kan and Zhou, Jobson-Korkie, Bailey and Lopez de Prado)

### Takeaway
A single precise out-of-sample haircut is not justified by the sources I could read. The defensible display is a sampling-error band on the in-sample Sharpe plus a luck benchmark for a best-of-N search. Both use closed forms I could check.

### Cited Findings
- Bailey and Lopez de Prado (2014, JPM vol 40 no 5), the Deflated Sharpe Ratio: corrects for selection bias across trials and non-normality. Source: [SSRN 2460551](https://papers.ssrn.com/abstract=2460551) (abstract only).
- Expected maximum Sharpe from N trials [from memory, via a library implementation citing the 2014 paper]: E[max SR] is about sigma_SR * [(1 - gamma) * Phi^-1(1 - 1/N) + gamma * Phi^-1(1 - 1/(N e))], with gamma the Euler-Mascheroni constant. Source: [endgame sharpe.py](https://endgame-ml.readthedocs.io/en/latest/_modules/endgame/utils/sharpe.html) (search summary). I did not verify the formula against the paper.
- Kan and Zhou (2007): see Q1 for the findings.
- Jobson-Korkie and the Memmel (2003) correction: not researched in this pass.

### Inferences (computed)
- Sampling error on an annualised Sharpe over T years (Lo 2002 [from memory]): SE = sqrt((1 + SR^2 / 2) / T_years). For the optimised portfolio, SR = 2.26 and T = 3: SE = sqrt((1 + 2.554) / 3) = 1.09, so the 95% band is about 0.13 to 4.39. For the index, SR = 0.80: SE = 0.66, band about -0.50 to 2.10. This understates the error for the optimised portfolio, because the optimisation step adds its own selection error.
- Best-of-500 luck benchmark: with 500 zero-skill strategies over 3 years, sigma_SR = sqrt(1/3) = 0.577. E[max SR] = 0.577 * [0.423 * 2.878 + 0.577 * 3.18] = 0.577 * 3.05 = 1.76. So a Sharpe of about 1.8 is what luck alone yields for the best of 500 independent zero-skill strategies over 3 years. Illustrative: the optimiser is not literally a best-of-500 pick, but it searches a 500-dimensional space.
- Haircut: I cannot justify a single numeric multiplier from the sources read. Do not display a haircut number. Show the band and the luck benchmark instead.

### Gaps
- Exact Kan-Zhou out-of-sample expected Sharpe expression was not retrieved (the PDF returned 404).
- The Bailey and Lopez de Prado PSR standard error formula was not verified.

## Q5. Black-Litterman and resampled efficiency

### Takeaway
For a demonstrator, neither is worth the change. Shrinkage on the means and covariance plus the 10% cap, with a 1/N benchmark, covers the main issue. Michaud resampling is expensive (many QPs) and Black-Litterman needs a market prior and view confidences the site does not have.

### Cited Findings
- Best and Grauer (1991): sensitivity of weights to means (see Q1). This is the core reason resampling and BL exist, and shrinking the means addresses the same problem more cheaply.

### Inferences
- Shrinkage plus constraints plus a benchmark is enough for this scope.

### Gaps
- No Black-Litterman or Michaud sources were retrieved in this pass.

## Q6. Using the valuation signal as expected return

### Takeaway
Using a signal with IC about 0.03 as a direct expected return is not defensible. Under the standard Grinold and Kahn framework, the alpha implied by an IC of 0.03 is a fraction of a percent to about a percent per year, not 25.9%.

### Cited Findings
- Grinold and Kahn's fundamental law, IR = IC * sqrt(breadth), and its transfer-coefficient version IR = TC * IC * sqrt(breadth). Source: [Grinold and Kahn, technical appendix (CFA Institute)](https://www.cfainstitute.org/-/media/documents/support/programs/cfa/technical-append-to-analysis-of-active-portfolio-mgmt.pdf); the search did not return the alpha formula itself.
- Alpha form [from memory, Grinold and Kahn]: alpha_i = IC * sigma_i * z_i, with z_i the standardised signal score. Not verified from a fetched source.

### Inferences (computed)
- With IC = 0.03, sigma_i = 30% and z_i = 1: alpha about 0.9% per year. With z_i = 2 at the tail: about 1.8%. Neither is near 25.9%, so the 25.9% figure is not supported by the signal's own forecasting power.
- Defensible option: replace the sample mean with mu_i = mu_g + IC * sigma_i * z_i, with IC stated and its out-of-sample estimate shown. This uses the signal only as far as its measured skill allows.

### Gaps
- The Grinold alpha formula was not verified from a fetched source.
- Whether IC = 0.03 is significantly different from zero for this universe was not tested.

## Recommended rule (one concrete rule)

### Takeaway
Use a Ledoit-Wolf covariance, shrink the means toward the GMV mean with Jorion's intensity, keep the 10% cap, and display 1/N and a sampling-error band beside the result.

### Cited Findings
- Covariance: Ledoit-Wolf (2004) linear shrinkage toward identity, data-driven intensity (see Q2).
- Means: Jorion intensity toward the GMV mean (see Q1).
- Benchmark: DeMiguel et al. (2009) 1/N (see Q3).
- Luck and error band: Lo (2002) SE and the best-of-N expected maximum (see Q4).

### Inferences (the rule)
- Shrinkage target for means: the scalar GMV mean mu_g = (1' Sigma^-1 mu_hat) / (1' Sigma^-1 1), computed with the shrunk Sigma.
- Intensity: phi = (N+2) / ((N+2) + T * D^2), D^2 = (mu_hat - mu_g)' Sigma^-1 (mu_hat - mu_g), shrunk mu = (1 - phi) * mu_hat + phi * mu_g * 1.
- For N = 500, T = 756 (daily, 3 years): under the no-difference null, E[phi] = 502/1001 = 0.50. The 25.9% stock mean would move about halfway toward the common mean. Under real dispersion, phi falls below 0.5.
- For T = 36 monthly observations: the raw covariance is singular (rank 35 < 500). Shrunk Sigma is required before computing D^2.
- Display text (draft, for the optimiser output):
  "In-sample estimate on about 3 years of daily returns for about 500 stocks. The Sharpe of 2.26 is in-sample and optimistic. Sampling error on a 3-year Sharpe is about plus or minus 1.1 (95% range about 0.1 to 4.4). Zero-skill stocks chosen from 500 would show a best Sharpe near 1.8 by chance. Equal-weight (1/N) benchmark: [computed value]. Expected returns are shrunk about halfway toward the portfolio's average mean and are not forecasts."

### Gaps
- The 1/N Sharpe, the Ledoit-Wolf intensity, and the Jorion intensity for the actual data were not computed; they must be computed in code, not quoted from this note.
- Several formulas are [from memory] and must be checked against the primary papers before use.
- Walk-forward out-of-sample backtest (rolling 3-year fit, next quarter test) would be the strongest display but is a larger change; not researched in depth.
