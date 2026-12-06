import type { DriftCurvePoint } from "./drift"

export type PathPoint = { day: number; car: number }

/** Mean cumulative abnormal return of several deciles pooled, each day weighted by the deciles' event counts. */
export function pooledPath(curve: DriftCurvePoint[], deciles: number[]): PathPoint[] {
  const byDay = new Map<number, { sum: number; events: number }>()
  for (const p of curve) {
    if (!deciles.includes(p.decile) || p.events <= 0) continue
    const acc = byDay.get(p.day) ?? { sum: 0, events: 0 }
    acc.sum += p.car * p.events
    acc.events += p.events
    byDay.set(p.day, acc)
  }
  return [...byDay]
    .map(([day, { sum, events }]) => ({ day, car: sum / events }))
    .sort((a, b) => a.day - b.day)
}

/** The top and bottom fifths of earnings surprises (deciles 9-10 and 1-2), as chart paths. */
export function fifthPaths(curve: DriftCurvePoint[]) {
  return [
    { key: "top", label: "Top fifth of surprises", color: "var(--cat-3)", points: pooledPath(curve, [9, 10]) },
    { key: "bottom", label: "Bottom fifth", color: "var(--cat-2)", points: pooledPath(curve, [1, 2]) },
  ]
}
