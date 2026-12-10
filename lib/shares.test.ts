// Run with: node --test lib/shares.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { shareTrade, shareVerdict, type ShareInput } from "./shares.ts"

const near = (a: number | null | undefined, b: number) => assert.ok(typeof a === "number" && Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
// Up 0.1% a day; 2026-12-07 is a Monday.
const input: ShareInput = {
  side: "bull", daysElapsed: 2, horizon: 12, entryDate: "2026-12-07", nextReport: "2027-02-10",
  curve: Array.from({ length: 31 }, (_, d) => d * 0.001),
}

test("a long holds to the end of the window and pays the round trip only", () => {
  const t = shareTrade(input)!
  assert.deepEqual([t.h, t.exitDate], [10, "2026-12-21"])
  near(t.drift, 0.01)
  near(t.costs, 0.0015)
  near(t.expectedReturn, 0.0085)
})

test("a short takes the opposite drift and pays borrow pro rata, more when heavily shorted", () => {
  const bear = shareTrade({ ...input, side: "bear", curve: input.curve.map((v) => -v) })!
  near(bear.drift, 0.01)
  near(bear.costs, 0.0015 + (0.01 * 10) / 252)
  near(shareTrade({ ...input, side: "bear", heavilyShorted: true })!.costs, 0.0015 + (0.05 * 10) / 252)
  near(shareTrade({ ...input, side: "bear" })!.drift, -0.01)
  near(shareTrade({ ...input, heavilyShorted: true })!.costs, 0.0015)
})

test("the exit is no later than the session before the next report, unless held through it", () => {
  const t = shareTrade({ ...input, nextReport: "2026-12-14" })!
  assert.deepEqual([t.h, t.exitDate], [4, "2026-12-11"])
  near(t.drift, 0.004)
  // Christmas is closed, so the session before the 28th is the 24th.
  assert.equal(shareTrade({ ...input, horizon: 30, nextReport: "2026-12-28" })!.exitDate, "2026-12-24")
  assert.equal(shareTrade({ ...input, nextReport: "2026-12-14", throughReport: true })!.h, 10)
})

test("no session left or no curve value gives null", () => {
  assert.equal(shareTrade({ ...input, daysElapsed: 12 }), null)
  assert.equal(shareTrade({ ...input, daysElapsed: 13 }), null)
  assert.equal(shareTrade({ ...input, nextReport: "2026-12-08" }), null)
  assert.equal(shareTrade({ ...input, curve: input.curve.slice(0, 12) }), null)
  assert.equal(shareTrade({ ...input, curve: input.curve.map((v, d) => (d === 12 ? (null as unknown as number) : v)) }), null)
})

test("the cautious return needs a standard error, and an edge needs it above zero", () => {
  const none = shareTrade(input)!
  assert.deepEqual([none.driftSe, none.cautiousReturn, none.edge], [null, null, false])
  const se = (x: number) => shareTrade({ ...input, driftSe: Array.from({ length: 13 }, () => x) })!
  near(se(0.002).cautiousReturn, 0.01 - 1.96 * 0.002 - 0.0015)
  assert.equal(se(0.002).edge, true)
  assert.equal(se(0.005).edge, false)
})

test("the verdict says why a trade fails the test", () => {
  const verdict = (se?: number) => shareVerdict(shareTrade({ ...input, driftSe: se === undefined ? null : Array.from({ length: 13 }, () => se) })!)
  // The drift is 1% and costs 0.15%, so before costs its low end is 1% less 1.96 standard errors.
  assert.deepEqual([verdict(), verdict(0.002), verdict(0.005), verdict(0.006)], ["unjudged", "passes", "costs", "uncertain"])
})

test("a volatility gives a normal range around the expected return; none gives nulls", () => {
  const none = shareTrade(input)!
  assert.deepEqual([none.probProfit, none.p10, none.p90], [null, null, null])
  const t = shareTrade({ ...input, vol: 0.3 })!
  const sd = 0.3 * Math.sqrt(10 / 252)
  near(t.p10, 0.0085 - 1.2815515655446004 * sd)
  near(t.p90, 0.0085 + 1.2815515655446004 * sd)
  // N(0.0085 / sd)
  assert.ok(Math.abs(t.probProfit! - 0.55655) < 1e-4)
})
