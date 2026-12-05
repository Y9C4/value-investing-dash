import Link from "next/link"

import { DriftTabs } from "@/components/drift-tabs"
import { Info } from "@/components/info"
import { SetupAnalyst } from "@/components/setup-analyst"
import { loadDriftSetups, loadDriftStudy } from "@/lib/drift"
import { toEngine } from "@/lib/drift-setups"
import { formatSignedPct } from "@/lib/format"

const symbolOf = (ticker: string) => decodeURIComponent(ticker).toUpperCase()

export async function generateMetadata({ params }: PageProps<"/drift/trades/[ticker]">) {
  const { ticker } = await params
  return { title: `${symbolOf(ticker)} drift setup` }
}

export default async function DriftSetupPage({ params }: PageProps<"/drift/trades/[ticker]">) {
  const symbol = symbolOf((await params).ticker)
  const [setups, study] = await Promise.all([loadDriftSetups(symbol), loadDriftStudy()])
  const setup = setups[0]
  const input = setup && study ? toEngine(setup, study.curve) : null

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <DriftTabs active="setups" />

      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/drift/trades" className="text-sm text-muted-foreground hover:text-foreground">
          ← Live setups
        </Link>
        <h2 className="font-heading text-2xl leading-snug">
          <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="hover:underline">{symbol}</Link> drift setup
        </h2>
        {setup && (
          <span className="font-figure text-sm text-muted-foreground">
            {setup.side === "bull" ? "Bullish" : "Bearish"} · D{setup.decile} · day {setup.days_elapsed} of 60
            {setup.spot !== null && ` · $${setup.spot.toFixed(2)}`}
            {setup.drift_to_date !== null && ` · drift so far ${formatSignedPct(setup.drift_to_date, 1)}`}
          </span>
        )}
        <span className="flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">
          Illustration, not advice
          <Info title="Illustration, not advice" side="bottom">
            Educational display of how the study&rsquo;s signal could be traded. Options can lose their whole price, and
            historical averages are not forecasts.
          </Info>
        </span>
      </header>

      {input ? (
        <SetupAnalyst ticker={symbol} setup={input.setup} quotes={input.quotes} />
      ) : (
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {setup ? (setup.note ?? "No usable option quotes for this setup.") : `${symbol} has no open drift setup right now.`}
        </p>
      )}
    </div>
  )
}
