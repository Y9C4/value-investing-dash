import type { Structure } from "./option-lab.ts"

/** Each structure's side, legs as [type, qty] in form order, and where the long leg's strike sits against the short's. Mirrored in python-api/main.py. */
export const STRUCTURES = {
  call: { side: "bull", legs: [["C", 1]] },
  "bull call spread": { side: "bull", legs: [["C", 1], ["C", -1]], longStrike: "lower" },
  "bull put spread": { side: "bull", legs: [["P", -1], ["P", 1]], longStrike: "lower" },
  put: { side: "bear", legs: [["P", 1]] },
  "bear put spread": { side: "bear", legs: [["P", 1], ["P", -1]], longStrike: "higher" },
  "bear call spread": { side: "bear", legs: [["C", -1], ["C", 1]], longStrike: "higher" },
} as const satisfies Record<Structure, { side: "bull" | "bear"; legs: readonly (readonly ["C" | "P", 1 | -1])[]; longStrike?: "lower" | "higher" }>

const isStructure = (x: unknown): x is Structure => typeof x === "string" && Object.hasOwn(STRUCTURES, x)

/** The first way the legs fail to make the structure, or null. */
function legsError(structure: Structure, legs: { type: string; qty: number; strike: number }[]): string | null {
  const spec: { legs: readonly (readonly [string, number])[]; longStrike?: string } = STRUCTURES[structure]
  const shape = (xs: readonly (readonly [string, number])[]) => xs.map(([t, q]) => `${t}${q}`).sort().join()
  if (shape(legs.map((l) => [l.type, l.qty])) !== shape(spec.legs)) return `The legs do not make a ${structure}.`
  if (spec.longStrike) {
    const long = legs.find((l) => l.qty > 0)!
    const short = legs.find((l) => l.qty < 0)!
    if (spec.longStrike === "lower" ? !(long.strike < short.strike) : !(long.strike > short.strike)) return `A ${structure} buys the ${spec.longStrike} strike.`
  }
  return null
}
const ANOMALIES = ["earnings-drift"]
const TICKER = /^[A-Z0-9.-]{1,10}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const positive = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x > 0
const isDate = (x: unknown): x is string => typeof x === "string" && DATE.test(x) && !Number.isNaN(Date.parse(x))

/** The manual trade the service accepts, or the first reason it would not. */
export function parseManualTrade(body: unknown): { trade: Record<string, unknown> } | { error: string } {
  if (!isObject(body)) return { error: "Expected a JSON object." }
  const { ticker, report_date, side, structure, expiry, legs, contracts = 1, opened_on, entry_spot, planned_exit, notes = null, anomaly = "earnings-drift" } = body
  if (typeof ticker !== "string" || !TICKER.test(ticker)) return { error: "ticker must be an upper-case symbol." }
  if (!isDate(report_date) || !isDate(expiry) || !isDate(opened_on)) return { error: "report_date, expiry and opened_on must be YYYY-MM-DD." }
  if (!isDate(planned_exit)) return { error: "planned_exit must be YYYY-MM-DD." }
  if (planned_exit < opened_on || planned_exit > expiry) return { error: "planned_exit must fall between opened_on and expiry." }
  if (side !== "bull" && side !== "bear") return { error: "side must be bull or bear." }
  if (!isStructure(structure)) return { error: "Unknown structure." }
  if (STRUCTURES[structure].side !== side) return { error: `A ${structure} is a ${STRUCTURES[structure].side} trade.` }
  if (!Number.isInteger(contracts) || (contracts as number) < 1) return { error: "contracts must be a positive integer." }
  if (!positive(entry_spot)) return { error: "entry_spot must be positive." }
  if (notes !== null && (typeof notes !== "string" || notes.length > 1000)) return { error: "notes must be text under 1000 characters." }
  if (typeof anomaly !== "string" || !ANOMALIES.includes(anomaly)) return { error: "Unknown anomaly." }
  if (!Array.isArray(legs) || legs.length < 1 || legs.length > 2) return { error: "legs must hold one or two legs." }
  for (const l of legs) {
    if (!isObject(l) || (l.type !== "C" && l.type !== "P") || (l.qty !== 1 && l.qty !== -1) || !positive(l.strike) || !positive(l.entry_price)) {
      return { error: "Each leg needs type C or P, qty 1 or -1, and a positive strike and entry_price." }
    }
    if (l.entry_iv != null && !positive(l.entry_iv)) return { error: "entry_iv must be positive." }
  }
  const mismatch = legsError(structure, legs)
  if (mismatch) return { error: mismatch }
  return { trade: { ticker, report_date, side, structure, expiry, legs, contracts, opened_on, entry_spot, planned_exit, notes, anomaly } }
}
