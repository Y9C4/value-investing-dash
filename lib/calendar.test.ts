import assert from "node:assert/strict"
import { test } from "node:test"

import { awaitingOpen, barsCleared, dataSession, entrySession, groupOf, isOut, openTrade, thresholds, timingOf } from "./calendar.ts"
import { shareVerdict } from "./shares.ts"

test("entry session follows the New York hour, in winter and summer time", () => {
  // Thu 10 Dec 2026: 13:00Z is 8am EST, before the open.
  assert.equal(entrySession("2026-12-10", "2026-12-10T13:00:00+00:00"), "2026-12-10")
  // Thu 15 Jul 2027: 13:00Z is 9am EDT, which the study treats as not before the open.
  assert.equal(entrySession("2027-07-15", "2027-07-15T13:00:00+00:00"), "2027-07-16")
  assert.equal(entrySession("2026-12-10", "2026-12-10T21:00:00+00:00"), "2026-12-11")
  // No time, or midnight: the session after day 0.
  assert.equal(entrySession("2026-12-10", null), "2026-12-11")
  assert.equal(entrySession("2026-12-10", "2026-12-10T05:00:00+00:00"), "2026-12-11")
})

test("entry session rolls over weekends and holidays", () => {
  // Saturday report: day 0 is Monday and is entered at its open, whatever the hour.
  assert.equal(entrySession("2026-12-12", "2026-12-12T21:00:00+00:00"), "2026-12-14")
  assert.equal(entrySession("2026-12-12", null), "2026-12-15")
  // After the close before Christmas.
  assert.equal(entrySession("2026-12-24", "2026-12-24T21:00:00+00:00"), "2026-12-28")
})

test("timing buckets", () => {
  assert.equal(timingOf("2026-12-10T12:00:00+00:00"), "Before open")
  assert.equal(timingOf("2026-12-10T21:00:00+00:00"), "After close")
  assert.equal(timingOf("2026-12-10T20:00:00+00:00"), "During session")
  assert.equal(timingOf("2027-07-15T13:00:00+00:00"), "Around the open")
  assert.equal(timingOf(null), "Time not given")
})

test("a report is out once its time passes, or the day after when it has none", () => {
  const now = new Date("2026-12-10T18:00:00Z")
  assert.equal(isOut({ report_date: "2026-12-10", announced_at: "2026-12-10T12:00:00+00:00" }, now), true)
  assert.equal(isOut({ report_date: "2026-12-10", announced_at: "2026-12-10T21:00:00+00:00" }, now), false)
  assert.equal(isOut({ report_date: "2026-12-10", announced_at: null }, now), false)
  assert.equal(isOut({ report_date: "2026-12-09", announced_at: null }, now), true)
})

test("thresholds round the long level up and the short level down", () => {
  const row = { eps_estimate: 5.67, price: 650.044982910156, cut_bull: 0.00200165150644994, cut_bear: 0.00013222138787488 }
  // 5.67 + 1.3011... = 6.9711..., 5.67 + 0.0859... = 5.7559...
  assert.deepEqual(thresholds(row), { long: 6.98, short: 5.75 })
  assert.deepEqual(thresholds({ eps_estimate: 1.1, price: 100, cut_bull: 0.001, cut_bear: -0.001 }), { long: 1.2, short: 1 })
  assert.equal(thresholds({ ...row, eps_estimate: null }), null)
})

test("groups", () => {
  assert.deepEqual([10, 9, 8, 3, 2, 1, null].map(groupOf), ["top", "top", "middle", "middle", "bottom", "bottom", null])
})

test("awaiting takes top and bottom fifths whose entry open is still ahead", () => {
  const row = (ticker: string, decile: number | null) => ({ ticker, report_date: "2026-12-10", decile })
  const latest = [row("TOP", 10), row("LOW", 1), row("MID", 5), row("NONE", null), row("BMO", 9)]
  const at = (ticker: string, hour: string) => ({ ticker, report_date: "2026-12-10", announced_at: `2026-12-10T${hour}:00:00+00:00` })
  const schedule = [at("TOP", "21"), at("LOW", "21"), at("MID", "21"), at("BMO", "12")]
  const now = new Date("2026-12-10T22:00:00Z")
  assert.deepEqual(
    awaitingOpen(latest, schedule, now).map(({ ticker, side, entry, nextReport }) => [ticker, side, entry, nextReport]),
    [
      ["TOP", "bull", "2026-12-11", null],
      ["LOW", "bear", "2026-12-11", null],
    ]
  )
  const later = [...schedule, { ticker: "TOP", report_date: "2027-03-03", announced_at: null }]
  assert.equal(awaitingOpen(latest, later, now)[0].nextReport, "2027-03-03")
  // 9:29 ET on the entry day is still ahead; 9:30 is not.
  assert.equal(awaitingOpen(latest, schedule, new Date("2026-12-11T14:29:00Z")).length, 2)
  assert.equal(awaitingOpen(latest, schedule, new Date("2026-12-11T14:30:00Z")).length, 0)
})

test("data session is the furthest session the drift rows reach", () => {
  assert.equal(dataSession([{ report_date: "2026-11-23", days_elapsed: 1 }, { report_date: "2026-11-19", days_elapsed: 2 }]), "2026-11-23")
  assert.equal(dataSession([{ report_date: "2026-11-19", days_elapsed: 3 }]), "2026-11-24")
  assert.equal(dataSession([]), null)
})

test("the open-entry trade holds sessions 1 to 60 and exits on the sixtieth", () => {
  const points = (grp: string, car: number, se: number) => [
    { grp, day: 0, car: 0, se: 0 },
    { grp, day: 60, car, se },
  ]
  const all = [...points("bull", 0.0103290732451342, 0.0037455006813901), ...points("bear", -0.00816994293249796, 0.0025664760174639)]
  const bull = openTrade("bull", all, "2026-12-11")!
  const bear = openTrade("bear", all, "2026-12-11")!
  assert.equal(bull.h, 60)
  assert.equal(bull.exitDate, "2027-03-10")
  assert.ok(Math.abs(bull.expectedReturn - (0.0103290732451342 - 0.0015)) < 1e-12)
  assert.equal(shareVerdict(bull), "passes")
  assert.ok(Math.abs(bear.expectedReturn - (0.00816994293249796 - 0.0015 - (0.01 * 60) / 252)) < 1e-12)
  assert.equal(shareVerdict(bear), "costs")
  // A next report inside the hold ends it the session before, at that session's point on the curve.
  const capped = openTrade("bull", [...all, { grp: "bull", day: 56, car: 0.009, se: 0.003 }], "2026-12-11", "2027-03-05")!
  assert.deepEqual([capped.h, capped.exitDate, capped.drift], [56, "2027-03-04", 0.009])
  assert.equal(openTrade("bull", [], "2026-12-11"), null)
})

test("bars cleared", () => {
  assert.deepEqual([3.58, 2.67, 0.91].map(barsCleared), ["clears both", "clears 1.96, not 3", "clears neither"])
})
