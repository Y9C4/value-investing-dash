// Run with: node --test lib/drift-paths.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { averagePath, fifthPaths, neutralPath } from "./drift-paths.ts"

const point = (decile: number, day: number, car: number, events: number) => ({ decile, day, car, events })
// Decile 10 has no events left on day 4, so its car there is ignored.
const curve = [
  point(9, 1, 0.02, 300), point(9, 2, 0.05, 300), point(9, 3, 0.06, 200), point(9, 4, 0.08, 100),
  point(10, 1, 0.04, 100), point(10, 2, 0.06, 100), point(10, 3, 0.1, 100), point(10, 4, 0.99, 0),
  point(5, 1, 0, 600), point(5, 2, 0.01, 600), point(5, 3, 0.01, 400), point(5, 4, 0.03, 200),
  point(1, 1, -0.02, 100), point(1, 2, -0.03, 100), point(1, 3, -0.05, 100), point(1, 4, -0.09, 100),
]

test("neutralPath sums each day's side mean step less the all-decile mean step, weighted by events", () => {
  const steps = [
    0.025 - 8 / 1100, // (0.02 * 300 + 0.04 * 100) / 400, less (6 + 4 + 0 - 2) / 1100
    0.0275 - 16 / 1100, // (0.03 * 300 + 0.02 * 100) / 400, less (9 + 2 + 6 - 1) / 1100
    0.02 - 4 / 800, // (0.01 * 200 + 0.04 * 100) / 300, less (2 + 4 + 0 - 2) / 800
    0.02 - 2 / 400, // decile 10 is out: 0.02 on 100 events, less (2 + 4 - 4) / 400
  ]
  const path = neutralPath(curve, [9, 10])
  assert.deepEqual(path.map((p) => p.day), [1, 2, 3, 4])
  let cum = 0
  path.forEach((p, i) => assert.ok(Math.abs(p.car - (cum += steps[i])) < 1e-12))
})

test("averagePath sums each day's mean step over all deciles, weighted by events", () => {
  const steps = [8 / 1100, 16 / 1100, 4 / 800, 2 / 400] // the all-decile means of the first test, decile 10 out on day 4
  const path = averagePath(curve)
  assert.deepEqual(path.map((p) => p.day), [1, 2, 3, 4])
  let cum = 0
  path.forEach((p, i) => assert.ok(Math.abs(p.car - (cum += steps[i])) < 1e-12))
  assert.deepEqual(averagePath([]), [])
})

test("neutralPath of every decile is the zero path, and a side with no events has no path", () => {
  const zero = neutralPath(curve, [1, 5, 9, 10])
  assert.deepEqual(zero.map((p) => p.day), [1, 2, 3, 4])
  assert.ok(zero.every((p) => Math.abs(p.car) < 1e-12))
  assert.deepEqual(neutralPath(curve, [2]), [])
  assert.deepEqual(neutralPath(curve.map((p) => ({ ...p, events: 0 })), [9]), [])
})

test("a return added to every decile on one day does not move the neutral path", () => {
  const shifted = curve.map((p) => (p.day >= 2 ? { ...p, car: p.car + 0.01 } : p))
  const a = neutralPath(curve, [9, 10])
  const b = neutralPath(shifted, [9, 10])
  assert.deepEqual(b.map((p) => p.day), a.map((p) => p.day))
  b.forEach((p, i) => assert.ok(Math.abs(p.car - a[i].car) < 1e-12))
})

test("fifthPaths returns the top then bottom fifth against the average stock", () => {
  const paths = fifthPaths(curve)
  assert.deepEqual(paths.map((p) => p.key), ["top", "bottom"])
  assert.deepEqual(paths[0].points, neutralPath(curve, [9, 10]))
  assert.deepEqual(paths[1].points, neutralPath(curve, [1, 2]))
})
