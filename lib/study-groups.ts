import { formatSignedPct } from "./format.ts"

export type StudyVerdict = "pass" | "fail" | "descriptive"

/** One hypothesis row of `drift_study_results`; `value` is a fraction (0.0124 = 1.24%). */
export type StudyResult = {
  study: string
  hypothesis: string
  study_name: string
  claim: string
  metric: string
  value: number | null
  t_stat: number | null
  n: number | null
  quarters: number | null
  verdict: StudyVerdict
  sample: string | null
  note: string | null
  sort: number
  as_of: string
}

export type CurveRow = { study: string; grp: string; grp_label: string; day: number; car: number }

/** One group's mean cumulative abnormal return; `days` and `cars` are parallel arrays. */
export type StudyCurve = { grp: string; label: string; days: number[]; cars: number[] }

/** Curves per study; rows must arrive ordered by study, group, day. */
export function groupCurves(rows: CurveRow[]): Record<string, StudyCurve[]> {
  const out: Record<string, StudyCurve[]> = {}
  for (const { study, grp, grp_label, day, car } of rows) {
    const groups = (out[study] ??= [])
    let g = groups.at(-1)
    if (!g || g.grp !== grp) groups.push((g = { grp, label: grp_label, days: [], cars: [] }))
    g.days.push(day)
    g.cars.push(car)
  }
  return out
}

/** Results grouped by study, ordered by each study's smallest `sort`. */
export function groupStudies(results: StudyResult[]): { study: string; name: string; rows: StudyResult[] }[] {
  const by = new Map<string, StudyResult[]>()
  for (const r of results) by.set(r.study, [...(by.get(r.study) ?? []), r])
  return [...by]
    .map(([study, rows]) => ({
      study,
      name: rows[0].study_name,
      rows: rows.toSorted((a, b) => a.sort - b.sort),
    }))
    .sort((a, b) => a.rows[0].sort - b.rows[0].sort)
}

export const VERDICT_LABEL: Record<StudyVerdict, string> = { pass: "Pass", fail: "Fail", descriptive: "Descriptive" }

/** A signed percent, or a dash when the study gives no value. */
export const formatStudyValue = (value: number | null) => formatSignedPct(value, 2)

// The palette has three categorical colours; a fourth group falls back to grey, a fifth would repeat.
const COLORS = ["var(--cat-1)", "var(--cat-2)", "var(--cat-3)", "var(--muted-foreground)"]

/** Chart paths for one study's groups. */
export function studyPaths(curves: StudyCurve[]) {
  return curves.map((g, i) => ({
    key: g.grp,
    label: g.label,
    color: COLORS[i % COLORS.length],
    points: g.days.map((day, j) => ({ day, car: g.cars[j] })),
  }))
}
