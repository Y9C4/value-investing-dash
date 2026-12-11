import { unstable_cache } from "next/cache"

import { toSignalSetup, withVol, type AnomalyId, type AnomalySignal, type SignalSetup } from "@/lib/anomaly-signals"
import { toTodaySetup, type TodaySetup } from "@/lib/drift-setups"
import type { StudyResult } from "@/lib/study-groups"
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

/** A `drift_schedule` row; the cuts are last quarter's fifth cut-offs, as surprise over price. */
export type ScheduledReport = {
  ticker: string
  report_date: string
  announced_at: string | null
  eps_estimate: number | null
  fetched_at: string
  price: number | null
  cut_bull: number | null
  cut_bear: number | null
}

/** Empty when Supabase is unconfigured or the `drift_schedule` view is missing or empty. */
export async function loadSchedule(): Promise<ScheduledReport[]> {
  return (await selectAllRows<ScheduledReport>("drift_schedule", "select=*&order=report_date,ticker", next)) ?? []
}

/** Every stock's most recent announcement, newest first. */
export async function loadAllLatestDrift(): Promise<LatestDrift[]> {
  return (await selectAllRows<LatestDrift>("drift_latest", "select=*&order=report_date.desc,ticker", next)) ?? []
}

/** The entry-at-the-first-open study; null when its results or curves cannot be read. */
export async function loadOpenEntry(): Promise<{
  results: StudyResult[]
  curve: { grp: string; day: number; car: number; se: number | null }[]
} | null> {
  const [results, curve] = await Promise.all([
    selectRows<StudyResult>("drift_study_results", "select=*&study=eq.open-entry&order=sort", next),
    selectRows<{ grp: string; day: number; car: number; se: number | null }>(
      "drift_study_curves",
      "select=grp,day,car,se&study=eq.open-entry&order=grp,day",
      next
    ),
  ])
  return results?.length && curve?.length ? { results, curve } : null
}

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
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the stamp only keys the cache
async function readToday(stamp: string | null): Promise<TodaySetup[]> {
  const [all, study] = await Promise.all([loadDriftSetups(undefined, true), loadDriftStudy(true)])
  if (!all.length || !study) throw new Error("no drift setups")
  return all.map((row) => toTodaySetup(row, study.curve))
}
// unstable_cache rejects revalidate: 0, which is the development setting.
const cachedToday = REVALIDATE_SECONDS === 0
  ? readToday
  : unstable_cache(readToday, ["drift-today", "v6"], { revalidate: 86400, tags: [VALUATIONS_CACHE_TAG] })

/** Empty when Supabase is unconfigured or unreachable; cached per newest fetched_at, for a day. */
export const loadTodaySetups = () => loadLatestRun().then((stamp) => cachedToday(stamp)).catch((): TodaySetup[] => [])

/** Empty when Supabase is unconfigured or the `drift_signals` view is missing or empty; `fresh` skips the data cache. */
export async function loadSignalRows(anomaly: AnomalyId, ticker?: string, fresh?: boolean): Promise<AnomalySignal[]> {
  const filter = `&anomaly=eq.${encodeURIComponent(anomaly)}${ticker ? `&ticker=eq.${encodeURIComponent(ticker)}` : ""}`
  return (await selectAllRows<AnomalySignal>("drift_signals", `select=*&order=ticker,event_date.desc${filter}`, cacheFor(fresh))) ?? []
}

// As readToday: throw on an empty read, and keep the raw bodies out of the data cache.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the stamp only keys the cache
async function readSignals(anomaly: AnomalyId, stamp: string): Promise<SignalSetup[]> {
  const rows = await loadSignalRows(anomaly, undefined, true)
  if (!rows.length) throw new Error("no signals")
  return rows.map((row) => toSignalSetup(row))
}
// shortcut: about 3.3KB a row, so past some 600 rows the list tops 2MB; split it if one grows.
const cachedSignals = REVALIDATE_SECONDS === 0
  ? readSignals
  : unstable_cache(readSignals, ["drift-signals", "v2"], { revalidate: 86400, tags: [VALUATIONS_CACHE_TAG] })

/** As loadTodaySetups, for one anomaly; `volOf` ranges the share trades of stocks without quotes. */
export async function loadSignalSetups(anomaly: AnomalyId, volOf?: (ticker: string) => number | null | undefined): Promise<SignalSetup[]> {
  // An anomaly is rewritten as a whole, so its newest fetched_at changes whenever any row does.
  const run = await selectRows<{ fetched_at: string }>("drift_signals", `select=fetched_at&anomaly=eq.${encodeURIComponent(anomaly)}&order=fetched_at.desc&limit=1`, next)
  if (!run?.length) return []
  const setups = await cachedSignals(anomaly, run[0].fetched_at).catch((): SignalSetup[] => [])
  return volOf ? setups.map((s) => withVol(s, volOf(s.signal.ticker))) : setups
}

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
