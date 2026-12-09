/**
 * How the models' alphas become one value, and when the value is low
 * confidence. Mirrors `warehouse.aggregate_alphas` (supabase/migrations/
 * 20261209000000_median_value_signal.sql) and python-api/backtest/aggregate.py.
 * The thresholds are practitioner choices, not literature values.
 *
 * No imports, so `node --test lib/aggregate.test.ts` can run it directly.
 */

export const CLIP_LOW = -0.2
export const CLIP_HIGH = 0.5
export const MIN_MODELS = 3
export const MAX_RANGE = 0.15
export const MIN_RELATIVE_RANGE = 0.05
export const MAX_RELATIVE_RANGE = 1

/** The screener hides low-confidence valuations until the reader asks for them. */
export const DEFAULT_HIDE_LOW_CONFIDENCE = true

export type Reading = { implied: number | null; required: number | null }

export type Aggregate = {
  /** Median of the clipped models' alphas, per year. */
  alpha: number | null
  /** Implied and required return of the median model (the two middle ones' mean for an even count), so implied - required is `alpha`. */
  implied: number | null
  required: number | null
  models: number
  /** Models with a hurdle, solved or not: a financial has no WACC, so two. */
  applicable: number
  /** Null when no model solved: there is no valuation to doubt. */
  lowConfidence: boolean | null
  reasons: { few: boolean; wide: boolean; relative: boolean; clipped: boolean }
  /** Highest minus lowest clipped implied return. */
  spread: number | null
}

const NONE = { few: false, wide: false, relative: false, clipped: false }

const clip = (x: number) => Math.min(CLIP_HIGH, Math.max(CLIP_LOW, x))

const middle = (sorted: number[]) => {
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** At least min(3, applicable) models must solve, so a selection of fewer models, or a financial, is judged on the models it has. */
export function aggregateAlphas(readings: Reading[]): Aggregate {
  const applicable = readings.filter(({ required }) => required !== null && Number.isFinite(required)).length
  const valid = readings.flatMap(({ implied, required }) =>
    implied === null || required === null || !Number.isFinite(implied) || !Number.isFinite(required)
      ? []
      : [{ raw: implied, c: clip(implied), k: required }]
  )
  const n = valid.length
  if (n === 0) {
    return { alpha: null, implied: null, required: null, models: 0, applicable, lowConfidence: null, reasons: NONE, spread: null }
  }

  const byAlpha = [...valid].sort((a, b) => a.c - a.k - (b.c - b.k))
  const mid = n >> 1
  const pair = n % 2 ? [byAlpha[mid]] : [byAlpha[mid - 1], byAlpha[mid]]
  const mean = (f: (m: (typeof valid)[number]) => number) => pair.reduce((s, m) => s + f(m), 0) / pair.length

  const clipped = valid.map((m) => m.c).sort((a, b) => a - b)
  const spread = clipped[n - 1] - clipped[0]
  const reasons = {
    few: n < Math.min(MIN_MODELS, applicable),
    wide: spread > MAX_RANGE,
    relative: spread > MIN_RELATIVE_RANGE && spread > MAX_RELATIVE_RANGE * Math.abs(middle(clipped)),
    clipped: valid.some((m) => m.c !== m.raw),
  }

  return {
    alpha: mean((m) => m.c - m.k),
    implied: mean((m) => m.c),
    required: mean((m) => m.k),
    models: n,
    applicable,
    lowConfidence: reasons.few || reasons.wide || reasons.relative || reasons.clipped,
    reasons,
    spread,
  }
}

/** Whether the screener's confidence filter removes a stock. It speaks only of value, so it does nothing to a ranking without it. */
export function hiddenByConfidence(hide: boolean, ranksOnValue: boolean, lowConfidence: boolean | null): boolean {
  return hide && ranksOnValue && lowConfidence === true
}

const pp = (x: number) => `${(x * 100).toFixed(1)} pp`

/** Why a valuation is flagged, one plain sentence per cause. Empty when it is not. */
export function confidenceNotes(a: Aggregate): string[] {
  if (a.lowConfidence !== true || a.spread === null) return []
  const notes: string[] = []
  if (a.reasons.few) {
    const need = Math.min(MIN_MODELS, a.applicable)
    notes.push(`Only ${a.models} of ${a.applicable}${a.applicable < 4 ? " applicable" : ""} models solved; ${need === a.applicable ? "all" : "at least"} ${need} ${need === 1 ? "is" : "are"} needed.`)
  }
  if (a.reasons.wide) notes.push(`The models' implied returns are ${pp(a.spread)} apart; the limit is ${pp(MAX_RANGE)}.`)
  else if (a.reasons.relative) notes.push(`The models' implied returns are ${pp(a.spread)} apart, wider than their middle value.`)
  if (a.reasons.clipped) notes.push(`A model's implied return fell outside ${CLIP_LOW * 100}% to +${CLIP_HIGH * 100}% and was capped there.`)
  return notes
}

export const MODELS_DISAGREE = "Models disagree"
