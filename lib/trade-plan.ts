import { bsPrice, type Leg, type Result } from "./option-lab.ts"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export type Sizing = { capital: number; limitPct: number; lossPct: number; commission: number }
export const SIZING_DEFAULTS: Sizing = { capital: 1_000_000, limitPct: 5, lossPct: 2, commission: 10 }

const intrinsic = (l: Leg, S: number) => l.qty * Math.max(l.type === "C" ? S - l.strike : l.strike - S, 0)

/** Per share value of the position at expiry. */
export const valueAtExpiry = (legs: Leg[], S: number) => legs.reduce((sum, l) => sum + intrinsic(l, S), 0)

const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000

/** Per share Black-Scholes value on the exit date, each leg's IV moved by ivShift points. */
export function valueAtExit(legs: Leg[], S: number, rate: number, expiry: string, exitDate: string, ivShift: number): number {
  const tau = daysBetween(exitDate, expiry) / 365
  return legs.reduce((sum, l) => sum + l.qty * bsPrice(l.type, S, l.strike, rate, Math.max(l.iv + ivShift / 100, 0.01), tau), 0)
}

export type PayoffPoint = { price: number; atExpiry: number; atExit: number }

/** P&L per contract by stock price: held to expiry, or sold on the exit date after exit costs. */
export function payoffCurve(legs: Leg[], r: Pick<Result, "entryCost" | "mid" | "exitDate">, rate: number, expiry: string, ivShift: number, lo: number, hi: number, n = 90): PayoffPoint[] {
  const hs = r.entryCost - r.mid
  return Array.from({ length: n + 1 }, (_, i) => {
    const price = lo + ((hi - lo) * i) / n
    return {
      price,
      atExpiry: (valueAtExpiry(legs, price) - r.entryCost) * 100,
      atExit: (valueAtExit(legs, price, rate, expiry, r.exitDate, ivShift) - hs - r.entryCost) * 100,
    }
  })
}

/** Stock price at expiry where P&L after `extra` per share of costs is zero, or null. */
export function breakevenAtExpiry(legs: Leg[], entryCost: number, extra = 0): number | null {
  const f = (S: number) => valueAtExpiry(legs, S) - entryCost - extra
  let lo = 0.01
  let hi = 10 * Math.max(...legs.map((l) => l.strike))
  const fLo = f(lo)
  if (fLo === 0) return lo
  if (Math.sign(fLo) === Math.sign(f(hi))) return null
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (Math.sign(f(mid)) === Math.sign(fLo)) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export type Plan = {
  commissions: number
  byLimit: number
  byLoss: number
  contracts: number
  binding: "position limit" | "max-loss guide" | "both"
  /** Signed: negative is a credit received. */
  cost: number
  maxLoss: number
  maxGain: number | null
  breakeven: number | null
}

/** Contracts allowed by the position limit and by the max-loss guide; the smaller one binds. */
export function sizePosition(r: Pick<Result, "capitalAtRisk" | "entryCost" | "maxGain" | "maxLoss">, legs: Leg[], z: Sizing): Plan {
  const commissions = legs.length * 2 * z.commission
  const byLimit = Math.max(0, Math.floor((z.capital * z.limitPct) / 100 / (r.capitalAtRisk * 100)))
  const loss = Math.max(0, Math.floor(((z.capital * z.lossPct) / 100 - commissions) / (r.maxLoss * 100)))
  const contracts = Math.min(byLimit, loss)
  const fees = contracts > 0 ? commissions : 0
  return {
    commissions: fees,
    byLimit,
    byLoss: loss,
    contracts,
    binding: byLimit === loss ? "both" : byLimit < loss ? "position limit" : "max-loss guide",
    cost: contracts * r.entryCost * 100,
    maxLoss: contracts > 0 ? contracts * r.maxLoss * 100 + fees : 0,
    maxGain: r.maxGain === null ? null : contracts > 0 ? contracts * r.maxGain * 100 - fees : 0,
    breakeven: contracts > 0 ? breakevenAtExpiry(legs, r.entryCost, fees / (contracts * 100)) : breakevenAtExpiry(legs, r.entryCost),
  }
}

/** "19 Mar 27". */
export const shortExpiry = (iso: string) => `${+iso.slice(8)} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(2, 4)}`

/** "TGT 19 Mar 27 170 C". */
export const contractName = (ticker: string, expiry: string, l: Pick<Leg, "strike" | "type">) => `${ticker} ${shortExpiry(expiry)} ${l.strike} ${l.type}`

export type TicketLine = { action: string; qty: number; contract: string; limit: number; natural: number }

/** Opening orders: limit defaults to the mid; natural is the ask to buy or the bid to sell. */
export function openingOrders(ticker: string, expiry: string, legs: Leg[], qty: number, limits: (number | undefined)[] = []): TicketLine[] {
  return legs.map((l, i) => ({
    action: l.qty > 0 ? "Buy to open" : "Sell to open",
    qty,
    contract: contractName(ticker, expiry, l),
    limit: limits[i] ?? (l.bid + l.ask) / 2,
    natural: l.qty > 0 ? l.ask : l.bid,
  }))
}

/** Closing orders valued by Black-Scholes at the median modelled exit price. */
export function closingOrders(ticker: string, expiry: string, legs: Leg[], qty: number, medianExit: number, rate: number, exitDate: string, ivShift: number): { action: string; qty: number; contract: string; est: number }[] {
  const tau = daysBetween(exitDate, expiry) / 365
  return legs.map((l) => ({
    action: l.qty > 0 ? "Sell to close" : "Buy to close",
    qty,
    contract: contractName(ticker, expiry, l),
    est: bsPrice(l.type, medianExit, l.strike, rate, Math.max(l.iv + ivShift / 100, 0.01), tau),
  }))
}

export const LEGGING_WARNING = "If legging, fill the long leg first; a short-first fill exposes you if the market moves."

const money = (v: number, d = 2) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`

/** The ticket as plain text. */
export function ticketText(p: {
  ticker: string
  structure: string
  expiry: string
  buyBy: string
  sellOn: string
  open: TicketLine[]
  close: { action: string; qty: number; contract: string; est: number }[]
  medianExit: number
}): string {
  const net = p.open.reduce((s, o) => s + (o.action.startsWith("Buy") ? o.limit : -o.limit) * o.qty * 100, 0)
  const lines = [
    `${p.ticker} ${p.structure}, expires ${shortExpiry(p.expiry)}`,
    `Buy by ${p.buyBy}, sell on ${p.sellOn}`,
    "",
    "OPEN",
    ...p.open.map((o) => `${o.action} ${o.qty} ${o.contract} @ limit ${o.limit.toFixed(2)} (natural ${o.natural.toFixed(2)})`),
    `Net ${net < 0 ? "credit" : "debit"} at limits ${money(Math.abs(net), 0)}`,
    "",
    `CLOSE (preview at a median exit price of ${money(p.medianExit)})`,
    ...p.close.map((c) => `${c.action} ${c.qty} ${c.contract} @ about ${c.est.toFixed(2)}`),
  ]
  if (p.open.length > 1) lines.push("", LEGGING_WARNING)
  return lines.join("\n")
}
