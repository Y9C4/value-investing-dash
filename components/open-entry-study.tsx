import { Info } from "@/components/info"
import { TStat } from "@/components/t-stat"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { HOLD } from "@/lib/calendar"
import { loadOpenEntry } from "@/lib/drift"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { ROUND_TRIP } from "@/lib/shares"

// Keyed by the study's hypothesis names without the side.
const SAMPLE_LABEL: Record<string, string> = {
  "": "Full sample",
  "before open": "Announced before the open",
  "after close": "Announced after the close",
  "entry session": "Entry session alone, open to close",
}

const LIMITATIONS = [
  "Most of the announcement jump happens in extended hours, before the open (Christensen, Timmermann & Veliyev, 50 large US stocks, 2008–2020).",
  "Evidence of drift in large companies is weak and contested; Martineau (2022) finds none since about 2006.",
  `Opening-auction costs are unmeasured; the ${formatPct(ROUND_TRIP, 2)} round trip used on the calendar is a judgement.`,
  "Only today’s index members are in the sample.",
]

/** The study behind the calendar's entry at the first open; renders nothing without its results. */
export async function OpenEntryStudy() {
  const study = await loadOpenEntry()
  if (!study) return null
  const row = (hypothesis: string) => study.results.find((r) => r.hypothesis === hypothesis)
  const samples = study.results
    .filter((r) => r.hypothesis === "bull" || r.hypothesis.startsWith("bull "))
    .map((r) => r.hypothesis.slice("bull ".length))

  return (
    <Panel id="first-open">
      <PanelHeader>
        <PanelTitle>
          Entry at the first open
          <Info title="Entry at the first open" side="bottom">
            Return from the entry open to day {HOLD}, or the next report if sooner, less the quarter&rsquo;s average report, before
            costs. t is clustered by quarter. This test&rsquo;s bar was 1.96; a new anomaly needs 3.
          </Info>
        </PanelTitle>
        <PanelMeta>* t of 2 or more · ** t of 3 or more</PanelMeta>
      </PanelHeader>
      <PanelBody className="border-b border-border text-sm">
        Buy the top fifth of surprises, or short the bottom fifth, at the first open after the report and hold up to {HOLD} sessions.
      </PanelBody>
      <Table className="[&_td]:px-2 [&_td]:whitespace-normal sm:[&_td]:px-4 [&_th]:px-2 sm:[&_th]:px-4">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Sample</TableHead>
            <TableHead className="text-right">Top fifth</TableHead>
            <TableHead className="text-right">Bottom fifth</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {samples.map((sample) => (
            <TableRow key={sample}>
              <TableCell className="font-medium">{SAMPLE_LABEL[sample] ?? sample.replace("-", "–")}</TableCell>
              {["bull", "bear"].map((side) => {
                const r = row(sample ? `${side} ${sample}` : side)
                return (
                  <TableCell key={side} className="text-right font-figure">
                    {r?.value == null ? DASH : formatSignedPct(r.value, 2)}
                    {r?.t_stat != null && (
                      <span className="block text-xs sm:ml-1.5 sm:inline"><TStat t={r.t_stat} /></span>
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <PanelBody className="flex flex-col gap-1.5 border-t border-border text-sm leading-relaxed">
        <h3 className="text-xs font-medium">Limitations</h3>
        <ul className="flex flex-col gap-1 text-muted-foreground">
          {LIMITATIONS.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <p className="text-xs break-words text-muted-foreground">Review: reports/Entry at the open after earnings.md</p>
      </PanelBody>
    </Panel>
  )
}
