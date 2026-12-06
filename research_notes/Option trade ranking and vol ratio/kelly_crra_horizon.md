# Ranking option trades with different hold lengths by Kelly growth and CRRA certainty equivalents

Setting: each candidate (trade type, hold h in trading days) has a discrete return distribution on capital at risk: nodes (w_i, R_i), i = 1..41, Σw_i = 1, R_i ≥ −1. The trader picks the size f (fraction of capital) separately. The current rule ranks by E[R] / (sd(R)·√h).

Numerical illustrations marked "[computed]" come from a short script run for these notes (scipy, exact optimisation over toy discrete distributions). They are not from the literature.

## 1. Kelly for a single bet with a discrete outcome distribution; should trades be ranked by g*/h?

### Takeaway
For one bet, the Kelly fraction is f* = argmax_f g(f), where g(f) = Σ w_i ln(1 + f·R_i). The function is concave and the problem is well posed for any discrete distribution, provided 1 + f·R_i > 0 at every node. Breiman's results say that maximising E log wealth maximises long-run growth and asymptotically minimises the time to reach a distant goal. Both statements are about rate per bet, so with bets of unequal length the natural comparison is growth per unit time, g*/h. The literature does this for bets of different frequency (Hsieh–Barmish–Gubner), but I found no source that treats ranking alternatives of different duration directly.

### Cited Findings
- Kelly (1956) showed that the utility log x "had some remarkable properties". Breiman (1961) elaborated and generalised them. — [Thorp 2006, ch. 9 in Handbook of Asset and Liability Management](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- General form: "find f to maximize g(f) = E ln(1 + f X) = ∫ ln(1 + f x) dP(x)". "We always need 1 + f x > 0 so ln(·) is defined". "The maximization problem is generally solvable because g(f) is concave." — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- g(f) = (1/n)E(log X_n) − (1/n)log X_0. For a fixed number of bets n, maximising g is therefore the same as maximising E log X_n. — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- Breiman's theorem as Thorp states it:
  - g(f) > 0 means X_n → ∞ a.s.; g(f) < 0 means X_n → 0 a.s.
  - The E log maximiser beats any "essentially different" strategy: X_n(Φ*)/X_n(Φ) → ∞ a.s.
  - "The expected time for the current capital X_n to reach any fixed preassigned goal C is, asymptotically, least with a strategy which maximizes E log X_n."
  - The expected number of bets to reach goal C with fixed fraction f is n(C, f) = (ln C)/g(f).

  — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- MacLean, Thorp & Ziemba list these good properties:
  - E log X asymptotically maximises the growth rate (Breiman 1961; Algoet & Cover 1988).
  - It asymptotically minimises the time to a goal (Breiman; Browne 1997a).
  - It asymptotically maximises median log X (Ethier).
  - It "never risks ruin" (Hakansson & Miller 1975).
  - It has an "optimal myopic policy": the bettor "does not have to consider prior nor subsequent investment opportunities" (Hakansson 1971; Mossin 1968 for power utility with independent investments).

  — [MacLean, Thorp & Ziemba, "Good and bad properties of the Kelly criterion"](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- Bad properties:
  - Bets "may be a large fraction of current wealth when the wager is favorable and the risk of loss is very small". Examples are a 64% wager on a horse race and a 74% futures bet.
  - Domination can take very long. With μ_A = 20% vs μ_B = 10% and σ_A = 20% vs σ_B = 10%, "it takes 157 years for A to beat B with 95% confidence".

  — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- Per-unit-time normalisation in the literature: Hsieh, Barmish & Gubner (2018) define the expected log growth of a bet held n periods as g_n(K) = (1/n)E[log(1 + K·X_n)]. The 1/n "is needed so that the comparison of performance for differing values of n is 'apples to apples'… we adjust the expected logarithmic growth to be on a per-period basis." They conjecture that g_n* does not increase with n when there are no transaction costs, for the same underlying process. — [Hsieh, Barmish & Gubner, "At What Frequency Should the Kelly Bettor Bet?", ACC 2018](https://arxiv.org/abs/1801.06737)
- Kelly applied to option trades, with a separate catastrophic-loss outcome. g = p·log(1 + γf) + q·log(1 − f) + r·log(1 − λf), with f* the root of a quadratic. On OptionVue credit-spread data, modelling the max-loss outcome cut f* from 0.552 to 0.458. The presenter notes that option plays resemble gambles: "fixed terms… a definite time horizon… a payoff settlement at expiration". — [Shonkwiler, "Kelly's Criterion for Option Investment" (Georgia Tech talk)](https://shenk.math.gatech.edu/OptionsClub/kellyOptionTalk1.pdf)
- Concurrent bets need joint optimisation. Thorp works through simultaneous bets with g(f1, f2) = p1·p2·ln(1 + f1 + f2) + …, and the optimal per-bet fraction falls when bets run at the same time (for example f* = m/(2(2c + m)) in his correlated example). — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)

### Inferences
- g*/h is the right score if freed capital is redeployed immediately into opportunities of similar quality. The long-run growth of a strategy that keeps repeating cycles of length h is then E[log growth per cycle]/h (a renewal-reward argument; I found no Kelly paper that states it for unequal durations). Under that assumption, ranking by g*/h is Breiman's "maximise growth rate" applied per unit time.
- g*/h needs only the 41 nodes plus a 1-D concave optimisation, so it is cheap. Scale invariance: if R becomes k·R, then f* becomes f*/k and g* is unchanged. So the score does not depend on how each structure normalises "capital at risk". This is what you want when the trader sizes separately.
- Single-bet f* overstates the right size when several PEAD positions are open at once (Thorp's simultaneous-bet result). This affects sizing more than ranking.

### Gaps
- I found no paper that directly derives the right criterion for picking one of several mutually exclusive bets with different durations. The per-unit-time argument is an inference from Breiman plus Hsieh et al.'s normalisation.
- I could not get the full texts of Kelly (1956), Breiman (1961) or Browne & Whitt (1996). Browne & Whitt ([Adv. Appl. Prob. 28(4):1145–1176, 1996](https://doi.org/10.2307/1428168)) cover Bayesian Kelly with unknown parameters and the "cost of learning" (abstract only). I could not check whether they discuss bet duration.

## 2. Fractional Kelly and its link to CRRA

### Takeaway
For lognormal assets, betting a fraction c of the Kelly bet gives exactly the same choice as power (CRRA) utility with relative risk aversion ρ = 1/c: half Kelly ↔ ρ = 2, quarter Kelly ↔ ρ = 4. For other distributions this is only an approximation, and its authors say so. Half Kelly keeps about 75% of the growth with half the volatility, and it also guards against overestimating the edge.

### Cited Findings
- "For the case of a stationary lognormal process and a given δ between 0 and 1 [the utility δw^δ, δ < 0] and α = 1/(1 − δ), they both will provide the same optimal portfolio when α is invested in the Kelly portfolio and 1 − α is invested in cash. This handy formula … is correct for lognormal investments and approximately correct for other distributed assets; see MacLean, Ziemba and Li (2005). For example, half Kelly is δ = −1 and quarter Kelly is δ = −3." "This formula does not apply more generally. For example, for coin tossing…" — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- Mapping to the usual notation: CRRA ρ = 1 − δ, so the Kelly fraction is α = 1/ρ. Ziemba restates it: "For lognormal investments α-fractional Kelly wagers are equivalent to the optimal bet obtained from using the concave risk averse, negative power utility function… For non lognormal assets this is an approximation (see MacLean, Ziemba and Li, 2005 and Thorp, 2010, 2011). For half Kelly (α = 1/2)… the utility function is −1/w." — [Ziemba, response to Samuelson's objections (LSE SRC DP 52)](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)
- Consistency check: the Good/Bad note gives quarter Kelly as δ = −3. Under ρ = 1 − δ that is ρ = 4, and its own formula α = 1/(1 − δ) gives α = 1/4, so the mapping α = 1/ρ holds throughout. — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- "Fractional Kelly … is simply a blend of Kelly and cash." With an i.i.d. process and a myopic policy (log or negative-power utility), "the result is fixed fraction betting, hence fractional Kelly includes all these policies." — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- In the continuous approximation, with f = c·f*, g(c·f*)/g(f*) = c(2 − c) and relative standard deviation = c. Half Kelly (c = 0.5) therefore gives 75% of the growth with half the sd. The time to reach V ≥ V0 at a given confidence falls to 1/3 of the full-Kelly time. — [Thorp 2006, eqs. 7.6](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- Estimation error is the practical case for fractional Kelly. With half Kelly, if the true edge is half the estimate, nothing is lost (g = 0.25 in units of m_e²/2s²). Full Kelly with the edge overestimated twofold gives g = 0. Betting 1.5× Kelly gives g = −0.75, "and we will be ruined". Lesson: "it is wise to assume m_t < m_e and to choose f < f_e*". — [Thorp 2006, §7.3](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- Samuelson reportedly said in private correspondence that half Kelly or u(w) = −1/w "explains the data better". Ziemba: "half Kelly is a toned down version of full Kelly that provides a lot more security". In the Ziemba–Hausch 700-bet simulation, half Kelly had "a 99% chance of not losing more than half the wealth versus only 91.6% for Kelly". — [Ziemba DP 52](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)
- Wikipedia's version uses the isoelastic utility u(x) = x^(1−1/k)/(1 − 1/k) for fractional Kelly k, which is ρ = 1/k. — [Wikipedia, Kelly criterion](https://en.wikipedia.org/wiki/Kelly_criterion)
- A recent paper argues that every fractional Kelly strategy can be obtained from a CLT-based risk measure. — [Hakobyan & Lototsky, arXiv 2503.17927](https://www.arxiv.org/pdf/2503.17927) (abstract-level only)

### Inferences
- [computed] Option payoffs are not lognormal, and the exact CRRA optimum departs from f*/ρ by about 5–10%:
  - Negatively skewed credit vertical (R = +0.33 w.p. 0.80, −0.4 w.p. 0.08, −1 w.p. 0.12): f* = 0.393, f*/2 = 0.197, exact ρ = 2 optimum = 0.214.
  - Positively skewed long call (R = −1 w.p. 0.5, +0.6 w.p. 0.25, +2 w.p. 0.15, +5 w.p. 0.10): f* = 0.185, f*/2 = 0.093, exact ρ = 2 optimum = 0.086.

  So "half Kelly" and "CRRA ρ = 2" are close but not the same for these payoffs. If the engine wants exact expected utility, it should optimise CRRA directly.
- [computed] Half Kelly kept 72–76% of g* on the toy distributions, close to Thorp's c(2 − c) = 0.75.

### Gaps
- I could not get the MacLean, Ziemba & Li (2005) paper itself ("Time to wealth goals in capital accumulation", Quantitative Finance), so I cannot quote its error bounds for non-lognormal assets.

## 3. Approximations: g* ≈ μ²/(2σ²), when Sharpe ranks like Kelly, and how skew breaks it

### Takeaway
To second order, g(f) ≈ fμ − f²σ²/2, so f* ≈ μ/σ² and g* ≈ μ²/(2σ²) = SR²/2. The growth rate per unit time is then ≈ ½·[μ/(σ√h)]², a monotone function of the current score E[R]/(sd·√h). The current rule is therefore the second-order Kelly-growth-per-day ranking. It diverges from exact Kelly when f*·R is not small: high per-trade Sharpe, a fat −100% node, strong skew or kurtosis. The Taylor series for ln(1 + x) also diverges for x > 1, which long calls with large upside nodes easily reach, so higher-moment corrections should be computed exactly, not by truncated series.

### Cited Findings
- Continuous-time limit: g∞(f) = r + f(m − r) − s²f²/2, f* = (m − r)/s², g∞(f*) = (m − r)²/(2s²) + r = S²/2 + r. "The maximum growth rate g∞(f*) depends, for fixed r, only on the Sharpe ratio." "In the continuous approximation, the Kelly investor appears to have the utility function U(s, m) = m − s²/2." — [Thorp 2006, eqs. 7.2–7.3](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- Thorp derives this by splitting the period into n steps and expanding: g(f) = r + f(m − r) − s²f²/2 + O(n^−1/2). The error term vanishes only as the steps shrink, so with finite step sizes the parabola is an approximation, "approximately parabolic in a neighborhood of f* and often in a range up to 0 ⩽ f ⩽ 2f*". — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- "The Kelly portfolio does not necessarily lie on the efficient frontier in a mean-variance model (Thorp, 1971)." — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- Samuelson (1970) showed that "there was an accurate log mean-log variance approximation to concave terminal utility if uncertainty is small and the distributions are compact; see also Ohlson (1975)… This is because a two term power expansion to E log will be accurate with compact distributions." — [Ziemba DP 52](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)
- Higher-moment expansion, with raw moments μ_k = E[R^k]:
  - E ln(1 + fR) = fμ − ½f²μ₂ + ⅓f³μ₃ − ¼f⁴μ₄ + …
  - First-order condition: μ − fμ₂ + f²μ₃ − f³μ₄ + … = 0
  - Skew-only root: f* ≈ μ/μ₂ + μ²μ₃/μ₂³ (negative μ₃ lowers f*; positive μ₃ raises it)

  — [Freeport Logbook, "Bet Sizing With Skewed Returns" (blog, not peer-reviewed)](https://freeportlogbook.substack.com/p/bet-sizing-with-skewed-returns)
- Secondary: "Leverage and Uncertainty" argues that convexity and downside skew reduce the simple Kelly fraction, and cites Thorp & Mizusawa's work on call options reaching better growth frontiers than the underlying when tails are fat. — [arXiv 1612.07194](https://arxiv.org/pdf/1612.07194) (seen only via search snippet; not verified in full text)
- Kelly's optimality condition "is highly sensitive to accurate estimates of the probabilities and investment payoffs", which motivates using options to limit estimation risk. — [Lillo, "Tackling estimation risk in Kelly investing using options", arXiv 2508.18868](https://arxiv.org/html/2508.18868v2) (abstract-level)

### Inferences
- Exact condition for the rankings to agree: under the quadratic approximation, g*/h = ½·(μ/(σ√h))², so the current score and approximate Kelly-per-day give identical orderings among candidates with μ > 0. Disagreement comes only from the cubic and higher terms, which have size roughly f*³·μ₃ ≈ (μ/σ²)³·μ₃. So they matter when the per-trade Sharpe is large or the skew is extreme.
- [computed] Two cases:
  - Large per-trade Sharpe. The credit vertical above has SR = 0.25 and skew −1.77. The approximation gives g* = 0.0315; exact g* = 0.0249, 21% lower. A same-Sharpe trade with positive skew would be overstated much less, so Sharpe ranking favours the short-premium trade over its true growth.
  - Small per-trade Sharpe. A long call and a credit spread, both with SR = 0.044 and skew +1.70 vs −1.96, gave exact g* = 0.00103 vs 0.00094 against an approximation of 0.00098 for both. That is a 10% spread, and the positive-skew trade ranks higher.
- Negative skew (credit verticals, R capped at +credit/width, loss down to −1) is overrated by Sharpe, and positive skew (long calls and puts) is underrated. The sign matches the expansion: the +⅓f³μ₃ term rewards positive raw third moment.
- Do not truncate the series in the engine. ln(1 + x) converges only for −1 < x ≤ 1, and f·R_i > 1 is plausible for long options (R_i of +5 or more) once f is above about 0.2. Compute Σ w_i ln(1 + f·R_i) exactly; with 41 nodes it costs nothing.

### Gaps
- I found no peer-reviewed source with a closed-form skew- and kurtosis-corrected Kelly for option payoffs. The expansion above is elementary calculus, sourced from a blog.

## 4. Comparing different holding periods: is g*/h the right normaliser?

### Takeaway
Log growth adds over time, so log growth per unit time (g/h) is the time-consistent rate for comparing horizons. Sharpe scales with √T only under i.i.d. returns (Lo 2002), and E[R]/(sd·√h) implicitly assumes that. Whether to divide by h at all depends on what limits the strategy. If capital is the binding constraint and is redeployed, use per-day growth. If opportunities are the constraint (one trade per earnings setup, spare capital), the total g per setup net of the opportunity cost of the capital tied up is more appropriate. The literature does not settle this for event-driven bets.

### Cited Findings
- In the diffusion limit, log(V(f)/V0) ~ N(M, S²) with M = g∞(f)·t and S² = Var(G∞(f))·t. Mean log growth is linear in t and its sd grows with √t. — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- Hsieh et al. normalise by 1/n so that bets held n periods are compared "on a per-period basis". Their Conjecture 1 says that without transaction costs, optimal per-period growth g_n* does not increase with n (holding longer without rebalancing does not help for the same process). They prove that under a "sufficient attractiveness" inequality a large-n bettor can match n = 1. — [Hsieh, Barmish & Gubner 2018](https://arxiv.org/abs/1801.06737)
- Lo (2002): annualising a monthly Sharpe ratio by √12 "is correct only under very special circumstances". Serial correlation can overstate annual Sharpe by up to 65%. — [Lo, "The Statistics of Sharpe Ratios", FAJ 2002](https://rpc.cfainstitute.org/research/financial-analysts-journal/2002/the-statistics-of-sharpe-ratios); [PDF copy](https://traders.studentorg.berkeley.edu/papers/The-Statistics-of-Sharpe-Ratios.pdf)
- Under i.i.d. returns and ignoring compounding, Sharpe(T) = √T·Sharpe(1). Lo approximates long-horizon returns as arithmetic sums, ignoring compounding. — [NCU working paper summarising Lo](https://www.mgt.ncu.edu.tw/~choup/sharpe.pdf)
- Opportunity cost of idle capital: Thorp's growth function includes the riskless rate on the uninvested part, g(f) = E ln(1 + r + f(X − r)). Comparisons are then "versus an investment compounding at a constant riskless rate r". — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- Myopic optimality (log, and power utility with independent bets) means the per-bet decision need not consider later opportunities. That holds for sizing given the bet. It does not address which of several mutually exclusive, differently long bets to take. — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)

### Inferences
- If the per-day return process for a given trade were i.i.d. with drift μ_d and vol σ_d, then g*(h) ≈ h·μ_d²/(2σ_d²). In that case g*/h does not depend on h and every hold length ties. Real PEAD drift is front-loaded and decays, and option theta and gamma make returns non-i.i.d. in h. So:
  - g*/h favours the h where cumulative drift per unit of variance peaks, typically a shorter hold.
  - Total g* favours longer holds as long as cumulative drift keeps growing faster than variance.

  These two choices can pick different h for the same trade.
- A general score covering both regimes is score(h) = max_f [ Σ w_i ln(1 + f·R_i(h)) − f·κ·h ], where κ is the per-day hurdle growth rate on the capital tied up:
  - κ = daily risk-free rate when capital is abundant (opportunity-constrained). This is close to total g.
  - κ = the typical g*/h of the trades you would otherwise fund when capital is scarce. This approximates the per-unit-time rule.

  This is my construction (a shadow-price argument), not from a cited source. Its tie to the renewal-reward view: maximising (g − κh) at κ equal to the achievable rate is the standard optimality condition for maximising a ratio g/h (Dinkelbach-style).
- For options the capital tied up is the premium (long options, debit verticals) or width minus credit (credit verticals). In every case that is the "capital at risk" R is measured on, so f·h is the right capital-time product to charge.
- The √h in the current score is the i.i.d. convention. Dividing E[R]/sd by √h equals dividing Sharpe² by h, which is the per-day Kelly approximation of section 3. It is consistent with g*/h, not with total g.

### Gaps
- I found no paper on choosing a holding period for event-driven option trades under Kelly or CRRA, and none applying renewal-reward or semi-Markov Kelly to bets of random duration. A targeted search returned only Hsieh et al.
- I could not retrieve Lo's exact serial-correlation multiplier formula.

## 5. The −100% outcome

### Takeaway
Under log utility, a node with R_i = −1 and w_i > 0 makes g(f) → −∞ as f → 1. So f* < 1 automatically, and more generally f* < 1/max_i(−R_i). Under CRRA with ρ > 1, utility is −∞ only at zero wealth. Wealth after the trade is 1 + f·R_i ≥ 1 − f > 0 for any f < 1, so total loss of the premium is a finite utility hit. It becomes infinite only if f = 1, that is, the entire bankroll is the premium. With ρ < 1, zero wealth has finite utility and CRRA would allow f = 1. ρ ≥ 1 therefore gives the built-in "never risk ruin" property.

### Cited Findings
- "We always need 1 + f x > 0 so ln(·) is defined." For even-money coin tossing, lim_{f→1−} g′(f) = −∞ and lim g(f) = −∞, so g has a unique interior maximum and a unique fc with g(fc) = 0, 0 < f* < fc < 1. — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- "The E log X bettor never risks ruin" (Hakansson & Miller 1975). — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)
- In the continuous-time limit, "the usual problems, with log(·) being undefined for negative arguments, have disappeared" and f > 1 becomes allowed. Diffusion-based formulas such as f* = μ/σ² therefore ignore the −1 bound that discrete option payoffs impose. — [Thorp 2006](https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf)
- A catastrophic-loss outcome (R = −λ, λ = 1.70 per unit of average loss) entered as its own node, r·log(1 − λf), lowered the credit-spread Kelly fraction from 55% to 46%. — [Shonkwiler](https://shenk.math.gatech.edu/OptionsClub/kellyOptionTalk1.pdf)
- Half Kelly corresponds to u = −1/w (ρ = 2), whose marginal utility "drops off as w²", which is "more conservative than log's w". — [Ziemba DP 52](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)

### Inferences
- CRRA: u(W) = W^(1−ρ)/(1−ρ) for ρ ≠ 1, and ln W for ρ = 1. Post-trade wealth per unit of capital is W_i = 1 + f·R_i, so the worst node gives W = 1 − f. For ρ > 1, u(1 − f) = −(1 − f)^(1−ρ)/(ρ − 1), which is finite for f < 1 and tends to −∞ as f → 1, faster for larger ρ. The first-order condition Σ w_i·R_i·(1 + f·R_i)^−ρ = 0 has the −1 node's term → −∞ as f → 1, so the CRRA optimum is interior and below the Kelly optimum.
- "Utility of total loss is −∞" applies to losing the whole bankroll, not the whole premium. With sizing as a fraction of capital, a −100% trade outcome is an ordinary, finite, heavily penalised node. No special-casing is needed beyond keeping f inside [0, 1/max(−R_i)).
- The 41 normal nodes are clipped at R = −1. The probability mass piled at −1 (all nodes below max loss) should stay in as a single node with the summed weight. It drives f* and the CRRA penalty, and dropping or smoothing it would overrate long premium.

### Gaps
- None material. The math is elementary. No source specific to option ranking discusses clipping quadrature nodes at max loss.

## 6. CRRA certainty equivalent per unit time at a given fraction, vs optimising f per trade; the engine formula

### Takeaway
Ranking by CE at one common fixed fraction f is not scale-free. Option structures have very different R scales (long-call sd ≈ 1.6 vs credit-spread sd ≈ 0.4 per unit at risk), so a common f overbets some candidates and underbets others, and the ranking then reflects the sizing mismatch rather than the trade. Optimising f per candidate, either under CRRA ρ or as fractional Kelly c·f*, gives a score invariant to how R is scaled. To second order this score orders candidates exactly like g*/h and like the current E[R]/(sd·√h). It adds exact handling of skew, kurtosis and the −1 node. Recommendation: per-candidate CRRA-optimised log certainty equivalent per trading day, with ρ = 2 (≈ half Kelly).

### Cited Findings
- Thorp and Whitley (1972) "show that different concave utility functions do indeed produce different optimal decisions". Samuelson's Objection 1: E log maximises only log utility. — [Ziemba DP 52](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)
- Samuelson's counterexample: with u(x) = x and Bernoulli trials (½ < p < 1), f = 1 maximises EU but f = 2p − 1 maximises E log X_N. It is a fallacy that almost-sure long-run dominance implies higher expected utility for any utility. — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf); [Samuelson 1979, J. Banking & Finance 3(4):305–307](https://econpapers.repec.org/RePEc:eee:jbfina:v:3:y:1979:i:4:p:305-307)
- Merton & Samuelson (1974): lim_{t→∞} E u(w_t) "is not an expected utility", so log-mean criteria are not consistent with expected utility. Luenberger (1993) answers that "a tail utility function involving the limits of total return must be equivalent to a log mean-variance criterion". — [Ziemba DP 52](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)
- Where the literature disagrees:
  - Kelly proponents (Thorp, Ziemba, MacLean) say that for long-term compounders "the good properties dominate the bad", while recommending fractional Kelly for security.
  - Samuelson rejects E log as a universal objective. Expected utility of terminal wealth with one's own ρ is his preferred alternative.

  Both camps converge in practice on fractional Kelly / CRRA ρ ≈ 2. — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf); [Ziemba DP 52](https://eprints.lse.ac.uk/119002/1/dp_52.pdf)
- For independent investments and power utility, the myopic per-bet decision is optimal (Mossin 1968; Hakansson 1971). Maximising per-trade CRRA utility is therefore consistent with multi-period CRRA under independence. — [MacLean, Thorp & Ziemba](https://www.stat.berkeley.edu/~aldous/157/Papers/Good_Bad_Kelly.pdf)

### Inferences
- [computed] Fixed-f CE flips rankings. A long call and a credit spread with identical Sharpe (0.044) had Kelly fractions 0.029 and 0.095. At a common f = 0.05, CE (ρ = 2) was −0.0023 for the call (overbet, above its f*) and +0.0005 for the spread. So the call is rejected because of the size, not the trade. Under per-candidate optimisation, the two are within 10% of each other (section 3).
- Per-candidate CRRA-optimised log-CE ≈ μ²/(2ρσ²) = g*/ρ to second order. Ranking by it is identical to ranking by g* (and by the current Sharpe-based score) up to third-order terms, for any ρ. The choice of ρ mostly affects sizing; it affects ranking only through skew and kurtosis, with higher ρ penalising the −1 node and negative skew more.
- A fixed fraction makes sense only if the trader truly sizes every candidate the same regardless of structure. Since sizing is separate, the scale-free per-candidate optimum is the consistent choice. If the trader's actual rule is "c × Kelly", score with g(c·f*), which ≈ c(2 − c)·g* and gives the same ordering as g* to second order.

### Engine formula (computable from the 41 weighted nodes)

Inputs: nodes (w_i, R_i) with Σw_i = 1, R_i ≥ −1 (all mass at or below max loss merged into one node at the floor). Hold h in trading days. Risk aversion ρ (default 2 ≈ half Kelly). Per-day hurdle κ (default 0, or the daily risk-free rate).

1. Reject the candidate if E[R] = Σ w_i·R_i ≤ κ·h, since the optimal f is then 0.
2. Domain: f ∈ [0, f_max), f_max = 1/max_i(−R_i). This equals 1 if any node sits at −1 with positive weight. If no R_i < 0, cap f_max at some large value, but that should not occur for options.
3. Log certainty-equivalent growth at fraction f:
   - CE_ρ(f) = (1/(1 − ρ))·ln Σ_i w_i·(1 + f·R_i)^(1−ρ) for ρ ≠ 1
   - CE_1(f) = Σ_i w_i·ln(1 + f·R_i) (Kelly)
   - For ρ = 2: CE_2(f) = −ln Σ_i w_i/(1 + f·R_i)
4. Optimal fraction: f_ρ maximises CE_ρ(f) − f·κ·h, that is, it solves the exact first-order condition Σ_i w_i·[R_i − κh·(1 + f·R_i)]·(1 + f·R_i)^(−ρ) = 0. With κ = 0 this is Σ_i w_i·R_i·(1 + f·R_i)^(−ρ) = 0. The objective is concave in f: the CRRA certainty equivalent is a concave, positively homogeneous functional for ρ > 0, and the log of a positive concave function is concave. The derivative is positive at f = 0 when E[R] > κh and tends to −∞ as f → f_max when a node sits at the floor, so bisection on [0, f_max) always converges.
5. Score (log certainty-equivalent growth per trading day, net of the hurdle):

   **S(trade, h) = [ CE_ρ(f_ρ) − f_ρ·κ·h ] / h**

   For ρ = 2 and κ = 0: **S = −ln( Σ_i w_i/(1 + f₂·R_i) ) / h**, where f₂ is the root of Σ_i w_i·R_i/(1 + f₂·R_i)² = 0.

   For each setup, pick the (trade, h) with the largest S, and take no trade if max S ≤ 0. Use the per-day form when capital is the binding constraint. If capital is abundant and each setup is a one-off, rank by the numerator CE_ρ(f_ρ) − f_ρ·κ·h without dividing by h, with κ = the per-day return the capital would otherwise earn.
6. Report f_ρ (or c·f* for the trader's chosen c) as the suggested size. The ranking does not depend on it.

Sanity checks:
- Under the quadratic approximation, S ≈ (1/(2ρ))·(E[R]/(sd·√h))². The current score is the second-order version of this formula.
- S is invariant to rescaling R. If R becomes k·R, then f_ρ becomes f_ρ/k.
- Setting ρ = 1 gives exact Kelly growth per day, g*/h.

### Gaps
- No empirical study found comparing the out-of-sample results of Sharpe-ranked vs Kelly- or CRRA-ranked selection of option structures.
- The choice of ρ (2 vs 4) and of κ is a preference and capital-constraint input. The literature offers half Kelly as the practitioner norm (Thorp, Ziemba) but no rule specific to options.
