import Link from "next/link"

import { DriftTabs } from "@/components/drift-tabs"
import { Info } from "@/components/info"
import { EventDriftChart } from "@/components/research-charts"
import { Panel, PanelBody, PanelHeader, PanelTitle } from "@/components/ui/panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { loadDriftRecent, loadDriftStudy, loadDriftTrades } from "@/lib/drift"
import { fifthPaths } from "@/lib/drift-paths"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Live drift setups",
  description: "Stocks with a top-fifth earnings surprise that are still inside their 60-day drift window, shown as call option trades.",
}

const ZONE = "America/New_York"
const WINDOW_DAYS = 60

// Date-only strings are read at noon UTC so no zone can shift them to another day.
const dateOnly = (d: string) => new Date(`${d}T12:00:00Z`)
const fmt = (opts: Intl.DateTimeFormatOptions, locale = "en-GB") => new Intl.DateTimeFormat(locale, { timeZone: ZONE, ...opts })
const shortDate = fmt({ day: "numeric", month: "short" })
const longDate = fmt({ day: "numeric", month: "short", year: "2-digit" })
const dayOfWeek = fmt({ weekday: "short", day: "numeric", month: "short" })
const clock = fmt({ hour: "numeric", minute: "2-digit" }, "en-US")

const timeOf = (iso: string) => clock.format(new Date(iso)).toLowerCase()
const stamp = (iso: string) => `${dayOfWeek.format(new Date(iso))}, ${timeOf(iso)} ET`

const median = (xs: number[]) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const usd = (v: number | null) => (v === null ? DASH : `$${v.toFixed(2)}`)

function Th({ label, info, className }: { label: string; info: React.ReactNode; className?: string }) {
  return (
    <TableHead className={className}>
      <span className={cn("inline-flex items-center gap-1", className?.includes("text-right") && "justify-end")}>
        {label}
        <Info title={label} side="bottom">{info}</Info>
      </span>
    </TableHead>
  )
}

export default async function DriftTradesPage() {
  const [trades, study, recent] = await Promise.all([loadDriftTrades(), loadDriftStudy(), loadDriftRecent()])

  const quotedAt = trades.reduce<string | null>((max, t) => (t.spot_at && (!max || t.spot_at > max) ? t.spot_at : max), null)
  const modelled = trades.filter((t) => t.contract !== null && t.modelled_return !== null)
  const stats = [
    { label: "Open setups", info: "Top-fifth reports (the biggest earnings beats) that are still inside their 60-session drift window.", value: String(trades.length) },
    { label: "Liquid contracts", info: "Contracts with a live bid, at least 100 open contracts, and a bid-ask spread within 10% of the mid price. Thinner ones are hard to trade at the quoted price.", value: String(trades.filter((t) => t.liquid).length) },
    { label: "Median drift left", info: "The typical historical average of what top-fifth stocks went on to gain, against the S&P 500, from this day to day 60. An average over past reports, not a forecast.", value: formatSignedPct(median(trades.map((t) => t.expected_drift)), 1) },
    { label: "Median break-even", info: "How far the stock must rise by expiry, typically, for these calls to repay their cost. Compare it with the median drift left.", value: formatSignedPct(median(trades.flatMap((t) => (t.breakeven_move === null ? [] : [t.breakeven_move]))), 1) },
    { label: "Model return > 0", info: "The call's premium has to be recovered by the stock's move. Historically the remaining drift is far smaller than that, so near-the-money calls held to exit lose on average under these assumptions.", value: `${modelled.filter((t) => t.modelled_return! > 0).length} of ${modelled.length}` },
  ]

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <DriftTabs active="setups" />

      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">Live drift setups</h2>
        {quotedAt && (
          <span className="flex items-center gap-1 font-figure text-xs text-muted-foreground">
            Quotes {stamp(quotedAt)} · delayed
            <Info title="Quote source" side="bottom">
              Prices come from Yahoo Finance, delayed rather than streaming. A snapshot is taken after each daily data refresh, so
              the figures can be hours old.
            </Info>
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

      {study && (
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Who is drifting now
              <Info title="Who is drifting now" side="bottom">
                Lines show how the biggest beats and misses moved on average after reporting, against the S&amp;P 500; the
                shaded zone is the first reaction, the rest is the slow drift. Each dot is a stock that reported in the last
                60 sessions, placed by days since its report and its return so far. Dots above their line are ahead of the
                average.
              </Info>
            </PanelTitle>
          </PanelHeader>
          <PanelBody>
            <EventDriftChart
              paths={fifthPaths(study.curve)}
              band={["top", "bottom"]}
              events={recent.map((r) => ({
                id: r.ticker,
                label: r.ticker,
                href: `/stocks/${encodeURIComponent(r.ticker)}`,
                day: r.days_elapsed,
                car: r.reaction + (r.drift_to_date ?? 0),
                group: r.decile >= 9 ? "top" : "bottom",
                detail: `Surprise ${formatSignedPct(r.surprise, 1)} of price · ${r.decile >= 9 ? "top" : "bottom"} fifth`,
              }))}
              xLabel="Trading days since the report"
              yLabel="return vs the S&P 500"
            />
          </PanelBody>
        </Panel>
      )}

      {trades.length === 0 ? (
        <p className="text-sm text-muted-foreground">No setups are open right now. Check back after the next data refresh.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-clip rounded-lg border border-border bg-border sm:grid-cols-5 [&>div:last-child]:col-span-2 sm:[&>div:last-child]:col-span-1 [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5">
            {stats.map(({ label, info, value }) => (
              <div key={label}>
                <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                  {label}
                  <Info title={label} side="bottom">{info}</Info>
                </dt>
                <dd className="font-figure text-xl">{value}</dd>
              </div>
            ))}
          </dl>

          <Panel>
            <div className="overflow-x-auto">
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <Th label="Stock" info="The company, the date it reported earnings, and its surprise decile (D10 is the biggest beats, D9 the next tenth)." />
                    <Th label="Day" info="Trading sessions since the report, out of the 60-session drift window." />
                    <Th label="Drift so far" className="text-right" info="Return minus the S&P 500's, since the close of day +1." />
                    <Th label="Drift left" className="text-right" info="The top fifth's historical average gain, against the S&P 500, from today to day 60." />
                    <Th label="Break-even" className="text-right" info="How far the stock must rise by expiry for the option to repay its cost. Compare it with Drift left." />
                    <Th label="Model return" className="text-right" info="The option's modelled return at exit if the stock gains the average drift left, the market is flat and implied volatility is unchanged. A model, not a forecast." />
                    <Th label="Window" info="Entry and exit dates. The exit is day 60, or the session before the next report if that comes first. ≈ marks an estimated report date." />
                    <Th label="Contract" info="The call option chosen for the trade: expiry date, strike price, and C for call. Hover for the full contract symbol and the option's delta (dollars gained per $1 the stock rises)." />
                    <Th label="Ask" className="text-right" info="What sellers ask per share; you would buy here. The bid, what buyers pay, is under it. Hover for when the option last traded; older means the quote may be stale." />
                    <Th label="IV" className="text-right" info="Implied volatility: the yearly price swing the option is pricing in." />
                    <Th label="Cost" className="text-right" info="Ask price times 100, since one contract covers 100 shares. The most you can lose." />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trades.map((t) => {
                    const gap = t.contract === null
                    const dim = !t.liquid || gap
                    const cell = (text: string, className?: string) => (
                      <TableCell className={cn("text-right font-figure", className)} title={gap ? (t.note ?? undefined) : undefined}>
                        {gap ? DASH : text}
                      </TableCell>
                    )
                    return (
                      <TableRow key={`${t.ticker}-${t.report_date}`} className={cn(dim && "text-muted-foreground")}>
                        <TableCell>
                          <Link href={`/stocks/${encodeURIComponent(t.ticker)}`} className="font-medium text-foreground hover:underline">
                            {t.ticker}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {shortDate.format(dateOnly(t.report_date))}
                            {t.decile !== undefined && ` · D${t.decile}`}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-figure">{t.days_elapsed} / {WINDOW_DAYS}</span>
                          <div
                            role="progressbar"
                            aria-label="Progress through the drift window"
                            aria-valuemin={0}
                            aria-valuemax={WINDOW_DAYS}
                            aria-valuenow={t.days_elapsed}
                            className="mt-1 h-1 w-16 rounded-full bg-border"
                          >
                            <div className="h-full rounded-full bg-muted-foreground" style={{ width: `${(t.days_elapsed / WINDOW_DAYS) * 100}%` }} />
                          </div>
                        </TableCell>
                        <TableCell className={cn("text-right font-figure", t.drift_to_date > 0 && !dim && "text-foreground")}>
                          {formatSignedPct(t.drift_to_date, 1)}
                        </TableCell>
                        <TableCell className="text-right font-figure">{formatSignedPct(t.expected_drift, 1)}</TableCell>
                        {cell(formatSignedPct(t.breakeven_move, 1))}
                        {cell(
                          formatSignedPct(t.modelled_return, 0),
                          t.modelled_return !== null && t.modelled_return > 0 && !dim ? "text-foreground" : "text-muted-foreground"
                        )}
                        <TableCell>
                          <span className="font-figure">
                            {shortDate.format(dateOnly(t.entry_date))} → {t.exit_reason === "next report" && t.next_report_estimated && "≈"}
                            {shortDate.format(dateOnly(t.exit_date))}
                          </span>
                          <div className="text-xs text-muted-foreground">{t.exit_reason}</div>
                        </TableCell>
                        <TableCell title={gap ? (t.note ?? undefined) : [t.contract, t.delta !== null && `delta ${t.delta.toFixed(2)}`].filter(Boolean).join(" · ")}>
                          {gap || t.expiry === null || t.strike === null ? (
                            DASH
                          ) : (
                            <span className="font-figure">
                              {longDate.format(dateOnly(t.expiry))} · ${t.strike} C
                            </span>
                          )}
                          {!t.liquid && !gap && (
                            <span className="ml-2 inline-flex items-center gap-0.5 rounded border border-border px-1 text-xs">
                              thin
                              <Info title="Thin" side="bottom">
                                Few contracts trade or the bid-ask gap is wide, so you may not get the quoted price.
                              </Info>
                            </span>
                          )}
                        </TableCell>
                        <TableCell
                          className="text-right font-figure"
                          title={gap ? (t.note ?? undefined) : t.last_trade_at ? `Last traded ${shortDate.format(new Date(t.last_trade_at))}, ${timeOf(t.last_trade_at)} ET` : undefined}
                        >
                          {gap ? DASH : usd(t.ask)}
                          {!gap && <div className="text-xs text-muted-foreground">bid {usd(t.bid)}</div>}
                        </TableCell>
                        {cell(formatPct(t.iv, 0))}
                        {cell(t.ask === null ? DASH : `$${Math.round(t.ask * 100).toLocaleString("en-US")}`)}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </>
      )}
    </div>
  )
}
