/**
 * Why a stock's reading is blank, in plain words, read off the stored ratios.
 * Shared by the stock page's panels through components/stock-readings.ts.
 *
 * Type-only imports, so `node --test lib/reasons.test.ts` can run it directly.
 */

import type { MethodId, Stock } from "@/lib/valuation"
import { MIN_BETA_SESSIONS, SHARES_WINDOW_DAYS, STATEMENT_STALE_DAYS } from "./warehouse-spec.ts"

/** "only 48 of the 120 sessions needed for a beta"; null when the count is unknown or enough. */
export function betaShortfall(stock: Pick<Stock, "betaObservations">): string | null {
  const sessions = stock.betaObservations
  if (sessions === undefined || (sessions ?? 0) >= MIN_BETA_SESSIONS) return null
  return `only ${sessions ?? 0} of the ${MIN_BETA_SESSIONS} sessions needed for a beta`
}

/** Why there is no cost of equity: no beta, and how far the stock is from the sessions it needs. */
export function noBetaReason(stock: Pick<Stock, "betaObservations">): string {
  const short = betaShortfall(stock)
  return short
    ? `No cost of equity: no beta measured, ${short}`
    : `No cost of equity: no beta measured (needs ${MIN_BETA_SESSIONS} sessions with a market return)`
}

// The solver brackets the rate between long-run growth and 100% a year and
// reports nothing outside it, so "above 100%" and "below growth" look alike.
const UNBRACKETED = "Did not solve: no rate between long-run growth and 100% a year fits the price, or an input is missing"

/** Why one model has no implied return, as far as the stored ratios can tell. */
export function unsolvedReason(stock: Stock, id: MethodId): string {
  // Without a market cap there is no price for any model to solve against.
  if (stock.marketCap === null) {
    return `Did not solve: no market capitalisation (no share count dated in the last ${SHARES_WINDOW_DAYS} days)`
  }
  // Every figure the models read comes from the annual statement.
  if (stock.revenueBn === null && stock.fcfYield === null && stock.pbRatio === null) {
    return `Did not solve: no annual financial statement from the last ${STATEMENT_STALE_DAYS} days`
  }
  if (id === "fcff" || id === "revenue") {
    if (stock.fcfYield === null) return "Did not solve: no free cash flow figure"
    if (id === "fcff" && stock.fcfYield <= 0) return "Did not solve: free cash flow is not positive"
  }
  if (id === "rim" && stock.pbRatio === null) return "Did not solve: book equity not positive or not reported"
  if (id === "shareholderYield") {
    if (stock.cashFlowReported === false) return "Did not solve: cash-flow statement not reported yet"
    if ((stock.shareholderYield ?? 0) <= 0) return "Did not solve: no net cash returned to shareholders"
  }
  return UNBRACKETED
}

const MODEL_IDS = ["fcff", "rim", "revenue", "shareholderYield"] as const

/** Why a stock with no model at all has none, as a clause; null when the price alone is the obstacle. */
export function noModelCause(stock: Stock): string | null {
  if (stock.marketCap === null) {
    return `it has no market capitalisation (no share count dated in the last ${SHARES_WINDOW_DAYS} days), so no model can be solved`
  }
  if (stock.revenueBn === null && stock.fcfYield === null && stock.pbRatio === null) {
    return `it has no annual financial statement from the last ${STATEMENT_STALE_DAYS} days, so no model can be solved`
  }
  const missing = MODEL_IDS.filter((id) => unsolvedReason(stock, id) !== UNBRACKETED).length
  if (missing === MODEL_IDS.length) return "the figures the four models read are missing"
  if (missing > 0) return `${missing} of the 4 models are missing figures they need, and the rest do not fit the price`
  return null
}
