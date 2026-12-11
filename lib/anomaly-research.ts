import type { AnomalyId } from "./anomaly-signals"
import type { StudyResult } from "./study-groups"

/** The rules as coded in python-api/anomaly_signals.py and anomaly_local.py. */
export type Research = {
  /** The sign the claim predicts for the primary effect. */
  predicted: 1 | -1
  /** The hypothesis that headlines the result. */
  primary: string
  /** The original study's test, where the headline is a stricter one. */
  asRun?: string
  measure: string
  unit: string
  primaryUnit?: string
  selection: string
  entry: string
  exit: string
  ruleNote: string
  assessment: string[]
  limitations: string[]
  chart: { xLabel: string; meta: string; bearish: string[]; mark?: { day: number; label: string } }
}

export const RESEARCH: Record<AnomalyId, Research> = {
  "announcement-premium": {
    predicted: 1,
    primary: "H-A1 no hindsight",
    asRun: "H-A1",
    measure: "Return from 6 sessions before the expected report date to the session after the report",
    unit: "reports",
    selection: "Companies with a report coming due. The expected date is last year's report date plus 364 days.",
    entry: "Close of the 6th session before the expected date.",
    exit: "Close of the session after the report. If it has not arrived 5 sessions after the expected date, close of the 6th.",
    ruleNote:
      "An expected date is used only when last year's report was 300 to 430 days earlier. Reports made before entry, or in the session after it, are left out.",
    assessment: [
      "The original study kept only on-time reporters. Nobody knows at entry which reports will be late, so that result used hindsight.",
      "Excluding late reporters was a revision made at review, after the pre-registered test.",
      "There is no run-up before the report. The return accrues on the report day and the day after, so the position has to be held through the report.",
      "The effect is little larger than the cost of trading it.",
      "Shares only: options cannot be priced across the report.",
    ],
    limitations: ["Expected dates are estimates; a report can arrive earlier or later."],
    chart: { xLabel: "Sessions from entry", meta: "expected report at day 6", bearish: [], mark: { day: 6, label: "Expected report" } },
  },
  "price-shocks": {
    predicted: -1,
    primary: "H2",
    measure: "Return after large rises minus return after large falls, to day 20",
    unit: "events",
    selection:
      "One-day moves of more than 2.5 standard deviations against the S&P 500, with no earnings report within 3 sessions. Large falls and rises are the bottom and top tenth of these, on the previous quarter's cut-offs.",
    entry: "Close of the session after the move.",
    exit: "Close of the 20th session after the move, and always before the next earnings report.",
    ruleNote:
      "The standard deviation is the stock's own over 60 sessions, with one move per stock every 10 sessions. The table counts windows reaching day 20; the chart counts each window while open.",
    assessment: [
      "The large move happens before entry. What follows is small next to ordinary price noise.",
      "The test is the gap between the two sides, so a rising or falling market cannot produce a pass.",
    ],
    limitations: ["News other than earnings is not separated out: a move with a clear cause counts like one without."],
    chart: { xLabel: "Sessions from the move", meta: "entry at day 1", bearish: ["decile 10"] },
  },
  "dividend-changes": {
    predicted: -1,
    primary: "H1",
    measure: "Cuts of more than half, to day 60, against the average dividend event",
    unit: "events",
    selection:
      "Regular dividends compared with the previous payment: raises of at least 5% in the top fifth of recent raises, and cuts of at least 5%. Special dividends, initiations and resumptions are left out.",
    entry: "Close of the session after the ex-dividend date.",
    exit: "Close of the 60th session after the ex-dividend date, held through earnings reports.",
    ruleNote:
      "The primary test and its period rows compare deep cuts with the average dividend event of the same quarter. The side rows and the chart compare with the average stock.",
    assessment: [
      "The announcement is missed. Day 0 is the ex-dividend date, which follows the announcement, because declaration dates are not stored.",
      "Cuts of more than half are rare, leaving far fewer than the 300 events the test requires.",
    ],
    limitations: ["Dividend changes are measured from payment history, not from company announcements."],
    chart: { xLabel: "Sessions from the ex-dividend date", meta: "entry at day 1", bearish: ["cut >50%", "cut 5-50%"] },
  },
  "insider-trades": {
    predicted: 1,
    primary: "H-C1",
    measure: "Return after opportunistic insider purchases, to day 20",
    unit: "events",
    selection:
      "Open-market purchases and sales on SEC Form 4 by opportunistic insiders: those who traded in each of the three previous years, but not in the same month every year (Cohen, Malloy & Pomorski 2012).",
    entry: "Close of the second session after the filing date.",
    exit: "Close of day 20, where day 0 is the first session after the filing, and always before the next earnings report.",
    ruleNote:
      "Trades in one stock within 5 sessions count as one event. Insiders without three years of trades are left out. The table counts windows reaching day 20; the chart counts each window while open.",
    assessment: [
      "Opportunistic purchases are rare in large companies, so the buying side rests on a few hundred events.",
      "Large companies are closely followed, which leaves little for a public filing to reveal.",
    ],
    limitations: [
      "Insider data are updated periodically, not daily.",
      "Roles are not filtered: 10% owners and other non-officer filers are included.",
    ],
    chart: { xLabel: "Sessions from the first session after filing", meta: "entry at day 1", bearish: ["opportunistic sales"] },
  },
  "short-interest": {
    predicted: -1,
    primary: "H-D1",
    measure: "Most-shorted fifth minus least-shorted fifth, over 10 sessions",
    unit: "stock-dates",
    primaryUnit: "signal dates",
    selection:
      "At each FINRA settlement date, twice a month, stocks are ranked by days to cover: shares sold short divided by average daily volume over 20 sessions.",
    entry: "Close of the 8th session after settlement, once the figure is public.",
    exit: "10 sessions after entry, held through earnings reports.",
    ruleNote:
      "The primary test takes the gap between the fifths on each date and uses a Newey-West t over those dates; it needs 60 of them. Side rows count each stock on each date.",
    assessment: [
      "The gap between the fifths is small next to the cost of trading it.",
      "A gap in the claimed direction does not mean a short pays: the bearish row shows what the most-shorted fifth did on its own.",
    ],
    limitations: ["Short interest data are updated periodically, not daily.", "The history starts in 2018, later than the other studies."],
    chart: { xLabel: "Sessions from the signal date", meta: "entry at day 0", bearish: ["top fifth"] },
  },
}

/** A results row in words, with the sign its claim predicts. */
export function describeRow(r: StudyResult, study: Research): { label: string; detail?: string; predicted: 1 | -1; unit: string } {
  const side = /^(bull|bear)/.exec(r.hypothesis)?.[1]
  if (side) {
    const label = `${side === "bull" ? "Bullish" : "Bearish"}: ${r.metric.split(":")[0]}`
    return { label, predicted: side === "bull" ? 1 : -1, unit: study.unit }
  }
  const period = /\d{4}-\d{4}$/.exec(r.hypothesis)?.[0]
  const run =
    study.asRun && r.hypothesis === study.primary ? ", without hindsight" : r.metric.includes("(as tested)") ? ", original study" : ""
  const detail =
    r.hypothesis === study.primary ? study.measure : r.hypothesis === study.asRun ? "On-time reporters only, chosen with hindsight" : undefined
  return {
    label: `Primary test${period ? `, ${period}` : ""}${run}`,
    detail,
    predicted: study.predicted,
    unit: study.primaryUnit ?? study.unit,
  }
}

export const direction = (value: number, predicted: 1 | -1) => (value * predicted > 0 ? "as claimed" : "against the claim")

/** The primary test in words; null without its row. */
export function headline(rows: StudyResult[], study: Research): { lead: string; text: string; row: StudyResult } | null {
  const row = rows.find((r) => r.hypothesis === study.primary)
  if (!row) return null
  const hindsight = rows.some((r) => r.hypothesis === study.asRun && r.verdict === "pass")
  const lead = row.verdict === "pass" ? "Passes the test." : hindsight ? "Passes only with hindsight." : "Does not hold up."
  return { lead, text: `${hindsight ? "The tradeable version fails. " : ""}${reading(row, study.predicted)}`, row }
}

/** Why the headline test passed or failed. */
export function reading(r: Pick<StudyResult, "value" | "t_stat" | "verdict">, predicted: 1 | -1): string {
  if (r.verdict === "pass") return "The effect had the claimed sign with t of 3 or more."
  if (r.value === null || r.t_stat === null) return "The effect could not be measured."
  if (r.value * predicted <= 0) return "The effect ran against the claim."
  return Math.abs(r.t_stat) < 3
    ? "The effect had the claimed sign, but t is below 3."
    : "The effect had the claimed sign, but the sample is too small."
}
