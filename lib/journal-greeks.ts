import type { DriftJournalMark, DriftJournalRow, JournalLeg } from "./drift"
import { bsPrice } from "./option-lab.ts"

export const DEFAULT_RATE = 0.04
const DAY_MS = 86400000

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS)

// Abramowitz & Stegun 26.2.17, error under 1e-7.
function cdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const tail = (Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return x >= 0 ? 1 - tail : tail
}

export type Greeks = { delta: number; gamma: number; theta: number; vega: number }

/** Per share: theta per calendar day, vega per vol point. All zero at or past expiry. */
export function legGreeks(type: "C" | "P", S: number, K: number, r: number, iv: number, tau: number): Greeks {
  if (!(tau > 0) || !(iv > 0)) return { delta: 0, gamma: 0, theta: 0, vega: 0 }
  const sq = iv * Math.sqrt(tau)
  const d1 = (Math.log(S / K) + (r + 0.5 * iv * iv) * tau) / sq
  const pdf = Math.exp((-d1 * d1) / 2) / Math.sqrt(2 * Math.PI)
  const pvK = K * Math.exp(-r * tau)
  const call = type === "C"
  const carry = call ? -r * pvK * cdf(d1 - sq) : r * pvK * cdf(sq - d1)
  return {
    delta: call ? cdf(d1) : cdf(d1) - 1,
    gamma: pdf / (S * sq),
    theta: (-(S * pdf * iv) / (2 * Math.sqrt(tau)) + carry) / 365,
    vega: (S * pdf * Math.sqrt(tau)) / 100,
  }
}

/** Volatility that reproduces the price, or null outside no-arbitrage bounds. */
function impliedVol(type: "C" | "P", S: number, K: number, r: number, tau: number, price: number): number | null {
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

const entryIv = (l: JournalLeg, row: DriftJournalRow, r: number) =>
  l.entry_iv ?? impliedVol(l.type, row.entry_spot, l.strike, r, daysBetween(row.opened_on, row.expiry) / 365, l.entry_price)

/** The exit when closed, otherwise the latest mark; prices per share, unsigned by qty. */
export type Snapshot = { date: string; spot: number; legs: { iv: number | null; price: number }[] }

export function snapshotOf(row: DriftJournalRow, mark: DriftJournalMark | null | undefined): Snapshot | null {
  if (row.status === "closed" && row.exit_legs && row.closed_on && row.exit_spot != null) {
    return { date: row.closed_on, spot: row.exit_spot, legs: row.exit_legs.map((q) => ({ iv: q.iv, price: q.exit_price ?? q.mid })) }
  }
  if (mark && mark.spot != null) return { date: mark.date, spot: mark.spot, legs: mark.legs.map((q) => ({ iv: q.iv, price: q.mid })) }
  return null
}

export type Effects = { delta: number; gamma: number; theta: number; vega: number; unexplained: number; gross: number; errorPct: number | null; days: number }

const scaleOf = (row: DriftJournalRow) => 100 * row.contracts

/** Position dollars (per share x 100 x contracts), no commissions; null before any mark or exit. */
export function decompose(row: DriftJournalRow, snap: Snapshot | null, rate = DEFAULT_RATE): Effects | null {
  if (!snap || snap.legs.length !== row.legs.length) return null
  const tau0 = daysBetween(row.opened_on, row.expiry) / 365
  const days = daysBetween(row.opened_on, snap.date)
  const dS = snap.spot - row.entry_spot
  const e = { delta: 0, gamma: 0, theta: 0, vega: 0 }
  let gross = 0
  row.legs.forEach((l, i) => {
    gross += l.qty * (snap.legs[i].price - l.entry_price)
    const iv0 = entryIv(l, row, rate)
    if (iv0 === null) return
    const g = legGreeks(l.type, row.entry_spot, l.strike, rate, iv0, tau0)
    e.delta += l.qty * g.delta * dS
    e.gamma += l.qty * 0.5 * g.gamma * dS * dS
    e.theta += l.qty * g.theta * days
    e.vega += l.qty * g.vega * ((snap.legs[i].iv ?? iv0) - iv0) * 100
  })
  const k = scaleOf(row)
  const explained = e.delta + e.gamma + e.theta + e.vega
  return {
    delta: e.delta * k,
    gamma: e.gamma * k,
    theta: e.theta * k,
    vega: e.vega * k,
    unexplained: (gross - explained) * k,
    gross: gross * k,
    errorPct: Math.abs(gross) < 1e-9 ? null : (gross - explained) / gross,
    days,
  }
}

/** Expected Greek effects scaled linearly to the days elapsed of the planned hold; no costs. */
export function expectedEffects(row: DriftJournalRow, days: number): Omit<Effects, "gross" | "errorPct"> & { total: number } | null {
  const g = row.expected?.greekParts
  if (!g) return null
  const planned = row.planned_exit ? daysBetween(row.opened_on, row.planned_exit) : 0
  const f = planned > 0 ? Math.min(Math.max(days / planned, 0), 1) : 1
  const k = scaleOf(row) * f
  const out = { delta: g.delta * k, gamma: g.gamma * k, theta: g.theta * k, vega: g.vega * k, unexplained: g.residual * k, days }
  return { ...out, total: out.delta + out.gamma + out.theta + out.vega + out.unexplained }
}

/** Position Greeks (x 100 x contracts) at a spot and date; theta per day, vega per vol point. */
export function positionGreeks(row: DriftJournalRow, spot: number, date: string, ivs: (number | null)[], rate = DEFAULT_RATE): Greeks {
  const tau = daysBetween(date, row.expiry) / 365
  const out = { delta: 0, gamma: 0, theta: 0, vega: 0 }
  row.legs.forEach((l, i) => {
    const iv = ivs[i] ?? entryIv(l, row, rate)
    if (iv === null) return
    const g = legGreeks(l.type, spot, l.strike, rate, iv, tau)
    for (const k of Object.keys(out) as (keyof Greeks)[]) out[k] += l.qty * g[k] * scaleOf(row)
  })
  return out
}

/** Net fill paid per share: negative is a credit received. */
export const entryCost = (legs: JournalLeg[]) => legs.reduce((s, l) => s + l.qty * l.entry_price, 0)

/** Most that can be lost per share: the debit, or width minus credit. */
export function capitalAtRisk(legs: JournalLeg[]): number {
  const cost = entryCost(legs)
  const long = legs.find((l) => l.qty > 0)
  const short = legs.find((l) => l.qty < 0)
  return cost < 0 && long && short ? Math.abs(long.strike - short.strike) + cost : cost
}

export type Pnl = { dollars: number; returnPct: number | null }

/** Position P&L to date (realised, else at the latest mid) and its return on capital at risk. */
export function pnlToDate(row: DriftJournalRow, mark: DriftJournalMark | null | undefined): Pnl | null {
  const risk = capitalAtRisk(row.legs) * scaleOf(row)
  const dollars =
    row.status === "closed" && row.realized_pnl != null
      ? row.realized_pnl * row.contracts
      : mark?.value != null
        ? (mark.value - entryCost(row.legs)) * scaleOf(row)
        : null
  return dollars === null ? null : { dollars, returnPct: risk > 0 ? dollars / risk : null }
}

export type PayoffPoint = { price: number; atExpiry: number; now: number | null }

/** Position P&L by stock price: at expiry, and as of the snapshot at its latest vols. */
export function payoffPoints(row: DriftJournalRow, snap: Snapshot | null, lo: number, hi: number, rate = DEFAULT_RATE, n = 80): PayoffPoint[] {
  const cost = entryCost(row.legs)
  const k = scaleOf(row)
  const tau = snap ? daysBetween(snap.date, row.expiry) / 365 : 0
  const ivs = row.legs.map((l, i) => snap?.legs[i]?.iv ?? entryIv(l, row, rate))
  return Array.from({ length: n + 1 }, (_, j) => {
    const price = lo + ((hi - lo) * j) / n
    const expiry = row.legs.reduce((s, l) => s + l.qty * Math.max(l.type === "C" ? price - l.strike : l.strike - price, 0), 0)
    const now =
      snap && tau > 0 && ivs.every((v) => v !== null)
        ? row.legs.reduce((s, l, i) => s + l.qty * bsPrice(l.type, price, l.strike, rate, ivs[i]!, tau), 0)
        : null
    return { price, atExpiry: (expiry - cost) * k, now: now === null ? null : (now - cost) * k }
  })
}
