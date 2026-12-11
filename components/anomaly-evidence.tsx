import Link from "next/link"

import type { Anomaly } from "@/lib/anomalies"
import { describeRow, direction, headline, RESEARCH } from "@/lib/anomaly-research"
import type { AnomalyId } from "@/lib/anomaly-signals"
import { DASH } from "@/lib/format"
import { formatStudyValue, type StudyResult } from "@/lib/study-groups"

/** What the anomaly's study found, overall and for one side; `children` say what that means for each trade type. */
export function AnomalyEvidence({ anomaly, results, side, children }: { anomaly: Anomaly; results: StudyResult[]; side: "bull" | "bear"; children?: React.ReactNode }) {
  const study = RESEARCH[anomaly.id as AnomalyId]
  const primary = headline(results, study)
  const sides = results.filter((r) => r.hypothesis === side || r.hypothesis.startsWith(`${side}:`))
  const figures = (r: StudyResult) => `${formatStudyValue(r.value)} (t ${r.t_stat?.toFixed(2).replace("-", "−") ?? DASH})`

  return (
    <section aria-label="Evidence" className="flex flex-col gap-1 rounded-lg border border-border bg-muted px-4 py-2.5 text-sm">
      {primary ? (
        <p>
          <span className="font-semibold">Evidence: {primary.lead}</span> {primary.text} Primary test: {figures(primary.row)}.
        </p>
      ) : (
        <p className="font-semibold">Evidence: study results are not available.</p>
      )}
      {sides.map((r) => {
        const { label, predicted } = describeRow(r, study)
        return (
          <p key={r.hypothesis} className="text-muted-foreground">
            {label}: {figures(r)} before costs{r.value !== null && `, ${direction(r.value, predicted)}`}.
          </p>
        )
      })}
      {children}
      <Link href={anomaly.researchHref} className="self-start underline underline-offset-2">
        How it was tested
      </Link>
    </section>
  )
}
