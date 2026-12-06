import Link from "next/link"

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
import { ANOMALIES } from "@/lib/anomalies"
import { loadDriftRecent, loadDriftStudy, loadTodaySetups } from "@/lib/drift"
import { fifthPaths } from "@/lib/drift-paths"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { daysLabel, latestRun, legsLabel, type Slot } from "@/lib/drift-setups"
import { DEFAULTS, hasEdge } from "@/lib/option-lab"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Anomalies today",
  description:
    "Every live trade setup from the market anomalies we track, with the best option or spread, when to buy and when to sell.",
}

// Every row is an earnings-drift setup until a second anomaly feeds this list.
const drift = ANOMALIES.find((a) => a.id === "earnings-drift")!

const ZONE = "America/New_York"
const WINDOW_DAYS = 60

// Date-only strings are read at noon UTC so no zone can shift them to another day.
const dateOnly = (d: string) => new Date(`${d}T12:00:00Z`)
const fmt = (opts: Intl.DateTimeFormatOptions, locale = "en-GB") => new Intl.DateTimeFormat(locale, { timeZone: ZONE, ...opts })
const shortDate = fmt({ day: "numeric", month: "short" })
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

type Search = { side?: string | string[]; kind?: string | string[]; type?: string | string[] }

const expiryDate = fmt({ day: "numeric", month: "short", year: "2-digit" })

const FLAG_INFO: Record<string, string> = {
  "assignment risk": "A sold leg is already in the money, so it can be exercised against you early.",
  "wide market": "A leg's bid-ask gap is over 10% of its mid price, so real fills may be worse than the model's.",
}
const sign = (x: number) => (x > 0 ? "text-undervalued" : x < 0 ? "text-overvalued" : "")

function Segmented({ label, options }: { label: string; options: { text: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-md border border-border p-0.5 text-sm">
      {options.map((o) => (
        <Link
          key={o.text}
          href={o.href}
          aria-current={o.active ? "page" : undefined}
          className={cn("rounded px-2.5 py-0.5", o.active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {o.text}
        </Link>
      ))}
    </nav>
  )
}

function Th({ label, title, info, className }: { label: string; title?: string; info: React.ReactNode; className?: string }) {
  return (
    <TableHead className={className}>
      <span className={cn("inline-flex items-center gap-1", className?.includes("text-right") && "justify-end")}>
        {label}
        <Info title={title ?? label} side="bottom">{info}</Info>
      </span>
    </TableHead>
  )
}

export default async function DriftTradesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams
  const bear = query.side === "bear"
  const kind = query.kind === "option" || query.kind === "debit" || query.kind === "credit" ? query.kind : "any"
  // Every setup is earnings drift for now, so the chip is the only type to filter on.
  const type = ANOMALIES.find((a) => a.id === query.type)?.id
  const href = (side: boolean, k: string, t = type) => `?side=${side ? "bear" : "bull"}&kind=${k}${t ? `&type=${t}` : ""}`

  const [all, study, recent] = await Promise.all([loadTodaySetups(), loadDriftStudy(), loadDriftRecent()])
  const latest = latestRun(all.map((t) => t.setup))
  const rows = all
    .filter((t) => (t.setup.side === "bear") === bear)
    .map(({ setup, choices }) => {
      const slot: Slot = choices?.[kind] || null
      return { setup, best: slot && slot !== "untradable" ? slot : undefined, untradable: slot === "untradable", stale: setup.fetched_at !== latest }
    })
    .sort((a, b) => (b.best?.best.score ?? -Infinity) - (a.best?.best.score ?? -Infinity))

  const quotedAt = rows.reduce<string | null>((max, { setup: s }) => (s.spot_at && (!max || s.spot_at > max) ? s.spot_at : max), null)
  // A setup the latest run could not refresh is shown with its old quotes but is not a current recommendation.
  const priced = rows.flatMap((r) => (r.best && !r.stale ? [r.best] : []))
  const edged = priced.filter((c) => hasEdge(c.best.expectedReturn, c.cautiousReturn))
  const holdDays = median(edged.map((c) => c.best.h))
  const fifth = bear ? "Bottom-fifth" : "Top-fifth"
  const stats = [
    {
      label: "Open setups",
      info: `${fifth} reports (the biggest earnings ${bear ? "misses" : "beats"}) that are still inside their 60-session drift window.`,
      value: String(rows.length),
    },
    {
      label: "With an edge",
      info: "Setups whose best trade has an average return above zero after the bid-ask cost, even with the drift at the cautious end of its 95% interval, out of those with a priced trade.",
      value: `${edged.length} of ${priced.length}`,
    },
    {
      label: "Median best expected return",
      info: "The typical average return of each setup's best trade, held to its sell-on date. An average over modelled outcomes, not a forecast.",
      value: formatSignedPct(median(priced.map((c) => c.best.expectedReturn)), 0),
    },
    {
      label: "Median holding period",
      info: "The typical number of trading days between buying and the sell-on date, over only the setups with an edge: those whose best trade still earns above zero at the cautious end of its 95% interval.",
      value: holdDays === null ? DASH : daysLabel(holdDays),
    },
  ]

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">Today</h2>
        <Segmented
          label="Anomaly type"
          options={ANOMALIES.map((a) => ({
            text: `${a.name} · ${all.length}`,
            href: href(bear, kind, type === a.id ? undefined : a.id),
            active: !type || type === a.id,
          }))}
        />
        <Segmented
          label="Direction"
          options={[
            { text: "Bullish · top fifth", href: href(false, kind), active: !bear },
            { text: "Bearish · bottom fifth", href: href(true, kind), active: bear },
          ]}
        />
        {bear && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            market-hedged
            <Info title="Market-hedged" side="bottom">
              The put&rsquo;s expected return assumes you also hold S&amp;P 500 exposure matching the position&rsquo;s delta times the stock&rsquo;s beta, so the
              index&rsquo;s rise doesn&rsquo;t count against it. The hedge&rsquo;s own cost isn&rsquo;t modelled.
            </Info>
          </span>
        )}
        <Segmented
          label="Trade"
          options={[
            { text: "Any", href: href(bear, "any"), active: kind === "any" },
            { text: "Option", href: href(bear, "option"), active: kind === "option" },
            { text: "Debit spread", href: href(bear, "debit"), active: kind === "debit" },
            { text: "Credit spread", href: href(bear, "credit"), active: kind === "credit" },
          ]}
        />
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

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No setups of this kind are open right now. Check back after the next data refresh.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-clip rounded-lg border border-border bg-border sm:grid-cols-4 [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5">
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
                    <Th label="Stock" info={`The company and its surprise decile (${bear ? "D1 is the biggest misses, D2 the next tenth" : "D10 is the biggest beats, D9 the next tenth"}). Click a row for the full analysis.`} />
                    <Th label="Day" info="Trading sessions since the report, out of the 60-session drift window." />
                    <Th label="Buy by" info="The next session after the latest price data. The model prices the trade as bought then, at the ask." />
                    <Th label="Sell on" info="The holding period with the best return per unit of risk: growth per session at the best position size for a moderately cautious investor, which penalises a rare large loss. The number is trading days held. It is never later than the session before the next report. No edge means no holding period earns after costs, even with the drift at the cautious end." />
                    <Th label="Expiry" info="When the option or spread expires. The model keeps at least a week of life after the sell date, clear of the final-week decay." />
                    <Th label="Trade" info="The recommended trade for this setup: the best return per unit of risk among trades with liquidity of at least 40 and no sold leg in the money, from nearby strikes at every listed expiry with enough open interest and a bid-ask gap within 15% of the mid price. A credit spread sells the nearer leg and buys a further one. A marker flags a wide market. If no trade passes, the row says so." />
                    <Th label="Cost" className="text-right" info="Net amount per share times 100, since one contract covers 100 shares, at the ask for what you buy and the bid for what you sell. A debit is the cost; a credit (shown with cr) is money received." />
                    <Th label="Exp. return" title="Expected return" className="text-right" info={`Average return on capital at risk (the debit, or for a credit spread the strike width minus the credit) if sold on the sell-on date, after paying the bid-ask gap on the way in and out. The model assumes realised volatility is ${formatPct(DEFAULTS.rvRatio, 0)} of implied, a ${formatPct(DEFAULTS.erp, 0)} equity premium for owning the stock, scaled by its beta on the S&P 500, implied volatility unchanged, and the same bid-ask gap at exit. A model, not a forecast.`} />
                    <Th label="Chance" title="Chance of profit" className="text-right" info="The share of modelled outcomes in which the trade sells for more than it cost." />
                    <Th label="Range" className="text-right" info="The 10th to 90th percentile of the return on capital at risk: one outcome in ten is worse than the first number, one in ten better than the second." />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(({ setup: s, best, untradable, stale }) => {
                    const r = best?.best
                    const gap = !r || !best
                    const edge = !gap && hasEdge(r.expectedReturn, best.cautiousReturn)
                    const dash = (cls?: string) => <TableCell className={cn("font-figure", cls)}>{DASH}</TableCell>
                    return (
                      <TableRow key={`${s.ticker}-${s.report_date}`} className={cn("relative", !edge && "text-muted-foreground")}>
                        <TableCell>
                          <Link
                            href={drift.setupHref(s.ticker)}
                            title={gap && !untradable ? (s.note ?? "No option fits the model's liquidity filters") : undefined}
                            className="font-medium text-foreground after:absolute after:inset-0 hover:underline"
                          >
                            {s.ticker}
                          </Link>
                          <span className="ml-2 rounded border border-border px-1 text-xs text-muted-foreground">D{s.decile}</span>
                          {stale && <span className="ml-2 text-xs text-overvalued">quotes from {shortDate.format(new Date(s.fetched_at))}</span>}
                        </TableCell>
                        <TableCell>
                          <span className="font-figure">{s.days_elapsed} / {WINDOW_DAYS}</span>
                          <div
                            role="progressbar"
                            aria-label="Progress through the drift window"
                            aria-valuemin={0}
                            aria-valuemax={WINDOW_DAYS}
                            aria-valuenow={s.days_elapsed}
                            className="mt-1 h-1 w-16 rounded-full bg-border"
                          >
                            <div className="h-full rounded-full bg-muted-foreground" style={{ width: `${(s.days_elapsed / WINDOW_DAYS) * 100}%` }} />
                          </div>
                        </TableCell>
                        {gap ? (
                          <>
                            {dash()}
                            {untradable ? (
                              <TableCell className="font-figure">
                                <span className="inline-flex items-center gap-1">
                                  No tradable trade
                                  <Info title="No tradable trade" side="bottom" className="relative z-10">
                                    Every candidate fails the liquidity filter (a score of at least 40) or has a sold leg already in the money, so none is recommended.
                                  </Info>
                                </span>
                              </TableCell>
                            ) : (
                              dash()
                            )}
                            {dash()}{dash()}{dash("text-right")}{dash("text-right")}{dash("text-right")}{dash("text-right")}
                          </>
                        ) : (
                          <>
                            <TableCell className="font-figure">{shortDate.format(dateOnly(s.entry_date))}</TableCell>
                            <TableCell className="font-figure">
                              {edge ? (
                                <>
                                  {shortDate.format(dateOnly(r.exitDate))} <span className="text-muted-foreground">· {r.h}d</span>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  No edge
                                  <Info title="No edge" side="bottom" className="relative z-10">
                                    {r.expectedReturn > 0
                                      ? best.cautiousReturn === null
                                        ? "The drift has no confidence interval for this setup yet, so its trade is not recommended."
                                        : `The best trade is expected to make ${formatSignedPct(r.expectedReturn, 1)} after costs, but ${formatSignedPct(best.cautiousReturn, 1)} with the drift at the cautious end of its 95% interval.`
                                      : "The least-bad structure is still shown, but every combination of expiry, strikes and holding period is expected to lose after costs."}
                                  </Info>
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="font-figure">{expiryDate.format(dateOnly(best.expiry))}</TableCell>
                            <TableCell className="min-w-44 whitespace-normal">
                              {legsLabel(best.legs)}
                              {r.flags.length > 0 && (
                                <Info title={r.flags.join(" and ")} side="bottom" className="relative z-10 ml-1 inline-block align-text-bottom text-overvalued">
                                  {r.flags.map((f) => `${f[0].toUpperCase()}${f.slice(1)}: ${FLAG_INFO[f]}`).join(" ")}
                                </Info>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-figure">
                              {r.entryCost < 0 ? `$${Math.round(-r.entryCost * 100).toLocaleString("en-US")} cr` : `$${Math.round(r.entryCost * 100).toLocaleString("en-US")}`}
                            </TableCell>
                            <TableCell className={cn("text-right font-figure", sign(r.expectedReturn))}>{formatSignedPct(r.expectedReturn, 0)}</TableCell>
                            <TableCell className="text-right font-figure">{formatPct(r.probProfit, 0)}</TableCell>
                            <TableCell className="text-right font-figure">{formatSignedPct(r.p10, 0)} to {formatSignedPct(r.p90, 0)}</TableCell>
                          </>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </>
      )}

      {study && (
        <section aria-labelledby="drift-context" className="flex flex-col gap-3">
          <h3 id="drift-context" className="font-heading text-xl leading-snug">Earnings drift context</h3>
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
        </section>
      )}
    </div>
  )
}
