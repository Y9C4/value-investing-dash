import { addSessions, cdf, hasEdge, Z90, type Side } from "./option-lab.ts"

// Cautious judgments, not measurements: reports/Large cap share trading costs.md.
export const ROUND_TRIP = 0.0015
export const BORROW = 0.01
export const BORROW_HEAVY = 0.05

export type ShareInput = {
  side: Side
  daysElapsed: number
  /** Last holdable session index of the curve. */
  horizon: number
  entryDate: string
  nextReport: string
  /** By session day; expected drift from now to day d is curve[d] - curve[daysElapsed]. */
  curve: number[]
  driftSe?: (number | null)[] | null
  /** Annual volatility, for the range of outcomes. */
  vol?: number | null
  /** The window contains the next report on purpose, so it does not cap the hold. */
  throughReport?: boolean
  /** A short pays the higher borrow rate. */
  heavilyShorted?: boolean
}

/** A hedged share trade; returns and costs are fractions of position value. */
export type ShareTrade = {
  /** Sessions held. */
  h: number
  exitDate: string
  /** In the trade's direction, before costs. */
  drift: number
  driftSe: number | null
  costs: number
  expectedReturn: number
  /** With the drift at the low end of its 95% interval; null without a standard error. */
  cautiousReturn: number | null
  edge: boolean
  probProfit: number | null
  p10: number | null
  p90: number | null
}

/** Why the trade passes or fails the test the option trades take. */
export function shareVerdict(t: ShareTrade): "passes" | "uncertain" | "costs" | "unjudged" {
  if (t.cautiousReturn === null) return "unjudged"
  if (t.edge) return "passes"
  // Adding the costs back gives the low end of the drift alone.
  return t.cautiousReturn + t.costs <= 0 ? "uncertain" : "costs"
}

/** Of a normal return over h sessions; all null without a volatility. */
export function shareRange(expectedReturn: number, h: number, vol: number | null | undefined): Pick<ShareTrade, "probProfit" | "p10" | "p90"> {
  if (!vol || !(vol > 0)) return { probProfit: null, p10: null, p90: null }
  const sd = vol * Math.sqrt(h / 252)
  return { probProfit: cdf(expectedReturn / sd), p10: expectedReturn - Z90 * sd, p90: expectedReturn + Z90 * sd }
}

/** Null when no session is left to hold or the curve has no value there. */
export function shareTrade(s: ShareInput): ShareTrade | null {
  let h = s.horizon - s.daysElapsed
  if (!s.throughReport) {
    const last = addSessions(s.nextReport, -1)
    while (h > 0 && addSessions(s.entryDate, h) > last) h--
  }
  if (!(h > 0)) return null
  const day = s.daysElapsed + h
  const from = s.curve[s.daysElapsed]
  const to = s.curve[day]
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null
  const drift = (s.side === "bull" ? 1 : -1) * (to - from)
  const driftSe = s.driftSe?.[day] ?? null
  const borrow = s.side === "bear" ? (s.heavilyShorted ? BORROW_HEAVY : BORROW) : 0
  const costs = ROUND_TRIP + (borrow * h) / 252
  const expectedReturn = drift - costs
  const cautiousReturn = driftSe === null ? null : drift - 1.96 * driftSe - costs
  return {
    h,
    exitDate: addSessions(s.entryDate, h),
    drift,
    driftSe,
    costs,
    expectedReturn,
    cautiousReturn,
    edge: hasEdge(expectedReturn, cautiousReturn),
    ...shareRange(expectedReturn, h, s.vol),
  }
}
