# Performance measures for ranking skewed / option-like single-trade return distributions (Sharpe, Sortino, Omega, Leland alpha, Stutzer, MPPM, generalised Sharpe)

Setting: each candidate trade has a known discrete distribution of R (return on capital at risk), 41 weighted nodes, floored at −1. The current proposal ranks by E[R]/(sd(R)·sqrt(h)). Throughout, "static manipulation" means changing the shape of one period's distribution. That is the channel that matters here, because the engine computes model moments exactly and has no estimated track record. "Dynamic manipulation" means re-levering based on realised history, and it does not apply to ranking one trade.

## Q1. What Goetzmann, Ingersoll, Spiegel & Welch (GISW) show about Sharpe and options; MPPM axioms, formula, ρ, annualisation

### Takeaway
Among static distributions, the one that maximises Sharpe has a truncated right tail and a fat left tail. In practice that means selling OTM calls and OTM puts, and one or two near-the-money options capture most of the possible gain. MPPM is the only family that survives GISW's three axioms: Θ = (1/((1−ρ)Δt))·ln((1/T)Σ[(1+r_t)/(1+r_ft)]^(1−ρ)). Here Δt is the period length in years, so Θ is an annualised, continuously compounded certainty-equivalent excess return. ρ is calibrated so that the benchmark is optimal: about 2–4 for the CRSP market, and they use 3.

### Cited Findings
**Sharpe manipulation (static)**
- GISW, earlier NBER version: "the best static manipulated strategy has a truncated right tail and a fat left tail. The optimal strategy involves selling out-of-the-money calls and selling out-of-the-money puts in an uneven ratio that insures a regular return from writing options and a large exposure to extreme negative events." — [GISW, "Sharpening Sharpe Ratios", NBER WP 9116 (2002)](https://www.nber.org/papers/w9116.pdf)
- Numerical example with r=5%, μ=15%, σ=15%, T=1. The stock's Sharpe is 0.631. Selling 0.843 calls struck at 1.0098 raises it to 0.731. Two strikes raise it to 0.743 (κ=−2.58 puts at K=0.88, i.e. selling 2.58 puts, plus selling η=0.77 calls at H=1.12). The complete-market maximum is 0.748. So "86% of the total possible increase in the Sharpe ratio can be achieved with one option contract and 96% … with just two". Covered-call writing is the special case κ=0, η=1. — [NBER WP 9116](https://www.nber.org/papers/w9116.pdf)
- The result is "not critically sensitive to the exact value of the strike price". A call 5% ITM or OTM still gives a Sharpe of 0.716 or 0.694. — [NBER WP 9116](https://www.nber.org/papers/w9116.pdf)
- Earlier work cited there: Spurgin (2001) "shows that managers can improve their expected Sharpe ratio by selling off the upper end of the potential return distribution". Bernardo & Ledoit (2000) show "Sharpe ratios are particularly misleading when the shape of the return distribution is far from normal". Henriksson & Merton (1981) and Dybvig & Ingersoll (1982) show that non-linear payoffs limit the use of Sharpe. — [NBER WP 9116](https://www.nber.org/papers/w9116.pdf)
- Complete-market maximum-Sharpe portfolio: x_i^MSR = x̄^MSR·[1 + (1 − p̂_i/p_i)/S²_MSR], with S_MSR = [Σ p̂_i²/p_i − 1]^(1/2), where p and p̂ are the true and risk-neutral probabilities. "Lhabitant (2000) shows how using just a couple of options can generate seemingly impressive values." The text says "the MSRP has bounded returns" because Sharpe penalises very high returns. — [GISW, Yale ICF working paper 2471 (2006 version of RFS 2007)](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Estimation-based manipulation (fund context): selling one OTM option in month 1 and then holding T-bills gives, whenever the option expires worthless, zero sd, positive excess return and an infinite Sharpe, so E[estimated Sharpe] = ∞. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Measures shown manipulable: Sharpe, Jensen's alpha, Treynor, Appraisal ratio, the generalised (Leland-type) alpha, Sortino, the Van der Meer–Plantinga–Forsey upside-potential ratio, Henriksson–Merton and Treynor–Mazuy. "In every case, the manipulations … generate statistically and economically significant 'better' portfolio scores even though all of the simulated trades can be carried out by an uninformed investor." — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Dynamic Sharpe manipulation with ATM synthetic forwards (leverage capped at 0.5–1.5): the measured Sharpe beat the market's 82.6% of the time, and still almost 75% of the time with 20% round-trip costs. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)

**MPPM axioms and derivation**
- The three properties: "(1) The score's value should not depend upon the portfolio's dollar value. (2) An uninformed investor cannot expect to enhance his estimated score by deviating from the benchmark portfolio. At the same time informed investors should be able to produce higher scoring portfolios and can always do so by taking advantage of arbitrage opportunities. (3) The measure should be consistent with standard financial market equilibrium conditions." — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
  - Note: some secondary summaries list four properties, and the four-property version is the "(1) increasing, (2) concave, (3) time separable, (4) power form" restatement. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf); [search note on Bohrium summary](https://www.bohrium.com/paper-details/portfolio-performance-manipulation-and-manipulation-proof-performance-measures/811966434757312514-8361)
- The axioms imply the score must be "(1) increasing in returns (to recognize arbitrage opportunities), (2) concave (to avoid increasing the score via simple leverage or adding unpriced risk), (3) time separable to prevent dynamic manipulation … and (4) have a power form to be consistent with an economic equilibrium". — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Ruling out dynamic manipulation requires strong utility independence, which in turn requires an additive form Θ̂ = Υ((1/T)Σθ_t(r_t,s_t)). Concavity is "necessary (and sufficient) if we want to rate as better the less risky (in a Rothschild-Stiglitz sense) of two portfolios with the same average return". Power form is needed because returns, not dollars, are scored (wealth independence), and because of Rubinstein (1976) and He & Leland (1993). — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)

**Formula, ρ and annualisation**
- Eq. (18): Θ̂ = (1/((1−ρ)Δt))·ln((1/T)Σ_t[(1+r_ft)^(−1)(1+r_ft+x_t)]^(1−ρ)), where r_ft and x_t are per-period (not annualised) rates. "We have transformed the measure … so that Θ̂ can be interpreted as the annualized continuously-compounded excess return certainty equivalent of the portfolio. That is, a risk-free portfolio earning exp[ln(1+r_ft)+Θ̂Δt] each period would also have a measured performance of Θ̂." Δt is "the length of time between observations". — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- ρ for a lognormal benchmark: ρ = (ln E[1+r_f+x_b] − ln(1+r_f)) / Var[ln(1+r_f+x_b)]. "Historically this number is about 2 to 4 for the CRSP value-weighted market portfolio … We have used a relative risk aversion of 3." In footnote 23, ρ of 2–4 corresponds to "leveraged positions of 1.5 down to 0.75". — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- MPPM is not the same as power utility of terminal wealth, Π(1+r_t)^(1−ρ). Terminal-wealth utility is a valid MPPM but always ranks the largest accumulation best. — [GISW 2006, fn 22](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Results: the Sharpe-manipulated portfolio beat the market on Sharpe 82.6% of the time (significantly 20.4%). On MPPM it beat the market only 46.3% of the time, significantly 0.4%, and averaged 96 bp below the market on a certainty-equivalent basis. Other manipulated portfolios underperformed by 87–126 bp on MPPM, with similar results at ρ=2 and ρ=4. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Worked example: returns −.10, .05, .17, −.02 with r_f=.01 give Θ̂ = 1.036 at ρ=2 and 1.109 at ρ=3 (as printed in the paper). — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Published version: Review of Financial Studies 20(5), 1503–1546 (2007). — [IDEAS](https://ideas.repec.org/a/oup/rfinst/v20y2007i5p1503-1546.html)

### Inferences
- **Credit verticals fit the Sharpe maximiser's shape.** For a single trade, the GISW maximal-Sharpe shape (capped upside, fat left tail) is the shape of a credit vertical: max gain = credit, max loss = width − credit. So E[R]/sd(R) tilts toward credit spreads and short-premium structures. On top of that, the engine's realised/implied vol ratio of about 0.9 gives premium selling positive model expectancy, which Sharpe then rewards with no tail penalty.
- **Annualising over hold lengths.** For a hold of h trading days, set Δt = h/252 and T = 1, and take the expectation over the 41 nodes: Θ_h = (252/((1−ρ)h))·ln Σ_i w_i[(1+r_i)/(1+r_f)^(h/252)]^(1−ρ). This puts holds of 1–60 days on a common per-year certainty-equivalent scale. It implicitly assumes capital is redeployed at the same quality after the trade ends, the same assumption behind √h scaling of Sharpe.
- **Small-risk expansion (standard Taylor expansion, not from GISW).** Per period, the CE excess return ≈ E[x] − (ρ/2)Var[x] + (ρ(ρ+1)/6)·m₃ − …, where m₃ is the third central moment. So MPPM rewards positive skew, and the skew weight grows with ρ. Unlike Sharpe, it is not scale-invariant: doubling exposure more than doubles the variance penalty. That is axiom (2)'s "no reward for leverage".
- **GISW's worked-example Θ values look inconsistent with eq. (18).** Θ̂ = 1.036 is not a plausible annualised CE excess return for those inputs, so either Δt or a typo is involved. Re-derive the numbers yourself rather than copying them as a unit test.

### Gaps
- I could not open the RFS 2007 published text. All quotes come from the March 2006 Yale working paper, so wording or numbering may differ slightly from the published version.
- Bacon, *Practical Portfolio Performance Measurement*, was not checked for its MPPM treatment.

## Q2. Which measures can be gamed by selling options, and which resist

### Takeaway
- **Gamed:**
  - Sharpe: rewards selling OTM calls and puts.
  - Sortino and upside-potential ratios: gamed in the opposite direction, by lottery-like long OTM calls.
  - Omega: theoretically unsound. It violates second-order stochastic dominance and is mostly driven by the mean.
- **Resistant in the static sense:**
  - Concave power-utility measures: MPPM, Leland's alpha with a correctly matched kernel, and the closely related Stutzer index and Hodges/Černý generalised Sharpe ratios.
  - GISW show that even the Leland-type generalised alpha can be gamed dynamically. That channel does not matter for ranking a single trade.

### Cited Findings
**Sortino / upside potential (VPF)**
- Definitions: D = E[x]/(E[min(x−x̲,0)²])^(1/2) and U = E[max(x−x̲,0)]/(E[min(x−x̲,0)²])^(1/2). The minimum acceptable return x̲ is commonly 0. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- These measures "avoid the problem inherent in the Sharpe ratio of penalizing very good outcomes, [but] do this too well so that the highest possible returns are sought in lieu of all others". The maximisers hold the max-Sharpe portfolio plus "an extra very large investment in the state security for the state with the highest market return". — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Numbers: the market's annualised Sortino and VPF are 1.00 and 2.86, and the optimised portfolios score about 2.8 and 6.0–6.2. Yet the maximal-Sortino and maximal-VPF portfolios "have Sharpe ratios that are less than a tenth that of the market". Holding ATM index calls each month gives Sortino 1.20 and VPF 3.68. 10% OTM calls give 1.79 and 5.10: "the further out-of-the-money the better". — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Using the portfolio mean as the Sortino target turns the denominator into the semi-standard deviation. The mean should not be used as the VPF target, because VPF is then invariant to shifting the whole distribution upward. — [GISW 2006, fn 12](https://repec.som.yale.edu/icfpub/publications/2471.pdf)

**Omega (Keating & Shadwick 2002) and the Farinelli–Tibiletti family**
- Omega_p(τ) = E[r−τ | r>τ]·(1−F(τ)) / (E[τ−r | r≤τ]·F(τ)), i.e. upper over lower first partial moment at threshold τ. It equals the ratio of the expected (under P) payoff of a call to that of a put struck at τ (Kazemi et al. 2004; Bertrand & Prigent 2011). It follows Bernardo & Ledoit (2000). — [Caporin, Costola, Jannin & Maillet, "On the (Ab)Use of Omega?" (2017 preprint)](https://research.unipd.it/retrieve/e14fb26a-69a1-3de1-e053-1705fe0ac030/MCMCGJBM_Omega.pdf); [IDEAS listing](https://ideas.repec.org/p/ven/wpaper/201502.html)
- Caporin et al. find that Omega "is inconsistent with the Second-order Stochastic Dominance criterion", that its trade-off "may be essentially influenced by the mean return", and that "two densities with (almost) the same means can share identical Omega measures, even when the risk related to one asset is obviously higher". So Omega "may, in some cases, overvalue performance and simply disregard risk". With τ below the mean the choice favours the safer asset, and with τ above it the riskier one. Empirically, Omega and Sharpe rankings are very similar, consistent with Eling & Schuhmacher (2007). — [Caporin et al.](https://research.unipd.it/retrieve/e14fb26a-69a1-3de1-e053-1705fe0ac030/MCMCGJBM_Omega.pdf)
- Farinelli & Tibiletti (2008) propose a generalised one-sided ratio built on one-sided moments of a chosen order, with Omega and the Upside Potential Ratio as special cases. The ranking depends on the moment orders chosen. — [Farinelli & Tibiletti, EJOR 185(3) 1542–1547](https://ideas.repec.org/a/eee/ejores/v185y2008i3p1542-1547.html)

**Leland (1999) alpha**
- Generalised alpha: α_p = x̄_p − B_p·x̄_m, with B_p = Cov[u′(1+r_f+x_m), x_p] / Cov[u′(1+r_f+x_m), x_m]. "Ingersoll (1987) and Leland (1999) suggest using a power utility function where u′(1+r_f+x_m) = (1+r_f+x_m)^(−ρ) with ρ = [ln E(1+r_f+x_m) − ln(1+r_f)]/Var[ln(1+r_f+x_m)]." It "gives a correct measure of mispricing assuming that the representative utility function is correctly matched to the market portfolio … But this … only applies to single-period or static manipulation." Dynamic re-levering can still create a spurious alpha. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Leland's abstract: CAPM alpha misstates value added when returns are non-normal, and it underrates positively skewed, downside-limiting strategies. With the modified beta, "the resulting alphas of all fairly priced options and/or dynamic strategies will be zero". — [Leland, FAJ 55(1) 27–36 (1999), search summary of abstract](https://econpapers.repec.org/RePEc:taf:ufajxx:v:55:y:1999:i:1:p:27-36); [CFA Institute page](https://rpc.cfainstitute.org/research/financial-analysts-journal/1999/beyond-meanvariance-performance-measurement-in-a-nonsymmetrical-world-corrected)
- Applied form: A_p = E(r_p) − B_p[E(r_m) − r_f] − r_f. For the CBOE BXM buy-write index, one study reports a Leland alpha of 2.81%/yr. Another covered-call study finds Leland's alpha "typically significantly smaller than the risk premium" from volatility. — [Kekki thesis, Univ. of Vaasa](https://osuva.uwasa.fi/server/api/core/bitstreams/5f2058e5-6be4-4692-a576-d3d43fd8bceb/content); [Amenc & Martellini EDHEC 2003 (B_i definition)](http://www.performance-measurement.org/AmencMartellini2003.pdf)

**Stutzer (2000) index**
- Stutzer's own exposition: rank by the expected power utility index U(γ) = −(1/T)Σ((1+R_t^fund)/(1+R_bt))^(−γ). "Associate each fund with its own different level of γ, called γ_max, that maximizes the size of its U(γ). If a fund's γ_max is positive, then the higher the value of U(γ_max), the faster the fund's underperformance probabilities decay toward zero … at a rate of −log[−U(γ_max)]." Morningstar's MRAR(γ) ranks identically to U(γ) at fixed γ (γ=2 for Morningstar). — [Stutzer, "The Ratings Game"](https://gfs.fields.utoronto.ca/programs/cim/financial_math/ifid/personal_risk/02-03/RatingsGame.pdf)
- Under normal returns with the riskless benchmark, the index ranks portfolios the same way as Sharpe. For non-normal returns it "favorably weights positively skewed returns". — [CFA Institute FAJ 56(3) 52–61 abstract](https://rpc.cfainstitute.org/research/financial-analysts-journal/2000/a-portfolio-performance-index)

**Generalised Sharpe ratios (Hodges 1998; Černý 2003): scale-free and skew-consistent**
- CARA case (Hodges): ½h_E² = −ln(min_θ E[e^(θX)]). This equals Sharpe²/2 exactly when X is normal, and Hodges uses it to define the GSR for any distribution. — [Černý (2003), Review of Finance 7(2) 191–233, accepted version](https://openaccess.city.ac.uk/id/eprint/16294/1/Generalised%20Sharpe%20Ratios.pdf)
- CRRA case: Černý defines h_γ² from min_λ E[(1+λX)^(1−γ)] for γ>1. The log case is h₁² = e^(2·max_λ E[ln(1+λX)]) − 1. These "provide a scale-free measure of risk which behaves like the standard Sharpe Ratio for excess returns with small dispersion" and "unlike the standard Sharpe Ratio … provide a consistent ranking of investment opportunities when asset returns are highly skewed". — [Černý 2003](https://openaccess.city.ac.uk/id/eprint/16294/1/Generalised%20Sharpe%20Ratios.pdf)
- Černý gives a Sharpe non-monotonicity example: asset A has a higher Sharpe (1.0) than "the unambiguously more attractive asset B (SR of 0.8)", because quadratic utility passes its bliss point. — [Černý 2003](https://openaccess.city.ac.uk/id/eprint/16294/1/Generalised%20Sharpe%20Ratios.pdf)
- Zakamouline & Koekebakker (2009) justify the Hodges GSR from expected utility. They give nonparametric and parametric estimators and an approximate skew-adjusted Sharpe ratio. — [JBF 33(7) 1242–1254](https://econpapers.repec.org/RePEc:eee:jbfina:v:33:y:2009:i:7:p:1242-1254); [EFMA 2007 WP](https://www.efmaefm.org/0EFMAMEETINGS/EFMA%20ANNUAL%20MEETINGS/2007-Austria/papers/0385.pdf)

### Inferences
- **Mapping to the four structures:**
  - Sharpe favours credit verticals and short premium.
  - Sortino/UPR favour far-OTM long calls/puts (lottery tickets).
  - Omega(τ=0) = 1 + E[R]/E[R⁻] penalises losses only linearly, so it barely separates a frequent-small-win/rare-total-loss credit spread from a symmetric bet with the same mean. Per Caporin et al., it behaves close to a mean ranking.
  - None of these three is safe for choosing across structures with opposite skew.
- **Stutzer is MPPM with a per-candidate ρ (algebra from the formulas above).** With ρ = 1+γ, −ln E[ratio^(−γ)] = (ρ−1)·Δt·Θ_ρ, so the Stutzer index = max over ρ>1 of (ρ−1)·Δt·Θ_ρ. Because ρ is chosen per candidate rather than fixed, Stutzer is not a single expected-utility ranking, and GISW's proof that MPPM resists manipulation does not carry over to it directly.
- **Size-optimised MPPM equals a CRRA GSR (my derivation, consistent with Černý's definitions and checked against the normal small-dispersion limit).** For trade excess return X and position fraction λ, max_λ Θ(λ) = ln(1+h_ρ²)/(2ρΔt), where 1+h_ρ² = (min_λ E[(1+λX)^(1−ρ)])^(2ρ/(1−ρ)) for ρ>1. Check: with normal X and small risk, min_λ E[·] ≈ 1 + (1−ρ)S²/(2ρ), which gives h² ≈ S². Taking the maximum over size gives back Sharpe's scale invariance while keeping MPPM's concavity and preference for skew. This is the most natural replacement for E[R]/sd(R) when ranking one trade.
- **Leland's alpha suits the engine's question conceptually.** It is zero for fairly priced options under the power kernel, so it isolates mispricing (the drift edge plus any vol-ratio edge) without rewarding skew-shaping for its own sake. Its drawbacks for this engine:
  - It needs a joint model of the stock option payoff and the market (S&P 500) return.
  - It scales linearly with exposure, so it is not a risk-adjusted ranking on its own.
  - It ignores idiosyncratic risk entirely. GISW's Table V shows alpha does not penalise under-diversification.

### Gaps
- I found no paper that directly shows Omega being gamed by selling options, as opposed to Omega's SSD inconsistency. Searches turned up nothing specific.
- Kat (e.g. Amin & Kat 2003; Kat & Brooks 2002, on hedge fund negative skew overstating Sharpe) is only cited second-hand in Caporin et al. (Kat & Brooks 2002 appears in its reference list). I did not verify the content.
- Lhabitant (2000) is verified only through GISW's one-line citation.
- Brown, Gregoriou & Pascalau (2012, RAPS 2(1) 89–110, "Diversification in Funds of Hedge Funds: Is It Possible to Overdiversify?") is confirmed to exist and to find more left-tail risk beyond about 20 underlying funds ([IDEAS](https://ideas.repec.org/a/oup/rasset/v2y2012i1p89-110..html)). I could not confirm that it uses MPPM.
- I could not retrieve the exact equations from Leland's 1999 full text (paywalled; the eScholarship PDF did not render). The formulas above come from GISW's restatement and secondary sources.
- I did not verify the exact algebraic exponent in Černý's CRRA GSR equations (5)–(6) from the garbled PDF text. The form above is my reconstruction, checked against the γ=−1 (standard Sharpe) and γ→1 (log) cases.

## Q3. Papers on choosing option strategies with these measures; evidence of negative skew in short-option returns

### Takeaway
The option literature consistently finds that short-option strategies (short puts, short strangles, covered calls, delta-neutral short straddles) post high Sharpe ratios, because they harvest the variance risk premium while carrying crash risk. Sharpe overstates their appeal. Margin constraints, utility-based measures (Leland alpha, good-deal bounds) and risk decomposition each shrink the apparent edge.

### Cited Findings
- Coval & Shumway (2001, JF 56(3) 983–1009): "expected call returns exceed those of the underlying security and increase with the strike price", and "expected put returns are below the risk-free rate and increase with the strike price". Zero-beta ATM S&P 500 straddles "produce average losses of approximately three percent per week", which suggests priced systematic stochastic volatility. — [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:56:y:2001:i:3:p:983-1009); [typeset copy](https://typeset.io/papers/expected-option-returns-3jlmb0lesi)
- Bondarenko (2014, QJF 4(3) 1–50), "Why Are Put Options So Expensive?": no model within the studied class of equilibrium models "can possibly explain the put anomaly". The 2003 version is second-hand cited as reporting average monthly returns of about −40% for ATM puts and −95% for deep OTM puts (I did not verify these against the original). — [IDEAS](https://ideas.repec.org/a/wsi/qjfxxx/v04y2014i03ns2010139214500153.html)
- Santa-Clara & Saretto (2009, JFM 12, 391–417): short S&P 500 option strategies "constitute very good deals", but margin calls "force investors out of trades precisely when they are losing money", and accounting for margin calls turns the Sharpe ratio of some of the best strategies negative. A secondary summary reports that short near-maturity OTM strangles have an annualised Sharpe of 1.83 before costs and margin, and 0.16 after. — [escholarship PDF](https://escholarship.org/content/qt0499w44p/qt0499w44p_noSplash_a53c67820225e4ebff79454eb60c5447.pdf); [CXO summary](https://www.cxoadvisory.com/equity-options/good-deals-in-broad-market-index-options/)
- Israelov & Nielsen (2015, FAJ 71(6) 44–57), "Covered Calls Uncovered": covered calls "collect the equity and volatility risk premiums but also embed exposure to a naive equity reversal strategy that is uncompensated". The short-vol leg realised a Sharpe of nearly 1.0 but contributed only about 10% of risk. The reversal leg contributed about 25% of risk for little return. (The authors work at AQR.) — [AQR](https://www.aqr.com/Insights/Research/Journal-Article/Covered-Calls-Uncovered); [IDEAS](https://ideas.repec.org/a/taf/ufajxx/v71y2015i6p44-57.html)
- GISW cite strategies with option-like payoffs: merger arbitrage resembles a short put plus short call (Mitchell & Pulvino 2001), and the high-water-mark contract leaves investors "short 20% of a call option". — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Good-deal bounds: the Cochrane & Saá-Requejo good deals are "simply the set of excess returns with high Arbitrage-Adjusted Sharpe Ratio". That ratio comes from truncated quadratic utility, needed because plain Sharpe can rank a dominated asset higher. Černý extends good-deal bounds to CARA and CRRA GSRs, and for Itô processes the bounds are the same whichever utility is used. — [Černý 2003](https://openaccess.city.ac.uk/id/eprint/16294/1/Generalised%20Sharpe%20Ratios.pdf)
- Bernardo & Ledoit's gain-loss ratio rests on piecewise-linear (Domar–Musgrave) utility. It "does not work well in Itô process environment with continuous trading". GISW describe it as "in effect discard[ing] the information in the tails of the distribution". — [Černý 2003](https://openaccess.city.ac.uk/id/eprint/16294/1/Generalised%20Sharpe%20Ratios.pdf); [NBER WP 9116 fn 3](https://www.nber.org/papers/w9116.pdf)

### Inferences
- **The engine's own assumptions build in a premium-selling bias.** The engine assumes realised vol at 90% of implied (or a per-stock ratio), which carries the same variance-risk-premium logic that makes short options score well on Sharpe. Ranking by Sharpe on top of that assumption doubles up on credit structures. Under a concave CRRA ranking, credit spreads still score well when the VRP edge is large, but rare total losses are no longer averaged away.
- **Bernardo–Ledoit form, from recollection (unverified).** The gain-loss ratio is E[m*·x⁺]/E[m*·x⁻] under a benchmark pricing kernel m*. With m* = 1 it is Omega at τ=0, so it shares Omega's linear treatment of losses.

### Gaps
- I did not verify Leland's own 1999 covered-call or protective-put numerical example from the original.
- No paper found ranks retail-sized single-stock vertical spreads by MPPM or GSR. The literature concerns index options and funds.
- Driessen & Maenhout (2007), on CRRA investors optimally shorting puts, was not checked.

## Q4. Behaviour when a candidate can lose 100% of capital at risk; is MPPM with ρ>1 defined at R = −1?

### Takeaway
No. With ρ>1 the term (1+R)^(1−ρ) = 0^(negative) = +∞, so a single node at R = −1 with positive weight makes Θ = −∞. The log case (ρ=1) and Stutzer's index (which goes to 0, meaning no decay) break down the same way. Every long option, debit spread and credit spread on R-on-capital-at-risk has such nodes, so a naive MPPM scores every candidate −∞. The fix is to score the account-level return 1+f·R, with f the risk fraction, either fixed by the sizing rule or optimised as in the GSR.

### Cited Findings
- The MPPM's θ is power utility of the gross return, and GISW's derivation takes θ strictly increasing and concave on gross returns. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)
- Černý's CRRA GSRs optimise over the position scale λ in E[(1+λX)^(1−γ)]. Negative-wealth outcomes are handled by truncation, E[max(1+λX,0)^(1−γ)], only for γ<0. — [Černý 2003](https://openaccess.city.ac.uk/id/eprint/16294/1/Generalised%20Sharpe%20Ratios.pdf)
- Stutzer's index uses ((1+R_fund)/(1+R_b))^(−γ) with γ_max>0 needed for decay. — [Stutzer, Ratings Game](https://gfs.fields.utoronto.ca/programs/cim/financial_math/ifid/personal_risk/02-03/RatingsGame.pdf)
- Sortino and VPF become infinite when no below-target outcome occurs, and negative when the rare best state fails to occur. — [GISW 2006](https://repec.som.yale.edu/icfpub/publications/2471.pdf)

### Inferences
- **Behaviour of each measure at R = −1 (direct from the formulas):**
  - Sharpe and Sortino: finite. A −100% node is just a large squared deviation, so they rank structures with a 1% chance of total loss as mildly risky.
  - Omega: finite, with linear penalty.
  - MPPM (ρ≥1), log growth and Stutzer: at f=1 they declare any candidate with a total-loss node infinitely bad. That is correct for betting all capital and uninformative for ranking.
- **Practical recipe:**
  1. Compute account return y_i = f·R_i (plus the risk-free rate on idle capital), with f = capital at risk / equity (e.g. 0.5–2%).
  2. Then Θ_f = (252/((1−ρ)h))·ln Σ_i w_i[(1+f·R_i)/(1+r_f)^(h/252)]^(1−ρ), which is finite for f<1.
  3. With ρ=3 and small f, Θ_f ≈ (252/h)·[f·E[R] − 1.5·f²·Var(R) + 2·f³·m₃(R)]. The skew term makes long convex structures relatively better and credit spreads relatively worse than under Sharpe.
- **Caution on fixed f.** At a fixed small f, the variance and skew terms shrink faster than the mean (f vs f² vs f³), so the ranking drifts toward ranking by E[R]. Either use the actual f from the engine's sizing rule, or rank by the size-optimised value max_f Θ_f = ln(1+h_ρ²)/(2ρΔt).
  - The size-optimised version is scale-free, which is Sharpe's useful property. It reduces to (Sharpe²) for near-normal trades, so the current E[R]/(sd·√h) ordering is kept where distributions are normal-like.
  - When any node sits at R=−1, the optimum automatically has f*<1, because Θ→−∞ as f→1.
- **Per-period scaling.** For near-normal X, h_ρ² ≈ S², so ln(1+h_ρ²)/(2ρΔt) ≈ S²/(2ρΔt). Ranking holds of different lengths by this is ranking by (annualised Sharpe)²/(2ρ), consistent with the current E[R]/(sd·√h). The skew corrections enter only through the exact expectation.
- **The 41-node quadrature matters.** In the tails, several nodes may sit exactly at −1 for OTM long options, which is fine for Θ_f. But tail node weights get large exponents (1−ρ = −2 at ρ=3), so the quadrature's tail resolution matters more than it does for Sharpe. Check stability against 81 or more nodes on a few deep-OTM and credit candidates.

### Gaps
- I found no published paper that addresses MPPM on single-trade returns bounded at −100%, or that prescribes the f-scaling fix. The fix above is my derivation from the formulas, not a cited recommendation.
- I found no source giving the right ρ for a single-stock, small-allocation options book. GISW's 2–4 is calibrated to the diversified market portfolio, and they note the market-wide range "might be much wider".
