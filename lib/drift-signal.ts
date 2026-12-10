import { formatSignedPct } from "./format.ts"

export type Warning = { label: string; detail: string }

export type Signal = {
  status: "ok" | "contradicted"
  /** Standard deviations the price has moved against the setup; null when it cannot be measured. */
  z: number | null
  warnings: Warning[]
  /** Set when status is "contradicted". */
  reason: string | null
}

// Judgement calls, not literature thresholds: no published rule says when wrong-way drift vetoes.
const CONTRADICTED_Z = 1
const WARNING_Z = 0.5
const REACTION_DAYS = 5

/** Has price moved against the setup by more than its noise? Missing inputs veto nothing. */
export function assessSignal(s: {
  side: "bull" | "bear"
  daysElapsed: number
  driftToDate: number | null | undefined
  vol: number | null | undefined
  reaction?: number | null
}): Signal {
  const bull = s.side === "bull"
  const sd = (s.vol ?? NaN) * Math.sqrt(s.daysElapsed / 252)
  const against = typeof s.driftToDate === "number" ? (bull ? -s.driftToDate : s.driftToDate) : NaN
  const z = sd > 0 && Number.isFinite(sd) && Number.isFinite(against) ? against / sd : null
  const warnings: Warning[] = []
  let reason: string | null = null

  if (z !== null && z > CONTRADICTED_Z) {
    reason = `Price has moved against the signal: ${formatSignedPct(s.driftToDate, 1)} since the report, ${z.toFixed(1)} standard deviations against a ${bull ? "bullish" : "bearish"} setup; the drift this trade needs has not shown up`
  } else if (z !== null && z > WARNING_Z) {
    warnings.push({
      label: "price moving against the signal",
      detail: `${formatSignedPct(s.driftToDate, 1)} since the report, ${z.toFixed(1)} standard deviations against a ${bull ? "bullish" : "bearish"} setup. Beyond 1.0 the trade is dropped.`,
    })
  }
  if (typeof s.reaction === "number" && s.daysElapsed <= REACTION_DAYS && (bull ? s.reaction < 0 : s.reaction > 0)) {
    warnings.push({
      label: "first reaction went the other way",
      detail: "The stock moved the opposite way from its earnings surprise around the report. In this study such setups drifted about as much as the rest, so treat it as a note rather than a reason to skip.",
    })
  }
  return { status: reason ? "contradicted" : "ok", z, warnings, reason }
}
