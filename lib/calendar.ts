import { addSessions, type Side } from "./option-lab.ts"
import { shareTrade, shareVerdict, type ShareTrade } from "./shares.ts"

/** Sessions held, the entry session being the first. */
export const HOLD = 60
const OPEN_MINUTES = 9 * 60 + 30

const NEW_YORK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

export function newYork(at: Date): { date: string; minutes: number } {
  const p = Object.fromEntries(NEW_YORK.formatToParts(at).map(({ type, value }) => [type, value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}

/** Yahoo gives the hour only; midnight is no time. */
const hourOf = (announcedAt: string | null) => (announcedAt && Math.floor(newYork(new Date(announcedAt)).minutes / 60)) || null

export function timingOf(announcedAt: string | null) {
  const hour = hourOf(announcedAt)
  if (hour === null) return "Time not given"
  if (hour === 9) return "Around the open"
  return hour < 9 ? "Before open" : hour >= 16 ? "After close" : "During session"
}

const onOrAfter = (iso: string) => addSessions(addSessions(iso, -1), 1)

/** The session whose open is the first after the announcement, as `entry_offset` in python-api/open_entry.py. */
export function entrySession(reportDate: string, announcedAt: string | null): string {
  const day0 = onOrAfter(reportDate)
  const hour = hourOf(announcedAt)
  if (hour === null) return addSessions(day0, 1)
  return hour >= 9 && day0 === reportDate ? addSessions(day0, 1) : day0
}

export const isOut = (r: { report_date: string; announced_at: string | null }, now: Date) =>
  r.announced_at ? new Date(r.announced_at) <= now : r.report_date < newYork(now).date

/** EPS at or above `long` ranks in the top fifth, below `short` in the bottom fifth, at the latest price. */
export function thresholds(r: { eps_estimate: number | null; price: number | null; cut_bull: number | null; cut_bear: number | null }) {
  if (r.eps_estimate === null || r.price === null || r.cut_bull === null || r.cut_bear === null) return null
  // The epsilon keeps float noise from moving an exact cent.
  return {
    long: Math.ceil((r.eps_estimate + r.cut_bull * r.price) * 100 - 1e-7) / 100,
    short: Math.floor((r.eps_estimate + r.cut_bear * r.price) * 100 + 1e-7) / 100,
  }
}

export type Group = "top" | "middle" | "bottom"
export const groupOf = (decile: number | null): Group | null =>
  decile === null ? null : decile >= 9 ? "top" : decile <= 2 ? "bottom" : "middle"

/** Top- and bottom-fifth reports whose entry open is still ahead; `schedule` is ordered by date. */
export function awaitingOpen<T extends { ticker: string; report_date: string; decile: number | null }>(
  latest: T[],
  schedule: { ticker: string; report_date: string; announced_at: string | null }[],
  now: Date
): (T & { side: Side; entry: string; nextReport: string | null })[] {
  const announced = new Map(schedule.map((s) => [`${s.ticker} ${s.report_date}`, s.announced_at]))
  const { date, minutes } = newYork(now)
  return latest.flatMap((row) => {
    const group = groupOf(row.decile)
    if (group !== "top" && group !== "bottom") return []
    const entry = entrySession(row.report_date, announced.get(`${row.ticker} ${row.report_date}`) ?? null)
    if (entry < date || (entry === date && minutes >= OPEN_MINUTES)) return []
    const side: Side = group === "top" ? "bull" : "bear"
    const next = schedule.find((s) => s.ticker === row.ticker && s.report_date > row.report_date)
    return [{ ...row, side, entry, nextReport: next?.report_date ?? null }]
  })
}

/** The last session the drift figures run to. At `days_elapsed` 1 the report's own session may be the last one. */
export function dataSession(rows: { report_date: string; days_elapsed: number }[]): string | null {
  return rows.reduce<string | null>((max, r) => {
    const day0 = onOrAfter(r.report_date)
    const last = r.days_elapsed > 1 ? addSessions(day0, r.days_elapsed) : day0
    return max === null || last > max ? last : max
  }, null)
}

/** The shares trade from the entry open to session `HOLD`, or the day before `nextReport`. */
export function openTrade(
  side: Side,
  points: { grp: string; day: number; car: number; se: number | null }[],
  entry: string,
  nextReport: string | null = null
): ShareTrade | null {
  const curve: number[] = []
  const driftSe: (number | null)[] = []
  for (const p of points) {
    if (p.grp !== side) continue
    curve[p.day] = p.car
    driftSe[p.day] = p.se
  }
  // The curve counts the entry session as day 1, so the clock starts at the session before it.
  const entryDate = addSessions(entry, -1)
  return shareTrade({ side, daysElapsed: 0, horizon: HOLD, entryDate, curve, driftSe, nextReport: nextReport ?? "", throughReport: !nextReport })
}

export const VERDICT: Record<ReturnType<typeof shareVerdict>, string> = {
  passes: "Passes",
  uncertain: "Fails: drift not distinct from zero",
  costs: "Fails on costs",
  unjudged: "Not assessed",
}

/** Positive `t` supports the trade; 1.96 was this test's bar, 3 is a new anomaly's. */
export const barsCleared = (t: number) => (t >= 3 ? "clears both" : t >= 1.96 ? "clears 1.96, not 3" : "clears neither")
