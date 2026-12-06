import { Breadcrumbs } from "@/components/breadcrumbs"
import { EventDriftChart } from "@/components/research-charts"
import { TStat } from "@/components/t-stat"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DASH } from "@/lib/format"
import { loadStudies } from "@/lib/studies"
import { formatStudyValue, groupStudies, studyPaths, VERDICT_LABEL } from "@/lib/study-groups"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Event and filing studies",
  description: "Does anything beyond earnings, such as dividends, price shocks and 8-K filings, predict returns? Mostly not.",
}

const count = (n: number | null) => (n === null ? DASH : n.toLocaleString("en-US"))

export default async function EventDriftResearchPage() {
  const { results, curves } = await loadStudies()
  const studies = groupStudies(results)

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Research", href: "/anomalies/research" }, { label: "Event and filing studies" }]} />
      <header className="flex max-w-3xl flex-col gap-3">
        <h2 className="font-heading text-2xl leading-snug">Event and filing studies</h2>
        <p className="text-sm leading-relaxed">
          We tested whether dividend changes, price shocks, SEC 8-K filings and analyst signals predict returns
          the way earnings surprises do. Most do not. The universe is today&rsquo;s S&amp;P 500 members, so
          it leaves out companies that dropped out and flatters every raw return; read results against the
          average event rather than the index. The benchmark is named in each row. A result passes only
          when |t| ≥ 3, the bar Harvey, Liu &amp; Zhu (2016) set once many hypotheses have been tried; the
          hypotheses were fixed before the results were seen. Rows marked descriptive report a figure and make no claim.
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Tone uses the Loughran-McDonald Master Dictionary (Loughran &amp; McDonald 2011, J. Finance), used for
          research; only derived scores are shown.
        </p>
      </header>

      {studies.length === 0 && <p className="text-sm text-muted-foreground">Results not published yet.</p>}

      {studies.map(({ study, name, rows }) => {
        const paths = studyPaths(curves[study] ?? [])
        const lastDay = Math.max(60, ...paths.flatMap((p) => p.points.map((q) => q.day)))
        return (
          <Panel key={study}>
            <PanelHeader>
              <PanelTitle>{name}</PanelTitle>
              <PanelMeta>* t of 2 or more · ** t of 3 or more · as of {rows[0].as_of}</PanelMeta>
            </PanelHeader>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Claim</TableHead>
                    <TableHead>Metric</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                    <TableHead className="text-right">t-stat</TableHead>
                    <TableHead className="text-right">Events</TableHead>
                    <TableHead className="text-right">Quarters</TableHead>
                    <TableHead>Verdict</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.hypothesis}>
                      <TableCell className="min-w-64 whitespace-normal">
                        <span className="font-medium">{r.hypothesis}</span> {r.claim}
                        {(r.sample || r.note) && (
                          <div className="text-xs text-muted-foreground">{[r.sample, r.note].filter(Boolean).join(" · ")}</div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">{r.metric}</TableCell>
                      <TableCell className="text-right font-figure">{formatStudyValue(r.value)}</TableCell>
                      <TableCell className="text-right">{r.t_stat === null ? DASH : <TStat t={r.t_stat} />}</TableCell>
                      <TableCell className="text-right font-figure text-muted-foreground">{count(r.n)}</TableCell>
                      <TableCell className="text-right font-figure text-muted-foreground">{count(r.quarters)}</TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-block rounded border px-1.5 py-0.5 text-xs font-medium",
                            r.verdict === "pass" ? "border-foreground text-foreground" : "border-border text-muted-foreground"
                          )}
                        >
                          {VERDICT_LABEL[r.verdict]}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {paths.length > 0 && (
              <PanelBody className="border-t border-border">
                <EventDriftChart paths={paths} lastDay={lastDay} xLabel="Trading days from the event" yLabel="average return vs the benchmark" />
              </PanelBody>
            )}
          </Panel>
        )
      })}
    </div>
  )
}
