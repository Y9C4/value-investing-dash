// Run with: node --test lib/option-lab.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { ANNUALISE, DEFAULTS, EARNINGS_FLAG, RV_RATIO_MAX, RV_RATIO_MIN, SPREAD_FRACTION, addSessions, breakEvenDrift, bsPrice, cautiousDriftReturn, clampRvRatio, evaluate, growthPerSession, hasEdge, holdCurve, kindOf, pickRecommended, search, sharpeEquivalent } from "./option-lab.ts"
import type { Leg, OptType, Quote, Setup } from "./option-lab.ts"

const SPOT = 100
const RATE = 0.04
const ENTRY = "2026-12-07"
const flat = Array.from({ length: 61 }, () => 0)
const setup = (over: Partial<Setup> = {}): Setup => ({
  spot: SPOT, rate: RATE, entryDate: ENTRY, nextReport: "2027-03-10", daysElapsed: 1, side: "bull", curve: flat, beta: 1, ...over,
})
const years = (expiry: string, from = ENTRY) => (Date.parse(expiry) - Date.parse(from)) / 86400000 / 365

function leg(type: OptType, strike: number, qty: 1 | -1, expiry: string, iv = 0.3, halfSpread = 0, spot = SPOT): Leg {
  const mid = bsPrice(type, spot, strike, RATE, iv, years(expiry))
  return { type, strike, qty, bid: mid - halfSpread, ask: mid + halfSpread, iv, openInterest: 500 }
}

function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296)
}

test("Black-Scholes put-call parity", () => {
  for (const [S, K, r, sigma, tau] of [[100, 100, 0.04, 0.3, 0.5], [50, 70, 0.01, 0.8, 2], [200, 150, 0.06, 0.15, 0.05]]) {
    const parity = bsPrice("C", S, K, r, sigma, tau) - bsPrice("P", S, K, r, sigma, tau)
    assert.ok(Math.abs(parity - (S - K * Math.exp(-r * tau))) < 1e-9)
  }
})

test("martingale: E[exit mid] equals V0 grown at the rate with no risk premium, drift or spread", () => {
  for (const [expiry, h] of [["2027-12-17", 10], ["2027-01-21", 20]] as const) {
    const structures: Record<string, Leg[]> = {
      call: [leg("C", 100, 1, expiry)],
      put: [leg("P", 100, 1, expiry)],
      "bull call spread": [leg("C", 100, 1, expiry), leg("C", 110, -1, expiry)],
      "bear put spread": [leg("P", 100, 1, expiry), leg("P", 90, -1, expiry)],
      "bull put spread": [leg("P", 100, -1, expiry), leg("P", 90, 1, expiry)],
      "bear call spread": [leg("C", 100, -1, expiry), leg("C", 110, 1, expiry)],
    }
    for (const [name, legs] of Object.entries(structures)) {
      const r = evaluate(setup(), legs, expiry, h, { rvRatio: 1, erp: 0 })
      const t = years(addSessions(ENTRY, h))
      const exitMid = r.net + r.entryCost
      assert.ok(Math.abs(exitMid / (r.mid * Math.exp(RATE * t)) - 1) < 0.005, `${name} ${expiry}`)
    }
  }
})

test("decomposition sums to net for random inputs", () => {
  const rand = rng(7)
  for (let n = 0; n < 200; n++) {
    const spot = 20 + rand() * 200
    const expiry = ["2027-03-19", "2027-06-18", "2027-09-17"][Math.floor(rand() * 3)]
    const type: OptType = rand() < 0.5 ? "C" : "P"
    const K = spot * (0.85 + rand() * 0.3)
    const iv = 0.15 + rand() * 0.6
    const hs = rand() * 0.2
    const legs = [leg(type, K, 1, expiry, iv, hs, spot)]
    if (rand() < 0.5) legs.push(leg(type, K * (type === "C" ? 1.1 : 0.9), -1, expiry, iv * 0.95, hs, spot))
    const curve = flat.map((_, d) => (rand() - 0.3) * 0.002 * d)
    const s = setup({ spot, curve })
    const h = 1 + Math.floor(rand() * 30)
    const a = { rvRatio: 0.6 + rand() * 0.6, erp: rand() * 0.1, hedgeMarket: rand() < 0.5, ivShift: Math.round((rand() - 0.5) * 20) }
    const r = evaluate(s, legs, expiry, h, a)
    const total = r.parts.carry + r.parts.cash + r.parts.market + r.parts.drift + r.parts.costs
    assert.ok(Math.abs(total - r.net) < 1e-9)
    const g = r.greekParts
    assert.ok(Math.abs(g.delta + g.gamma + g.theta + g.vega + g.residual + r.parts.costs - r.net) < 1e-9)
    if (a.hedgeMarket) assert.equal(r.parts.market, 0)
  }
})

test("a vertical's exit value stays between 0 and the strike width", () => {
  const expiry = "2027-03-19"
  const curve = flat.map((_, d) => 0.004 * d)
  const cases: [Leg[], number, Setup][] = [
    [[leg("C", 100, 1, expiry, 0.35, 0.05), leg("C", 115, -1, expiry, 0.33, 0.05)], 15, setup({ curve })],
    [[leg("P", 100, 1, expiry, 0.35, 0.05), leg("P", 85, -1, expiry, 0.33, 0.05)], 15, setup({ curve, side: "bear" })],
  ]
  for (const [legs, width, s] of cases) {
    for (const h of [1, 5, 20, 40]) {
      const r = evaluate(s, legs, expiry, h)
      const hs = r.entryCost - r.mid
      const values = [r.p10, r.p50, r.p90].map((p) => r.entryCost * (1 + p) + hs)
      values.push(r.net + r.mid + 2 * hs)
      for (const v of values) assert.ok(v >= -1e-9 && v <= width + 1e-9, `${v} outside [0, ${width}]`)
    }
  }
})

test("holdCurve respects nextReport, expiry minus 5 sessions and day 60", () => {
  const legsFor = (expiry: string) => [leg("C", 100, 1, expiry)]
  const check = (s: Setup, expiry: string, maxH: number) => {
    const curve = holdCurve(s, legsFor(expiry), expiry)
    for (const r of curve) {
      assert.ok(s.daysElapsed + r.h <= 60)
      assert.ok(r.exitDate <= addSessions(s.nextReport, -1))
      assert.ok(r.exitDate <= addSessions(expiry, -5))
    }
    assert.equal(Math.max(...curve.map((r) => r.h)), maxH)
    assert.equal(curve.filter((r) => r.optimal).length, 1)
  }
  check(setup({ daysElapsed: 50 }), "2027-12-17", 10)
  check(setup({ nextReport: "2026-12-21" }), "2027-12-17", 7)
  check(setup(), "2027-01-15", 20)
})

test("a steep positive curve gives the bull drift term a plus sign and the bear a minus sign", () => {
  const expiry = "2027-03-19"
  const curve = flat.map((_, d) => 0.002 * d)
  const bull = evaluate(setup({ curve }), [leg("C", 100, 1, expiry)], expiry, 20)
  const bear = evaluate(setup({ curve, side: "bear" }), [leg("P", 100, 1, expiry)], expiry, 20)
  assert.ok(bull.parts.drift > 0)
  assert.ok(bear.parts.drift < 0)
})

function chain(expiry: string, bad: Partial<Quote> = {}, badStrike = 100): Quote[] {
  return [90, 95, 100, 105, 110, 115].map((strike) => {
    const mid = bsPrice("C", SPOT, strike, RATE, 0.3, years(expiry))
    const q = { expiry, type: "C" as const, strike, bid: mid * 0.97, ask: mid * 1.03, iv: 0.3, openInterest: 500, volume: 50 }
    return strike === badStrike ? { ...q, ...bad } : q
  })
}

test("illiquid quotes are excluded", () => {
  const expiry = "2027-03-19"
  const used = (bad: Partial<Quote>) =>
    new Set(search(setup(), chain(expiry, bad)).candidates.flatMap((c) => c.legs.map((l) => l.strike)))
  assert.ok(used({}).has(100))
  for (const bad of [{ openInterest: 10 }, { bid: 0 }, { iv: 0 }, { ask: 1, bid: 2 }, { ask: 40 }]) {
    assert.ok(!used(bad).has(100), JSON.stringify(bad))
  }
  assert.equal(search(setup(), chain(expiry).map((q) => ({ ...q, openInterest: 1 }))).candidates.length, 0)
})

test("addSessions skips weekends and holidays", () => {
  assert.equal(addSessions("2026-12-04", 1), "2026-12-07")
  assert.equal(addSessions("2026-12-24", 1), "2026-12-28")
  assert.equal(addSessions("2026-11-25", 1), "2026-11-27")
  assert.equal(addSessions("2026-07-02", 1), "2026-07-06")
  assert.equal(addSessions("2026-12-07", -1), "2026-12-04")
  assert.equal(addSessions("2026-12-07", 0), "2026-12-07")
})

test("search ranks candidates and covers singles and verticals", () => {
  const expiries = ["2027-01-15", "2027-03-19"]
  const quotes = expiries.flatMap((e) => chain(e))
  const found = search(setup(), quotes).candidates
  assert.ok(found.length > 0)
  assert.ok(found.some((c) => c.structure === "call") && found.some((c) => c.structure === "bull call spread"))
  for (let i = 1; i < found.length; i++) assert.ok(found[i - 1].best.score >= found[i].best.score)
  for (const c of found) assert.ok(c.best.optimal && c.curve.includes(c.best))
})

test("timing: 200 setups x 8 expiries search in under 5 seconds, scaled to the machine", () => {
  const expiries = ["2026-12-18", "2027-01-15", "2027-02-19", "2027-03-19", "2027-04-16", "2027-06-18", "2027-09-17", "2027-12-17"]
  const strikes = Array.from({ length: 25 }, (_, i) => 70 + 2.5 * i)
  const quotes: Quote[] = []
  for (const expiry of expiries) {
    for (const type of ["C", "P"] as const) {
      for (const strike of strikes) {
        const iv = 0.3 + 0.002 * Math.abs(strike - SPOT)
        const mid = bsPrice(type, SPOT, strike, RATE, iv, years(expiry))
        quotes.push({ expiry, type, strike, bid: mid * 0.98, ask: mid * 1.02, iv, openInterest: 500, volume: 20 })
      }
    }
  }
  const curve = flat.map((_, d) => 0.0015 * d)
  const setups = Array.from({ length: 200 }, (_, i) => setup({ curve, side: i % 2 ? "bear" : "bull" }))
  // 1.9 s on the dev laptop and 3.2 s on a CI runner whose calibration loop looks no slower: the budget catches a 2.6x regression, not noise.
  const BUDGET_MS = 5000
  // A fixed workload that took 445 ms on the dev laptop; a slower runner gets a proportionally larger budget.
  const calibrationStart = performance.now()
  let sink = 0
  for (let i = 1; i <= 3e7; i++) sink += Math.sqrt(i) % 7
  const slowdown = Math.max(1, (performance.now() - calibrationStart) / 445)
  assert.ok(sink > 0)
  let candidates = 0
  let ms = Infinity
  for (let attempt = 0; attempt < 3 && ms >= BUDGET_MS * slowdown; attempt++) {
    const start = performance.now()
    candidates = 0
    for (const s of setups) candidates += search(s, quotes).candidates.length
    ms = Math.min(ms, performance.now() - start)
  }
  console.log(`option-lab search: ${setups.length} setups, ${candidates} candidates, ${ms.toFixed(0)} ms`)
  assert.ok(candidates > 0)
  assert.ok(ms < BUDGET_MS * slowdown, `${ms.toFixed(0)} ms against a ${(BUDGET_MS * slowdown).toFixed(0)} ms budget`)
})

test("a quantile never reports a loss beyond the cost", () => {
  const expiry = "2027-01-15"
  const r = evaluate(setup(), [leg("C", 140, 1, expiry, 0.3, 0.05)], expiry, 5)
  assert.ok(r.p10 >= -1 && r.p50 >= -1)
})

test("probProfit of a zero-cost call matches the lognormal tail beyond the break-even price", () => {
  const expiry = "2027-01-15"
  const iv = 0.3
  const call = leg("C", 100, 1, expiry, iv)
  const h = 5
  const r = evaluate(setup(), [call], expiry, h, { rvRatio: 1, hedgeMarket: true })
  const tau = (Date.parse(expiry) - Date.parse(r.exitDate)) / 86400000 / 365
  let lo = 50
  let hi = 300
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (bsPrice("C", mid, 100, RATE, iv, tau) < r.entryCost) lo = mid
    else hi = mid
  }
  // mu = r: ln S_T ~ N(ln S + r t - s^2 / 2, s^2), t in trading years as the engine uses.
  const t = h / 252
  const s = iv * Math.sqrt(t)
  const zStar = (Math.log(lo / SPOT) - (RATE * t - (s * s) / 2)) / s
  let tail = 0
  for (let x = zStar; x < 10; x += 1e-4) tail += (Math.exp(-((x + 5e-5) * (x + 5e-5)) / 2) / Math.sqrt(2 * Math.PI)) * 1e-4
  assert.ok(Math.abs(r.probProfit - tail) < 2e-3, `${r.probProfit} vs ${tail}`)
})

test("search drops a spread whose delta has the wrong sign for its side", () => {
  const expiry = "2027-03-19"
  const quote = (strike: number, iv: number): Quote => {
    const mid = bsPrice("C", SPOT, strike, RATE, iv, years(expiry))
    return { expiry, type: "C", strike, bid: mid, ask: mid, iv, openInterest: 500, volume: 1 }
  }
  const spreads = (quotes: Quote[]) => search(setup(), quotes).candidates.filter((c) => c.legs.length > 1)
  assert.ok(spreads([quote(100, 0.3), quote(110, 0.3)]).length > 0)
  assert.equal(spreads([quote(100, 0.3), quote(110, 2)]).length, 0)
})

const NONE = "No tradable trade: every candidate fails liquidity or carries assignment risk"
const quote = (expiry: string, type: OptType, strike: number, over: Partial<Quote> = {}, iv = 0.3): Quote => {
  const mid = bsPrice(type, SPOT, strike, RATE, iv, years(expiry))
  return { expiry, type, strike, bid: mid * 0.99, ask: mid * 1.01, iv, openInterest: 500, volume: 5, ...over }
}
const fullChain = (expiry: string, over: (q: Quote) => Partial<Quote> = () => ({})) =>
  (["C", "P"] as const).flatMap((t) => [85, 90, 95, 100, 105, 110, 115].map((k) => ({ ...quote(expiry, t, k), ...over(quote(expiry, t, k)) })))

test("search builds every structure for each side from a two-sided chain", () => {
  const quotes = fullChain("2027-03-19")
  const kinds = (side: "bull" | "bear") => new Set(search(setup({ side }), quotes).candidates.map((c) => c.structure))
  assert.deepEqual([...kinds("bull")].sort(), ["bull call spread", "bull put spread", "call"])
  assert.deepEqual([...kinds("bear")].sort(), ["bear call spread", "bear put spread", "put"])
  const side = search(setup(), quotes.filter((q) => q.type === "C")).candidates
  assert.ok(side.length > 0 && side.every((c) => c.structure !== "bull put spread"))
})

test("a credit spread's capital at risk is width minus credit and its return is on that capital", () => {
  const expiry = "2027-03-19"
  const legs = [leg("P", 100, -1, expiry, 0.3, 0.05), leg("P", 90, 1, expiry, 0.3, 0.05)]
  const r = evaluate(setup(), legs, expiry, 10, { spreadFraction: 1 })
  const credit = legs[0].bid - legs[1].ask
  assert.ok(r.entryCost < 0 && Math.abs(r.entryCost + credit) < 1e-12)
  assert.ok(Math.abs(r.capitalAtRisk - (10 - credit)) < 1e-12)
  assert.ok(Math.abs(r.expectedReturn - r.net / r.capitalAtRisk) < 1e-12)
  assert.ok(Math.abs((r.maxGain ?? NaN) - credit) < 1e-12 && r.maxLoss === r.capitalAtRisk)
  assert.ok(r.probProfit > 0 && r.probProfit < 1 && r.breakevenMove !== null && Math.abs(r.breakevenMove) < 0.05)
  assert.ok(r.p10 >= -1 && r.p90 <= 10 / r.capitalAtRisk)
  const debit = evaluate(setup(), [leg("C", 100, 1, expiry), leg("C", 110, -1, expiry)], expiry, 10)
  assert.ok(Math.abs((debit.maxGain ?? NaN) - (10 - debit.capitalAtRisk)) < 1e-12 && debit.capitalAtRisk === debit.entryCost)
  assert.equal(evaluate(setup(), [leg("C", 100, 1, expiry)], expiry, 10).maxGain, null)
})

test("the spread fraction scales the half-spread paid in and out, and leaves the quoted-spread gates alone", () => {
  const expiry = "2027-03-19"
  const legs = [leg("C", 100, 1, expiry, 0.3, 0.1), leg("C", 110, -1, expiry, 0.3, 0.05)]
  const at = (spreadFraction?: number) => evaluate(setup(), legs, expiry, 10, spreadFraction === undefined ? {} : { spreadFraction })
  const [full, paid, byDefault] = [at(1), at(0.75), at()]
  const hs = 0.15
  assert.equal(SPREAD_FRACTION, 0.75)
  assert.equal(DEFAULTS.spreadFraction, SPREAD_FRACTION)
  assert.ok(Math.abs(full.entryCost - (full.mid + hs)) < 1e-12 && Math.abs(full.parts.costs + 2 * hs) < 1e-12)
  assert.ok(Math.abs(paid.entryCost - (paid.mid + 0.75 * hs)) < 1e-12)
  assert.ok(Math.abs(paid.parts.costs - 0.75 * full.parts.costs) < 1e-12)
  assert.ok(Math.abs(paid.net - (full.net + 2 * 0.25 * hs)) < 1e-9)
  assert.ok(paid.expectedReturn > full.expectedReturn)
  assert.deepEqual(byDefault.entryCost, paid.entryCost)
  assert.deepEqual([paid.flags, paid.liquidity], [full.flags, full.liquidity])
  assert.equal(at(0.1).entryCost, at(0.25).entryCost)
  assert.equal(at(3).entryCost, full.entryCost)
  const wide = [leg("C", 100, 1, expiry, 0.3, 1)]
  assert.ok(evaluate(setup(), wide, expiry, 5, { spreadFraction: 0.25 }).flags.includes("wide market"))
})

test("flags: short leg in the money and wide markets", () => {
  const expiry = "2027-03-19"
  const flags = (legs: Leg[]) => evaluate(setup({ nextReport: "2027-06-10" }), legs, expiry, 5).flags
  assert.deepEqual(flags([leg("P", 105, -1, expiry), leg("P", 90, 1, expiry)]), ["assignment risk"])
  assert.deepEqual(flags([leg("P", 95, -1, expiry), leg("P", 90, 1, expiry)]), [])
  assert.deepEqual(flags([leg("C", 95, -1, expiry), leg("C", 110, 1, expiry)]), ["assignment risk"])
  assert.deepEqual(flags([leg("C", 100, 1, expiry, 0.3, 1)]), ["wide market"])
  assert.deepEqual(flags([leg("C", 90, 1, expiry)]), [])
})

test("an expiry after the next report is flagged as spanning earnings, one on or before it is not", () => {
  const call = (expiry: string) => evaluate(setup({ nextReport: "2027-03-10" }), [leg("C", 100, 1, expiry)], expiry, 5).flags
  assert.deepEqual(call("2027-03-19"), [EARNINGS_FLAG])
  assert.deepEqual(call("2027-03-10"), [])
  assert.deepEqual(call("2027-02-19"), [])
})

test("the vol ratio defaults to 0.97 and every ratio is clamped to [0.85, 1.05]", () => {
  assert.equal(DEFAULTS.rvRatio, 0.97)
  assert.deepEqual([RV_RATIO_MIN, RV_RATIO_MAX], [0.85, 1.05])
  assert.deepEqual([0.5, 0.85, 0.97, 1.05, 2].map(clampRvRatio), [0.85, 0.85, 0.97, 1.05, 1.05])
  const expiry = "2027-03-19"
  const ret = (rvRatio: number) => evaluate(setup(), [leg("C", 105, 1, expiry)], expiry, 10, { rvRatio, hedgeMarket: true }).expectedReturn
  assert.equal(ret(0.5), ret(0.85))
  assert.equal(ret(3), ret(1.05))
  assert.ok(ret(0.9) < ret(1))
})

test("metrics: delta over theta, delta per dollar and liquidity", () => {
  const expiry = "2027-03-19"
  const r = evaluate(setup(), [leg("C", 100, 1, expiry, 0.3, 0.1)], expiry, 5)
  assert.ok(Math.abs((r.deltaPerTheta ?? NaN) - r.greeks.delta / Math.abs(r.greeks.theta)) < 1e-12)
  assert.ok(Math.abs(r.deltaPerDollar - (r.greeks.delta * SPOT) / r.capitalAtRisk) < 1e-12)
  const mk = (halfSpread: number, openInterest: number) =>
    evaluate(setup(), [{ ...leg("C", 100, 1, expiry, 0.3, halfSpread), openInterest }], expiry, 5)
  assert.equal(mk(0, 10000).liquidity, 100)
  assert.equal(mk(0, 100).liquidity, 50)
  assert.equal(mk(0, 1).liquidity, 0)
  assert.ok(mk(0.9, 10000).liquidity < 100)
  // a deep out-of-the-money option has no theta at this precision
  assert.equal(evaluate(setup(), [leg("C", 1000, 1, expiry, 0.05)], expiry, 5).deltaPerTheta, null)
})

test("a negative IV shift hurts a bought option and shows up as vega", () => {
  const expiry = "2027-03-19"
  const calls = [leg("C", 100, 1, expiry)]
  const base = evaluate(setup(), calls, expiry, 10)
  const crush = evaluate(setup(), calls, expiry, 10, { ivShift: -10 })
  assert.ok(crush.net < base.net && crush.greekParts.vega < 0 && base.greekParts.vega === 0)
})

const drifting = (side: "bull" | "bear", se: number) =>
  setup({ side, curve: flat.map((_, d) => (side === "bull" ? 0.002 : -0.002) * d), driftSe: flat.map(() => se) })

test("recommended is the best liquid candidate without assignment risk, with a reason", () => {
  const expiry = "2027-03-19"
  const quotes = fullChain(expiry)
  const { candidates, recommended, reason } = search(drifting("bull", 0.001), quotes)
  const eligible = candidates.filter((c) => c.best.liquidity >= 40 && !c.best.flags.includes("assignment risk"))
  assert.ok(eligible.length > 0 && recommended === eligible[0])
  assert.deepEqual(candidates.filter((c) => c.recommended), [recommended])
  assert.match(reason, /^(Beats the next best|Best return per unit of risk)/)

  const top = candidates[0]
  if (recommended === top) {
    const next = candidates[1]
    assert.ok(reason.includes(`${sharpeEquivalent(top.best.score).toFixed(2)} against ${sharpeEquivalent(next.best.score).toFixed(2)}`) && reason.includes(`(${next.structure} ${next.legs.map((l) => `$${l.strike}`).join("/")}, `))
  }

  const thin = search(setup(), quotes.map((q) => ({ ...q, openInterest: 20 })), { minOpenInterest: 1 })
  assert.ok(thin.candidates.every((c) => c.best.liquidity < 40))
  assert.ok(thin.candidates.length > 0 && thin.recommended === null && thin.candidates.every((c) => !c.recommended))
  assert.equal(thin.reason, NONE)
  assert.deepEqual(search(setup(), []), { candidates: [], recommended: null, reason: "" })
})

test("a best tradable trade that is expected to lose money is not recommended", () => {
  const quotes = fullChain("2027-03-19")
  const opts = { rvRatio: 1, erp: 0 }
  const { candidates, recommended, reason } = search(setup(), quotes, opts)
  const pick = pickRecommended(candidates)
  assert.ok(pick !== null && !(pick.best.expectedReturn > 0))
  assert.equal(recommended, null)
  assert.ok(candidates.every((c) => !c.recommended))
  assert.ok(reason.startsWith("No edge: the best tradable trade ("))
})

test("pickRecommended skips illiquid or assignment-risk candidates and returns null when none qualifies", () => {
  const { candidates } = search(setup(), fullChain("2027-03-19"))
  const ok = pickRecommended(candidates)
  assert.ok(ok && !ok.best.flags.includes("assignment risk") && ok.best.liquidity >= 40)
  const risky = candidates.filter((c) => c.best.flags.includes("assignment risk"))
  assert.ok(risky.length > 0)
  assert.equal(pickRecommended(risky), null)
  assert.equal(pickRecommended([]), null)
})

test("a chain where every short put is in the money recommends nothing", () => {
  const expiry = "2027-03-19"
  const puts = [105, 110, 115, 120].map((k) => quote(expiry, "P", k))
  const { candidates, recommended, reason } = search(setup(), puts)
  assert.ok(candidates.length > 0)
  assert.ok(candidates.every((c) => c.structure === "bull put spread" && c.best.flags.includes("assignment risk")))
  assert.equal(recommended, null)
  assert.equal(reason, NONE)
})

test("hasEdge needs a positive expected return and a positive cautious drift return", () => {
  assert.deepEqual([hasEdge(0.05, 0.01), hasEdge(0.05, 0), hasEdge(0.05, null), hasEdge(0, 0.01)], [true, false, false, false])
})

const driftOwn = (r: ReturnType<typeof evaluate>) => (r.parts.drift + r.parts.costs) / r.capitalAtRisk

test("the cautious drift return is what the drift alone earns after costs with the drift moved 1.96 standard errors toward zero, for either side", () => {
  const expiry = "2027-03-19"
  const call = { legs: [leg("C", 100, 1, expiry)], expiry, best: { h: 20 } }
  const put = { legs: [leg("P", 100, 1, expiry)], expiry, best: { h: 20 } }
  for (const [side, c] of [["bull", call], ["bear", put]] as const) {
    const s = drifting(side, 0.01)
    const shifted = evaluate({ ...s, curve: s.curve.map((v, d) => (d === 21 ? v - (side === "bull" ? 1 : -1) * 1.959963984540054 * 0.01 : v)) }, c.legs, expiry, 20)
    assert.equal(cautiousDriftReturn(s, c), driftOwn(shifted))
    assert.ok(cautiousDriftReturn(s, c)! < driftOwn(evaluate(s, c.legs, expiry, 20)))
    assert.equal(cautiousDriftReturn(drifting(side, 0), c), driftOwn(evaluate(s, c.legs, expiry, 20)))
  }
  assert.equal(cautiousDriftReturn(setup(), call), null)
})

const skewedCalls = (expiry: string) => [100, 105, 110, 115, 120].map((k) => quote(expiry, "C", k, {}, k <= 105 ? 0.36 : 0.325))
// The stock's vol comes from the short leg's 0.36 while the wing is priced at 0.325, so the model sees the wing as cheap.
const skewCase = (slope: number) => {
  const s = setup({ side: "bear", curve: flat.map((_, d) => slope * d), driftSe: flat.map(() => 0.002) })
  const opts = { hedgeMarket: true }
  const found = search(s, skewedCalls("2027-03-19"), opts)
  const top = pickRecommended(found.candidates.filter((c) => c.structure === "bear call spread"))!
  return { found, top, cautious: cautiousDriftReturn(s, top, opts) }
}

test("a bear call spread that earns from its wing's lower IV, not from the drift, has no edge at zero drift", () => {
  const { found, top, cautious } = skewCase(0)
  assert.deepEqual(top.legs.map((l) => l.iv), [0.36, 0.325])
  assert.ok(top.best.expectedReturn > 0)
  assert.ok(cautious !== null && cautious < 0)
  assert.equal(hasEdge(top.best.expectedReturn, cautious), false)
  assert.equal(found.recommended, null)
  assert.match(found.reason, /^No edge: .+ of capital at risk, but the drift alone, at the cautious end of its 95% range, earns -\d+\.\d% after costs$/)
})

test("the same chain with a bearish drift large enough to pay for the costs has an edge", () => {
  const { found, top, cautious } = skewCase(-0.004)
  assert.ok(cautious !== null && cautious > 0 && hasEdge(top.best.expectedReturn, cautious))
  assert.ok(found.recommended !== null)
})

test("a trade with a positive expected return is not recommended when its cautious drift return is not", () => {
  const quotes = fullChain("2027-03-19")
  const sure = search(drifting("bull", 0.001), quotes, { erp: 0 })
  assert.ok(sure.recommended !== null && sure.recommended.best.expectedReturn > 0)

  const noisy = search(drifting("bull", 0.1), quotes, { erp: 0 })
  const pick = pickRecommended(noisy.candidates)!
  assert.ok(pick.best.expectedReturn > 0 && noisy.recommended === null && noisy.candidates.every((c) => !c.recommended))
  assert.match(noisy.reason, /^No edge: the best tradable trade \(.+\) is expected to make \d+\.\d% of capital at risk, but the drift alone, at the cautious end of its 95% range, earns -\d+\.\d% after costs$/)

  const unknown = search(setup({ curve: drifting("bull", 0).curve }), quotes, { erp: 0 })
  assert.equal(unknown.recommended, null)
  assert.match(unknown.reason, /^No edge yet: the drift has no confidence interval/)
})

test("the unhedged market part scales with beta and a hedge removes it for any beta", () => {
  const expiry = "2027-01-15"
  // Deep in the money: near-linear in the stock, so the ratio tracks beta.
  const call = [leg("C", 50, 1, expiry)]
  const market = (beta: number | null, hedgeMarket: boolean) => evaluate(setup({ beta }), call, expiry, 20, { hedgeMarket }).parts.market
  assert.ok(market(1, false) > 0)
  assert.ok(Math.abs(market(1.5, false) / market(1, false) - 1.5) < 0.02)
  for (const beta of [0.5, 1, 2.3, null]) assert.equal(market(beta, true), 0)
})

test("search names the missing beta when unhedged, and still prices when hedged", () => {
  const quotes = fullChain("2027-03-19")
  const open = search(setup({ beta: null }), quotes, { hedgeMarket: false })
  assert.deepEqual([open.candidates, open.recommended], [[], null])
  assert.equal(open.reason, "No beta for this stock yet: hedge the market to price it without one")
  const hedged = search(setup({ beta: null }), quotes, { hedgeMarket: true })
  assert.ok(hedged.candidates.length > 0 && hedged.candidates.every((c) => Number.isFinite(c.best.expectedReturn)))
})

const normalNodes = (mean: number, sd: number) => {
  const z = Array.from({ length: 41 }, (_, i) => -3 + i * 0.15)
  const w = z.map((x) => Math.exp(-x * x / 2))
  const t = w.reduce((a, b) => a + b, 0)
  return { R: z.map((x) => mean + sd * x), W: w.map((x) => x / t) }
}

test("growth per session does not depend on the unit of the return, since the best size rescales", () => {
  const R = [-0.4, 0.1, 1.5]
  const W = [0.4, 0.4, 0.2]
  const base = growthPerSession(R, W, 3)
  assert.ok(base > 0)
  for (const k of [0.5, 2]) assert.ok(Math.abs(growthPerSession(R.map((r) => r * k), W, 3) / base - 1) < 1e-6)
})

test("on a narrow symmetric distribution the Sharpe-equivalent matches expected return over sd and root hold", () => {
  const h = 4
  const { R, W } = normalNodes(0.01, 0.05)
  const mean = R.reduce((a, r, i) => a + W[i] * r, 0)
  const sd = Math.sqrt(R.reduce((a, r, i) => a + W[i] * (r - mean) ** 2, 0))
  const direct = (mean / (sd * Math.sqrt(h))) * ANNUALISE
  assert.ok(Math.abs(sharpeEquivalent(growthPerSession(R, W, h)) / direct - 1) < 0.02)
})

test("a total-loss node gives a finite score", () => {
  const score = growthPerSession([-1, 0.25], [0.15, 0.85], 1)
  assert.ok(Number.isFinite(score) && score > 0)
})

test("a rare total loss costs more than the Sharpe ratio says: a skewed call outranks a credit-spread-like payoff", () => {
  const spread = { R: [-1, 0.25], W: [0.15, 0.85] }
  const call = { R: [-0.6, 0.1, 2], W: [0.5, 0.3, 0.2] }
  const sharpe = ({ R, W }: typeof spread) => {
    const m = R.reduce((a, r, i) => a + W[i] * r, 0)
    return m / Math.sqrt(R.reduce((a, r, i) => a + W[i] * (r - m) ** 2, 0))
  }
  assert.ok(sharpe(spread) > sharpe(call))
  assert.ok(growthPerSession(call.R, call.W, 1) > growthPerSession(spread.R, spread.W, 1))
})

test("no expected return gives a negative score that sorts below every real candidate, and keeps its order", () => {
  const bad = growthPerSession([-0.5, 0.4], [0.5, 0.5], 5)
  const worse = growthPerSession([-0.6, 0.4], [0.5, 0.5], 5)
  assert.ok(bad < 0 && worse < bad)
  assert.ok(bad < growthPerSession([-1, 0.25], [0.15, 0.85], 20))
  assert.ok(sharpeEquivalent(bad) < 0 && sharpeEquivalent(worse) < sharpeEquivalent(bad))
})

test("a deep out-of-the-money call has a finite score at 41 nodes", () => {
  const expiry = "2027-03-19"
  const r = evaluate(setup({ curve: Array.from({ length: 61 }, (_, d) => 0.001 * d) }), [leg("C", 140, 1, expiry, 0.3, 0.02)], expiry, 10, { rvRatio: 1, hedgeMarket: true })
  assert.ok(Number.isFinite(r.score) && Number.isFinite(sharpeEquivalent(r.score)))
})

test("the optimal hold is the one with the best growth per session, not the best expected return", () => {
  const expiry = "2027-03-19"
  // The drift keeps growing, so the longest hold earns most but ties up capital for more risk.
  const curve = Array.from({ length: 61 }, (_, d) => (d <= 1 ? 0 : 0.002 * (d - 1)))
  const rows = holdCurve(setup({ curve, nextReport: "2027-06-10" }), [leg("C", 100, 1, expiry, 0.3, 0.05)], expiry, { hedgeMarket: true })
  const byReturn = rows.reduce((a, b) => (b.expectedReturn > a.expectedReturn ? b : a))
  const byScore = rows.reduce((a, b) => (b.score > a.score ? b : a))
  assert.notEqual(byReturn.h, byScore.h)
  assert.deepEqual(rows.filter((r) => r.optimal), [byScore])
})

test("sd of a deep in-the-money call matches the lognormal standard deviation of the exit stock over its cost", () => {
  const expiry = "2027-03-19"
  const h = 20
  const call = leg("C", 1, 1, expiry, 0.3, 0)
  const r = evaluate(setup(), [call], expiry, h, { rvRatio: 1, hedgeMarket: true })
  const t = years(r.exitDate)
  const s = 0.3 * Math.sqrt(t)
  const direct = (SPOT * Math.exp(RATE * t) * Math.sqrt(Math.exp(s * s) - 1)) / r.entryCost
  assert.ok(Math.abs(r.sd / direct - 1) < 0.01, `${r.sd} vs ${direct}`)
})

const Z90 = 1.2815515655446004
// The stock's modelled sigma, read back from the 10th-90th percentile spread of the exit price.
const modelledSigma = (r: ReturnType<typeof evaluate>) => Math.log(r.exitPrice[2] / r.exitPrice[0]) / (2 * Z90 * Math.sqrt(years(r.exitDate)))

test("the stock's volatility is the ratio times the traded leg's own IV, so a cheap out-of-the-money smile is not phantom edge", () => {
  const expiry = "2027-03-19"
  const quotes = [95, 100, 105, 110].flatMap((k) => (["C", "P"] as const).map((t) => quote(expiry, t, k, {}, k === 105 && t === "C" ? 0.23 : 0.3)))
  for (const rvRatio of [DEFAULTS.rvRatio, 1.2]) {
    const { candidates } = search(setup(), quotes, { rvRatio, hedgeMarket: true })
    assert.ok(candidates.some((c) => c.legs[0].iv === 0.23))
    for (const c of candidates) {
      const r = evaluate(setup(), c.legs, c.expiry, c.best.h, { rvRatio, hedgeMarket: true })
      assert.ok(Math.abs(modelledSigma(r) - clampRvRatio(rvRatio) * c.legs[0].iv) < 1e-9, `${c.structure} ${c.legs.map((l) => l.strike)}`)
    }
  }
  const otm = search(setup(), quotes, { hedgeMarket: true }).candidates.find((c) => c.structure === "call" && c.legs[0].strike === 105)!
  assert.ok(otm.best.expectedReturn < 0, `${otm.best.expectedReturn}`)
})

const driftCase =(side: "bull" | "bear") => {
  const s = setup({ side, curve: flat.map((_, d) => (side === "bull" ? 0.002 : -0.002) * d), driftSe: flat.map(() => 0.01) })
  const opts = { hedgeMarket: true }
  return { s, opts, found: search(s, fullChain("2027-03-19"), opts).candidates }
}
const atDrift = (s: Setup, c: { legs: Leg[]; expiry: string; best: { h: number } }, drift: number, opts: object) => {
  const curve = [...s.curve]
  curve[s.daysElapsed + c.best.h] = s.curve[s.daysElapsed] + drift
  const { parts } = evaluate({ ...s, curve }, c.legs, c.expiry, c.best.h, opts)
  return parts.drift + parts.costs
}

test("the break-even drift is where the drift's own contribution just covers the costs, in the trade's direction", () => {
  for (const side of ["bull", "bear"] as const) {
    const { s, opts, found } = driftCase(side)
    let solved = 0
    for (const c of found) {
      const be = breakEvenDrift(s, c, opts)
      if (be === null) continue
      solved++
      assert.ok(Math.abs(atDrift(s, c, be, opts)) < 1e-9, `${side} ${c.structure}`)
      const [below, above] = [atDrift(s, c, be - 0.01, opts), atDrift(s, c, be + 0.01, opts)]
      assert.ok(side === "bull" ? below < 0 && above > 0 : below > 0 && above < 0, `${side} ${c.structure}`)
      if (kindOf(c.structure) !== "credit") assert.ok(side === "bull" ? be > 0 : be < 0, `${side} ${c.structure} ${be}`)
    }
    assert.ok(solved >= found.length / 2, `${side}: ${solved} of ${found.length}`)
  }
})

test("the break-even drift is null when no drift within 50% covers the costs, or the return is not a number", () => {
  const expiry = "2027-03-19"
  const cand = (l: Leg) => ({ legs: [l], expiry, best: { h: 10 } })
  const wide = { ...leg("C", 200, 1, expiry), bid: 1, ask: 40 }
  assert.equal(breakEvenDrift(setup(), cand(wide), { hedgeMarket: true }), null)
  assert.equal(breakEvenDrift(setup({ beta: null }), cand(leg("C", 100, 1, expiry))), null)
})
