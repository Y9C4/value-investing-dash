// Run with: node --test lib/drift-signal.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { assessSignal } from "./drift-signal.ts"

// 63 days at 40% a year is a 20% standard deviation: drift 0.2 is z = 1, 0.1 is z = 0.5.
const base = { daysElapsed: 63, vol: 0.4, reaction: null }
const bear = (driftToDate: number | null | undefined, over = {}) => assessSignal({ ...base, side: "bear", driftToDate, ...over })
const bull = (driftToDate: number | null | undefined, over = {}) => assessSignal({ ...base, side: "bull", driftToDate, ...over })

const AGAINST = "price moving against the signal"
const labels = (s: ReturnType<typeof assessSignal>) => s.warnings.map((w) => w.label)

test("the AMZN case: bearish, day 27, +12.5% against, is a note and no veto at a typical 30-35% vol", () => {
  for (const vol of [0.3, 0.32, 0.35]) {
    const s = assessSignal({ side: "bear", daysElapsed: 27, driftToDate: 0.125, vol })
    assert.ok(s.z! > 1)
    assert.deepEqual(labels(s), [AGAINST], `vol ${vol}`)
  }
  const s = assessSignal({ side: "bear", daysElapsed: 27, driftToDate: 0.124505903943376, vol: 0.342813877372071 })
  assert.equal(s.warnings[0].detail, "+12.5% since the report, 1.1 standard deviations against a bearish setup. In the 2015-26 study, setups that had moved this far against the signal drifted as much afterwards as the rest, so it is a note, not a reason to skip.")
  assert.deepEqual(Object.keys(s).sort(), ["warnings", "z"])
})

test("a bear is against when price rises, a bull when it falls", () => {
  assert.deepEqual(labels(bear(0.3)), [AGAINST])
  assert.deepEqual(labels(bull(-0.3)), [AGAINST])
  assert.deepEqual(bear(-0.3).warnings, [])
  assert.deepEqual(bull(0.3).warnings, [])
  assert.match(bull(-0.3).warnings[0].detail, /^−30\.0% since the report, 1\.5 standard deviations against a bullish setup\./)
})

test("z = 0.5 is clean, above it a warning, and the warning does not change at z = 1", () => {
  assert.equal(bear(0.1).z, 0.5)
  assert.deepEqual(bear(0.1).warnings, [])
  assert.equal(bear(0.1001).warnings.length, 1)
  assert.equal(bear(0.2).z, 1)
  assert.deepEqual(labels(bear(0.2)), [AGAINST])
  assert.deepEqual(labels(bear(0.2001)), [AGAINST])
  assert.deepEqual(labels(bear(0.5)), [AGAINST])
})

test("a reaction opposite to the surprise warns only in the first five days", () => {
  assert.deepEqual(labels(bull(0, { daysElapsed: 5, reaction: -0.02 })), ["first reaction went the other way"])
  assert.deepEqual(labels(bear(0, { daysElapsed: 5, reaction: 0.02 })), ["first reaction went the other way"])
  assert.deepEqual(labels(bull(0, { daysElapsed: 5, reaction: 0.02 })), [])
  assert.deepEqual(labels(bear(0, { daysElapsed: 5, reaction: -0.02 })), [])
  assert.deepEqual(labels(bull(0, { daysElapsed: 6, reaction: -0.02 })), [])
  assert.match(bull(0, { daysElapsed: 5, reaction: -0.02 }).warnings[0].detail, /drifted about as much as the rest, so treat it as a note rather than a reason to skip\.$/)
})

test("zero, negative or NaN vol, day 0 and a missing drift give no z or warning and do not throw", () => {
  for (const vol of [0, -0.3, NaN, null, undefined, Infinity]) assert.deepEqual(bear(0.5, { vol }), { z: null, warnings: [] })
  assert.deepEqual(bear(0.5, { daysElapsed: 0 }), { z: null, warnings: [] })
  for (const d of [null, undefined, NaN]) assert.deepEqual(bear(d), { z: null, warnings: [] })
  assert.equal(bear(0.5, { daysElapsed: 0, reaction: 0.01 }).warnings.length, 1)
})
