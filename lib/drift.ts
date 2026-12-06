import { unstable_cache } from "next/cache"
import { cache } from "react"

import { toTodaySetup, type TodaySetup } from "@/lib/drift-setups"
import { mergeJournal } from "@/lib/journal-merge"
import { serviceRows } from "@/lib/journal-service"
import { isDataPageEnabled } from "@/lib/market-data-service"
import { selectAllRows, selectRows } from "@/lib/supabase"
import { REVALIDATE_SECONDS, VALUATIONS_CACHE_TAG } from "@/lib/universe"

/** Mean cumulative abnormal return (a fraction) of one surprise decile, `day` trading days from the report. */
export type DriftCurvePoint = { decile: number; day: number; car: number; events: number }

/** Top-minus-bottom decile spread; horizon 1 is the [−1,+1] reaction, 5/20/60 are drift from the close of day +1 to that day, or to the day before the next report's reaction if sooner. */
export type DriftSpread = {
  horizon: 1 | 5 | 20 | 60
  spread: number
  t_stat: number
  quarters: number
  events: number
  first_quarter: string
  last_quarter: string
}

/** A stock's most recent announcement; `decile` and `drift_to_date` are null until they can be computed. */
export type LatestDrift = {
  ticker: string
  report_date: string
  eps_estimate: number
  reported_eps: number
  surprise: number
  decile: number | null
  reaction: number
  drift_to_date: number | null
  days_elapsed: number
}

/** [expiry, type, strike, bid, ask, iv, open_interest, volume]; iv, open interest and volume are null when Yahoo gives none. */
export type ChainTuple = [string, "C" | "P", number, number, number, number | null, number | null, number | null]

/** One top- or bottom-fifth setup still inside its drift window, with its side's option quotes; `chain` is null when `note` says why. */
export type DriftSetup = {
  ticker: string
  report_date: string
  decile: 1 | 2 | 9 | 10
  side: "bull" | "bear"
  surprise: number | null
  days_elapsed: number
  drift_to_date: number | null
  entry_date: string
  next_report: string
  next_report_estimated: boolean
  spot: number | null
  spot_at: string | null
  rate: number | null
  chain: ChainTuple[] | null
  note: string | null
  fetched_at: string
  /** Null until the migration adding report timing is applied, or when Yahoo has no time for the report. */
  announced_at?: string | null
  timing?: "bmo" | "amc" | "during" | "unknown" | null
  /** By day 0..60: standard error of the side's mean drift from days_elapsed; null until snapshotted. */
  drift_se?: (number | null)[] | null
  /** The stock's beta on the S&P 500 at the snapshot; null until snapshotted or with too little history. */
  beta?: number | null
  /** Realised over implied volatility from this stock's past reports; null until it has history. */
  rv_ratio?: number | null
}

/** A fifth's mean return against the average reporting stock in the same quarter, `horizon` days after day +1. */
export type DriftSide = {
  side: "top" | "bottom"
  horizon: 5 | 20 | 60
  excess: number
  t_stat: number
  share_above: number
  quarters: number
  events: number
}

/** One cell of the double-surprise grid: `sue_q` is the earnings-trend quintile, `sueaf_q` the analyst-surprise quintile (1 lowest). */
export type DriftDoubleCell = {
  sue_q: number
  sueaf_q: number
  events: number
  vs_index: number
  vs_average: number
  t_stat: number | null
  quarters: number
}

/** The columns the "who is drifting now" chart needs from `drift_latest`. */
export type DriftRecent = Pick<
  LatestDrift,
  "ticker" | "report_date" | "surprise" | "reaction" | "drift_to_date" | "days_elapsed"
> & { decile: number }

const next = { revalidate: REVALIDATE_SECONDS, tags: [VALUATIONS_CACHE_TAG] }
// Zero revalidate is how `selectRows` asks for `no-store`.
const cacheFor = (fresh?: boolean) => (fresh ? { revalidate: 0 } : next)

/** Null when Supabase is unconfigured, unreachable, or the study views are empty; `fresh` skips the data cache. */
export async function loadDriftStudy(fresh?: boolean): Promise<{
  curve: DriftCurvePoint[]
  spread: DriftSpread[]
  sides: DriftSide[]
} | null> {
  const cache = cacheFor(fresh)
  const [curve, spread, sides] = await Promise.all([
    selectRows<DriftCurvePoint>("drift_curve", "select=*&order=decile,day", cache),
    selectRows<DriftSpread>("drift_spread", "select=*&order=horizon", cache),
    selectRows<DriftSide>("drift_sides", "select=*&order=side,horizon", cache),
  ])
  return curve?.length && spread?.length ? { curve, spread, sides: sides ?? [] } : null
}

/** Empty when Supabase is unconfigured or the `drift_double` view is missing or empty. */
export async function loadDriftDouble(): Promise<DriftDoubleCell[]> {
  return (await selectRows<DriftDoubleCell>("drift_double", "select=*&order=sue_q,sueaf_q", next)) ?? []
}

export async function loadLatestDrift(ticker: string): Promise<LatestDrift | null> {
  const rows = await selectRows<LatestDrift>(
    "drift_latest",
    `select=*&ticker=eq.${encodeURIComponent(ticker)}&limit=1`,
    next
  )
  return rows?.[0] ?? null
}

/** Empty when Supabase is unconfigured or the `drift_setups` view is missing or empty; `fresh` skips the data cache. */
export async function loadDriftSetups(ticker?: string, fresh?: boolean): Promise<DriftSetup[]> {
  const filter = ticker ? `&ticker=eq.${encodeURIComponent(ticker)}` : ""
  return (await selectRows<DriftSetup>("drift_setups", `select=*&order=ticker${filter}`, cacheFor(fresh))) ?? []
}

// Throws on an empty read so unstable_cache stores nothing; fresh reads keep the 2MB bodies out of the data cache.
async function readToday(): Promise<TodaySetup[]> {
  const [all, study] = await Promise.all([loadDriftSetups(undefined, true), loadDriftStudy(true)])
  if (!all.length || !study) throw new Error("no drift setups")
  return all.map((row) => toTodaySetup(row, study.curve))
}
// unstable_cache rejects revalidate: 0, which is the development setting.
const cachedToday = REVALIDATE_SECONDS === 0
  ? readToday
  : unstable_cache(readToday, ["drift-today"], { revalidate: REVALIDATE_SECONDS, tags: [VALUATIONS_CACHE_TAG] })

/** Empty when Supabase is unconfigured or unreachable; cached for REVALIDATE_SECONDS otherwise. */
export const loadTodaySetups = () => cachedToday().catch((): TodaySetup[] => [])

/** When the newest snapshot run wrote: setups older than this were not refreshed by it. Null when there are none. */
export async function loadLatestRun(): Promise<string | null> {
  return (await selectRows<{ fetched_at: string }>("drift_setups", "select=fetched_at&order=fetched_at.desc&limit=1", next))?.[0]?.fetched_at ?? null
}

/** Top- and bottom-fifth announcements still inside their drift window (day 60, or before the next report). */
export async function loadDriftRecent(): Promise<DriftRecent[]> {
  return (
    (await selectRows<DriftRecent>(
      "drift_latest",
      "select=ticker,report_date,surprise,decile,reaction,drift_to_date,days_elapsed&decile=in.(1,2,9,10)&in_window=is.true&order=ticker",
      next
    )) ?? []
  )
}

export type JournalLeg = { type: "C" | "P"; strike: number; qty: 1 | -1; entry_price: number; entry_iv: number | null }

/** A leg's quote; `exit_price` (bid if long, ask if short) is on exit legs only. */
export type JournalQuote = { bid: number; ask: number; mid: number; iv: number | null; exit_price?: number }

/** `expected` and `entry_greeks` are per share; `realized_pnl` is dollars per contract. */
export type DriftJournalRow = {
  id: number
  source: "paper" | "manual"
  ticker: string
  report_date: string
  side: "bull" | "bear"
  structure: string
  expiry: string
  legs: JournalLeg[]
  contracts: number
  opened_on: string
  entry_spot: number
  planned_exit: string
  /** The next report when the trade was logged; null for a manual row whose setup was not in the database. */
  next_report: string | null
  expected_return: number | null
  expected: {
    parts: { carry: number; cash: number; market: number; drift: number; costs: number }
    greekParts: { delta: number; gamma: number; theta: number; vega: number; residual: number }
    probProfit: number
    p10: number
    p50: number
    p90: number
  } | null
  entry_greeks: { delta: number; gamma: number; theta: number; vega: number } | null
  status: "open" | "closed"
  closed_on: string | null
  exit_spot: number | null
  exit_legs: JournalQuote[] | null
  realized_pnl: number | null
  close_reason: string | null
  notes: string | null
  anomaly: string
}

/** `value` is the net mid per share: long legs minus short legs. */
export type DriftJournalMark = { journal_id: number; date: string; spot: number | null; legs: JournalQuote[]; value: number | null }

export type DriftCalibrationRow = { metric: "rv_iv_ratio" | "iv_change"; bucket: string; n: number; median: number | null; mean: number | null }

// Manual rows are real fills: they never sit in the public view, only behind the local service when the data-page flag is on.
const manualRows = cache(() => serviceRows<DriftJournalRow>("/drift/journal?source=manual"))

/** Newest first; empty when Supabase is unconfigured or the view is missing. */
export async function loadJournal(): Promise<DriftJournalRow[]> {
  const [paper, manual] = await Promise.all([
    selectAllRows<DriftJournalRow>("drift_journal", "select=*&order=opened_on.desc,id.desc", next),
    manualRows(),
  ])
  return mergeJournal(paper ?? [], manual, isDataPageEnabled())
}

export async function loadJournalRow(id: number): Promise<DriftJournalRow | null> {
  const paper = (await selectRows<DriftJournalRow>("drift_journal", `select=*&id=eq.${id}&limit=1`, next))?.[0]
  return paper ?? (await manualRows()).find((r) => r.id === id) ?? null
}

/** One row's marks, oldest first. */
export async function loadJournalMarks(id: number): Promise<DriftJournalMark[]> {
  const paper = (await selectAllRows<DriftJournalMark>("drift_journal_marks", `select=*&journal_id=eq.${id}&order=date`, next)) ?? []
  return paper.length ? paper : serviceRows<DriftJournalMark>(`/drift/journal/${id}/marks`)
}

/** The newest mark of every row that has one, for the list page. */
export async function loadLatestMarks(): Promise<DriftJournalMark[]> {
  const paper = (await selectAllRows<DriftJournalMark>("drift_journal_latest_marks", "select=*&order=journal_id", next)) ?? []
  const manual = await Promise.all((await manualRows()).map(async (r) => (await serviceRows<DriftJournalMark>(`/drift/journal/${r.id}/marks`)).at(-1)))
  return [...paper, ...manual.filter((m) => m !== undefined)]
}

export async function loadCalibration(): Promise<DriftCalibrationRow[]> {
  return (await selectRows<DriftCalibrationRow>("drift_calibration", "select=*", next)) ?? []
}
