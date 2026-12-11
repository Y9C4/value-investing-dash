// Run with: node --test lib/anomaly-signals.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { pickSignal, toSignalSetup, withVol, type AnomalySignal } from "./anomaly-signals.ts"
import { chooseTrades } from "./drift-setups.ts"
import { bsPrice } from "./option-lab.ts"

const MID = bsPrice("C", 100, 100, 0.04, 0.3, (Date.parse("2027-03-19") - Date.parse("2026-12-07")) / 86400000 / 365)
const row: AnomalySignal = {
  anomaly: "price-shocks", ticker: "AAA", event_date: "2026-12-04", side: "bull", grp: "up", days_elapsed: 1, horizon: 20,
  entry_date: "2026-12-07", next_report: "2026-12-14", next_report_estimated: false, detail: "d", strength: 1,
  curve: Array.from({ length: 21 }, (_, d) => d * 0.001), drift_se: null, beta: null, rv_ratio: null, spot: 100, spot_at: null, rate: null,
  chain: [["2027-03-19", "C", 100, MID - 0.05, MID + 0.05, null, 500, 10]], note: null, fetched_at: "2026-12-05T00:00:00Z",
}

test("a signal keeps its fields, drops its arrays and gets both trades", () => {
  const out = toSignalSetup(row)
  assert.ok(!("chain" in out.signal) && !("curve" in out.signal) && !("drift_se" in out.signal))
  assert.equal(out.signal.detail, "d")
  assert.deepEqual(out.choices, chooseTrades(row, row.curve))
  assert.ok(out.choices)
  assert.equal(out.shares!.h, 4)
})

test("the share trade holds as the study held: only price shocks and insider trades close before the next report", () => {
  const h = (anomaly: AnomalySignal["anomaly"]) => toSignalSetup({ ...row, anomaly }).shares!.h
  assert.deepEqual(
    (["price-shocks", "insider-trades", "announcement-premium", "dividend-changes", "short-interest"] as const).map(h),
    [4, 4, 19, 19, 19],
  )
})

test("only short interest pays the high borrow", () => {
  const rate = (anomaly: AnomalySignal["anomaly"]) => {
    const { costs, h } = toSignalSetup({ ...row, side: "bear", anomaly }).shares!
    return ((costs - 0.0015) * 252) / h
  }
  assert.ok(Math.abs(rate("short-interest") - 0.05) < 1e-9)
  assert.ok(Math.abs(rate("insider-trades") - 0.01) < 1e-9)
})

test("the quotes' volatility wins; without a chain the caller's is used, now or on a built setup", () => {
  assert.deepEqual(toSignalSetup(row, 0.9).shares, toSignalSetup(row).shares)
  assert.deepEqual(withVol(toSignalSetup(row), 0.9), toSignalSetup(row))
  const bare = { ...row, chain: null }
  const out = toSignalSetup(bare)
  assert.equal(out.choices, null)
  assert.equal(out.shares!.probProfit, null)
  assert.ok(toSignalSetup(bare, 0.3).shares!.probProfit !== null)
  assert.deepEqual(withVol(out, 0.3), toSignalSetup(bare, 0.3))
  assert.equal(withVol(out, null).shares!.probProfit, null)
})

test("a stock page shows the linked event, else the side's newest, else the newest", () => {
  const rows = [{ side: "bear", event_date: "d3" }, { side: "bull", event_date: "d2" }, { side: "bear", event_date: "d1" }]
  assert.equal(pickSignal(rows, "bear", "d1"), rows[2])
  assert.equal(pickSignal(rows, "bear", "gone"), rows[0])
  assert.equal(pickSignal(rows, "bull"), rows[1])
  assert.equal(pickSignal(rows), rows[0])
  assert.equal(pickSignal([], "bull"), undefined)
})

test("with no session left before the next report, that is the reason given, not the quotes", () => {
  const due = { ...row, next_report: row.entry_date }
  assert.equal(chooseTrades(due, due.curve)!.any, "no holding period")
  assert.notEqual(chooseTrades(row, row.curve)!.any, "no holding period")
})
