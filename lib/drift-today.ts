import type { Choice } from "./drift-setups.ts"
import { hasEdge } from "./option-lab.ts"

export type RowKind = "edge" | "noedge" | "none"
type Side = "bull" | "bear"
type SummaryRow = { kind: RowKind; setup: { side: Side }; best?: Choice }

export const median = (xs: number[]) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** A figure in the trade's direction: positive is drift in the side's favour. */
export const sided = (side: Side, x: number) => (side === "bull" ? x : -x)

// A stale setup keeps its old quotes but is not a current recommendation.
export const rowKind = ({ best, stale }: { best?: Choice; stale: boolean }): RowKind =>
  best && !stale ? (hasEdge(best.best.expectedReturn, best.cautiousDriftReturn) ? "edge" : "noedge") : "none"

/** Drift needed vs expected by the sell date, in the trade's direction. */
export function driftGap(side: Side, best: Choice): { need: number; have: number; se: number | null } | null {
  if (best.breakEven === null) return null
  return { need: sided(side, best.breakEven), have: sided(side, best.studyDrift), se: best.driftSe }
}

/** True when the drift's 95% low end is above zero before costs. */
export const driftSure = (side: Side, best: Choice) => best.driftSe !== null && sided(side, best.studyDrift) - 1.96 * best.driftSe > 0

export function summarise(rows: SummaryRow[]) {
  const tested = rows.filter((r) => r.kind === "edge" || r.kind === "noedge")
  const gaps = tested.flatMap((r) => {
    const g = r.best && driftGap(r.setup.side, r.best)
    return g ? [g] : []
  })
  return {
    open: rows.length,
    tested: tested.length,
    edge: rows.filter((r) => r.kind === "edge").length,
    medianNeed: median(gaps.map((g) => g.need)),
    medianHave: median(gaps.map((g) => g.have)),
    sure: tested.filter((r) => r.best && driftSure(r.setup.side, r.best)).length,
  }
}
