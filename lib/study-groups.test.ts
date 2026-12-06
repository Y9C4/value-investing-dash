// Run with: node --test lib/study-groups.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { formatStudyValue, groupCurves, groupStudies, studyPaths, type StudyResult } from "./study-groups.ts"

const result = (study: string, hypothesis: string, sort: number): StudyResult => ({
  study,
  hypothesis,
  study_name: `Study ${study}`,
  claim: "c",
  metric: "m",
  value: 0.0124,
  t_stat: 1,
  n: 10,
  quarters: 4,
  verdict: "fail",
  sample: null,
  note: null,
  sort,
  as_of: "2026-12-06",
})

test("groupStudies orders studies by their smallest sort and rows within by sort", () => {
  const out = groupStudies([result("b", "H2", 30), result("a", "H3", 20), result("b", "H1", 10), result("a", "H4", 40)])
  assert.deepEqual(out.map((s) => s.study), ["b", "a"])
  assert.deepEqual(out[0].rows.map((r) => r.hypothesis), ["H1", "H2"])
  assert.equal(out[0].name, "Study b")
})

test("formatStudyValue shows a signed percent and a dash for null", () => {
  assert.equal(formatStudyValue(0.0124), "+1.24%")
  assert.equal(formatStudyValue(-0.005), "−0.50%")
  assert.equal(formatStudyValue(null), "—")
})

test("groupCurves makes parallel arrays per study and group, and chart paths pair them", () => {
  const rows = [
    { study: "s", grp: "a", grp_label: "A", day: 0, car: 0 },
    { study: "s", grp: "a", grp_label: "A", day: 1, car: 0.01 },
    { study: "s", grp: "b", grp_label: "B", day: 0, car: 0 },
    { study: "t", grp: "a", grp_label: "A", day: 0, car: 0.5 },
  ]
  const out = groupCurves(rows)
  assert.deepEqual(out.s.map((g) => g.grp), ["a", "b"])
  assert.deepEqual(out.s[0].cars, [0, 0.01])
  assert.deepEqual(out.t[0].days, [0])
  assert.deepEqual(studyPaths(out.s)[0].points, [{ day: 0, car: 0 }, { day: 1, car: 0.01 }])
})

test("payload for 10 studies x 4 groups x 82 days stays under 500 KB", () => {
  const rows = []
  for (let s = 0; s < 10; s++)
    for (let g = 0; g < 4; g++)
      for (let d = -1; d <= 80; d++) rows.push({ study: `study_${s}`, grp: `grp_${g}`, grp_label: `Group ${g}`, day: d, car: Math.random() * 0.1 - 0.05 })
  const results = Array.from({ length: 10 }, (_, s) => result(`study_${s}`, `H${s}`, s))
  const bytes = Buffer.byteLength(JSON.stringify({ results, curves: groupCurves(rows) }))
  assert.ok(bytes < 500_000, `${bytes} bytes`)
})
