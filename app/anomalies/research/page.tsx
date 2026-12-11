import Link from "next/link"

import { Info } from "@/components/info"
import { STACK_CELL, STACK_ROW, Verdict } from "@/components/study-parts"
import { TStat } from "@/components/t-stat"
import { Panel } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ANOMALIES, type Anomaly } from "@/lib/anomalies"
import { reading, RESEARCH } from "@/lib/anomaly-research"
import type { AnomalyId } from "@/lib/anomaly-signals"
import { loadDriftStudy } from "@/lib/drift"
import { DASH } from "@/lib/format"
import { loadStudies } from "@/lib/studies"
import { formatStudyValue, type StudyResult, type StudyVerdict } from "@/lib/study-groups"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Anomaly research",
  description: "What each market anomaly claims, how it was tested on S&P 500 stocks and whether it holds up.",
}

type Result = { value: number; t: number; measure: string; verdict: StudyVerdict | null; note: string }

function studied(a: Anomaly, results: StudyResult[]): Result | null {
  const study = RESEARCH[a.id as AnomalyId]
  const rows = results.filter((r) => r.study === a.id)
  const row = rows.find((r) => r.hypothesis === study.primary)
  if (!row || row.value === null || row.t_stat === null) return null
  const asRun = rows.find((r) => r.hypothesis === study.asRun)
  const note =
    asRun?.verdict === "pass" && row.verdict !== "pass"
      ? `Without hindsight. The original study passed (t ${asRun.t_stat?.toFixed(2)}) by dropping late reporters.`
      : reading(row, study.predicted)
  return { value: row.value, t: row.t_stat, measure: study.measure, verdict: row.verdict, note }
}

export default async function AnomalyResearchPage() {
  const [drift, { results }] = await Promise.all([loadDriftStudy(), loadStudies()])
  const d60 = drift?.spread.find((s) => s.horizon === 60)
  const rows = ANOMALIES.map((a) => ({
    anomaly: a,
    result:
      a.id !== "earnings-drift"
        ? studied(a, results)
        : d60
          ? {
              value: d60.spread,
              t: d60.t_stat,
              measure: "Biggest earnings beats minus biggest misses, days +1 to +60",
              verdict: null,
              note: `Not one of the pass or fail tests. Its t is ${Math.abs(d60.t_stat) >= 3 ? "3 or more" : "below 3"}.`,
            }
          : null,
  }))
  const tested = rows.filter((r) => r.anomaly.id !== "earnings-drift" && r.result)
  const passed = tested.filter((r) => r.result!.verdict === "pass").length

  return (
    <div className="flex max-w-6xl flex-col gap-6 px-6 py-6 lg:px-10">
      <header className="flex max-w-3xl flex-col gap-2">
        <h2 className="font-heading text-2xl leading-snug">Anomaly research</h2>
        <p className="text-sm leading-relaxed">
          Each anomaly is a claim that some public event predicts returns, tested on S&amp;P 500 stocks.
          {tested.length === 5 &&
            (passed === 0
              ? " Five are judged by a pre-registered pass rule; none passes without hindsight."
              : ` Five are judged by a pre-registered pass rule; ${passed} passed.`)}
          <Info title="How verdicts are reached" side="bottom" className="ml-1 inline-flex align-text-bottom">
            The pass rule was fixed before the results were seen: the claimed sign, t of 3 or more (Harvey, Liu &amp; Zhu
            2016) and a large enough sample.
            Earnings drift is measured differently, as a gap between surprise groups, so its figures are not directly
            comparable.
          </Info>
        </p>
      </header>

      <Panel>
        <Table>
          <TableHeader className="max-sm:sr-only">
            <TableRow className="hover:bg-transparent">
              <TableHead>Anomaly and claim</TableHead>
              <TableHead>Primary result</TableHead>
              <TableHead className="text-right">t-stat</TableHead>
              <TableHead>Verdict</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ anomaly, result }) => (
              <TableRow key={anomaly.id} className={STACK_ROW}>
                <TableCell className="whitespace-normal align-top max-sm:col-span-3 sm:w-2/5">
                  <Link href={anomaly.researchHref} className="font-medium underline underline-offset-2">
                    {anomaly.name}
                  </Link>
                  <span className="block text-xs leading-relaxed text-muted-foreground">{anomaly.blurb}</span>
                </TableCell>
                <TableCell data-label="Effect" className={cn(STACK_CELL, "whitespace-normal max-sm:col-span-3")}>
                  <span className="font-figure">{result ? formatStudyValue(result.value) : DASH}</span>
                  {result && <span className="block text-xs leading-relaxed text-muted-foreground">{result.measure}</span>}
                </TableCell>
                <TableCell data-label="t-stat" className={cn(STACK_CELL, "text-right")}>
                  {result ? <TStat t={result.t} /> : DASH}
                </TableCell>
                <TableCell data-label="Verdict" className={cn(STACK_CELL, "whitespace-normal max-sm:col-span-2 sm:w-1/4")}>
                  {result ? <Verdict verdict={result.verdict} /> : DASH}
                  {result && <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{result.note}</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </div>
  )
}
