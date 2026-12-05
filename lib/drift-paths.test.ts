// Run with: node --test lib/drift-paths.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { fifthPaths, pooledPath } from "./drift-paths.ts"

const curve = [
  { decile: 9, day: 2, car: 0.04, events: 300 },
  { decile: 10, day: 2, car: 0.08, events: 100 },
  { decile: 9, day: 1, car: 0.01, events: 300 },
  { decile: 10, day: 1, car: 0.03, events: 100 },
  { decile: 5, day: 1, car: 0.5, events: 100 },
  { decile: 1, day: 1, car: -0.02, events: 0 },
]

test("pooledPath weights deciles by events and sorts by day", () => {
  const path = pooledPath(curve, [9, 10])
  assert.deepEqual(path.map((p) => p.day), [1, 2])
  assert.ok(Math.abs(path[0].car - 0.015) < 1e-12)
  assert.ok(Math.abs(path[1].car - 0.05) < 1e-12)
})

test("pooledPath skips deciles outside the group and days with no events", () => {
  assert.deepEqual(pooledPath(curve, [1, 2]), [])
})

test("fifthPaths returns the top then bottom fifth", () => {
  assert.deepEqual(fifthPaths(curve).map((p) => p.key), ["top", "bottom"])
})
