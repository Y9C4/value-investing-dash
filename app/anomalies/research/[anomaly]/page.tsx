import { notFound } from "next/navigation"

import { Breadcrumbs } from "@/components/breadcrumbs"
import { Info } from "@/components/info"
import { StudyCurveChart } from "@/components/study-curve-chart"
import { STACK_CELL, STACK_ROW, Verdict } from "@/components/study-parts"
import { TStat } from "@/components/t-stat"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ANOMALIES } from "@/lib/anomalies"
import { describeRow, direction, reading, RESEARCH } from "@/lib/anomaly-research"
import type { AnomalyId } from "@/lib/anomaly-signals"
import { DASH, formatPct } from "@/lib/format"
import { BORROW, BORROW_HEAVY, ROUND_TRIP } from "@/lib/shares"
import { loadStudies } from "@/lib/studies"
import { formatStudyValue, studyPaths } from "@/lib/study-groups"
import { cn } from "@/lib/utils"

type Props = { params: Promise<{ anomaly: string }> }

export const dynamicParams = false

export const generateStaticParams = () => Object.keys(RESEARCH).map((anomaly) => ({ anomaly }))

function find(id: string) {
  const anomaly = ANOMALIES.find((a) => a.id === id)
  if (!anomaly || !Object.hasOwn(RESEARCH, id)) notFound()
  return { anomaly, study: RESEARCH[id as AnomalyId] }
}

export async function generateMetadata({ params }: Props) {
  const { anomaly } = find((await params).anomaly)
  return { title: `${anomaly.name} study`, description: `${anomaly.blurb} What was tested and what the results show.` }
}

const COMMON_LIMITATIONS = [
  "Only today's S&P 500 members are in the sample. Companies that left the index are missing, which flatters returns, especially after bad news.",
  "Returns are measured against the equal-weighted average of all stocks in the sample. The earnings drift page uses the average stock reporting in the same quarter, so the two are not directly comparable.",
]

export default async function AnomalyStudyPage({ params }: Props) {
  const { anomaly, study } = find((await params).anomaly)
  const { results, curves } = await loadStudies()
  const rows = results.filter((r) => r.study === anomaly.id)
  const headline = rows.find((r) => r.hypothesis === study.primary)
  const asRun = rows.find((r) => r.hypothesis === study.asRun)
  const paths = studyPaths(curves[anomaly.id] ?? []).map((p) => {
    const dashed = study.chart.bearish.includes(p.key)
    return { ...p, dashed, label: `${p.label} · ${dashed ? "bearish" : "bullish"}` }
  })

  const costs =
    `Study returns are before costs. A share trade is assumed to cost ${formatPct(ROUND_TRIP, 2)} round trip, including the index hedge` +
    (!anomaly.bear
      ? ""
      : anomaly.id === "short-interest"
        ? `, plus borrow on shorts of ${formatPct(BORROW_HEAVY, 0)} a year, the rate for heavily shorted stocks (${formatPct(BORROW, 0)} elsewhere)`
        : `, plus borrow on shorts of ${formatPct(BORROW, 0)} a year`) +
    ". These are cautious judgments, not measurements."

  const rule = [
    ["Selection", study.selection],
    ["Entry", study.entry],
    ["Exit", study.exit],
    ["Bullish", anomaly.bull],
    ["Bearish", anomaly.bear ?? "None: this anomaly has no bearish side."],
  ]

  return (
    <div className="flex max-w-5xl flex-col gap-6 px-6 py-6 lg:px-10">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Research", href: "/anomalies/research" }, { label: anomaly.name }]} />
      <header className="flex max-w-3xl flex-col gap-2">
        <h2 className="font-heading text-2xl leading-snug">{anomaly.name}</h2>
        <p className="text-sm leading-relaxed">
          <span className="font-medium">Claim:</span> {anomaly.blurb}
        </p>
        {headline && (
          <p className="text-sm leading-relaxed">
            <span className="font-medium">
              {headline.verdict === "pass" ? "Passes the test." : asRun?.verdict === "pass" ? "Passes only with hindsight." : "Does not hold up."}
            </span>{" "}
            {asRun?.verdict === "pass" && "The tradeable version fails. "}
            {reading(headline, study.predicted)}
          </p>
        )}
      </header>

      <Panel>
        <PanelHeader>
          <PanelTitle>
            Rule tested
            <Info title="Rule details" side="bottom">{study.ruleNote}</Info>
          </PanelTitle>
        </PanelHeader>
        <PanelBody>
          <dl className="grid gap-x-4 gap-y-1 text-sm leading-relaxed sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-y-2">
            {rule.map(([term, text]) => (
              <div key={term} className="contents">
                <dt className="font-medium max-sm:mt-2">{term}</dt>
                <dd className="text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>
          <PanelTitle>
            Results
            <Info title="Reading the results" side="bottom">
              Effects are returns relative to a benchmark, before costs. A bearish side supports the claim when negative.
              The primary test follows a pre-registered rule, fixed before the results were seen: claimed sign, t of 3
              or more and a large enough sample. Other rows are descriptive.
            </Info>
          </PanelTitle>
          {rows.length > 0 && <PanelMeta>* t of 2 or more · ** t of 3 or more · as of {rows[0].as_of}</PanelMeta>}
        </PanelHeader>
        {rows.length === 0 ? (
          <PanelBody className="text-sm text-muted-foreground">Results are not available. Try again after the next data refresh.</PanelBody>
        ) : (
          <Table>
            <TableHeader className="max-sm:sr-only">
              <TableRow className="hover:bg-transparent">
                <TableHead>Test</TableHead>
                <TableHead className="text-right">Effect</TableHead>
                <TableHead className="text-right">t-stat</TableHead>
                <TableHead className="text-right">Observations</TableHead>
                <TableHead className="text-right">Quarters</TableHead>
                <TableHead>Verdict</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const { label, detail, predicted, unit } = describeRow(r, study)
                return (
                  <TableRow key={r.hypothesis} className={STACK_ROW}>
                    <TableCell className="whitespace-normal align-top max-sm:col-span-3">
                      <span className="font-medium">{label}</span>
                      {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
                    </TableCell>
                    <TableCell data-label="Effect" className={cn(STACK_CELL, "text-right font-figure")}>
                      {formatStudyValue(r.value)}
                      {r.value !== null && <span className="block font-sans text-xs text-muted-foreground">{direction(r.value, predicted)}</span>}
                    </TableCell>
                    <TableCell data-label="t-stat" className={cn(STACK_CELL, "text-right")}>
                      {r.t_stat === null ? DASH : <TStat t={r.t_stat} />}
                    </TableCell>
                    <TableCell data-label="Observations" className={cn(STACK_CELL, "text-right font-figure text-muted-foreground")}>
                      {r.n?.toLocaleString("en-US") ?? DASH}
                      <span className="block font-sans text-xs">{unit}</span>
                    </TableCell>
                    <TableCell data-label="Quarters" className={cn(STACK_CELL, "text-right font-figure text-muted-foreground")}>
                      {r.quarters ?? DASH}
                    </TableCell>
                    <TableCell data-label="Verdict" className={STACK_CELL}>
                      <Verdict verdict={r.verdict} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Panel>

      {paths.length > 0 && (
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Cumulative return
              <Info title="Cumulative return" side="bottom">
                Mean return from the entry close against the average stock.{" "}
                {study.asRun
                  ? "Late reporters are included and a position already sold is held flat, so this is the version without hindsight."
                  : "Each session averages the events still in their window."}
              </Info>
            </PanelTitle>
            <PanelMeta>vs the average stock · {study.chart.meta}</PanelMeta>
          </PanelHeader>
          <PanelBody>
            <StudyCurveChart paths={paths} xLabel={study.chart.xLabel} mark={study.chart.mark} />
          </PanelBody>
        </Panel>
      )}

      {[
        ["Assessment", study.assessment],
        ["Limitations", [...study.limitations, ...COMMON_LIMITATIONS, costs]],
      ].map(([title, items]) => (
        <Panel key={title as string}>
          <PanelHeader>
            <PanelTitle>{title}</PanelTitle>
          </PanelHeader>
          <PanelBody>
            <ul className="flex max-w-3xl list-disc flex-col gap-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
              {(items as string[]).map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      ))}
    </div>
  )
}
