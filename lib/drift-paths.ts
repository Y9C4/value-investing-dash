import type { DriftCurvePoint } from "./drift"

export type PathPoint = { day: number; car: number }

type DaySteps = { all: number; allEvents: number; side: number; sideEvents: number }

/** Per day, the event-weighted sum of each decile's step (its car less its previous day's, its car on its first day) over all deciles and over `deciles`. */
function dailySteps(curve: DriftCurvePoint[], deciles: number[]): Map<number, DaySteps> {
  const byDecile = new Map<number, DriftCurvePoint[]>()
  for (const p of curve) if (p.events > 0) byDecile.set(p.decile, [...(byDecile.get(p.decile) ?? []), p])
  const byDay = new Map<number, DaySteps>()
  for (const [decile, points] of byDecile) {
    let prev = 0
    for (const { day, car, events } of points.sort((a, b) => a.day - b.day)) {
      const acc = byDay.get(day) ?? { all: 0, allEvents: 0, side: 0, sideEvents: 0 }
      acc.all += (car - prev) * events
      acc.allEvents += events
      if (deciles.includes(decile)) {
        acc.side += (car - prev) * events
        acc.sideEvents += events
      }
      byDay.set(day, acc)
      prev = car
    }
  }
  return byDay
}

/**
 * The deciles' mean cumulative return in excess of the average reporting stock, built from daily steps because windows end early.
 * Steps are averaged over events: a day's neutral step is the side's mean step minus that of all deciles.
 */
export function neutralPath(curve: DriftCurvePoint[], deciles: number[]): PathPoint[] {
  let cum = 0
  return [...dailySteps(curve, deciles)]
    .filter(([, a]) => a.sideEvents > 0)
    .sort(([a], [b]) => a - b)
    .map(([day, a]) => ({ day, car: (cum += a.side / a.sideEvents - a.all / a.allEvents) }))
}

/** The average reporting stock's own cumulative return against the index, from the same daily steps. */
export function averagePath(curve: DriftCurvePoint[]): PathPoint[] {
  let cum = 0
  return [...dailySteps(curve, [])]
    .sort(([a], [b]) => a - b)
    .map(([day, a]) => ({ day, car: (cum += a.all / a.allEvents) }))
}

/** The top and bottom fifths of earnings surprises (deciles 9-10 and 1-2), as chart paths against the average reporting stock. */
export function fifthPaths(curve: DriftCurvePoint[]) {
  return [
    { key: "top", label: "Top fifth of surprises", color: "var(--cat-3)", points: neutralPath(curve, [9, 10]) },
    { key: "bottom", label: "Bottom fifth", color: "var(--cat-2)", points: neutralPath(curve, [1, 2]) },
  ]
}
