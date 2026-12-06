// Run with: node --test lib/journal-greeks.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import type { DriftJournalMark, DriftJournalRow } from "./drift"
import { bsPrice } from "./option-lab.ts"
import { capitalAtRisk, decompose, expectedEffects, pnlToDate, snapshotOf } from "./journal-greeks.ts"

const close = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`)

const R = 0.04
const price = (type: "C" | "P", S: number, K: number, v: number, days: number) => bsPrice(type, S, K, R, v, days / 365)

const base: DriftJournalRow = {
  id: 1, source: "paper", ticker: "TEST", report_date: "2026-11-20", side: "bull", structure: "call", expiry: "2027-03-05",
  legs: [{ type: "C", strike: 100, qty: 1, entry_price: price("C", 100, 100, 0.3, 90), entry_iv: 0.3 }],
  contracts: 1, opened_on: "2026-12-05", entry_spot: 100, planned_exit: "2027-01-04", expected_return: 0.1,
  expected: { parts: { carry: 0, cash: 0, market: 0, drift: 0, costs: 0 }, greekParts: { delta: 3, gamma: 0.2, theta: -1, vega: 0, residual: 0 }, probProfit: 0.5, p10: -1, p50: 0, p90: 1 },
  entry_greeks: null, next_report: null, status: "open", closed_on: null, exit_spot: null, exit_legs: null, realized_pnl: null, close_reason: null, notes: null, anomaly: "earnings-drift",
}
const mark = (date: string, spot: number, legs: { mid: number; iv: number }[], value: number): DriftJournalMark => ({
  journal_id: 1, date, spot, legs: legs.map((l) => ({ bid: l.mid, ask: l.mid, ...l })), value,
})

test("a single call reproduces the hand-built Greek attribution", () => {
  const p1 = price("C", 103, 100, 0.32, 80)
  const e = decompose(base, snapshotOf(base, mark("2026-12-15", 103, [{ mid: p1, iv: 0.32 }], p1)))!
  // Reference values from an independent scipy Black-Scholes run: entry delta .55594, gamma .026516, theta -.038081/day, vega .19615/pt.
  close(e.delta, 166.78, 0.05)
  close(e.gamma, 11.93, 0.05)
  close(e.theta, -38.08, 0.05)
  close(e.vega, 39.23, 0.05)
  close(e.gross, 175.5, 0.05)
  close(e.unexplained, 175.5 - (166.78 + 11.93 - 38.08 + 39.23), 0.1)
  close(e.errorPct!, e.unexplained / e.gross, 1e-12)
  assert.equal(e.days, 10)
})

test("a spread with a short leg flips that leg's effects", () => {
  const row: DriftJournalRow = {
    ...base, structure: "bull call spread", contracts: 2,
    legs: [
      { type: "C", strike: 100, qty: 1, entry_price: price("C", 100, 100, 0.3, 90), entry_iv: 0.3 },
      { type: "C", strike: 110, qty: -1, entry_price: price("C", 100, 110, 0.3, 90), entry_iv: 0.3 },
    ],
  }
  const p = [price("C", 104, 100, 0.3, 85), price("C", 104, 110, 0.3, 85)]
  const e = decompose(row, snapshotOf(row, mark("2026-12-10", 104, p.map((mid) => ({ mid, iv: 0.3 })), p[0] - p[1])))!
  const long = decompose(base, snapshotOf(base, mark("2026-12-10", 104, [{ mid: p[0], iv: 0.3 }], p[0])))!
  assert.ok(e.delta > 0 && e.delta < long.delta * 2)
  close(e.gross, 200 * (p[0] - p[1] - (row.legs[0].entry_price - row.legs[1].entry_price)), 1e-9)
  assert.equal(capitalAtRisk(row.legs), row.legs[0].entry_price - row.legs[1].entry_price)
  // Same vol and a small move: the unexplained part is small next to the gross.
  assert.ok(Math.abs(e.errorPct!) < 0.1)
})

test("capital at risk follows the long and short roles, whatever the leg order", () => {
  const leg = (type: "C" | "P", qty: 1 | -1, strike: number, entry_price: number) => ({ type, qty, strike, entry_price, entry_iv: null })
  const cases: [string, ReturnType<typeof leg>[], number][] = [
    ["call", [leg("C", 1, 100, 4)], 4],
    ["put", [leg("P", 1, 100, 3)], 3],
    ["bull call spread", [leg("C", 1, 100, 4), leg("C", -1, 110, 1.5)], 2.5],
    ["bear put spread", [leg("P", 1, 110, 4), leg("P", -1, 100, 1.5)], 2.5],
    ["bull put spread", [leg("P", -1, 110, 5), leg("P", 1, 100, 2)], 7],
    ["bear call spread", [leg("C", -1, 100, 5), leg("C", 1, 110, 2)], 7],
  ]
  for (const [, legs, risk] of cases) {
    close(capitalAtRisk(legs), risk, 1e-12)
    close(capitalAtRisk([...legs].reverse()), risk, 1e-12)
  }
})

test("a closed row decomposes from its exit legs and realised pnl", () => {
  const p1 = price("C", 103, 100, 0.3, 80)
  const closed: DriftJournalRow = {
    ...base, status: "closed", closed_on: "2026-12-15", exit_spot: 103, realized_pnl: (p1 - 0.05 - base.legs[0].entry_price) * 100,
    exit_legs: [{ bid: p1 - 0.05, ask: p1 + 0.05, mid: p1, iv: 0.3, exit_price: p1 - 0.05 }],
  }
  const e = decompose(closed, snapshotOf(closed, null))!
  close(e.gross, closed.realized_pnl!, 1e-9)
  assert.equal(pnlToDate(closed, null)!.dollars, closed.realized_pnl)
})

test("no elapsed days means no theta, and no mark means no decomposition", () => {
  const e = decompose(base, snapshotOf(base, mark("2026-12-05", 100, [{ mid: base.legs[0].entry_price, iv: 0.3 }], base.legs[0].entry_price)))!
  assert.equal(e.theta, 0)
  assert.equal(e.delta, 0)
  assert.equal(decompose(base, snapshotOf(base, null)), null)
})

test("expected effects scale with the days elapsed, capped at the planned hold", () => {
  close(expectedEffects(base, 15)!.delta, 1.5 * 100, 1e-9)
  assert.equal(expectedEffects(base, 90)!.delta, 300)
  assert.equal(expectedEffects({ ...base, expected: null }, 5), null)
})
