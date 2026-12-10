import Link from "next/link"
import { notFound } from "next/navigation"

import { Breadcrumbs } from "@/components/breadcrumbs"
import { Info } from "@/components/info"
import { PrintButton } from "@/components/print-button"
import { PrintTheme } from "@/components/print-theme"
import { SetupAnalyst } from "@/components/setup-analyst"
import { SetupContextChart } from "@/components/setup-context-chart"
import { readStoredCloses } from "@/lib/closes"
import { loadDriftSetups, loadDriftStudy, loadLatestDrift, loadLatestRun } from "@/lib/drift"
import { pooledPath } from "@/lib/drift-paths"
import { assessSignal } from "@/lib/drift-signal"
import { atmIv, toEngine } from "@/lib/drift-setups"
import { ANOMALIES } from "@/lib/anomalies"
import { formatSignedPctFine } from "@/lib/format"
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
  const input = setup && study ? toEngine(setup, study.curve) : null
  const signal =
    setup &&
    assessSignal({
      side: setup.side,
      daysElapsed: setup.days_elapsed,
      driftToDate: setup.drift_to_date,
      vol: universe?.stocks.find((st) => st.ticker === symbol)?.volatility ?? (input ? atmIv(input.setup.spot, input.quotes) : null),
      reaction: drifted?.reaction,
    })

  const facts = setup && (
    <p className="font-figure text-sm text-muted-foreground">
      {setup.side === "bull" ? "Bullish" : "Bearish"} · D{setup.decile}
      {setup.surprise !== null && ` · surprise ${formatSignedPctFine(setup.surprise, 2)} of price`} · day {setup.days_elapsed} of 60
      {setup.spot !== null && ` · $${setup.spot.toFixed(2)}`}
      {setup.drift_to_date !== null && ` · drift so far ${formatSignedPctFine(setup.drift_to_date, 1)}`}
      {setup.timing && setup.timing !== "unknown" && ` · reported ${TIMING_LABEL[setup.timing]}`}
      {stale && <span className="text-overvalued"> · quotes from {QUOTE_DATE.format(new Date(setup.fetched_at))}, not in the latest refresh</span>}
    </p>
  )

  const why = setup && (
    <section aria-labelledby="why" className="flex flex-col gap-3">
      <h3 id="why" className="font-heading text-xl leading-snug">Why</h3>
      {facts}
      {candles && study && (
        <SetupContextChart
          candles={candles}
          reportDate={setup.report_date}
          daysElapsed={setup.days_elapsed}
          side={setup.side}
          expected={input ? input.setup.curve.map((car, day) => ({ day, car })) : pooledPath(study.curve, setup.side === "bull" ? [9, 10] : [1, 2]).filter((p) => p.day >= 0)}
        />
      )}
    </section>
  )

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Today", href: "/anomalies" }, { label: `${symbol} · ${drift.name}` }]} />

      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">
          <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="hover:underline">{symbol}</Link> {drift.name.toLowerCase()} setup
        </h2>
        <span className="flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">
          Illustration, not advice
          <Info title="Illustration, not advice" side="bottom">
            Educational display of how the study&rsquo;s signal could be traded. Options can lose their whole price, and
            historical averages are not forecasts.
          </Info>
        </span>
        <PrintButton />
        <PrintTheme />
      </header>

      {input && signal ? (
        <SetupAnalyst ticker={symbol} setup={input.setup} quotes={input.quotes} estimatedRvRatio={setup?.rv_ratio ?? null} signal={signal} why={why} />
      ) : (
        <>
          {why}
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {setup ? (setup.note ?? "No usable option quotes for this setup.") : `${symbol} has no open drift setup right now.`}
          </p>
        </>
      )}
    </div>
  )
}
