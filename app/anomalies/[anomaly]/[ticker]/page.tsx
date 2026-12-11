import Link from "next/link"
import { notFound } from "next/navigation"

import { AnomalyEvidence } from "@/components/anomaly-evidence"
import { Breadcrumbs } from "@/components/breadcrumbs"
import { Info } from "@/components/info"
import { PrintButton } from "@/components/print-button"
import { PrintTheme } from "@/components/print-theme"
import { SetupAnalyst } from "@/components/setup-analyst"
import { SharePanel } from "@/components/share-panel"
import { fmtDate } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelTitle, Stat, StatStrip } from "@/components/ui/panel"
import { ANOMALIES } from "@/lib/anomalies"
import { RESEARCH } from "@/lib/anomaly-research"
import { pickSignal, toSignalSetup, type AnomalyId } from "@/lib/anomaly-signals"
import { loadSignalRows } from "@/lib/drift"
import { NO_TRADE, toEngine } from "@/lib/drift-setups"
import { formatPct, formatSignedPct } from "@/lib/format"
import { loadStudyResults } from "@/lib/studies"
import { loadUniverse } from "@/lib/universe"

const EVENT_LABEL: Record<AnomalyId, string> = {
  "announcement-premium": "Rule's entry",
  "price-shocks": "Large move",
  "dividend-changes": "Ex-dividend date",
  "insider-trades": "First session after filing",
  "short-interest": "Signal date",
}

const symbolOf = (ticker: string) => decodeURIComponent(ticker).toUpperCase()

export async function generateMetadata({ params }: PageProps<"/anomalies/[anomaly]/[ticker]">) {
  const { anomaly, ticker } = await params
  return { title: `${symbolOf(ticker)} ${ANOMALIES.find((a) => a.id === anomaly)?.name.toLowerCase() ?? "anomaly"} setup` }
}

export default async function SignalPage({ params, searchParams }: PageProps<"/anomalies/[anomaly]/[ticker]">) {
  const { anomaly: slug, ticker } = await params
  const anomaly = ANOMALIES.find((a) => a.id === slug)
  if (!anomaly || !Object.hasOwn(RESEARCH, slug)) notFound()
  const id = anomaly.id as AnomalyId
  const symbol = symbolOf(ticker)
  const { side, event } = await searchParams
  const [rows, results, universe] = await Promise.all([loadSignalRows(id, symbol), loadStudyResults(id), loadUniverse().catch(() => null)])
  const row = pickSignal(rows, side, event)
  if (!row) notFound()

  const sharesOnly = id === "announcement-premium"
  const bull = row.side === "bull"
  const { shares } = toSignalSetup(row, universe?.stocks.find((s) => s.ticker === symbol)?.volatility)
  const input = toEngine(row, row.curve)
  // An estimate can already be past; it is not a next report then.
  const report = row.next_report >= row.entry_date ? fmtDate(row.next_report) : null
  const holdsThrough = !sharesOnly && report !== null && shares !== null && row.next_report <= shares.exitDate
  const others = rows.filter((r) => r !== row)

  const facts: [string, React.ReactNode][] = [
    ["Direction", bull ? "Bullish" : "Bearish"],
    [EVENT_LABEL[id], fmtDate(row.event_date)],
    ["Buy by", fmtDate(row.entry_date)],
    [sharesOnly ? "Sell by" : "Exit", shares ? fmtDate(shares.exitDate) : "No holding period"],
    ["Window", `day ${row.days_elapsed} of ${row.horizon}`],
    ["Expected drift", shares && `${formatSignedPct(shares.drift, 2)}${shares.driftSe === null ? "" : ` ± ${formatPct(1.96 * shares.driftSe, 2)}`}`],
    ["Price", row.spot !== null && `$${row.spot.toFixed(2)}`],
    [sharesOnly ? "Expected report" : "Next report", report && `${report}${row.next_report_estimated ? " (estimated)" : ""}`],
  ]

  const sharePanel = (
    <SharePanel
      key="shares"
      side={row.side}
      shares={shares}
      beta={row.beta ?? null}
      exitLabel={sharesOnly ? "Latest exit" : undefined}
      basis="Expected return is the study's average after this signal, so stocks matched on the same day and side show nearly the same figure."
    />
  )

  return (
    <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Today", href: `/anomalies?type=${id}` }, { label: `${symbol} · ${anomaly.name}` }]} />

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="font-heading text-2xl leading-snug">
            <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="hover:underline">{symbol}</Link> · {anomaly.name}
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
        </div>
        <p className="text-sm">{row.detail}.</p>
        {sharesOnly && (
          <p className="text-sm text-muted-foreground">
            The rule sells at the close of the session after the report. The sell-by date applies if the report has not arrived.
            {!report && " The expected date has passed and no report is in the data yet."}
          </p>
        )}
        {holdsThrough && (
          <p className="text-sm text-muted-foreground">
            The share position holds through the report expected {report}{input && "; option trades are sold before it"}.
          </p>
        )}
        {others.length > 0 && (
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
            Also current:
            {others.map((r) => (
              <Link key={`${r.side}-${r.event_date}`} href={`?side=${r.side}&event=${r.event_date}`} className="underline hover:text-foreground">
                {r.detail}
              </Link>
            ))}
          </p>
        )}
      </header>

      <StatStrip className="flex flex-wrap [&>*]:flex-auto">
        {facts.map(([label, value]) => value && (
          <Stat
            key={label}
            label={label === "Expected drift" ? (
              <>{label}<Info title={label} side="bottom">The study&rsquo;s average return from the last close to the exit, in the trade&rsquo;s direction, before costs. The ± is its 95% range.</Info></>
            ) : label}
            value={value}
          />
        ))}
      </StatStrip>

      <AnomalyEvidence anomaly={anomaly} results={results} side={row.side}>
        <p className="text-muted-foreground">
          {!sharesOnly && "The study tested share returns only; option figures are modelled from the same average. "}
          Passing the cost test does not change the verdict above.
        </p>
      </AnomalyEvidence>

      {input ? (
        <SetupAnalyst
          key={`${row.side}-${row.event_date}`}
          ticker={symbol}
          setup={input.setup}
          quotes={input.quotes}
          estimatedRvRatio={row.rv_ratio ?? null}
          signal={{ z: null, warnings: [] }}
          chart={null}
          shares={sharePanel}
          anomaly
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
          <Panel>
            <PanelHeader>
              <PanelTitle>No option analysis</PanelTitle>
            </PanelHeader>
            <PanelBody>
              <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground first-letter:uppercase">
                {(row.note && NO_TRADE[row.note]) || row.note || "no usable option quotes"}.
              </p>
            </PanelBody>
          </Panel>
          {sharePanel}
        </div>
      )}
    </div>
  )
}
