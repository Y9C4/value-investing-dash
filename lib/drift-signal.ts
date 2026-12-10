import { formatSignedPct } from "./format.ts"

export type Warning = { label: string; detail: string }

export type Signal = {
  /** Standard deviations the price has moved against the setup; null when it cannot be measured. */
  z: number | null
  warnings: Warning[]
}

// 0.5 sets the note only: a veto on moves against the signal was tested and not supported (see the Research page).
const WARNING_Z = 0.5
const REACTION_DAYS = 5

/** How far price has moved against the setup, in its own noise, and the notes that follow. Missing inputs give no z. */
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

  if (z !== null && z > WARNING_Z) {
    warnings.push({
      label: "price moving against the signal",
      detail: `${formatSignedPct(s.driftToDate, 1)} since the report, ${z.toFixed(1)} standard deviations against a ${bull ? "bullish" : "bearish"} setup. In the 2015-26 study, setups that had moved this far against the signal drifted as much afterwards as the rest, so it is a note, not a reason to skip.`,
    })
  }
  if (typeof s.reaction === "number" && s.daysElapsed <= REACTION_DAYS && (bull ? s.reaction < 0 : s.reaction > 0)) {
    warnings.push({
      label: "first reaction went the other way",
      detail: "The stock moved the opposite way from its earnings surprise around the report. In this study such setups drifted about as much as the rest, so treat it as a note rather than a reason to skip.",
    })
  }
  return { z, warnings }
}
