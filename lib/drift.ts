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

/** One top-fifth setup still inside its drift window, with the call option that expresses it; option fields are null when `note` says why. */
export type DriftTrade = {
  ticker: string
  report_date: string
  /** 9 or 10; absent until the backend adds the column. */
  decile?: number
  surprise: number
  days_elapsed: number
  drift_to_date: number
  expected_drift: number
  entry_date: string
  exit_date: string
  exit_reason: "day 60" | "next report"
  next_report: string | null
  next_report_estimated: boolean
  spot: number
  spot_at: string | null
  contract: string | null
  expiry: string | null
  strike: number | null
  bid: number | null
  ask: number | null
  mid: number | null
  iv: number | null
  delta: number | null
  open_interest: number | null
  volume: number | null
  last_trade_at: string | null
  breakeven_move: number | null
  modelled_return: number | null
  liquid: boolean
  note: string | null
  fetched_at: string
}

/** The columns the "who is drifting now" chart needs from `drift_latest`. */
export type DriftRecent = Pick<
  LatestDrift,
  "ticker" | "report_date" | "surprise" | "reaction" | "drift_to_date" | "days_elapsed"
> & { decile: number }

const next = { revalidate: REVALIDATE_SECONDS, tags: [VALUATIONS_CACHE_TAG] }

/** Null when Supabase is unconfigured, unreachable, or the study views are empty. */
export async function loadDriftStudy(): Promise<{ curve: DriftCurvePoint[]; spread: DriftSpread[] } | null> {
  const [curve, spread] = await Promise.all([
    selectRows<DriftCurvePoint>("drift_curve", "select=*&order=decile,day", next),
    selectRows<DriftSpread>("drift_spread", "select=*&order=horizon", next),
  ])
  return curve?.length && spread?.length ? { curve, spread } : null
}

export async function loadLatestDrift(ticker: string): Promise<LatestDrift | null> {
  const rows = await selectRows<LatestDrift>(
    "drift_latest",
    `select=*&ticker=eq.${encodeURIComponent(ticker)}&limit=1`,
    next
  )
  return rows?.[0] ?? null
}

/** Empty when Supabase is unconfigured or the `drift_trades` view is missing or empty. */
export async function loadDriftTrades(): Promise<DriftTrade[]> {
  return (await selectRows<DriftTrade>("drift_trades", "select=*&order=expected_drift.desc", next)) ?? []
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
