const STRUCTURES = ["call", "bull call spread", "bull put spread", "put", "bear put spread", "bear call spread"]
const ANOMALIES = ["earnings-drift"]
const TICKER = /^[A-Z0-9.-]{1,10}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const positive = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x > 0
const isDate = (x: unknown): x is string => typeof x === "string" && DATE.test(x) && !Number.isNaN(Date.parse(x))

/** The manual trade the service accepts, or the first reason it would not. */
export function parseManualTrade(body: unknown): { trade: Record<string, unknown> } | { error: string } {
  if (!isObject(body)) return { error: "Expected a JSON object." }
  const { ticker, report_date, side, structure, expiry, legs, contracts = 1, opened_on, entry_spot, planned_exit = null, notes = null, anomaly = "earnings-drift" } = body
  if (typeof ticker !== "string" || !TICKER.test(ticker)) return { error: "ticker must be an upper-case symbol." }
  if (!isDate(report_date) || !isDate(expiry) || !isDate(opened_on)) return { error: "report_date, expiry and opened_on must be YYYY-MM-DD." }
  if (planned_exit !== null && !isDate(planned_exit)) return { error: "planned_exit must be YYYY-MM-DD." }
  if (side !== "bull" && side !== "bear") return { error: "side must be bull or bear." }
  if (typeof structure !== "string" || !STRUCTURES.includes(structure)) return { error: "Unknown structure." }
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
  return { trade: { ticker, report_date, side, structure, expiry, legs, contracts, opened_on, entry_spot, planned_exit, notes, anomaly } }
}
