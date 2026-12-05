import { selectRows } from "@/lib/supabase"
import { REVALIDATE_SECONDS, VALUATIONS_CACHE_TAG } from "@/lib/universe"

/** Mean cumulative abnormal return (a fraction) of one surprise decile, `day` trading days from the report. */
export type DriftCurvePoint = { decile: number; day: number; car: number; events: number }

/** Top-minus-bottom decile spread; horizon 1 is the [−1,+1] reaction, 5/20/60 are drift from the close of day +1. */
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

/** Null when Supabase is unconfigured, unreachable, or the study views are empty. */
export async function loadDriftStudy(): Promise<{
  curve: DriftCurvePoint[]
  spread: DriftSpread[]
  sides: DriftSide[]
} | null> {
  const [curve, spread, sides] = await Promise.all([
    selectRows<DriftCurvePoint>("drift_curve", "select=*&order=decile,day", next),
    selectRows<DriftSpread>("drift_spread", "select=*&order=horizon", next),
    selectRows<DriftSide>("drift_sides", "select=*&order=side,horizon", next),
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

/** Empty when Supabase is unconfigured or the `drift_setups` view is missing or empty. */
export async function loadDriftSetups(ticker?: string): Promise<DriftSetup[]> {
  const filter = ticker ? `&ticker=eq.${encodeURIComponent(ticker)}` : ""
  return (await selectRows<DriftSetup>("drift_setups", `select=*&order=ticker${filter}`, next)) ?? []
}

/** Top- and bottom-fifth announcements still inside their 60-session window. */
export async function loadDriftRecent(): Promise<DriftRecent[]> {
  return (
    (await selectRows<DriftRecent>(
      "drift_latest",
      "select=ticker,report_date,surprise,decile,reaction,drift_to_date,days_elapsed&decile=in.(1,2,9,10)&days_elapsed=lt.60&order=ticker",
      next
    )) ?? []
  )
}
