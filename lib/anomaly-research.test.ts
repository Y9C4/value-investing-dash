// Run with: node --test lib/anomaly-research.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { ANOMALIES } from "./anomalies.ts"
import { describeRow, direction, headline, reading, RESEARCH } from "./anomaly-research.ts"
import type { StudyResult } from "./study-groups.ts"

const row = (hypothesis: string, metric = "m") => ({ hypothesis, metric }) as StudyResult

test("every anomaly but earnings drift has a research page; only the premium has no bearish side", () => {
  assert.deepEqual(Object.keys(RESEARCH), ANOMALIES.map((a) => a.id).filter((id) => id !== "earnings-drift"))
  assert.deepEqual(ANOMALIES.filter((a) => !a.bear).map((a) => a.id), ["announcement-premium"])
})

test("sides predict their own sign; periods keep the study's own years", () => {
  const study = RESEARCH["short-interest"]
  const bear = describeRow(row("bear", "Most days to cover (top fifth): 10 sessions"), study)
  assert.deepEqual([bear.label, bear.predicted, bear.unit], ["Bearish: Most days to cover (top fifth)", -1, "stock-dates"])
  const period = describeRow(row("H-D1 2018-2020"), study)
  assert.deepEqual([period.label, period.predicted, period.unit], ["Primary test, 2018-2020", -1, "signal dates"])
  assert.equal(describeRow(row("bull: raise top fifth", "Large raise: drift"), RESEARCH["dividend-changes"]).predicted, 1)
})

test("the premium's rows say which used hindsight", () => {
  const study = RESEARCH["announcement-premium"]
  const label = (h: string, metric?: string) => describeRow(row(h, metric), study).label
  assert.equal(label("H-A1", "x (as tested)"), "Primary test, original study")
  assert.equal(label("H-A1 no hindsight"), "Primary test, without hindsight")
  assert.equal(label("H-A1 2021-2026", "x (as tested), 2021-2026"), "Primary test, 2021-2026, original study")
})

test("a reading separates the wrong sign from a weak t", () => {
  assert.match(reading({ value: 0.026, t_stat: 1.9, verdict: "fail" }, -1), /against the claim/)
  assert.match(reading({ value: -0.004, t_stat: -0.7, verdict: "fail" }, -1), /below 3/)
  assert.match(reading({ value: 0.02, t_stat: 3.4, verdict: "fail" }, 1), /too small/)
  assert.equal(direction(-0.002, -1), "as claimed")
  assert.equal(direction(-0.002, 1), "against the claim")
})

test("the headline says when only the hindsight version passed", () => {
  const study = RESEARCH["announcement-premium"]
  const run = (hypothesis: string, verdict: string) => ({ hypothesis, verdict, value: 0.002, t_stat: 2.7 }) as StudyResult
  const out = headline([run("H-A1", "pass"), run("H-A1 no hindsight", "fail")], study)!
  assert.equal(out.lead, "Passes only with hindsight.")
  assert.match(out.text, /^The tradeable version fails\. .*below 3/)
  assert.equal(headline([run("H-A1 no hindsight", "fail")], study)!.lead, "Does not hold up.")
  assert.equal(headline([run("H-A1", "pass")], study), null)
})
