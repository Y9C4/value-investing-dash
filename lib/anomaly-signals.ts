import { tradesOf, type EngineRow, type Slot, type TradeKind } from "./drift-setups.ts"
import { shareRange, type ShareTrade } from "./shares.ts"

export type AnomalyId = "announcement-premium" | "price-shocks" | "dividend-changes" | "insider-trades" | "short-interest"

/** One current match in the `drift_signals` view. */
export type AnomalySignal = EngineRow & {
  anomaly: AnomalyId
  ticker: string
  event_date: string
  grp: string
  /** Last holdable session index of `curve`. */
  horizon: number
  next_report_estimated: boolean
  /** One plain-English line. */
  detail: string
  strength: number | null
  /** By session day; expected drift from now to day d is curve[d] - curve[days_elapsed]. */
  curve: number[]
  spot_at: string | null
  note: string | null
  fetched_at: string
}

/** A signal without its arrays, which top Next's 2MB cache limit, with both trades. */
export type SignalSetup = {
  signal: Omit<AnomalySignal, "chain" | "curve" | "drift_se">
  choices: Record<TradeKind, Slot> | null
  shares: ShareTrade | null
}

/** `vol` ranges the share trade of a row whose quotes give no volatility. */
export function toSignalSetup(row: AnomalySignal, vol?: number | null): SignalSetup {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { chain, curve, drift_se, ...signal } = row
  return {
    signal,
    ...tradesOf(row, curve, {
      horizon: row.horizon,
      vol,
      throughReport: row.anomaly !== "price-shocks" && row.anomaly !== "insider-trades",
      heavilyShorted: row.anomaly === "short-interest",
    }),
  }
}

/** The row a per-stock page shows from one stock's rows, newest event first. */
export function pickSignal<T extends { side: string; event_date: string }>(rows: T[], side?: unknown, event?: unknown): T | undefined {
  const mine = rows.filter((r) => r.side === side)
  return mine.find((r) => r.event_date === event) ?? mine[0] ?? rows[0]
}

/** `toSignalSetup`'s `vol` for an already built setup, such as a cached one. */
export function withVol(s: SignalSetup, vol: number | null | undefined): SignalSetup {
  if (!s.shares || s.shares.probProfit !== null) return s
  return { ...s, shares: { ...s.shares, ...shareRange(s.shares.expectedReturn, s.shares.h, vol) } }
}
