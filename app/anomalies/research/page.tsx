import Link from "next/link"

import { TStat } from "@/components/t-stat"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { loadDriftStudy } from "@/lib/drift"
import { DASH, formatSignedPct } from "@/lib/format"

export const metadata = {
  title: "Anomaly research",
  description: "The evidence behind the earnings drift anomaly the Today page screens for.",
}

export default async function AnomalyResearchPage() {
  const study = await loadDriftStudy()
  const d60 = study?.spread.find((s) => s.horizon === 60)

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <header className="flex max-w-3xl flex-col gap-3">
        <h2 className="font-heading text-2xl leading-snug">Earnings drift (PEAD)</h2>
        <p className="text-sm leading-relaxed">
          Post-earnings-announcement drift is the tendency of a stock to keep moving in the direction of
          its earnings surprise for weeks after the report.
        </p>
      </header>

      <Panel className="max-w-3xl">
        <PanelHeader>
          <PanelTitle>Result</PanelTitle>
          {d60 && <PanelMeta>S&amp;P 500, {d60.first_quarter.slice(0, 4)} to {d60.last_quarter.slice(0, 4)}</PanelMeta>}
        </PanelHeader>
        <PanelBody className="flex flex-col gap-3">
          <div>
            <div className="text-xs text-muted-foreground">60-day drift spread</div>
            <div className="font-figure text-xl">{d60 ? formatSignedPct(d60.spread, 2) : DASH}</div>
            {d60 && (
              <div className="text-xs text-muted-foreground">
                t = <TStat t={d60.t_stat} />
              </div>
            )}
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The spread is how much more the biggest earnings beats returned than the biggest misses, against the
            index, over the 60 trading days after the first reaction.
          </p>
          <p className="text-sm leading-relaxed">
            The effect has weakened in recent decades (Martineau 2022), so read this as a measurement of the
            past, not a forecast for the next report.
          </p>
          <Link
            href="/anomalies/research/earnings-drift"
            className="text-sm font-medium underline underline-offset-2 hover:text-foreground"
          >
            Read the study
          </Link>
        </PanelBody>
      </Panel>
    </div>
  )
}
