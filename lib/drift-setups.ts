import type { DriftCurvePoint, DriftSetup } from "./drift"
import { neutralPath } from "./drift-paths.ts"
import { breakEvenDrift, bsPrice, cautiousDriftReturn, DEFAULTS, EARNINGS_FLAG, hasHold, kindOf, pickRecommended, search, type Leg, type OptType, type Quote, type Result, type Setup, type Structure } from "./option-lab.ts"
import { shareTrade, type ShareInput, type ShareTrade } from "./shares.ts"

const DEFAULT_RATE = 0.04

/** The side's mean CAR against the average reporting stock, indexed so curve[d] is day d (0..60); a day with no events carries the previous value. */
export function expectedCurve(rows: DriftCurvePoint[], bull: boolean): number[] {
  const out: number[] = []
  let last = 0
  for (const { day, car } of neutralPath(rows, bull ? [9, 10] : [1, 2])) {
    if (day < 0) continue
    while (out.length < day) out.push(last)
    out[day] = last = car
  }
  return out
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

/** The columns the engine reads, shared by earnings-drift setups and anomaly signals. */
export type EngineRow = Pick<DriftSetup, "side" | "days_elapsed" | "entry_date" | "next_report" | "spot" | "rate" | "chain" | "drift_se" | "beta" | "rv_ratio">

type Engine = { setup: Setup; quotes: Quote[] }

/** Engine inputs for a stored setup, or null without a chain, price or curve. */
export function toEngine(row: EngineRow, curve: number[]): Engine | null {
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
  /** The study's drift over that span, against the average reporting stock, and its standard error if known. */
  studyDrift: number
  driftSe: number | null
}

/** Why a kind has no recommended trade: no candidate is liquid enough, or the liquid ones carry assignment risk. */
export type NoTrade = "thin quotes" | "assignment risk" | "no holding period"
export type Slot = Choice | NoTrade

/** Why there is no option trade, by slot or by the stored row's note. */
export const NO_TRADE: Record<string, string> = {
  "thin quotes": "quotes too wide or too thinly traded",
  "assignment risk": "assignment risk: a sold leg is already in the money",
  "no holding period": "no holding period left before the next report",
  "no listed expiry in range": "no listed options expire in range",
  "no quoted strikes": "no option strikes are quoted",
  "not priced": "option chain not fetched: only the 15 newest and strongest matches on each side are priced",
  "quotes unavailable": "option quotes could not be fetched",
  "shares only": "shares only: options cannot be priced across the report",
}

/** Engine assumptions for a stored setup: market-neutral, with its own vol ratio if known. */
export const assumptionsOf = (row: EngineRow) => ({ hedgeMarket: true, rvRatio: row.rv_ratio ?? DEFAULTS.rvRatio })

/** The recommended trade per trade kind, or null when the setup has no usable chain. Small enough to cache across requests. */
export function chooseTrades(row: EngineRow, curve: number[], input = toEngine(row, curve)): Record<TradeKind, Slot> | null {
  if (!input) return null
  const assumptions = assumptionsOf(row)
  const { candidates } = search(input.setup, input.quotes, assumptions)
  return Object.fromEntries(
    TRADE_KINDS.map((kind) => {
      const ranked = candidates.filter((c) => kind === "any" || kindOf(c.structure) === kind)
      const pick = pickRecommended(ranked)
      if (!hasHold(input.setup)) return [kind, "no holding period"]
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

/** Both trades for a row; the share trade takes the quotes' at-the-money volatility, else `vol`. */
export function tradesOf(row: EngineRow, curve: number[], { vol, ...share }: Pick<ShareInput, "horizon" | "vol" | "throughReport" | "heavilyShorted">) {
  const input = toEngine(row, curve)
  return {
    choices: chooseTrades(row, curve, input),
    shares: shareTrade({
      ...share,
      side: row.side,
      daysElapsed: row.days_elapsed,
      entryDate: row.entry_date,
      nextReport: row.next_report,
      curve,
      driftSe: row.drift_se,
      vol: (input && atmIv(input.setup.spot, input.quotes)) ?? vol,
    }),
  }
}

/** The Today list entry: a setup without its chain, with its trades; raw rows top Next's 2MB cache limit. */
export type TodaySetup = { setup: Omit<DriftSetup, "chain" | "drift_se">; choices: Record<TradeKind, Slot> | null; shares: ShareTrade | null }

export const toTodaySetup = (row: DriftSetup, curveRows: DriftCurvePoint[]): TodaySetup => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { chain, drift_se, ...setup } = row
  return { setup, ...tradesOf(row, expectedCurve(curveRows, row.side === "bull"), { horizon: 60 }) }
}
