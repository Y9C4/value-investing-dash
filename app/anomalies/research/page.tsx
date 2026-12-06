import Link from "next/link"

import { Calibration } from "@/components/model-calibration"
import { TStat } from "@/components/t-stat"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { ANOMALIES } from "@/lib/anomalies"
import { loadCalibration, loadDriftStudy } from "@/lib/drift"
import { DASH, formatSignedPct } from "@/lib/format"

export const metadata = {
  title: "Anomaly research",
  description: "The evidence behind each anomaly the Today page screens for, and how well the option model's assumptions are holding up.",
}

export default async function AnomalyResearchPage() {
  const [study, calibration] = await Promise.all([loadDriftStudy(), loadCalibration()])
  const d60 = study?.spread.find((s) => s.horizon === 60)
  // One headline per anomaly id; each new anomaly adds its own entry here.
  const headline: Record<string, { label: string; spread: number | null; t: number | null }> = {
    "earnings-drift": { label: "60-day spread", spread: d60?.spread ?? null, t: d60?.t_stat ?? null },
  }

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">Research</h2>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ANOMALIES.map((a) => {
          const h = headline[a.id]
          return (
            <Panel key={a.id}>
              <PanelHeader>
                <PanelTitle>{a.name}</PanelTitle>
                <PanelMeta>{a.short}</PanelMeta>
              </PanelHeader>
              <PanelBody className="flex flex-1 flex-col gap-3">
                <p className="text-sm leading-relaxed text-muted-foreground">{a.blurb}</p>
                <div>
                  <div className="text-xs text-muted-foreground">{h?.label ?? "Headline"}</div>
                  <div className="font-figure text-xl">{h?.spread == null ? DASH : formatSignedPct(h.spread, 2)}</div>
                  {h?.t != null && (
                    <div className="text-xs text-muted-foreground">
                      t = <TStat t={h.t} />
                    </div>
                  )}
                </div>
                <Link href={a.researchHref} className="mt-auto text-sm font-medium underline underline-offset-2 hover:text-foreground">
                  Read the study
                </Link>
              </PanelBody>
            </Panel>
          )
        })}
      </div>

      <p className="text-sm text-muted-foreground">
        Other studies:{" "}
        <Link href="/anomalies/research/event-drift" className="font-medium text-foreground underline underline-offset-2">
          event and filing drift
        </Link>{" "}
        (dividends, price shocks, 8-K filings, analyst signals), mostly null results.
      </p>

      <Calibration rows={calibration} />
    </div>
  )
}
