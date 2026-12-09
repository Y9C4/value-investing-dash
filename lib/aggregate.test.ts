import assert from "node:assert/strict"
import { test } from "node:test"

import {
  DEFAULT_HIDE_LOW_CONFIDENCE,
  aggregateAlphas,
  confidenceNotes,
  hiddenByConfidence,
  type Reading,
} from "./aggregate.ts"

const KE = 0.087
const WACC = 0.14
// fcff, rim, revenue, shareholder yield
const read = (r: (number | null)[]): Reading[] =>
  r.map((implied, i) => ({ implied, required: i % 2 === 0 ? WACC : KE }))

test("CNC-like: the revenue outlier no longer sets the value", () => {
  const a = aggregateAlphas(read([null, 0.063, 0.585, 0.043]))
  assert.equal(a.models, 3)
  assert.ok(a.alpha !== null && a.alpha < 0)
  assert.ok(Math.abs(a.alpha! - (0.063 - KE)) < 1e-12)
  assert.equal(a.lowConfidence, true)
  assert.ok(a.reasons.wide && a.reasons.clipped)
})

test("implied minus required is the headline alpha, for odd and even counts", () => {
  for (const r of [[0.06, 0.07, 0.09, 0.05], [null, 0.07, 0.09, 0.05], [0.06, 0.2, null, null]]) {
    const a = aggregateAlphas(read(r))
    assert.ok(Math.abs(a.implied! - a.required! - a.alpha!) < 1e-12)
  }
})

test("models that agree are not flagged", () => {
  const a = aggregateAlphas(read([0.07, 0.072, 0.068, 0.071]))
  assert.equal(a.lowConfidence, false)
  assert.deepEqual(confidenceNotes(a), [])
})

const FINANCIAL = (r: (number | null)[]): Reading[] =>
  r.map((implied, i) => ({ implied, required: i % 2 === 0 ? null : KE }))

test("two of four applicable models is low confidence; none is no flag", () => {
  const two = aggregateAlphas(read([null, 0.07, null, 0.07]))
  assert.equal(two.lowConfidence, true)
  assert.equal(confidenceNotes(two)[0], "Only 2 of 4 models solved; at least 3 are needed.")
  const none = aggregateAlphas(read([null, null, null, null]))
  assert.equal(none.alpha, null)
  assert.equal(none.lowConfidence, null)
})

test("a financial is judged on its two models: both agreeing is confident, one is not", () => {
  const both = aggregateAlphas(FINANCIAL([null, 0.07, null, 0.071]))
  assert.equal(both.applicable, 2)
  assert.equal(both.lowConfidence, false)
  const one = aggregateAlphas(FINANCIAL([null, 0.07, null, null]))
  assert.equal(one.lowConfidence, true)
  assert.equal(confidenceNotes(one)[0], "Only 1 of 2 applicable models solved; all 2 are needed.")
})

test("a model selection is judged on the selected models", () => {
  assert.equal(aggregateAlphas([{ implied: 0.07, required: KE }]).lowConfidence, false)
})

test("clipping caps the return and flags it; the bound itself is not clipped", () => {
  const high = aggregateAlphas(read([0.55, 0.52, 0.5, 0.51]))
  assert.equal(high.lowConfidence, true)
  assert.ok(Math.abs(high.alpha! - (0.5 - (WACC + KE) / 2)) < 1e-12)
  assert.equal(aggregateAlphas(read([0.5, 0.48, 0.49, 0.5])).lowConfidence, false)
  assert.equal(aggregateAlphas(read([-0.25, -0.22, -0.2, -0.21])).reasons.clipped, true)
})

test("spread rules: absolute and relative to the median", () => {
  assert.equal(aggregateAlphas(read([0.05, 0.06, 0.25, 0.07])).reasons.wide, true)
  assert.equal(aggregateAlphas(read([0.01, 0.02, 0.07, null])).reasons.relative, true)
  assert.equal(aggregateAlphas(read([0.05, 0.06, 0.07, null])).lowConfidence, false)
})

test("a near-zero median with a 3 pp spread is not flagged", () => {
  assert.equal(aggregateAlphas(read([-0.015, 0, 0.015, null])).lowConfidence, false)
})

test("a missing required return drops the model", () => {
  const a = aggregateAlphas([
    { implied: 0.07, required: null },
    { implied: 0.07, required: KE },
    { implied: 0.07, required: null },
    { implied: 0.07, required: KE },
  ])
  assert.equal(a.models, 2)
})

test("the confidence filter defaults on and only bites when value is ranked and the flag is true", () => {
  assert.equal(DEFAULT_HIDE_LOW_CONFIDENCE, true)
  assert.equal(hiddenByConfidence(true, true, true), true)
  assert.equal(hiddenByConfidence(true, true, false), false)
  assert.equal(hiddenByConfidence(true, true, null), false)
  assert.equal(hiddenByConfidence(true, false, true), false)
  assert.equal(hiddenByConfidence(false, true, true), false)
})
