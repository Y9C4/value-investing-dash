// Run with: node --test lib/drift-setups.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { breakEvenDrift, bsPrice, evaluate } from "./option-lab.ts"
import { assumptionsOf, chooseTrades, DRIFT_RETENTION, latestRun, legsLabel, retainedCurve, toEngine, toTodaySetup } from "./drift-setups.ts"

const point = (decile: number, day: number, car: number, events = 1) => ({ decile, day, car, events })
const curve = [
  point(9, -1, 0.5), point(9, 0, 0), point(10, 0, 0), point(9, 1, 0.01, 300), point(10, 1, 0.03, 100),
  point(9, 3, 0.05, 1), point(1, 0, 0), point(1, 1, -0.02), point(2, 1, -0.04), point(5, 1, 0.9),
]
// Yahoo's iv column is deliberately wrong here: the engine must take volatility from the mid.
const MID_100 = bsPrice("C", 100, 100, 0.04, 0.3, (Date.parse("2027-03-19") - Date.parse("2026-12-07")) / 86400000 / 365)
const row = {
  ticker: "AAA", report_date: "2026-11-01", decile: 10, side: "bull", surprise: 0.02, days_elapsed: 20, drift_to_date: 0.04,
  entry_date: "2026-12-07", next_report: "2027-02-10", next_report_estimated: false, spot: 100, spot_at: null, rate: null,
  chain: [
    ["2027-03-19", "C", 100, MID_100 - 0.05, MID_100 + 0.05, 0.9, 500, 10],
    ["2027-03-19", "C", 120, 1, 1.1, null, null, null],
    ["2027-03-19", "C", 90, 5, 5.2, 0.3, null, null],
  ],
  note: null, fetched_at: "2026-12-05T00:00:00Z", beta: 1,
} as Parameters<typeof toEngine>[0]

test("bull uses deciles 9-10 weighted by events, indexed by day, filling a day with no events", () => {
  const { setup } = toEngine(row, curve)!
  assert.equal(setup.curve.length, 4)
  assert.equal(setup.curve[0], 0)
  assert.ok(Math.abs(setup.curve[1] - 0.015) < 1e-12)
  assert.equal(setup.curve[2], setup.curve[1])
  assert.equal(setup.curve[3], 0.05)
})

test("the study's drift after the current day is cut to 74%, about that day, and its standard error is left raw", () => {
  assert.equal(DRIFT_RETENTION, 0.74)
  const driftSe = [null, null, 0.01, 0.02]
  const { setup } = toEngine({ ...row, days_elapsed: 1, drift_se: driftSe }, curve)!
  assert.deepEqual(setup.curve.slice(0, 3), [0, 0.015, 0.015])
  assert.ok(Math.abs(setup.curve[3] - (0.015 + 0.74 * (0.05 - 0.015))) < 1e-12)
  assert.deepEqual(setup.driftSe, driftSe)
  const fromStart = toEngine({ ...row, days_elapsed: 0 }, curve)!.setup.curve
  assert.deepEqual(fromStart.map((v) => +v.toFixed(12)), [0, 0.74 * 0.015, 0.74 * 0.015, 0.74 * 0.05].map((v) => +v.toFixed(12)))
})

test("retainedCurve leaves days up to the current one alone, cuts later ones about it, and is what toEngine uses", () => {
  const raw = retainedCurve(curve, true, 3)
  const cut = retainedCurve(curve, true, 1)
  assert.deepEqual(cut.slice(0, 2), raw.slice(0, 2))
  assert.ok(Math.abs(cut[2] - (raw[1] + DRIFT_RETENTION * (raw[2] - raw[1]))) < 1e-12)
  assert.ok(Math.abs(cut[3] - (raw[1] + DRIFT_RETENTION * (raw[3] - raw[1]))) < 1e-12)
  assert.deepEqual(toEngine({ ...row, days_elapsed: 1 }, curve)!.setup.curve, cut)
})

test("bear uses deciles 1-2 and the row's own fields", () => {
  const { setup } = toEngine({ ...row, side: "bear", decile: 1 }, curve)!
  assert.ok(Math.abs(setup.curve[1] + 0.03) < 1e-12)
  assert.deepEqual(
    [setup.side, setup.spot, setup.entryDate, setup.nextReport, setup.daysElapsed, setup.rate],
    ["bear", 100, "2026-12-07", "2027-02-10", 20, 0.04],
  )
})

test("quotes take their volatility from the mid and drop prices outside no-arbitrage bounds", () => {
  const { quotes } = toEngine(row, curve)!
  assert.equal(quotes.length, 2)
  assert.ok(Math.abs(quotes[0].iv - 0.3) < 1e-6)
  assert.deepEqual([quotes[0].openInterest, quotes[0].volume, quotes[1].strike, quotes[1].openInterest], [500, 10, 120, 0])
  // a $90 call quoted at 5.1 is worth less than its $10+ intrinsic value
  assert.ok(!quotes.some((q) => q.strike === 90))
})

test("no chain, no spot or no curve gives null", () => {
  assert.equal(toEngine({ ...row, chain: null }, curve), null)
  assert.equal(toEngine({ ...row, spot: null }, curve), null)
  assert.equal(toEngine(row, []), null)
})

test("legsLabel names each leg", () => {
  const leg = { type: "P", strike: 152.5, bid: 1, ask: 1, iv: 0.3, openInterest: 500 } as const
  assert.equal(legsLabel([{ ...leg, qty: 1 }]), "Buy $152.5 put")
  assert.equal(legsLabel([{ ...leg, qty: 1 }, { ...leg, strike: 135, qty: -1 }]), "Buy $152.5 put · sell $135 put")
})

test("a credit spread leads with the sold leg", () => {
  const leg = { type: "P", strike: 100, bid: 1, ask: 1, iv: 0.3, openInterest: 500 } as const
  assert.equal(legsLabel([{ ...leg, qty: -1 }, { ...leg, strike: 90, qty: 1 }]), "Sell $100 put · buy $90 put")
})

test("a chain with calls and puts passes both through", () => {
  const MID_P = bsPrice("P", 100, 95, 0.04, 0.3, (Date.parse("2027-03-19") - Date.parse("2026-12-07")) / 86400000 / 365)
  const mixed = { ...row, chain: [...row.chain!, ["2027-03-19", "P", 95, MID_P - 0.05, MID_P + 0.05, null, 300, 5]] } as typeof row
  const { quotes } = toEngine(mixed, curve)!
  assert.deepEqual(quotes.map((q) => q.type), ["C", "C", "P"])
  assert.ok(Math.abs(quotes[2].iv - 0.3) < 1e-6)
})

test("the latest run is the newest fetched_at, null without setups", () => {
  assert.equal(latestRun([{ fetched_at: "2026-12-04T22:00:00+00:00" }, { fetched_at: "2026-12-05T22:00:00+00:00" }]), "2026-12-05T22:00:00+00:00")
  assert.equal(latestRun([]), null)
})

test("the row's drift standard errors reach the engine and each choice carries its cautious drift return", () => {
  assert.equal(toEngine(row, curve)!.setup.driftSe, undefined)
  const driftSe = Array.from({ length: 61 }, (_, d) => (d > 20 ? 0.001 : null))
  assert.deepEqual(toEngine({ ...row, drift_se: driftSe }, curve)!.setup.driftSe, driftSe)
  const long = [...curve, ...Array.from({ length: 60 }, (_, d) => point(10, d + 2, 0.001 * d, 100))]
  const choice = chooseTrades({ ...row, days_elapsed: 1, drift_se: driftSe.map((_, d) => (d > 1 ? 0.001 : null)) }, long)?.any
  assert.ok(choice && typeof choice === "object" && typeof choice.cautiousDriftReturn === "number")
  const none = chooseTrades({ ...row, days_elapsed: 1 }, long)?.any
  assert.ok(none && typeof none === "object" && none.cautiousDriftReturn === null)
  assert.ok(typeof choice.best.score === "number" && Number.isFinite(choice.best.score))
})

test("the stock's beta goes to the engine, and a missing one stays null", () => {
  assert.equal(toEngine({ ...row, beta: 1.4 }, curve)!.setup.beta, 1.4)
  assert.equal(toEngine({ ...row, beta: undefined }, curve)!.setup.beta, null)
})

test("both sides are priced market-neutral, so a bull row needs no beta", () => {
  const long = [...curve, ...Array.from({ length: 60 }, (_, d) => point(10, d + 2, 0.001 * d, 100))]
  assert.equal(assumptionsOf(row).hedgeMarket, true)
  assert.equal(assumptionsOf({ ...row, side: "bear" }).hedgeMarket, true)
  const pick = chooseTrades({ ...row, days_elapsed: 1, beta: null }, long)?.any
  assert.ok(pick && typeof pick === "object" && Number.isFinite(pick.best.expectedReturn))
  const withBeta = chooseTrades({ ...row, days_elapsed: 1, beta: 2 }, long)?.any
  assert.ok(withBeta && typeof withBeta === "object" && withBeta.best.expectedReturn === pick.best.expectedReturn)
})

test("chooseTrades prices with the stock's own vol ratio, and with the default when it has none", () => {
  const long = [...curve, ...Array.from({ length: 60 }, (_, d) => point(10, d + 2, 0.001 * d, 100))]
  const ret = (r: typeof row) => {
    const pick = chooseTrades({ ...r, days_elapsed: 1 }, long)?.any
    assert.ok(pick && typeof pick === "object")
    return pick.best.expectedReturn
  }
  assert.equal(assumptionsOf({ ...row, rv_ratio: 0.8 }).rvRatio, 0.8)
  assert.equal(assumptionsOf({ ...row, rv_ratio: null }).rvRatio, 0.97)
  assert.equal(ret({ ...row, rv_ratio: null }), ret({ ...row, rv_ratio: 0.97 }))
  assert.equal(ret(row), ret({ ...row, rv_ratio: 0.97 }))
  assert.notEqual(ret({ ...row, rv_ratio: 0.9 }), ret({ ...row, rv_ratio: 0.97 }))
  assert.equal(ret({ ...row, rv_ratio: 0.5 }), ret({ ...row, rv_ratio: 0.85 }))
})

test("each choice carries the study's drift to its exit, that drift's standard error and the break-even drift", () => {
  const long = [...curve, ...Array.from({ length: 60 }, (_, d) => point(10, d + 2, 0.001 * d, 100))]
  const driftSe = Array.from({ length: 61 }, (_, d) => (d > 1 ? 0.0005 * d : null))
  const r = { ...row, days_elapsed: 1, drift_se: driftSe }
  const choice = chooseTrades(r, long)?.any
  assert.ok(choice && typeof choice === "object")
  const { setup } = toEngine(r, long)!
  const day = 1 + choice.best.h
  assert.equal(choice.studyDrift, setup.curve[day] - setup.curve[1])
  assert.ok(choice.studyDrift > 0)
  assert.equal(choice.driftSe, driftSe[day])
  assert.equal(choice.breakEven, breakEvenDrift(setup, choice, assumptionsOf(r)))
  const { parts } = evaluate({ ...setup, curve: setup.curve.map((v, d) => (d === day ? setup.curve[1] + choice.breakEven! : v)) }, choice.legs, choice.expiry, choice.best.h, assumptionsOf(r))
  assert.ok(choice.breakEven !== null && Math.abs(parts.drift + parts.costs) < 1e-9)
  const noSe = chooseTrades({ ...r, drift_se: null }, long)?.any
  assert.ok(noSe && typeof noSe === "object" && noSe.driftSe === null && noSe.studyDrift === choice.studyDrift)
})

test("toTodaySetup drops the chain and drift_se and keeps the choices", () => {
  const out = toTodaySetup({ ...row, drift_se: [0.01] }, curve)
  assert.ok(!("chain" in out.setup) && !("drift_se" in out.setup))
  assert.equal(out.setup.ticker, "AAA")
  assert.deepEqual(out.choices, chooseTrades(row, curve))
  assert.equal(toTodaySetup({ ...row, chain: null }, curve).choices, null)
})

test("a kind with no liquid trade says why: thin quotes, or no trade at all without a chain", () => {
  const long = [...curve, ...Array.from({ length: 60 }, (_, d) => point(10, d + 2, 0.001 * d, 100))]
  const illiquid = row.chain!.map(([e, t, k, b, a, iv]) => [e, t, k, b, a, iv, 5, 0])
  assert.equal(chooseTrades({ ...row, days_elapsed: 1, chain: illiquid } as typeof row, long)?.any, "thin quotes")
  assert.equal(chooseTrades({ ...row, days_elapsed: 1, chain: [] }, long), null)
})
