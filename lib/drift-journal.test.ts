// Run with: node --test lib/drift-journal.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { parseManualTrade } from "./drift-journal.ts"

const good = {
  ticker: "AAPL", report_date: "2026-11-01", side: "bull", structure: "bull call spread", expiry: "2027-01-15",
  legs: [{ type: "C", strike: 100, qty: 1, entry_price: 4.1 }, { type: "C", strike: 110, qty: -1, entry_price: 1.2 }],
  opened_on: "2026-12-07", entry_spot: 101.5, planned_exit: "2026-12-21",
}

test("a well-formed trade passes with defaults filled in", () => {
  const out = parseManualTrade(good)
  assert.ok("trade" in out && out.trade.contracts === 1 && out.trade.anomaly === "earnings-drift")
})

test("bad input is named, not forwarded", () => {
  const bad = (over: object) => "error" in parseManualTrade({ ...good, ...over })
  assert.ok(bad({ structure: "straddle" }))
  assert.ok(bad({ legs: [{ type: "C", strike: 100, qty: 2, entry_price: 4 }] }))
  assert.ok(bad({ legs: [{ type: "C", strike: 100, qty: 1, entry_price: 0 }] }))
  assert.ok(bad({ legs: [] }))
  assert.ok(bad({ contracts: 1.5 }))
  assert.ok(bad({ opened_on: "yesterday" }))
  assert.ok(bad({ ticker: "aapl" }))
  assert.ok(bad({ anomaly: "momentum" }))
  assert.ok("error" in parseManualTrade("x"))
})

const leg = (type: "C" | "P", qty: 1 | -1, strike: number) => ({ type, qty, strike, entry_price: 2 })
const shapes: [string, "bull" | "bear", ReturnType<typeof leg>[]][] = [
  ["call", "bull", [leg("C", 1, 100)]],
  ["bull call spread", "bull", [leg("C", 1, 100), leg("C", -1, 110)]],
  ["bull put spread", "bull", [leg("P", -1, 110), leg("P", 1, 100)]],
  ["put", "bear", [leg("P", 1, 100)]],
  ["bear put spread", "bear", [leg("P", 1, 110), leg("P", -1, 100)]],
  ["bear call spread", "bear", [leg("C", -1, 100), leg("C", 1, 110)]],
]

test("each structure accepts its own legs in either order and rejects the others'", () => {
  for (const [structure, side, legs] of shapes) {
    const ok = (l: object[], over = {}) => "trade" in parseManualTrade({ ...good, structure, side, legs: l, ...over })
    assert.ok(ok(legs), structure)
    assert.ok(ok([...legs].reverse()), `${structure} reversed`)
    assert.ok(!ok(legs, { side: side === "bull" ? "bear" : "bull" }), `${structure} wrong side`)
    for (const [other, , otherLegs] of shapes) if (other !== structure) assert.ok(!ok(otherLegs), `${structure} given ${other} legs`)
    if (legs.length === 2) {
      assert.ok(!ok(legs.map((l) => ({ ...l, strike: 100 }))), `${structure} equal strikes`)
      assert.ok(!ok(legs.map((l, i) => ({ ...l, strike: legs[1 - i].strike }))), `${structure} swapped strikes`)
    }
  }
})

test("a planned exit is required and must fall between opening and expiry", () => {
  const bad = (planned_exit: unknown) => "error" in parseManualTrade({ ...good, planned_exit })
  assert.ok(bad(null) && bad(undefined) && bad("2026-12-06") && bad("2027-01-16"))
  assert.ok(!bad("2026-12-07") && !bad("2027-01-15"))
})
