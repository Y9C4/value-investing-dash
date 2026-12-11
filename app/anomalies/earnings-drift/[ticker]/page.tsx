import Link from "next/link"
import { notFound } from "next/navigation"

import { Breadcrumbs } from "@/components/breadcrumbs"
import { Info } from "@/components/info"
import { PrintButton } from "@/components/print-button"
import { PrintTheme } from "@/components/print-theme"
import { SetupAnalyst } from "@/components/setup-analyst"
import { SetupContextChart } from "@/components/setup-context-chart"
import { SharePanel } from "@/components/share-panel"
import { Panel, PanelBody, PanelHeader, PanelTitle, Stat, StatStrip } from "@/components/ui/panel"
import { readStoredCloses } from "@/lib/closes"
import { loadDriftSetups, loadDriftStudy, loadLatestDrift, loadLatestRun } from "@/lib/drift"
import { assessSignal } from "@/lib/drift-signal"
import { atmIv, expectedCurve, toEngine } from "@/lib/drift-setups"
import { ANOMALIES } from "@/lib/anomalies"
import { formatSignedPctFine } from "@/lib/format"
import { shareTrade } from "@/lib/shares"
import { loadUniverse } from "@/lib/universe"

// This route is the earnings-drift analyst.
const drift = ANOMALIES.find((a) => a.id === "earnings-drift")!

const TIMING_LABEL = { bmo: "before the open", amc: "after the close", during: "during the session" } as const

const QUOTE_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", day: "numeric", month: "short" })

const symbolOf = (ticker: string) => decodeURIComponent(ticker).toUpperCase()

export async function generateMetadata({ params }: PageProps<"/anomalies/earnings-drift/[ticker]">) {
  const { ticker } = await params
  return { title: `${symbolOf(ticker)} earnings drift setup` }
}

export default async function DriftSetupPage({ params }: PageProps<"/anomalies/earnings-drift/[ticker]">) {
  const symbol = symbolOf((await params).ticker)
  const [setups, study, latest, drifted, universe] = await Promise.all([loadDriftSetups(symbol), loadDriftStudy(), loadLatestRun(), loadLatestDrift(symbol), loadUniverse().catch(() => null)])
  const setup = setups[0]
  // A setup can outlive its stock's index membership, and the Today table still links to it.
  if (!setup && universe && !universe.stocks.some((s) => s.ticker === symbol)) notFound()
  const stale = setup && setup.fetched_at !== latest
  const candles = setup ? await readStoredCloses(symbol) : null
  const curve = setup && study ? expectedCurve(study.curve, setup.side === "bull") : null
  const input = setup && curve ? toEngine(setup, curve) : null
  const iv = input ? atmIv(input.setup.spot, input.quotes) : null
  const realised = universe?.stocks.find((st) => st.ticker === symbol)?.volatility
  const signal =
    setup &&
    assessSignal({
      side: setup.side,
      daysElapsed: setup.days_elapsed,
      driftToDate: setup.drift_to_date,
      vol: realised ?? iv,
      reaction: drifted?.reaction,
    })
  const sharePanel = setup && curve && (
    <SharePanel
      key="shares"
      side={setup.side}
      shares={shareTrade({
        side: setup.side,
        daysElapsed: setup.days_elapsed,
        horizon: 60,
        entryDate: setup.entry_date,
        nextReport: setup.next_report,
        curve,
        driftSe: setup.drift_se,
        vol: iv ?? realised,
      })}
      beta={setup.beta ?? null}
      basis="Expected return is the average drift of its surprise group, so stocks reporting the same day on the same side show nearly the same figure."
    />
  )

  const facts: [string, string | null | undefined | false][] = setup
    ? [
        ["Direction", setup.side === "bull" ? "Bullish" : "Bearish"],
        ["Surprise decile", `D${setup.decile}`],
        ["Surprise, of price", setup.surprise !== null && formatSignedPctFine(setup.surprise, 2)],
        ["Drift window", `day ${setup.days_elapsed} of 60`],
        ["Price", setup.spot !== null && `$${setup.spot.toFixed(2)}`],
        ["Drift so far", setup.drift_to_date !== null && formatSignedPctFine(setup.drift_to_date, 1)],
        ["Reported", setup.timing && setup.timing !== "unknown" && TIMING_LABEL[setup.timing]],
      ]
    : []

  const chart = setup && candles && curve && (
    <SetupContextChart
      key="chart"
      candles={candles}
      reportDate={setup.report_date}
      daysElapsed={setup.days_elapsed}
      side={setup.side}
      expected={curve.map((car, day) => ({ day, car }))}
    />
  )

  return (
    <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Today", href: "/anomalies" }, { label: `${symbol} · ${drift.name}` }]} />

      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">
          <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="hover:underline">{symbol}</Link> {drift.name.toLowerCase()} setup
        </h2>
        <span className="flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">
          Illustration, not advice
          <Info title="Illustration, not advice" side="bottom">
            Educational display of how the study&rsquo;s signal could be traded. Options can lose their whole price, a short
            share position can lose more than its value, and historical averages are not forecasts.
          </Info>
        </span>
        <PrintButton />
        <PrintTheme />
      </header>

      {setup && (
        <div className="flex flex-col gap-1">
          <StatStrip className="flex flex-wrap [&>*]:flex-auto">
            {facts.map(([label, value]) => value && <Stat key={label} label={label} value={value} />)}
          </StatStrip>
          {stale && <p className="text-sm text-overvalued">Quotes from {QUOTE_DATE.format(new Date(setup.fetched_at))}, not in the latest refresh</p>}
        </div>
      )}

      {input && signal ? (
        <SetupAnalyst ticker={symbol} setup={input.setup} quotes={input.quotes} estimatedRvRatio={setup?.rv_ratio ?? null} signal={signal} chart={chart} shares={sharePanel} />
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start [&>:only-child]:xl:col-span-2">
            <Panel>
              <PanelHeader>
                <PanelTitle>{setup ? "Options verdict" : "No open setup"}</PanelTitle>
              </PanelHeader>
              <PanelBody>
                <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground first-letter:uppercase">
                  {setup ? (setup.note ?? "No usable option quotes for this setup.") : `${symbol} has no open drift setup right now.`}
                </p>
              </PanelBody>
            </Panel>
            {sharePanel}
          </div>
          {chart}
        </>
      )}
    </div>
  )
}
