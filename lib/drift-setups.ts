import type { DriftCurvePoint, DriftSetup } from "./drift"
import { pooledPath } from "./drift-paths.ts"
import { breakEvenDrift, bsPrice, cautiousDriftReturn, DEFAULTS, EARNINGS_FLAG, kindOf, pickRecommended, search, type Leg, type OptType, type Quote, type Result, type Setup, type Structure } from "./option-lab.ts"

const DEFAULT_RATE = 0.04

// In-sample estimate: McLean and Pontiff (2016) attribute about 26% of such effects to selection.
export const DRIFT_RETENTION = 0.74

/** The side's pooled mean CAR indexed so curve[d] is day d (0..60); a day with no events carries the previous value. */
function curveOf(rows: DriftCurvePoint[], bull: boolean): number[] {
  const out: number[] = []
  let last = 0
  for (const { day, car } of pooledPath(rows, bull ? [9, 10] : [1, 2])) {
    if (day < 0) continue
    while (out.length < day) out.push(last)
    out[day] = last = car
  }
  return out
}

/** The side's study curve with drift after `daysElapsed` cut to DRIFT_RETENTION about that day. */
export function retainedCurve(rows: DriftCurvePoint[], bull: boolean, daysElapsed: number): number[] {
  const curve = curveOf(rows, bull)
  const c0 = curve[daysElapsed]
  return curve.map((v, d) => (d > daysElapsed ? c0 + DRIFT_RETENTION * (v - c0) : v))
}

/** Volatility at which Black-Scholes reproduces the price, or null when the price is outside no-arbitrage bounds. */
function impliedVol(type: OptType, S: number, K: number, r: number, tau: number, price: number): number | null {
  const pvK = K * Math.exp(-r * tau)
  const [lo, hi] = type === "C" ? [Math.max(S - pvK, 0), S] : [Math.max(pvK - S, 0), pvK]
  if (!(tau > 0) || price <= lo + 1e-9 || price >= hi - 1e-9) return null
  let a = 1e-3
  let b = 5
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2
    if (bsPrice(type, S, K, r, m, tau) < price) a = m
    else b = m
  }
  return (a + b) / 2
}

/** Engine inputs for a stored setup, or null without a chain, price or curve. Later drift is cut to DRIFT_RETENTION. */
export function toEngine(row: DriftSetup, curveRows: DriftCurvePoint[]): { setup: Setup; quotes: Quote[] } | null {
  const curve = retainedCurve(curveRows, row.side === "bull", row.days_elapsed)
  const rate = row.rate ?? DEFAULT_RATE
  const entry = Date.parse(row.entry_date)
  // Yahoo's own IV disagrees with the quoted mid by about 10%, which would show up as phantom profit or loss; re-derive it from the mid.
  const quotes = (row.chain ?? []).flatMap(([expiry, type, strike, bid, ask, , openInterest, volume]): Quote[] => {
    const tau = (Date.parse(expiry) - entry) / 86400000 / 365
    const iv = row.spot ? impliedVol(type, row.spot, strike, rate, tau, (bid + ask) / 2) : null
    return iv === null ? [] : [{ expiry, type, strike, bid, ask, iv, openInterest: openInterest ?? 0, volume: volume ?? 0 }]
  })
  if (!row.spot || !quotes.length || curve.length < 2) return null
  return {
    setup: {
      spot: row.spot,
      rate,
      entryDate: row.entry_date,
      nextReport: row.next_report,
      daysElapsed: row.days_elapsed,
      side: row.side,
      curve,
      driftSe: row.drift_se,
      beta: row.beta ?? null,
    },
    quotes,
  }
}

/** The newest `fetched_at`: the setups carrying it are the latest run's, older ones were not refreshed by it. */
export const latestRun = (setups: { fetched_at: string }[]) =>
  setups.reduce<string | null>((max, s) => (!max || s.fetched_at > max ? s.fetched_at : max), null)

/** "Buy $150 call · sell $165 call". */
export const legsLabel = (legs: Leg[]) =>
  legs.map((l, i) => `${l.qty > 0 ? "buy" : "sell"} $${l.strike} ${l.type === "C" ? "call" : "put"}`.replace(/^./, (c) => (i ? c : c.toUpperCase()))).join(" · ")

/** The implied volatility of the quote nearest the money, a stand-in for a stock's volatility. */
export const atmIv = (spot: number, quotes: Quote[]) =>
  quotes.reduce<Quote | null>((best, q) => (!best || Math.abs(q.strike - spot) < Math.abs(best.strike - spot) ? q : best), null)?.iv ?? null

export const FLAG_INFO: Record<string, string> = {
  "assignment risk": "A sold leg is already in the money, so it can be exercised against you early.",
  "wide market": "A leg's bid-ask gap is over 10% of its mid price, so real fills may be worse than the model's.",
  [EARNINGS_FLAG]: "The option outlives the next earnings report, so its implied volatility includes a jump premium for that report which the model does not price separately.",
}

export const daysLabel = (n: number) => `${n} day${n === 1 ? "" : "s"}`

export type TradeKind = "any" | "option" | "debit" | "credit"
const TRADE_KINDS: TradeKind[] = ["any", "option", "debit", "credit"]

/** What the live list shows for a setup: its recommended trade. */
export type Choice = {
  structure: Structure
  expiry: string
  legs: Leg[]
  best: Pick<Result, "h" | "exitDate" | "entryCost" | "expectedReturn" | "score" | "probProfit" | "p10" | "p90" | "flags" | "liquidity">
  /** What the drift alone earns after costs, per dollar at risk, at the cautious end of its 95% interval; null without a standard error. */
  cautiousDriftReturn: number | null
  /** The abnormal return to the exit at which the drift alone just covers the costs; null outside ±50%. */
  breakEven: number | null
  /** The study's drift over that span (after the cut) and its raw standard error if known. */
  studyDrift: number
  driftSe: number | null
}

/** Why a kind has no recommended trade: no candidate is liquid enough, or the liquid ones carry assignment risk. */
export type NoTrade = "thin quotes" | "assignment risk"
export type Slot = Choice | NoTrade

/** Engine assumptions for a stored setup: market-neutral, with its own vol ratio if known. */
export const assumptionsOf = (row: DriftSetup) => ({ hedgeMarket: true, rvRatio: row.rv_ratio ?? DEFAULTS.rvRatio })

/** The recommended trade per trade kind, or null when the setup has no usable chain. Small enough to cache across requests. */
export function chooseTrades(row: DriftSetup, curveRows: DriftCurvePoint[]): Record<TradeKind, Slot> | null {
  const input = toEngine(row, curveRows)
  if (!input) return null
  const assumptions = assumptionsOf(row)
  const { candidates } = search(input.setup, input.quotes, assumptions)
  return Object.fromEntries(
    TRADE_KINDS.map((kind) => {
      const ranked = candidates.filter((c) => kind === "any" || kindOf(c.structure) === kind)
      const pick = pickRecommended(ranked)
      if (!pick) return [kind, ranked.some((c) => c.best.liquidity >= 40) ? "assignment risk" : "thin quotes"]
      const { h, exitDate, entryCost, expectedReturn, score, probProfit, p10, p90, flags, liquidity } = pick.best
      const { setup } = input
      const day = setup.daysElapsed + h
      return [kind, {
        structure: pick.structure, expiry: pick.expiry, legs: pick.legs,
        best: { h, exitDate, entryCost, expectedReturn, score, probProfit, p10, p90, flags, liquidity },
        cautiousDriftReturn: cautiousDriftReturn(setup, pick, assumptions),
        breakEven: breakEvenDrift(setup, pick, assumptions),
        studyDrift: setup.curve[day] - setup.curve[setup.daysElapsed],
        driftSe: setup.driftSe?.[day] ?? null,
      }]
    }),
  ) as Record<TradeKind, Slot>
}

/** The Today list entry: a setup without its chain, with each kind's recommended trade; raw rows top Next's 2MB cache limit. */
export type TodaySetup = { setup: Omit<DriftSetup, "chain" | "drift_se">; choices: Record<TradeKind, Slot> | null }

export const toTodaySetup = (row: DriftSetup, curve: DriftCurvePoint[]): TodaySetup => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { chain, drift_se, ...setup } = row
  return { setup, choices: chooseTrades(row, curve) }
}
