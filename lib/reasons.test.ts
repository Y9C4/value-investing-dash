// Run with: node --test lib/reasons.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { betaShortfall, noModelCause, noBetaReason, unsolvedReason } from "./reasons.ts"

const stock = (over: Record<string, unknown> = {}) =>
  ({
    marketCap: 50,
    fcfYield: 0.04,
    pbRatio: 3,
    revenueBn: 10,
    shareholderYield: 0.02,
    ...over,
  }) as never

test("a stock short of sessions says how many it has against the 120 needed", () => {
  assert.equal(
    noBetaReason(stock({ betaObservations: 48 })),
    "No cost of equity: no beta measured, only 48 of the 120 sessions needed for a beta"
  )
  assert.match(noBetaReason(stock({ betaObservations: 87 })), /only 87 of the 120/)
  assert.match(noBetaReason(stock({ betaObservations: null })), /only 0 of the 120/)
})

test("the shortfall is the phrase the WACC reason reuses, and null when there is nothing to say", () => {
  assert.equal(betaShortfall(stock({ betaObservations: 87 })), "only 87 of the 120 sessions needed for a beta")
  assert.equal(betaShortfall(stock()), null)
  assert.equal(betaShortfall(stock({ betaObservations: 200 })), null)
})

test("without a session count the beta reason claims no number", () => {
  assert.doesNotMatch(noBetaReason(stock()), /only/)
  assert.doesNotMatch(noBetaReason(stock({ betaObservations: 252 })), /only/)
})

test("an absent cash-flow statement is not reported as no cash returned", () => {
  const absent = stock({ shareholderYield: 0, fcfYield: null, cashFlowReported: false })
  assert.equal(unsolvedReason(absent, "shareholderYield"), "Did not solve: cash-flow statement not reported yet")
})

test("a real zero or negative return still says no net cash returned", () => {
  for (const shareholderYield of [0, -0.01]) {
    assert.equal(
      unsolvedReason(stock({ shareholderYield, cashFlowReported: true }), "shareholderYield"),
      "Did not solve: no net cash returned to shareholders"
    )
  }
  assert.match(unsolvedReason(stock({ shareholderYield: 0 }), "shareholderYield"), /no net cash returned/)
})

test("share-count and statement reasons quote the spec's windows", () => {
  assert.match(unsolvedReason(stock({ marketCap: null }), "rim"), /no share count dated in the last 130 days/)
  const bare = stock({ revenueBn: null, fcfYield: null, pbRatio: null })
  assert.match(unsolvedReason(bare, "rim"), /no annual financial statement from the last 440 days/)
})

test("a stock with no model names the missing data, and one that merely fails to fit the price does not", () => {
  assert.match(noModelCause(stock({ marketCap: null }))!, /no market capitalisation/)
  assert.match(
    noModelCause(stock({ revenueBn: null, fcfYield: null, pbRatio: null }))!,
    /no annual financial statement from the last 440 days/
  )
  assert.equal(noModelCause(stock()), null)
  assert.match(noModelCause(stock({ fcfYield: null, shareholderYield: 0, cashFlowReported: false }))!, /^3 of the 4 models are missing figures/)
  assert.equal(noModelCause(stock({ fcfYield: null, pbRatio: null, shareholderYield: 0, cashFlowReported: false })), "the figures the four models read are missing")
})
