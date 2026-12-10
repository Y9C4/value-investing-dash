// Run with: node --test lib/drift-setups.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { breakEvenDrift, bsPrice, evaluate } from "./option-lab.ts"
import { neutralPath } from "./drift-paths.ts"
import type { DriftSetup } from "./drift.ts"
import { shareTrade } from "./shares.ts"
import { assumptionsOf, atmIv, chooseTrades, expectedCurve, latestRun, legsLabel, toEngine, toTodaySetup } from "./drift-setups.ts"

const point = (decile: number, day: number, car: number, events = 1) => ({ decile, day, car, events })
const curve = [
  point(9, -1, 0.5), point(10, -1, 0.5), point(1, -1, 0.5), point(9, 0, 0), point(10, 0, 0), point(1, 0, 0),
  point(9, 1, 0.01, 300), point(10, 1, 0.03, 100), point(9, 3, 0.05, 1), point(1, 1, -0.02), point(2, 1, -0.04), point(5, 1, 0.03),
]
// Decile 10 gains 0.1% a day after day 2 and decile 5 nothing, so the top fifth runs ahead of the average stock.
const long = [
  ...curve,
  ...Array.from({ length: 60 }, (_, d) => point(10, d + 2, 0.001 * d, 100)),
  ...Array.from({ length: 60 }, (_, d) => point(5, d + 2, 0, 100)),
]
const bullCurve = expectedCurve(curve, true)
const bullLong = expectedCurve(long, true)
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
} as DriftSetup

test("bull is deciles 9-10 against all deciles, indexed by day, a day with only the side's events adding nothing", () => {
  const { setup } = toEngine(row, bullCurve)!
  assert.equal(setup.curve.length, 4)
  assert.equal(setup.curve[0], 0)
  // day 1: the side's mean step 0.015 less the all-decile mean step (3 + 3 - 0.02 - 0.04 + 0.03) / 403
  assert.ok(Math.abs(setup.curve[1] - (0.015 - 5.97 / 403)) < 1e-12)
  assert.equal(setup.curve[2], setup.curve[1])
  assert.equal(setup.curve[3], setup.curve[1])
})

test("the expected curve is the cumulative neutral path from day 0, and toEngine uses it from any day with the standard error raw", () => {
  const fromPath = (bull: boolean) =>
    neutralPath(long, bull ? [9, 10] : [1, 2]).filter((p) => p.day >= 0).reduce<number[]>((out, { day, car }) => {
      while (out.length < day) out.push(out.at(-1) ?? 0)
      out[day] = car
      return out
    }, [])
  assert.deepEqual(expectedCurve(long, true), fromPath(true))
  assert.deepEqual(expectedCurve(long, false), fromPath(false))
  assert.equal(expectedCurve(long, true).length, 62)
  const bull = expectedCurve(long, true)
  assert.deepEqual(toEngine({ ...row, days_elapsed: 1 }, bullLong)!.setup.curve, bull)
  assert.deepEqual(toEngine({ ...row, days_elapsed: 0 }, bullLong)!.setup.curve, bull)
  const driftSe = [null, null, 0.01, 0.02]
  assert.deepEqual(toEngine({ ...row, days_elapsed: 1, drift_se: driftSe }, bullCurve)!.setup.driftSe, driftSe)
})

test("bear uses deciles 1-2 and the row's own fields", () => {
  const { setup } = toEngine({ ...row, side: "bear" }, expectedCurve(curve, false))!
  assert.ok(Math.abs(setup.curve[1] - (-0.03 - 5.97 / 403)) < 1e-12)
  assert.deepEqual(
    [setup.side, setup.spot, setup.entryDate, setup.nextReport, setup.daysElapsed, setup.rate],
    ["bear", 100, "2026-12-07", "2027-02-10", 20, 0.04],
  )
})

test("quotes take their volatility from the mid and drop prices outside no-arbitrage bounds", () => {
  const { quotes } = toEngine(row, bullCurve)!
  assert.equal(quotes.length, 2)
  assert.ok(Math.abs(quotes[0].iv - 0.3) < 1e-6)
  assert.deepEqual([quotes[0].openInterest, quotes[0].volume, quotes[1].strike, quotes[1].openInterest], [500, 10, 120, 0])
  // a $90 call quoted at 5.1 is worth less than its $10+ intrinsic value
  assert.ok(!quotes.some((q) => q.strike === 90))
})

test("no chain, no spot or no curve gives null", () => {
  assert.equal(toEngine({ ...row, chain: null }, bullCurve), null)
  assert.equal(toEngine({ ...row, spot: null }, bullCurve), null)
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
  const { quotes } = toEngine(mixed, bullCurve)!
  assert.deepEqual(quotes.map((q) => q.type), ["C", "C", "P"])
  assert.ok(Math.abs(quotes[2].iv - 0.3) < 1e-6)
})

test("the latest run is the newest fetched_at, null without setups", () => {
  assert.equal(latestRun([{ fetched_at: "2026-12-04T22:00:00+00:00" }, { fetched_at: "2026-12-05T22:00:00+00:00" }]), "2026-12-05T22:00:00+00:00")
  assert.equal(latestRun([]), null)
})

test("the row's drift standard errors reach the engine and each choice carries its cautious drift return", () => {
  assert.equal(toEngine(row, bullCurve)!.setup.driftSe, undefined)
  const driftSe = Array.from({ length: 61 }, (_, d) => (d > 20 ? 0.001 : null))
  assert.deepEqual(toEngine({ ...row, drift_se: driftSe }, bullCurve)!.setup.driftSe, driftSe)
  const choice = chooseTrades({ ...row, days_elapsed: 1, drift_se: driftSe.map((_, d) => (d > 1 ? 0.001 : null)) }, bullLong)?.any
  assert.ok(choice && typeof choice === "object" && typeof choice.cautiousDriftReturn === "number")
  const none = chooseTrades({ ...row, days_elapsed: 1 }, bullLong)?.any
  assert.ok(none && typeof none === "object" && none.cautiousDriftReturn === null)
  assert.ok(typeof choice.best.score === "number" && Number.isFinite(choice.best.score))
})

test("the stock's beta goes to the engine, and a missing one stays null", () => {
  assert.equal(toEngine({ ...row, beta: 1.4 }, bullCurve)!.setup.beta, 1.4)
  assert.equal(toEngine({ ...row, beta: undefined }, bullCurve)!.setup.beta, null)
})

test("both sides are priced market-neutral, so a bull row needs no beta", () => {
  assert.equal(assumptionsOf(row).hedgeMarket, true)
  assert.equal(assumptionsOf({ ...row, side: "bear" }).hedgeMarket, true)
  const pick = chooseTrades({ ...row, days_elapsed: 1, beta: null }, bullLong)?.any
  assert.ok(pick && typeof pick === "object" && Number.isFinite(pick.best.expectedReturn))
  const withBeta = chooseTrades({ ...row, days_elapsed: 1, beta: 2 }, bullLong)?.any
  assert.ok(withBeta && typeof withBeta === "object" && withBeta.best.expectedReturn === pick.best.expectedReturn)
})

test("chooseTrades prices with the stock's own vol ratio, and with the default when it has none", () => {
  const ret = (r: typeof row) => {
    const pick = chooseTrades({ ...r, days_elapsed: 1 }, bullLong)?.any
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
  const driftSe = Array.from({ length: 61 }, (_, d) => (d > 1 ? 0.0005 * d : null))
  const r = { ...row, days_elapsed: 1, drift_se: driftSe }
  const choice = chooseTrades(r, bullLong)?.any
  assert.ok(choice && typeof choice === "object")
  const { setup } = toEngine(r, bullLong)!
  const day = 1 + choice.best.h
  assert.equal(choice.studyDrift, setup.curve[day] - setup.curve[1])
  assert.ok(choice.studyDrift > 0)
  assert.equal(choice.driftSe, driftSe[day])
  assert.equal(choice.breakEven, breakEvenDrift(setup, choice, assumptionsOf(r)))
  const { parts } = evaluate({ ...setup, curve: setup.curve.map((v, d) => (d === day ? setup.curve[1] + choice.breakEven! : v)) }, choice.legs, choice.expiry, choice.best.h, assumptionsOf(r))
  assert.ok(choice.breakEven !== null && Math.abs(parts.drift + parts.costs) < 1e-9)
  const noSe = chooseTrades({ ...r, drift_se: null }, bullLong)?.any
  assert.ok(noSe && typeof noSe === "object" && noSe.driftSe === null && noSe.studyDrift === choice.studyDrift)
})

test("toTodaySetup drops the chain and drift_se and keeps the choices", () => {
  const out = toTodaySetup({ ...row, drift_se: [0.01] }, curve)
  assert.ok(!("chain" in out.setup) && !("drift_se" in out.setup))
  assert.equal(out.setup.ticker, "AAA")
  assert.deepEqual(out.choices, chooseTrades(row, bullCurve))
  assert.equal(toTodaySetup({ ...row, chain: null }, curve).choices, null)
})

test("a kind with no liquid trade says why: thin quotes, or no trade at all without a chain", () => {
  const illiquid = row.chain!.map(([e, t, k, b, a, iv]) => [e, t, k, b, a, iv, 5, 0])
  assert.equal(chooseTrades({ ...row, days_elapsed: 1, chain: illiquid } as typeof row, bullLong)?.any, "thin quotes")
  assert.equal(chooseTrades({ ...row, days_elapsed: 1, chain: [] }, bullLong), null)
})

test("toTodaySetup adds the share trade to day 60 on the same curve, ranged by the quotes' at-the-money volatility", () => {
  const driftSe = Array.from({ length: 61 }, (_, d) => (d > 1 ? 0.001 : null))
  const r = { ...row, days_elapsed: 1, drift_se: driftSe, next_report: "2027-06-01" }
  const { shares } = toTodaySetup(r, long)
  const { setup, quotes } = toEngine(r, bullLong)!
  assert.deepEqual(shares, shareTrade({ side: "bull", daysElapsed: 1, horizon: 60, entryDate: r.entry_date, nextReport: r.next_report, curve: setup.curve, driftSe, vol: atmIv(setup.spot, quotes) }))
  assert.equal(shares!.h, 59)
  assert.ok(shares!.probProfit !== null)
  const noChain = toTodaySetup({ ...r, chain: null }, long).shares!
  assert.ok(noChain.probProfit === null && noChain.expectedReturn === shares!.expectedReturn)
})
