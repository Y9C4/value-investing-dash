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
  /** By day: the standard error of curve[day] - curve[daysElapsed]; absent until the snapshot computes it. */
  driftSe?: (number | null)[] | null
  /** The stock's beta on the S&P 500, which scales the equity premium; null when unknown. */
  beta?: number | null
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
  /** Vol points added to every leg's implied volatility at exit; negative for an earnings IV crush. */
  ivShift: number
  /** Share of each leg's quoted half-spread paid in and out, clamped to 0.25-1; the quoted spread still drives the liquidity gates. */
  spreadFraction: number
}

export const EARNINGS_FLAG = "spans next earnings (estimated)"

/** The first leg is the near-the-money one: its `atm` (else `iv`) sets the stock's volatility. */
export type Leg = {
  type: OptType
  strike: number
  qty: 1 | -1
  bid: number
  ask: number
  iv: number
  openInterest: number
  /** The expiry's at-the-money implied volatility, the base of the realised/implied ratio. */
  atm?: number
}
export type Parts = { carry: number; cash: number; market: number; drift: number; costs: number }
/** Expected P&L per share by Greek, from entry Greeks; residual is what they do not explain. Plus `Parts.costs`, it sums to net. */
export type GreekParts = { delta: number; gamma: number; theta: number; vega: number; residual: number }
/** Per share; theta per calendar day, vega per vol point. */
export type Greeks = { delta: number; gamma: number; theta: number; vega: number }

export type Result = {
  h: number
  exitDate: string
  optimal: boolean
  /** Signed per share: negative is a credit received. */
  entryCost: number
  mid: number
  net: number
  /** The most that can be lost at expiry, per share: the debit, or width minus credit. */
  capitalAtRisk: number
  /** Per share at expiry; null when unlimited (a long call). */
  maxGain: number | null
  /** Per share at expiry, as a positive number. */
  maxLoss: number
  /** Net over capital at risk. */
  expectedReturn: number
  returnPerSession: number
  /** Standard deviation of the return on capital at risk over the exit nodes, floored at -100%. */
  sd: number
  /** Size-optimised growth per session (see growthPerSession); show it with sharpeEquivalent. */
  score: number
  probProfit: number
  p10: number
  p50: number
  p90: number
  /** Modelled stock price at the exit date: 10th, 50th and 90th percentile. */
  exitPrice: [number, number, number]
  /** Stock move from spot at which the exit value after costs equals the entry cost, or null if it never does. */
  breakevenMove: number | null
  parts: Parts
  greekParts: GreekParts
  greeks: Greeks
  /** "assignment risk" (a short leg is in the money), "wide market" (a leg's spread exceeds 10% of mid) and `EARNINGS_FLAG` (the option outlives the next report). */
  flags: string[]
  /** Delta over |theta per day|; null when theta is about zero. */
  deltaPerTheta: number | null
  /** Delta in dollars of stock per dollar at risk. */
  deltaPerDollar: number
  /** 0-100: tightest-market score times open-interest score of the worst leg, 15% spread and 10,000 contracts scoring zero and full. */
  liquidity: number
}

export type Structure = "call" | "bull call spread" | "bull put spread" | "put" | "bear put spread" | "bear call spread"

export const kindOf = (s: Structure): "option" | "debit" | "credit" =>
  s === "call" || s === "put" ? "option" : s === "bull put spread" || s === "bear call spread" ? "credit" : "debit"

export type Candidate = {
  structure: Structure
  expiry: string
  legs: Leg[]
  best: Result
  curve: Result[]
  recommended: boolean
}

export type SearchResult = { candidates: Candidate[]; recommended: Candidate | null; reason: string }

// Single-name 30-day realised/implied is about 0.97 (Driessen, Maenhout and Vilkov 2013; the S&P 500 index is about 0.90), low-to-moderate confidence.
// Values above 1.0 should come only from a stock's own calibrated ratio.
export const RV_RATIO_MIN = 0.85
export const RV_RATIO_MAX = 1.05
export const clampRvRatio = (x: number) => Math.min(RV_RATIO_MAX, Math.max(RV_RATIO_MIN, x))

// A marketable retail order pays about 75% of the quoted half-spread (Muravyev and Pearson 2020).
export const SPREAD_FRACTION = 0.75
const clampSpreadFraction = (x: number) => Math.min(1, Math.max(0.25, x))

export const DEFAULTS: Assumptions = { rvRatio: 0.97, erp: 0.05, hedgeMarket: false, minOpenInterest: 100, maxSpreadPct: 0.15, ivShift: 0, spreadFraction: SPREAD_FRACTION }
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

const Z90 = 1.2815515655446004
// One-sided 97.5%: the cautious end of a 95% interval.
const Z_CAUTIOUS = 1.959963984540054

const ISO = new Map<number, string>()
const isoOf = (day: number) => {
  let iso = ISO.get(day)
  if (!iso) ISO.set(day, (iso = new Date(day * MS_DAY).toISOString().slice(0, 10)))
  return iso
}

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
// shortcut: normal shape; bull verticals hit max gain ~3-5 pts less often than this (item 16).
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
const RR = new Float64Array(N)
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
function addLeg(out: Float64Array, leg: Leg, base: number, r: number, tau: number, ivx: number) {
  const iv = Math.max(leg.iv + ivx, 0.01)
  const sq = iv * Math.sqrt(tau)
  const k0 = Math.log(base / leg.strike) + (r + 0.5 * iv * iv) * tau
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

function expectedValue(out: Float64Array, legs: Leg[], base: number, r: number, tau: number, ivx: number): number {
  out.fill(0)
  for (let j = 0; j < legs.length; j++) addLeg(out, legs[j], base, r, tau, ivx)
  let sum = 0
  for (let i = 0; i < N; i++) sum += W[i] * out[i]
  return sum
}

// Capital at risk is the most that can be lost, so the exit half-spread cannot push a quantile below -100%.
function quantile(vals: Float64Array, q: number, hs: number, entry: number, cap: number): number {
  const asc = vals[N - 1] >= vals[0]
  let cum = 0
  for (let k = 0; k < N; k++) {
    const i = asc ? k : N - 1 - k
    cum += W[i]
    if (cum >= q - 1e-12) return Math.max(-1, (vals[i] - hs - entry) / cap)
  }
  return Math.max(-1, (vals[asc ? N - 1 : 0] - hs - entry) / cap)
}

/** Sessions per year, for showing the score as an annualised Sharpe-equivalent. */
export const ANNUALISE = Math.sqrt(252)

const RHO = 2

/** Certainty-equivalent log growth per session at the best position size for relative risk aversion RHO (2 is about half Kelly). */
export function growthPerSession(R: ArrayLike<number>, W: ArrayLike<number>, h: number) {
  let mean = 0
  let worst = 0
  for (let i = 0; i < R.length; i++) {
    mean += W[i] * R[i]
    worst = Math.min(worst, R[i])
  }
  if (mean <= 0) return mean / h // no edge: negative, so it sorts below every real candidate
  // shortcut: with no losing node the trade is an arbitrage, so size is capped at 10 rather than infinite; revisit if such quotes appear
  let lo = 0
  let hi = worst < 0 ? (1 / -worst) * (1 - 1e-9) : 10
  for (let k = 0; k < 40; k++) {
    const f = (lo + hi) / 2
    let d = 0
    for (let i = 0; i < R.length; i++) d += W[i] * R[i] / (1 + f * R[i]) ** RHO
    if (d > 0) lo = f
    else hi = f
  }
  let m = 0
  for (let i = 0; i < R.length; i++) m += W[i] * (1 + lo * R[i]) ** (1 - RHO)
  return Math.log(m) / (1 - RHO) / h
}

/** The score as an annualised Sharpe-equivalent: matches E[R]/(sd*sqrt(h)) on a near-normal trade, keeps the sign. */
export const sharpeEquivalent = (score: number) => Math.sign(score) * Math.sqrt(2 * RHO * Math.abs(score)) * ANNUALISE

function setNodes(s: number) {
  for (let i = 0; i < N; i++) {
    SZ[i] = s * Z[i]
    EZ[i] = Math.exp(SZ[i])
  }
}

function evalAt(setup: Setup, legs: Leg[], expiryDay: number, exitDay: number, h: number, A: Assumptions, greeks: Greeks): Result {
  const { spot: S, rate: r, daysElapsed: da, curve } = setup
  const entryDay = dayOf(setup.entryDate)
  const t = (exitDay - entryDay) / 365
  const sig = clampRvRatio(A.rvRatio) * (legs[0].atm ?? legs[0].iv)
  const s = sig * Math.sqrt(t)
  setNodes(s)
  const tau = (expiryDay - exitDay) / 365

  let mid = 0
  let quotedHs = 0
  let maxPct = 0
  let minOI = Infinity
  let assignment = false
  for (const l of legs) {
    mid += (l.qty * (l.bid + l.ask)) / 2
    quotedHs += (l.ask - l.bid) / 2
    maxPct = Math.max(maxPct, (l.ask - l.bid) / ((l.ask + l.bid) / 2))
    minOI = Math.min(minOI, l.openInterest)
    // shortcut: early exercise of a short call before an ex-dividend date is not modelled, add dividends if it matters.
    if (l.qty < 0 && (l.type === "C" ? l.strike < S : l.strike > S)) assignment = true
  }
  // The next report is the setup's (Yahoo's calendar, else the last report plus 91 days), so an expiry past it carries a jump premium the model does not price separately.
  const flags = [...(assignment ? ["assignment risk"] : []), ...(maxPct > 0.1 ? ["wide market"] : []), ...(expiryDay > dayOf(setup.nextReport) ? [EARNINGS_FLAG] : [])]
  const hs = quotedHs * clampSpreadFraction(A.spreadFraction)
  // Pay the ask on what we buy and receive the bid on what we sell, less the share of the spread a marketable order saves; negative is a credit.
  const entry = mid + hs
  const width = legs.length > 1 ? Math.abs(legs[0].strike - legs[1].strike) : 0
  const cap = entry < 0 ? width + entry : entry
  const maxGain = entry < 0 ? -entry : legs.length > 1 ? width - entry : legs[0].type === "C" ? null : legs[0].strike - entry
  const ivx = A.ivShift / 100

  const market = A.hedgeMarket ? 0 : (setup.beta ?? NaN) * A.erp * t
  const lnDrift = Math.log1p(Math.max(curve[da + h] - curve[da], -0.99))
  const lnBase = Math.log(S) - 0.5 * sig * sig * t
  const base = (m: number) => Math.exp(lnBase + m)

  const sBase = base(r * t + market + lnDrift)
  const eFull = expectedValue(FULL, legs, sBase, r, tau, ivx)
  // Two thirds of the pricing work, and only the selected trade's chart reads it, so it runs on first access.
  let parts: Parts | undefined
  const getParts = (): Parts => {
    if (parts) return parts
    setNodes(s)
    const eCarry = expectedValue(ALT, legs, base(r * t), r, tau, ivx)
    const eNoDrift = A.hedgeMarket ? eCarry : expectedValue(ALT, legs, base(r * t + market), r, tau, ivx)
    const growth = Math.exp(r * t)
    return (parts = {
      carry: eCarry - mid * growth,
      cash: mid * (growth - 1),
      market: eNoDrift - eCarry,
      drift: eFull - eNoDrift,
      costs: -2 * hs,
    })
  }
  // shortcut: exit half-spread equals the entry one, real spreads move; model them if costs dominate.
  const net = eFull - hs - entry

  let eMove = 0
  let eMove2 = 0
  for (let i = 0; i < N; i++) {
    const dS = sBase * EZ[i] - S
    eMove += W[i] * dS
    eMove2 += W[i] * dS * dS
  }
  const gDelta = greeks.delta * eMove
  const gGamma = 0.5 * greeks.gamma * eMove2
  const gTheta = greeks.theta * (exitDay - entryDay)
  const gVega = greeks.vega * A.ivShift
  const greekParts: GreekParts = {
    delta: gDelta,
    gamma: gGamma,
    theta: gTheta,
    vega: gVega,
    residual: eFull - mid - (gDelta + gGamma + gTheta + gVega),
  }

  let probProfit = 0
  for (let i = 0; i < N; i++) if (FULL[i] > entry + hs) probProfit += W[i]

  let breakevenMove: number | null = null
  const target = entry + hs
  for (let i = 0; i < N - 1; i++) {
    const a = FULL[i] - target
    const b = FULL[i + 1] - target
    if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) {
      const f = a / (a - b)
      const sLo = sBase * EZ[i]
      const sHi = sBase * EZ[i + 1]
      breakevenMove = (sLo + (sHi - sLo) * f) / S - 1
      // Exit value is monotone in z, so profit is the normal tail beyond the interpolated crossing.
      const zStar = Z[i] + (Z[i + 1] - Z[i]) * f
      probProfit = a < 0 ? 1 - cdf(zStar) : cdf(zStar)
      break
    }
  }

  let rMean = 0
  let rVar = 0
  for (let i = 0; i < N; i++) {
    RR[i] = Math.max(-1, (FULL[i] - hs - entry) / cap)
    rMean += W[i] * RR[i]
  }
  for (let i = 0; i < N; i++) rVar += W[i] * (RR[i] - rMean) ** 2
  const sd = Math.sqrt(rVar)
  const expectedReturn = net / cap
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  return {
    h,
    exitDate: isoOf(exitDay),
    optimal: false,
    entryCost: entry,
    mid,
    net,
    capitalAtRisk: cap,
    maxGain,
    maxLoss: cap,
    expectedReturn,
    returnPerSession: expectedReturn / h,
    sd,
    score: growthPerSession(RR, W, h),
    probProfit,
    p10: quantile(FULL, 0.1, hs, entry, cap),
    p50: quantile(FULL, 0.5, hs, entry, cap),
    p90: quantile(FULL, 0.9, hs, entry, cap),
    breakevenMove,
    exitPrice: [sBase * Math.exp(-s * Z90), sBase, sBase * Math.exp(s * Z90)],
    get parts() {
      return getParts()
    },
    greekParts,
    greeks,
    flags,
    deltaPerTheta: Math.abs(greeks.theta) < 1e-6 ? null : greeks.delta / Math.abs(greeks.theta),
    deltaPerDollar: (greeks.delta * S) / cap,
    liquidity: Math.round(100 * clamp(1 - maxPct / 0.15) * clamp(Math.log10(minOI) / 4)),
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
    if (r.score > out[best].score) best = i
  })
  if (out.length) out[best].optimal = true
  return out
}

/** One Result per valid hold, with the best return per unit of risk marked optimal. */
export function holdCurve(setup: Setup, legs: Leg[], expiry: string, assumptions: Partial<Assumptions> = {}): Result[] {
  const eDay = dayOf(expiry)
  return buildCurve(setup, legs, eDay, validHolds(setup, eDay), withDefaults(assumptions))
}

const toLeg = (q: Quote, qty: 1 | -1, atm: number | undefined): Leg => ({ type: q.type, strike: q.strike, qty, bid: q.bid, ask: q.ask, iv: q.iv, openInterest: q.openInterest, atm })

/** Call/put mean IV at the strike nearest spot, else the IV of the nearest quote. */
function atmIvOf(qs: Record<OptType, Quote[]>, spot: number): number | undefined {
  const near = [...qs.C, ...qs.P].reduce<Quote | undefined>((a, b) => (!a || Math.abs(b.strike - spot) < Math.abs(a.strike - spot) ? b : a), undefined)
  const twin = near && qs[near.type === "C" ? "P" : "C"].find((q) => q.strike === near.strike)
  return near && (twin ? (near.iv + twin.iv) / 2 : near.iv)
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const name = (c: Candidate) => `${c.structure} ${c.legs.map((l) => `$${l.strike}`).join("/")}, ${+c.expiry.slice(8)} ${MONTHS[+c.expiry.slice(5, 7) - 1]}`
const eligible = (c: { best: { liquidity: number; flags: string[] } }) => c.best.liquidity >= 40 && !c.best.flags.includes("assignment risk")

/** The best-ranked candidate that is liquid (40+) with no assignment risk, or null: a trade that fails either is never recommended. */
export function pickRecommended<C extends { best: { liquidity: number; flags: string[] } }>(ranked: C[]): C | null {
  return ranked.find(eligible) ?? null
}

/** Expected return with the drift at the cautious end of its 95% interval; null without a standard error. */
export function cautiousReturn(setup: Setup, c: { legs: Leg[]; expiry: string; best: { h: number } }, assumptions: Partial<Assumptions> = {}): number | null {
  const day = setup.daysElapsed + c.best.h
  const se = setup.driftSe?.[day]
  if (se == null) return null
  const curve = [...setup.curve]
  curve[day] -= (setup.side === "bull" ? 1 : -1) * Z_CAUTIOUS * se
  return evaluate({ ...setup, curve }, c.legs, c.expiry, c.best.h, assumptions).expectedReturn
}

/** The abnormal return to the exit at which expected return after costs is zero; null past ±50%. */
export function breakEvenDrift(setup: Setup, c: { legs: Leg[]; expiry: string; best: { h: number } }, assumptions: Partial<Assumptions> = {}): number | null {
  const from = setup.curve[setup.daysElapsed]
  const day = setup.daysElapsed + c.best.h
  const f = (drift: number) => {
    const curve = [...setup.curve]
    curve[day] = from + drift
    return evaluate({ ...setup, curve }, c.legs, c.expiry, c.best.h, assumptions).expectedReturn
  }
  let lo = -0.5
  let hi = 0.5
  const fLo = f(lo)
  const fHi = f(hi)
  if (!Number.isFinite(fLo) || !Number.isFinite(fHi) || fLo * fHi > 0) return null
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if ((f(mid) > 0) === (fLo > 0)) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** A trade has an edge only if it still earns after costs with the drift at the cautious end. */
export const hasEdge = (expectedReturn: number, cautious: number | null) => expectedReturn > 0 && cautious !== null && cautious > 0

const pct = (x: number) => `${(x * 100).toFixed(1)}%`

function recommend(ranked: Candidate[], setup: Setup, A: Assumptions): { recommended: Candidate | null; reason: string } {
  const top = ranked[0]
  if (!top) return { recommended: null, reason: "" }
  const recommended = pickRecommended(ranked)
  if (!recommended) return { recommended: null, reason: "No tradable trade: every candidate fails liquidity or carries assignment risk" }
  if (!(recommended.best.expectedReturn > 0)) {
    return { recommended: null, reason: `No edge: the best tradable trade (${name(recommended)}) is expected to lose ${(-recommended.best.expectedReturn * 100).toFixed(1)}% of capital at risk after costs` }
  }
  const cautious = cautiousReturn(setup, recommended, A)
  if (cautious === null) return { recommended: null, reason: `No edge yet: the drift has no confidence interval for the best tradable trade (${name(recommended)})` }
  if (!hasEdge(recommended.best.expectedReturn, cautious)) {
    return { recommended: null, reason: `No edge: the best tradable trade (${name(recommended)}) is expected to make ${pct(recommended.best.expectedReturn)} of capital at risk, but ${pct(cautious)} with the drift at the cautious end of its 95% interval` }
  }
  recommended.recommended = true
  const score = (c: Candidate) => sharpeEquivalent(c.best.score).toFixed(2)
  if (recommended !== top) {
    const why = [top.best.liquidity < 40 && "is thinly traded", top.best.flags.includes("assignment risk") && "has a short leg in the money"].filter(Boolean).join(" and ")
    return { recommended, reason: `Best return per unit of risk among liquid trades with no assignment risk. The top-ranked trade (${name(top)}) scores ${score(top)} against ${score(recommended)} but ${why}.` }
  }
  const next = ranked[1]
  return { recommended, reason: next ? `Beats the next best (${name(next)}) on return per unit of risk: ${score(top)} against ${score(next)}.` : "The only trade that passes the filters." }
}

/** Why the engine will not trade a quote, or null when it is usable. */
export function failedFilter(q: Quote, A: Assumptions = DEFAULTS): string | null {
  if (!(q.bid > 0)) return "no bid"
  if (q.ask < q.bid) return "crossed market"
  if (!(q.iv > 0)) return "no implied volatility"
  if (q.openInterest < A.minOpenInterest) return `open interest under ${A.minOpenInterest}`
  if ((q.ask - q.bid) / ((q.bid + q.ask) / 2) > A.maxSpreadPct) return `spread over ${Math.round(A.maxSpreadPct * 100)}% of mid`
  return null
}

/** Every expiry x structure x hold for the setup's side, ranked by return per unit of risk. */
export function search(setup: Setup, quotes: Quote[], assumptions: Partial<Assumptions> = {}): SearchResult {
  const A = withDefaults(assumptions)
  if (!A.hedgeMarket && setup.beta == null) {
    return { candidates: [], recommended: null, reason: "No beta for this stock yet: hedge the market to price it without one" }
  }
  const bull = setup.side === "bull"
  const byExpiry = new Map<string, Record<OptType, Quote[]>>()
  for (const q of quotes) {
    if (failedFilter(q, A)) continue
    let e = byExpiry.get(q.expiry)
    if (!e) byExpiry.set(q.expiry, (e = { C: [], P: [] }))
    e[q.type].push(q)
  }

  const entryDay = dayOf(setup.entryDate)
  const out: Candidate[] = []
  for (const [expiry, qs] of byExpiry) {
    const eDay = dayOf(expiry)
    const T = (eDay - entryDay) / 365
    const holds = validHolds(setup, eDay)
    if (T <= 0 || !holds.length) continue
    const atm = atmIvOf(qs, setup.spot)

    const add = (structure: Structure, legs: Leg[]) => {
      const entry = legs.reduce((sum, l) => sum + (l.qty > 0 ? l.ask : -l.bid), 0)
      const width = legs.length > 1 ? Math.abs(legs[0].strike - legs[1].strike) : 0
      if (kindOf(structure) === "credit" ? entry >= 0 || width + entry <= 0 : entry <= 0) return
      const curve = buildCurve(setup, legs, eDay, holds, A)
      const best = curve.find((r) => r.optimal)
      if (!best || !Number.isFinite(best.expectedReturn)) return
      // A spread whose short leg's delta outweighs the long's would bet against the side's own drift.
      if (legs.length > 1 && (bull ? best.greeks.delta <= 0 : best.greeks.delta >= 0)) return
      out.push({ structure, expiry, legs, best, curve, recommended: false })
    }

    const nearest = (list: Quote[]) =>
      [...list].sort((a, b) => Math.abs(a.strike - setup.spot) - Math.abs(b.strike - setup.spot)).slice(0, 3)
    // The near-the-money leg (bought for a debit, sold for a credit) pairs with the strike nearest 0.5/1/1.5 SD away in direction dir.
    const verticals = (list: Quote[], structure: Structure, qty: 1 | -1, dir: 1 | -1) => {
      const seen = new Set<string>()
      for (const a of nearest(list)) {
        const further = list.filter((q) => dir * (q.strike - a.strike) > 0)
        if (!further.length) continue
        for (const k of [0.5, 1, 1.5]) {
          const target = setup.spot * Math.exp(dir * k * (atm ?? a.iv) * Math.sqrt(T))
          const b = further.reduce((x, y) => (Math.abs(y.strike - target) < Math.abs(x.strike - target) ? y : x))
          const key = `${a.strike}/${b.strike}`
          if (seen.has(key)) continue
          seen.add(key)
          add(structure, [toLeg(a, qty, atm), toLeg(b, qty === 1 ? -1 : 1, atm)])
        }
      }
    }

    const main = bull ? qs.C : qs.P
    for (const a of nearest(main)) add(bull ? "call" : "put", [toLeg(a, 1, atm)])
    verticals(main, bull ? "bull call spread" : "bear put spread", 1, bull ? 1 : -1)
    verticals(bull ? qs.P : qs.C, bull ? "bull put spread" : "bear call spread", -1, bull ? -1 : 1)
  }
  const candidates = out.sort((a, b) => b.best.score - a.best.score)
  return { candidates, ...recommend(candidates, setup, A) }
}
