// Run with: node --test lib/trade-plan.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import type { Leg } from "./option-lab.ts"
import { LEGGING_WARNING, SIZING_DEFAULTS, breakevenAtExpiry, closingOrders, contractName, openingOrders, payoffCurve, sizePosition, ticketText, valueAtExpiry } from "./trade-plan.ts"

const leg = (type: "C" | "P", strike: number, qty: 1 | -1, bid: number, ask: number): Leg => ({ type, strike, qty, bid, ask, iv: 0.3, openInterest: 500 })
const longCall = [leg("C", 170, 1, 16, 17)]
const putCredit = [leg("P", 100, -1, 5, 5.4), leg("P", 90, 1, 1.9, 2)]

test("break-even at expiry for a long call, a credit put spread and with commissions", () => {
  assert.ok(Math.abs(breakevenAtExpiry(longCall, 17)! - 187) < 1e-6)
  assert.ok(Math.abs(breakevenAtExpiry(longCall, 17, 0.2)! - 187.2) < 1e-6)
  // credit 5 - 2 = 3 received, so the short $100 put breaks even at 97
  assert.ok(Math.abs(breakevenAtExpiry(putCredit, 2 - 5)! - 97) < 1e-6)
  assert.equal(breakevenAtExpiry([leg("C", 100, 1, 1, 1)], -5), null)
})

test("sizing: the smaller of the position limit and the max-loss guide binds, commissions count once per order", () => {
  const r = { capitalAtRisk: 10, entryCost: 10, maxGain: null, maxLoss: 10 }
  const p = sizePosition(r, longCall, SIZING_DEFAULTS)
  assert.deepEqual([p.byLimit, p.byLoss, p.contracts, p.binding, p.commissions], [50, 19, 19, "max-loss guide", 20])
  assert.equal(p.cost, 19000)
  assert.equal(p.maxLoss, 19020)
  assert.equal(p.maxGain, null)
  const wide = sizePosition(r, longCall, { ...SIZING_DEFAULTS, lossPct: 10 })
  assert.deepEqual([wide.byLimit, wide.byLoss, wide.binding], [50, 99, "position limit"])
  const none = sizePosition(r, longCall, { ...SIZING_DEFAULTS, capital: 500 })
  assert.deepEqual([none.contracts, none.maxLoss, none.commissions], [0, 0, 0])
  const credit = sizePosition({ capitalAtRisk: 7, entryCost: -3, maxGain: 3, maxLoss: 7 }, putCredit, SIZING_DEFAULTS)
  assert.ok(credit.cost < 0 && credit.contracts === 28 && credit.maxGain === 28 * 300 - 40)
})

test("payoff curve: expiry line is intrinsic value less the entry, the exit line includes the exit half-spread", () => {
  const r = { entryCost: 17, mid: 16.5, exitDate: "2027-01-06" }
  const pts = payoffCurve(longCall, r, 0.04, "2027-03-19", 0, 100, 250, 30)
  assert.equal(pts[0].atExpiry, -1700)
  assert.ok(Math.abs(pts.at(-1)!.atExpiry - (valueAtExpiry(longCall, 250) - 17) * 100) < 1e-9)
  assert.ok(pts[0].atExit < pts[0].atExpiry)
  const crushed = payoffCurve(longCall, r, 0.04, "2027-03-19", -10, 100, 250, 30)
  assert.ok(crushed[15].atExit < pts[15].atExit)
})

test("ticket names contracts, defaults limits to mid and warns about legging only for spreads", () => {
  assert.equal(contractName("TGT", "2027-03-19", longCall[0]), "TGT 19 Mar 27 170 C")
  const open = openingOrders("TGT", "2027-03-19", putCredit, 3)
  assert.deepEqual(open.map((o) => [o.action, o.qty, o.limit, o.natural]), [["Sell to open", 3, 5.2, 5], ["Buy to open", 3, 1.95, 2]])
  const text = (legs: Leg[]) => ticketText({ ticker: "TGT", structure: "x", expiry: "2027-03-19", buyBy: "7 Dec 2026", sellOn: "6 Jan 2027", open: openingOrders("TGT", "2027-03-19", legs, 1), close: closingOrders("TGT", "2027-03-19", legs, 1, 180, 0.04, "2027-01-06", 0), medianExit: 180 })
  assert.ok(text(putCredit).includes(LEGGING_WARNING) && text(putCredit).includes("Net credit"))
  assert.ok(!text(longCall).includes(LEGGING_WARNING) && text(longCall).includes("Sell to close 1 TGT 19 Mar 27 170 C"))
})
