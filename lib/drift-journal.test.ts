// Run with: node --test lib/drift-journal.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { parseManualTrade } from "./drift-journal.ts"

const good = {
  ticker: "AAPL", report_date: "2026-11-01", side: "bull", structure: "bull call spread", expiry: "2027-01-15",
  legs: [{ type: "C", strike: 100, qty: 1, entry_price: 4.1 }, { type: "C", strike: 110, qty: -1, entry_price: 1.2 }],
  opened_on: "2026-12-07", entry_spot: 101.5,
}

test("a well-formed trade passes with defaults filled in", () => {
  const out = parseManualTrade(good)
  assert.ok("trade" in out && out.trade.contracts === 1 && out.trade.planned_exit === null && out.trade.anomaly === "earnings-drift")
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
