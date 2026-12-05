export type Side = "bull" | "bear"
export type OptType = "C" | "P"

export type Setup = {
  spot: number
  rate: number
  entryDate: string
  nextReport: string
  daysElapsed: number
  side: Side
  curve: number[]
}

export type Quote = {
  expiry: string
  type: OptType
  strike: number
  bid: number
  ask: number
  iv: number
  openInterest: number
  volume: number
}

export type Assumptions = {
  rvRatio: number
  erp: number
  hedgeMarket: boolean
  minOpenInterest: number
  maxSpreadPct: number
}

export type Leg = { type: OptType; strike: number; qty: 1 | -1; bid: number; ask: number; iv: number }
export type Parts = { carry: number; cash: number; market: number; drift: number; costs: number }
/** Per share; theta per calendar day, vega per vol point. */
export type Greeks = { delta: number; gamma: number; theta: number; vega: number }

export type Result = {
  h: number
  exitDate: string
  optimal: boolean
  entryCost: number
  mid: number
  net: number
  expectedReturn: number
  returnPerSession: number
  probProfit: number
  p10: number
  p50: number
  p90: number
  /** Stock move from spot at which the exit value after costs equals the entry cost, or null if it never does. */
  breakevenMove: number | null
  parts: Parts
  greeks: Greeks
}

export type Candidate = {
  structure: "call" | "call spread" | "put" | "put spread"
  expiry: string
  legs: Leg[]
  best: Result
  curve: Result[]
}

export const DEFAULTS: Assumptions = { rvRatio: 0.9, erp: 0.05, hedgeMarket: false, minOpenInterest: 100, maxSpreadPct: 0.15 }
const HOLD_GRID = [1, 2, 3, 5, 7, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 59]
const MS_DAY = 86400000

// shortcut: static NYSE holiday list covers 2026-2027 only, extend it in 2028.
const HOLIDAYS = new Set(
  [
    "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03",
    "2026-09-07", "2026-11-26", "2026-12-25",
    "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05",
    "2027-09-06", "2027-11-25", "2027-12-24",
  ].map(dayOf),
)

function dayOf(iso: string): number {
  return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / MS_DAY
}

const isoOf = (day: number) => new Date(day * MS_DAY).toISOString().slice(0, 10)

function isSession(day: number): boolean {
  const w = (day + 4) % 7
  return w !== 0 && w !== 6 && !HOLIDAYS.has(day)
}

function shiftSessions(day: number, n: number): number {
  const step = n < 0 ? -1 : 1
  for (let left = Math.abs(n); left > 0; ) {
    day += step
    if (isSession(day)) left--
  }
  return day
}

/** The date n sessions after (or, if negative, before) an ISO date, skipping weekends and market holidays. */
export const addSessions = (iso: string, n: number) => isoOf(shiftSessions(dayOf(iso), n))

// Normal-weighted trapezoid nodes on z in [-5, 5], weights normalised to sum 1.
const N = 41
const Z = Float64Array.from({ length: N }, (_, i) => -5 + 0.25 * i)
const W = (() => {
  const w = Z.map((z, i) => Math.exp(-z * z / 2) * (i === 0 || i === N - 1 ? 0.5 : 1))
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map((x) => x / sum)
})()

// Scratch buffers reused across calls so the node loops never allocate.
const SZ = new Float64Array(N)
const EZ = new Float64Array(N)
const FULL = new Float64Array(N)
const ALT = new Float64Array(N)

/** Standard normal CDF, double precision (West 2005 after Hart 1968), given e = exp(-x^2/2). */
function cdfE(x: number, e: number): number {
  const a = Math.abs(x)
  let c: number
  if (a < 7.07106781186547) {
    let b = 3.52624965998911e-2 * a + 0.700383064443688
    b = b * a + 6.37396220353165
    b = b * a + 33.912866078383
    b = b * a + 112.079291497871
    b = b * a + 221.213596169931
    b = b * a + 220.206867912376
    c = e * b
    b = 8.83883476483184e-2 * a + 1.75566716318264
    b = b * a + 16.064177579207
    b = b * a + 86.7807322029461
    b = b * a + 296.564248779674
    b = b * a + 637.333633378831
    b = b * a + 793.826512519948
    b = b * a + 440.413735824752
    c /= b
  } else {
    let b = a + 0.65
    b = a + 4 / b
    b = a + 3 / b
    b = a + 2 / b
    b = a + 1 / b
    c = e / b / 2.506628274631
  }
  return x > 0 ? 1 - c : c
}

const cdf = (x: number) => (Math.abs(x) > 37 ? (x > 0 ? 1 : 0) : cdfE(x, Math.exp(-x * x / 2)))

// shortcut: Black-Scholes for the position we sell; American puts are worth slightly more, use a tree if it matters.
export function bsPrice(type: OptType, S: number, K: number, r: number, sigma: number, tau: number): number {
  const sq = sigma * Math.sqrt(tau)
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * tau) / sq
  const d2 = d1 - sq
  const pvK = K * Math.exp(-r * tau)
  return type === "C" ? S * cdf(d1) - pvK * cdf(d2) : pvK * cdf(-d2) - S * cdf(-d1)
}

function structureGreeks(S: number, r: number, legs: Leg[], tau: number): Greeks {
  const g = { delta: 0, gamma: 0, theta: 0, vega: 0 }
  for (const l of legs) {
    const sq = l.iv * Math.sqrt(tau)
    const d1 = (Math.log(S / l.strike) + (r + 0.5 * l.iv * l.iv) * tau) / sq
    const pdf = Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI)
    const pvK = l.strike * Math.exp(-r * tau)
    const decay = -(S * pdf * l.iv) / (2 * Math.sqrt(tau))
    const call = l.type === "C"
    g.delta += l.qty * (call ? cdf(d1) : cdf(d1) - 1)
    g.gamma += (l.qty * pdf) / (S * sq)
    g.theta += (l.qty * (decay + (call ? -r * pvK * cdf(d1 - sq) : r * pvK * cdf(sq - d1)))) / 365
    g.vega += (l.qty * S * pdf * Math.sqrt(tau)) / 100
  }
  return g
}

/** Adds qty times the leg's Black-Scholes value at each exit node into out. */
function addLeg(out: Float64Array, leg: Leg, base: number, r: number, tau: number) {
  const sq = leg.iv * Math.sqrt(tau)
  const k0 = Math.log(base / leg.strike) + (r + 0.5 * leg.iv * leg.iv) * tau
  const pvK = leg.strike * Math.exp(-r * tau)
  const call = leg.type === "C"
  for (let i = 0; i < N; i++) {
    const d1 = (k0 + SZ[i]) / sq
    const d2 = d1 - sq
    const S = base * EZ[i]
    // exp(-d2^2/2) = exp(-d1^2/2) * S / pvK, so one exp serves both tails.
    const e1 = Math.exp(-d1 * d1 / 2)
    const n1 = cdfE(d1, e1)
    const n2 = cdfE(d2, (e1 * S) / pvK)
    out[i] += leg.qty * (call ? S * n1 - pvK * n2 : pvK * (1 - n2) - S * (1 - n1))
  }
}

function expectedValue(out: Float64Array, legs: Leg[], base: number, r: number, tau: number): number {
  out.fill(0)
  for (let j = 0; j < legs.length; j++) addLeg(out, legs[j], base, r, tau)
  let sum = 0
  for (let i = 0; i < N; i++) sum += W[i] * out[i]
  return sum
}

// A long position can lose at most its cost, so the exit half-spread cannot push a quantile below -100%.
function quantile(vals: Float64Array, q: number, hs: number, entry: number): number {
  const asc = vals[N - 1] >= vals[0]
  let cum = 0
  for (let k = 0; k < N; k++) {
    const i = asc ? k : N - 1 - k
    cum += W[i]
    if (cum >= q - 1e-12) return Math.max(-1, (vals[i] - hs - entry) / entry)
  }
  return Math.max(-1, (vals[asc ? N - 1 : 0] - hs - entry) / entry)
}

function evalAt(setup: Setup, legs: Leg[], expiryDay: number, exitDay: number, h: number, A: Assumptions, greeks: Greeks): Result {
  const { spot: S, rate: r, daysElapsed: da, curve } = setup
  const t = (exitDay - dayOf(setup.entryDate)) / 365
  const long = legs.find((l) => l.qty === 1) ?? legs[0]
  const sig = A.rvRatio * long.iv
  const s = sig * Math.sqrt(t)
  for (let i = 0; i < N; i++) {
    SZ[i] = s * Z[i]
    EZ[i] = Math.exp(SZ[i])
  }
  const tau = (expiryDay - exitDay) / 365

  let mid = 0
  let hs = 0
  for (const l of legs) {
    mid += (l.qty * (l.bid + l.ask)) / 2
    hs += (l.ask - l.bid) / 2
  }
  const entry = mid + hs

  const market = A.hedgeMarket ? 0 : A.erp * t
  const lnDrift = Math.log1p(Math.max(curve[da + h] - curve[da], -0.99))
  const lnBase = Math.log(S) - 0.5 * sig * sig * t
  const base = (m: number) => Math.exp(lnBase + m)

  const eFull = expectedValue(FULL, legs, base(r * t + market + lnDrift), r, tau)
  const eCarry = expectedValue(ALT, legs, base(r * t), r, tau)
  const eNoDrift = A.hedgeMarket ? eCarry : expectedValue(ALT, legs, base(r * t + market), r, tau)

  const growth = Math.exp(r * t)
  const parts: Parts = {
    carry: eCarry - mid * growth,
    cash: mid * (growth - 1),
    market: eNoDrift - eCarry,
    drift: eFull - eNoDrift,
    costs: -2 * hs,
  }
  // shortcut: exit half-spread equals the entry one, real spreads move; model them if costs dominate.
  const net = eFull - hs - entry

  let probProfit = 0
  for (let i = 0; i < N; i++) if (FULL[i] > entry + hs) probProfit += W[i]

  let breakevenMove: number | null = null
  const target = entry + hs
  for (let i = 0; i < N - 1; i++) {
    const a = FULL[i] - target
    const b = FULL[i + 1] - target
    if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) {
      const f = a / (a - b)
      const sBase = base(r * t + market + lnDrift)
      const sLo = sBase * EZ[i]
      const sHi = sBase * EZ[i + 1]
      breakevenMove = (sLo + (sHi - sLo) * f) / S - 1
      // Exit value is monotone in z, so profit is the normal tail beyond the interpolated crossing.
      const zStar = Z[i] + (Z[i + 1] - Z[i]) * f
      probProfit = a < 0 ? 1 - cdf(zStar) : cdf(zStar)
      break
    }
  }

  const expectedReturn = net / entry
  return {
    h,
    exitDate: isoOf(exitDay),
    optimal: false,
    entryCost: entry,
    mid,
    net,
    expectedReturn,
    returnPerSession: expectedReturn / h,
    probProfit,
    p10: quantile(FULL, 0.1, hs, entry),
    p50: quantile(FULL, 0.5, hs, entry),
    p90: quantile(FULL, 0.9, hs, entry),
    breakevenMove,
    parts,
    greeks,
  }
}

const withDefaults = (a: Partial<Assumptions>): Assumptions => ({ ...DEFAULTS, ...a })

/** Expected P&L, its Greeks-style breakdown and node statistics for one structure held h sessions. */
export function evaluate(setup: Setup, legs: Leg[], expiry: string, h: number, assumptions: Partial<Assumptions> = {}): Result {
  const eDay = dayOf(expiry)
  const greeks = structureGreeks(setup.spot, setup.rate, legs, (eDay - dayOf(setup.entryDate)) / 365)
  return evalAt(setup, legs, eDay, shiftSessions(dayOf(setup.entryDate), h), h, withDefaults(assumptions), greeks)
}

function validHolds(setup: Setup, expiryDay: number): { h: number; exitDay: number }[] {
  const entry = dayOf(setup.entryDate)
  const lastDay = Math.min(shiftSessions(dayOf(setup.nextReport), -1), shiftSessions(expiryDay, -5))
  const cap = Math.min(60, setup.curve.length - 1) - setup.daysElapsed
  const out: { h: number; exitDay: number }[] = []
  for (const h of HOLD_GRID) {
    if (h > cap) break
    const exitDay = shiftSessions(entry, h)
    if (exitDay <= lastDay) out.push({ h, exitDay })
  }
  return out
}

function buildCurve(setup: Setup, legs: Leg[], expiryDay: number, holds: { h: number; exitDay: number }[], A: Assumptions): Result[] {
  const greeks = structureGreeks(setup.spot, setup.rate, legs, (expiryDay - dayOf(setup.entryDate)) / 365)
  const out = holds.map(({ h, exitDay }) => evalAt(setup, legs, expiryDay, exitDay, h, A, greeks))
  let best = 0
  out.forEach((r, i) => {
    if (r.expectedReturn > out[best].expectedReturn) best = i
  })
  if (out.length) out[best].optimal = true
  return out
}

/** One Result per valid hold, with the best expected return marked optimal. */
export function holdCurve(setup: Setup, legs: Leg[], expiry: string, assumptions: Partial<Assumptions> = {}): Result[] {
  const eDay = dayOf(expiry)
  return buildCurve(setup, legs, eDay, validHolds(setup, eDay), withDefaults(assumptions))
}

const toLeg = (q: Quote, qty: 1 | -1): Leg => ({ type: q.type, strike: q.strike, qty, bid: q.bid, ask: q.ask, iv: q.iv })

/** Every expiry x structure x hold for the setup's side, ranked by expected return at each one's best hold. */
export function search(setup: Setup, quotes: Quote[], assumptions: Partial<Assumptions> = {}): Candidate[] {
  const A = withDefaults(assumptions)
  const bull = setup.side === "bull"
  const type: OptType = bull ? "C" : "P"
  const byExpiry = new Map<string, Quote[]>()
  for (const q of quotes) {
    const mid = (q.bid + q.ask) / 2
    const usable =
      q.type === type && q.bid > 0 && q.ask >= q.bid && q.iv > 0 && q.openInterest >= A.minOpenInterest && (q.ask - q.bid) / mid <= A.maxSpreadPct
    if (!usable) continue
    const list = byExpiry.get(q.expiry)
    if (list) list.push(q)
    else byExpiry.set(q.expiry, [q])
  }

  const entryDay = dayOf(setup.entryDate)
  const out: Candidate[] = []
  for (const [expiry, qs] of byExpiry) {
    const eDay = dayOf(expiry)
    const T = (eDay - entryDay) / 365
    const holds = validHolds(setup, eDay)
    if (T <= 0 || !holds.length) continue

    const add = (legs: Leg[]) => {
      if (legs.reduce((sum, l) => sum + (l.qty > 0 ? l.ask : -l.bid), 0) <= 0) return
      const curve = buildCurve(setup, legs, eDay, holds, A)
      const best = curve.find((r) => r.optimal)
      if (!best || !Number.isFinite(best.expectedReturn)) return
      // A spread whose short leg's delta outweighs the long's would bet against the side's own drift.
      if (legs.length > 1 && (bull ? best.greeks.delta <= 0 : best.greeks.delta >= 0)) return
      const spread = legs.length > 1
      out.push({ structure: bull ? (spread ? "call spread" : "call") : spread ? "put spread" : "put", expiry, legs, best, curve })
    }

    const dist = (q: Quote) => Math.abs(q.strike - setup.spot)
    const nearest = [...qs].sort((a, b) => dist(a) - dist(b)).slice(0, 3)
    const seen = new Set<string>()
    for (const long of nearest) {
      add([toLeg(long, 1)])
      const further = qs.filter((q) => (bull ? q.strike > long.strike : q.strike < long.strike))
      if (!further.length) continue
      for (const k of [0.5, 1, 1.5]) {
        const target = setup.spot * Math.exp((bull ? k : -k) * long.iv * Math.sqrt(T))
        const short = further.reduce((a, b) => (Math.abs(b.strike - target) < Math.abs(a.strike - target) ? b : a))
        const key = `${long.strike}/${short.strike}`
        if (seen.has(key)) continue
        seen.add(key)
        add([toLeg(long, 1), toLeg(short, -1)])
      }
    }
  }
  return out.sort((a, b) => b.best.expectedReturn - a.best.expectedReturn)
}
