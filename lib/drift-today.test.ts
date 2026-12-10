// Run with: node --test lib/drift-today.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import type { Choice } from "./drift-setups.ts"
import type { Signal } from "./drift-signal.ts"
import { driftGap, driftSure, median, rowKind, summarise, type RowKind } from "./drift-today.ts"

const ok: Signal = { status: "ok", z: 0, warnings: [], reason: null }
const bad: Signal = { status: "contradicted", z: 1.5, warnings: [], reason: "against" }
const choice = (over: Partial<Choice> = {}, ret = -0.1, cautious: number | null = -0.2): Choice => ({
  structure: "call", expiry: "2027-03-19", legs: [],
  best: { h: 10, exitDate: "2027-01-05", entryCost: 3, expectedReturn: ret, score: 0, probProfit: 0.4, p10: -1, p90: 1, flags: [], liquidity: 80 },
  cautiousDriftReturn: cautious, breakEven: 0.03, studyDrift: 0.005, driftSe: 0.004, ...over,
})

test("a contradicted signal wins over any trade, stale or not", () => {
  assert.equal(rowKind({ signal: bad, best: choice(), stale: false }), "contradicted")
  assert.equal(rowKind({ signal: bad, best: undefined, stale: true }), "contradicted")
})

test("a fresh trade has an edge only when its return and cautious drift return are both positive", () => {
  const kind = (ret: number, cautious: number | null) => rowKind({ signal: ok, best: choice({}, ret, cautious), stale: false })
  assert.equal(kind(0.05, 0.01), "edge")
  assert.deepEqual([kind(0.05, -0.01), kind(0.05, null), kind(-0.05, 0.01)], ["noedge", "noedge", "noedge"])
})

test("a stale run or a missing trade is none", () => {
  assert.equal(rowKind({ signal: ok, best: choice({}, 0.05, 0.01), stale: true }), "none")
  assert.equal(rowKind({ signal: ok, best: undefined, stale: false }), "none")
})

test("the drift gap is in the trade's direction: a bear's negative drift becomes positive", () => {
  assert.deepEqual(driftGap("bull", choice({ breakEven: 0.03, studyDrift: 0.005, driftSe: 0.004 })), { need: 0.03, have: 0.005, se: 0.004 })
  assert.deepEqual(driftGap("bear", choice({ breakEven: -0.03, studyDrift: -0.005, driftSe: null })), { need: 0.03, have: 0.005, se: null })
  assert.deepEqual(driftGap("bear", choice({ breakEven: -0.03, studyDrift: 0.01 })), { need: 0.03, have: -0.01, se: 0.004 })
})

test("no break-even means no gap", () => {
  assert.equal(driftGap("bull", choice({ breakEven: null })), null)
  assert.equal(driftGap("bear", choice({ breakEven: null })), null)
})

test("the drift is sure when its 95% low end is above zero, in the side's direction, and never without a standard error", () => {
  assert.equal(driftSure("bull", choice({ studyDrift: 0.02, driftSe: 0.01 })), true)
  assert.equal(driftSure("bull", choice({ studyDrift: 0.02, driftSe: 0.011 })), false)
  assert.equal(driftSure("bear", choice({ studyDrift: -0.02, driftSe: 0.01 })), true)
  assert.equal(driftSure("bear", choice({ studyDrift: 0.02, driftSe: 0.001 })), false)
  assert.equal(driftSure("bull", choice({ studyDrift: 0.02, driftSe: null })), false)
})

test("median of odd and even counts, null when empty", () => {
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([4, 1, 3, 2]), 2.5)
  assert.equal(median([]), null)
})

const row = (kind: RowKind, best?: Choice, side: "bull" | "bear" = "bull") => ({ kind, setup: { side }, best })

test("summarise counts the kinds and takes medians over tested rows with a break-even", () => {
  const rows = [
    row("edge", choice({ breakEven: 0.01, studyDrift: 0.02, driftSe: 0.005 }, 0.1, 0.05)),
    row("noedge", choice({ breakEven: 0.03, studyDrift: 0.01, driftSe: 0.01 })),
    row("noedge", choice({ breakEven: 0.05, studyDrift: 0.02, driftSe: null })),
    row("noedge", choice({ breakEven: null, studyDrift: 0.9, driftSe: 0.001 })),
    row("contradicted", choice({ breakEven: 0.5, studyDrift: 0.5 })),
    row("contradicted"),
    row("none", choice()),
    row("none"),
  ]
  assert.deepEqual(summarise(rows), { open: 8, tested: 4, standing: 5, edge: 1, contradicted: 2, medianNeed: 0.03, medianHave: 0.02, sure: 2 })
})

test("summarise: an even count of gaps averages the middle two, bears are flipped, and nothing tested gives null medians", () => {
  const rows = [
    row("noedge", choice({ breakEven: -0.02, studyDrift: -0.004, driftSe: 0.001 }), "bear"),
    row("noedge", choice({ breakEven: 0.04, studyDrift: 0.006, driftSe: 0.001 })),
  ]
  const s = summarise(rows)
  assert.ok(Math.abs(s.medianNeed! - 0.03) < 1e-12 && Math.abs(s.medianHave! - 0.005) < 1e-12)
  assert.equal(s.sure, 2)
  assert.deepEqual(summarise([row("contradicted", choice()), row("none")]), { open: 2, tested: 0, standing: 1, edge: 0, contradicted: 1, medianNeed: null, medianHave: null, sure: 0 })
  assert.deepEqual(summarise([]), { open: 0, tested: 0, standing: 0, edge: 0, contradicted: 0, medianNeed: null, medianHave: null, sure: 0 })
})
