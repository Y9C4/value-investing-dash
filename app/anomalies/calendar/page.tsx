import Form from "next/form"
import Link from "next/link"
import { Fragment } from "react"

import { Info } from "@/components/info"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ANOMALIES } from "@/lib/anomalies"
import {
  awaitingOpen,
  barsCleared,
  dataSession,
  groupOf,
  HOLD,
  isOut,
  newYork,
  openTrade,
  thresholds,
  timingOf,
  VERDICT,
  type Group,
} from "@/lib/calendar"
import { loadAllLatestDrift, loadOpenEntry, loadSchedule, type ScheduledReport } from "@/lib/drift"
import { DASH, formatDataTimestamp, formatPct, formatSignedPct, formatSignedPctFine } from "@/lib/format"
import type { Side } from "@/lib/option-lab"
import { ROUND_TRIP, shareVerdict } from "@/lib/shares"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Earnings calendar",
  description: "S&P 500 earnings reports due in the next 60 days and reported in the last 60.",
}

const drift = ANOMALIES.find((a) => a.id === "earnings-drift")!

const WINDOW_DAYS = 60
const SOON_DAYS = 14
const PAGE_SIZE = 50

const GROUP_LABEL: Record<Group, string> = { top: "Top fifth", middle: "Middle", bottom: "Bottom fifth" }
const GROUPS = Object.keys(GROUP_LABEL) as Group[]
const GROUP_SHORT: Record<Group, string> = { top: "Top", middle: "Mid", bottom: "Bottom" }
const CHIP = "flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground"
const SIDES: { side: Side; group: string; trade: string }[] = [
  { side: "bull", group: "Top fifth", trade: "Buy" },
  { side: "bear", group: "Bottom fifth", trade: "Short" },
]

// Date-only strings are read at noon UTC so no zone can shift them to another day.
const fmt = (opts: Intl.DateTimeFormatOptions, locale = "en-GB") => {
  const f = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts })
  return (iso: string) => f.format(new Date(`${iso}T12:00:00Z`))
}
const shortDate = fmt({ day: "numeric", month: "short" })
const dayDate = fmt({ weekday: "short", day: "numeric", month: "short" })
// Matches formatDataTimestamp beside it.
const fullDate = fmt({ day: "2-digit", month: "short", year: "numeric" }, "en-US")

const money = (x: number | null) => (x === null ? DASH : x.toLocaleString("en-US", { style: "currency", currency: "USD" }))
const daysFrom = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

const reports = (n: number) => `${n} ${n === 1 ? "report" : "reports"}`
const stockHref = (ticker: string) => `/stocks/${encodeURIComponent(ticker)}`
const linkClass = "font-medium text-foreground hover:underline"

type Search = { open?: string | string[]; q?: string | string[]; group?: string | string[]; page?: string | string[] }

function LinkSegmented({ label, options }: { label: string; options: { text: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-md border border-border p-0.5 text-sm">
      {options.map((o) => (
        <Link
          key={o.text}
          href={o.href}
          scroll={false}
          aria-current={o.active ? "true" : undefined}
          className={cn("rounded px-2.5 py-0.5 whitespace-nowrap", o.active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {o.text}
        </Link>
      ))}
    </nav>
  )
}

/** Upcoming reports under a header row per date. */
function ScheduleTable({ rows, levels }: { rows: ScheduledReport[]; levels: boolean }) {
  const columns = levels ? 5 : 3
  return (
    <Table className="table-fixed [&_td]:px-2 [&_th]:h-auto [&_th]:px-2 [&_th]:py-2 [&_th]:whitespace-normal sm:[&_td]:px-3 sm:[&_th]:px-3">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Stock</TableHead>
          <TableHead>Timing</TableHead>
          <TableHead className="text-right">Consensus EPS</TableHead>
          {levels && (
            <>
              <TableHead className="text-right">Long if EPS ≥</TableHead>
              <TableHead className="text-right">Short if EPS &lt;</TableHead>
            </>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => {
          const level = levels ? thresholds(r) : null
          return (
            <Fragment key={`${r.ticker}-${r.report_date}`}>
              {r.report_date !== rows[i - 1]?.report_date && (
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead scope="colgroup" colSpan={columns} className="text-foreground">{dayDate(r.report_date)}</TableHead>
                </TableRow>
              )}
              <TableRow>
                <TableCell><Link href={stockHref(r.ticker)} className={linkClass}>{r.ticker}</Link></TableCell>
                <TableCell className="text-xs whitespace-normal text-muted-foreground">{timingOf(r.announced_at)}</TableCell>
                <TableCell className="text-right font-figure">{money(r.eps_estimate)}</TableCell>
                {levels && (
                  <>
                    <TableCell className="text-right font-figure">{money(level?.long ?? null)}</TableCell>
                    <TableCell className="text-right font-figure">{money(level?.short ?? null)}</TableCell>
                  </>
                )}
              </TableRow>
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams
  const on = query.open !== "0"
  const q = typeof query.q === "string" ? query.q.trim().toUpperCase() : ""
  const group = GROUPS.find((g) => g === query.group)

  const [schedule, latest, study] = await Promise.all([loadSchedule(), loadAllLatestDrift(), on ? loadOpenEntry() : null])

  if (!schedule.length && !latest.length) {
    return (
      <div className="px-6 py-6 lg:px-10">
        <h2 className="font-heading text-2xl leading-snug">The earnings calendar is not available.</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          The database is not connected or holds no earnings dates yet.
        </p>
      </div>
    )
  }

  const href = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries({ open: on ? undefined : "0", q, group, ...over })) if (value) params.set(key, value)
    return `/anomalies/calendar${params.size ? `?${params}` : ""}`
  }

  const now = new Date()
  const today = newYork(now).date
  const matches = (ticker: string) => ticker.startsWith(q)

  const upcoming = schedule.filter((r) => r.report_date <= daysFrom(today, WINDOW_DAYS) && !isOut(r, now) && matches(r.ticker))
  const soon = q ? upcoming : upcoming.filter((r) => r.report_date <= daysFrom(today, SOON_DAYS))
  const later = upcoming.slice(soon.length)

  const since = daysFrom(today, -WINDOW_DAYS)
  const reported = latest.filter((r) => r.report_date >= since && matches(r.ticker) && (!group || groupOf(r.decile) === group))
  const pages = Math.max(1, Math.ceil(reported.length / PAGE_SIZE))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(query.page)) || 1))
  const samePage = page > 1 ? String(page) : undefined
  const shown = reported.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  // Out according to the schedule, but the study has no result for the report yet.
  const loaded = new Map(latest.map((r) => [r.ticker, r.report_date]))
  const pending = schedule.filter((r) => r.report_date >= since && isOut(r, now) && (loaded.get(r.ticker) ?? "") < r.report_date && matches(r.ticker))

  const awaiting = on ? awaitingOpen(latest, schedule, now).filter((r) => matches(r.ticker)) : []
  const through = dataSession(latest)
  const fetched = schedule.reduce<string | null>((max, r) => (!max || r.fetched_at > max ? r.fetched_at : max), null)

  // The exit date is unused here: the plan is not tied to one entry.
  const plan = study && SIDES.map((s) => ({ ...s, shares: openTrade(s.side, study.curve, today) }))
  /** The t-statistic of one study row, signed so that positive supports the trade. */
  const tOf = (hypothesis: string) => {
    const t = study?.results.find((r) => r.hypothesis === hypothesis)?.t_stat
    return t == null ? null : hypothesis.startsWith("bear") ? -t : t
  }
  const tText = (hypothesis: string) => tOf(hypothesis)?.toFixed(2) ?? DASH
  const periods = [...new Set(study?.results.flatMap((r) => r.hypothesis.match(/\d{4}-\d{4}$/) ?? []))].sort()
  const [tBull, tBear] = [tOf("bull"), tOf("bear")]

  return (
    <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="font-heading text-2xl leading-snug">Earnings calendar</h2>
          <span className="font-figure text-xs text-muted-foreground">
            {fetched && `Schedule fetched ${formatDataTimestamp(fetched)}`}
            {fetched && through && " · "}
            {through && `Returns through ${fullDate(through)}`}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">S&amp;P 500 earnings reports, 60 days ahead and 60 days back.</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="flex items-center gap-2 text-sm">
            Open entries
            <LinkSegmented
              label="Open entries"
              options={[
                { text: "On", href: href({ open: undefined, page: samePage }), active: on },
                { text: "Off", href: href({ open: "0", page: samePage }), active: !on },
              ]}
            />
          </span>
          <Form action="/anomalies/calendar" scroll={false} className="flex items-center gap-2 text-sm">
            {!on && <input type="hidden" name="open" value="0" />}
            {group && <input type="hidden" name="group" value={group} />}
            <input
              key={q}
              name="q"
              defaultValue={q}
              aria-label="Filter by ticker"
              placeholder="Ticker"
              className="h-7 w-28 rounded-md border border-border bg-transparent px-2 uppercase placeholder:normal-case placeholder:text-muted-foreground"
            />
            <button type="submit" className="h-7 rounded-md border border-border px-2.5 hover:bg-muted">Filter</button>
            {q && <Link href={href({ q: undefined })} scroll={false} className="text-muted-foreground underline hover:text-foreground">Clear</Link>}
          </Form>
          {on && (
            <span className={CHIP}>
              Illustration, not advice
              <Info title="Illustration, not advice" side="bottom">
                Educational display of how the study&rsquo;s signal could be traded. A short share position can lose more than
                its value, and historical averages are not forecasts.
              </Info>
            </span>
          )}
        </div>
      </header>

      {on && (
        <Panel>
          <PanelHeader>
            <PanelTitle>Entry at the first open</PanelTitle>
            <PanelMeta>
              <Link href="/anomalies/research/earnings-drift#first-open" className="underline hover:text-foreground">Study</Link>
            </PanelMeta>
          </PanelHeader>
          <PanelBody>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-4 [&_dt]:text-xs [&_dt]:text-muted-foreground">
              <div><dt>Signal</dt><dd>Surprise fifth, known at the announcement</dd></div>
              <div><dt>Entry</dt><dd>First open after the report</dd></div>
              <div><dt>Exit</dt><dd>Close of session {HOLD}, entry session included</dd></div>
              <div><dt>Position</dt><dd>Index-hedged shares; no option quotes exist at the open</dd></div>
            </dl>
          </PanelBody>
          {!plan ? (
            <PanelBody className="border-t border-border text-sm text-muted-foreground">The study behind this trade is not available.</PanelBody>
          ) : (
            <>
              <div className="border-t border-border">
                <Table className="[&_td]:px-2 [&_th]:h-auto [&_th]:px-2 [&_th]:py-2 [&_th]:whitespace-normal sm:[&_td]:px-4 sm:[&_th]:px-4">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Trade</TableHead>
                      <TableHead className="text-right">Expected, net<span className="max-sm:hidden"> of costs</span></TableHead>
                      <TableHead className="text-right">
                        <span className="inline-flex items-center gap-1">
                          Lower bound, net<span className="max-sm:hidden"> of costs</span>
                          <Info title="Lower bound" side="bottom">
                            Drift at the low end of its 95% range, after a {formatPct(ROUND_TRIP, 2)} round trip and borrow on a short. A trade
                            passes when both this and the expected return are above zero.
                          </Info>
                        </span>
                      </TableHead>
                      <TableHead>Verdict</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plan.map(({ side, group: fifth, trade, shares }) => (
                      <TableRow key={side}>
                        <TableCell className="whitespace-normal">
                          <span className="font-medium">{trade}</span> <span className="text-muted-foreground">{fifth.toLowerCase()}</span>
                        </TableCell>
                        <TableCell className="text-right font-figure">{formatSignedPct(shares?.expectedReturn, 2)}</TableCell>
                        <TableCell className="text-right font-figure">{formatSignedPct(shares?.cautiousReturn, 2)}</TableCell>
                        <TableCell className={cn("whitespace-normal", (!shares || shareVerdict(shares) !== "passes") && "text-muted-foreground")}>
                          {shares ? VERDICT[shareVerdict(shares)] : VERDICT.unjudged}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="flex items-start gap-1.5 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>Higher risk: the overnight gap is already gone at the open, opening-auction costs are unmeasured, and the evidence is marginal.</span>
                <Info title="Evidence" side="top">
                  {tBull !== null && tBear !== null && (
                    <span className="block">
                      t in the trade&rsquo;s direction: long {tBull.toFixed(2)}, {barsCleared(tBull)}; short {tBear.toFixed(2)}, {barsCleared(tBear)}.
                      This test&rsquo;s bar was 1.96; new anomalies need 3.
                    </span>
                  )}
                  {periods.map((p) => (
                    <span key={p} className="block">{p.replace("-", "–")}: long {tText(`bull ${p}`)}, short {tText(`bear ${p}`)}.</span>
                  ))}
                  <span className="block">Sample: today&rsquo;s index members only.</span>
                </Info>
              </p>
            </>
          )}
        </Panel>
      )}

      {on && (
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Awaiting first open
              <Info title="Awaiting first open" side="bottom">
                Top- and bottom-fifth reports that are out but have not yet had an opening to trade. The exit is the close of session {HOLD},
                or the day before the next report if sooner.
              </Info>
            </PanelTitle>
          </PanelHeader>
          {awaiting.length === 0 ? (
            <PanelBody className="text-sm text-muted-foreground">No top or bottom fifth report is waiting for its first open.</PanelBody>
          ) : (
            <Table className="[&_td]:px-2 [&_th]:h-auto [&_th]:px-2 [&_th]:py-2 [&_th]:whitespace-normal sm:[&_td]:px-3 sm:[&_th]:px-3">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Stock</TableHead>
                  <TableHead className="max-md:hidden">Reported</TableHead>
                  <TableHead className="text-right max-md:hidden">Surprise / price</TableHead>
                  <TableHead>Trade at the open</TableHead>
                  <TableHead>Exit</TableHead>
                  <TableHead className="text-right">Expected, net</TableHead>
                  <TableHead className="max-md:hidden">Verdict</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {awaiting.map((r) => {
                  const shares = study ? openTrade(r.side, study.curve, r.entry, r.nextReport) : null
                  const verdict = shares ? VERDICT[shareVerdict(shares)] : VERDICT.unjudged
                  return (
                    <TableRow key={r.ticker}>
                      <TableCell><Link href={stockHref(r.ticker)} className={linkClass}>{r.ticker}</Link></TableCell>
                      <TableCell className="font-figure max-md:hidden">{shortDate(r.report_date)}</TableCell>
                      <TableCell className="text-right font-figure max-md:hidden">{formatSignedPctFine(r.surprise, 2)}</TableCell>
                      <TableCell className="whitespace-normal">
                        {r.side === "bull" ? "Buy" : "Short"} {shortDate(r.entry)}
                        <span className="block text-xs text-muted-foreground md:hidden">{verdict}</span>
                      </TableCell>
                      <TableCell className="font-figure">{shares ? shortDate(shares.exitDate) : DASH}</TableCell>
                      <TableCell className="text-right font-figure">{formatSignedPct(shares?.expectedReturn, 2)}</TableCell>
                      <TableCell className="text-muted-foreground max-md:hidden">{verdict}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      )}

      <Panel>
        <PanelHeader>
          <PanelTitle>
            Next {WINDOW_DAYS} days
            <Info title="Scheduled reports" side="bottom">
              Dates and hours come from Yahoo Finance and can change.
              {on && " The levels add last quarter's fifth cut-offs, times the latest share price, to consensus. Most companies beat, so the short level can sit above consensus."}
            </Info>
          </PanelTitle>
          <PanelMeta>{reports(upcoming.length)}</PanelMeta>
        </PanelHeader>
        {upcoming.length === 0 ? (
          <PanelBody className="text-sm text-muted-foreground">
            {schedule.length ? "No scheduled report matches." : "No scheduled reports are loaded."}
          </PanelBody>
        ) : (
          <>
            {soon.length > 0 ? (
              <ScheduleTable rows={soon} levels={on} />
            ) : (
              <PanelBody className="text-sm text-muted-foreground">No reports in the next two weeks.</PanelBody>
            )}
            {later.length > 0 && (
              <details className="border-t border-border">
                <summary className="cursor-pointer px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground">
                  Later dates ({reports(later.length)})
                </summary>
                <ScheduleTable rows={later} levels={on} />
              </details>
            )}
          </>
        )}
      </Panel>

      <Panel>
        <PanelHeader>
          <PanelTitle>
            Last {WINDOW_DAYS} days
            <Info title="Reported" side="bottom">
              Surprise is reported minus consensus EPS, over the share price before the report. Reaction spans days −1 to +1 and drift runs from day +1,
              both against the S&amp;P 500. Day counts sessions since the report. Most companies beat, so a small beat can rank in the bottom fifth.
            </Info>
          </PanelTitle>
          <PanelMeta>{reports(reported.length)}</PanelMeta>
        </PanelHeader>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2.5">
          <LinkSegmented
            label="Surprise group"
            options={[undefined, ...GROUPS].map((g) => ({ text: g ? GROUP_LABEL[g] : "All", href: href({ group: g }), active: group === g }))}
          />
        </div>
        {pending.length > 0 && (
          <p className="border-b border-border px-4 py-2 text-xs leading-relaxed text-muted-foreground">
            Reported, results not loaded yet:{" "}
            {pending.map((r, i) => (
              <Fragment key={`${r.ticker}-${r.report_date}`}>
                {i > 0 && ", "}
                <Link href={stockHref(r.ticker)} className="underline hover:text-foreground">{r.ticker}</Link>
              </Fragment>
            ))}
          </p>
        )}
        {shown.length === 0 ? (
          <PanelBody className="text-sm text-muted-foreground">
            {latest.length ? "No report in this window matches." : "No reported results are loaded."}
          </PanelBody>
        ) : (
          <Table className="[&_td]:px-1.5 [&_th]:h-auto [&_th]:px-1.5 [&_th]:py-2 [&_th]:whitespace-normal sm:[&_td]:px-3 sm:[&_th]:px-3">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead className="text-right">Surprise / price</TableHead>
                <TableHead className="max-md:hidden">Group</TableHead>
                <TableHead className="text-right">Reaction</TableHead>
                <TableHead className="text-right">Drift since</TableHead>
                <TableHead className="text-right max-sm:hidden">Day</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => {
                const g = groupOf(r.decile)
                const traded = g === "top" || g === "bottom"
                return (
                  <TableRow key={r.ticker}>
                    <TableCell className="font-figure">{shortDate(r.report_date)}</TableCell>
                    <TableCell>
                      <Link href={traded ? drift.setupHref(r.ticker) : stockHref(r.ticker)} className={linkClass}>{r.ticker}</Link>
                      {g && <span className="block text-xs text-muted-foreground md:hidden">{GROUP_SHORT[g]}</span>}
                    </TableCell>
                    <TableCell className="text-right font-figure">{formatSignedPctFine(r.surprise, 2)}</TableCell>
                    <TableCell className={cn("max-md:hidden", !traded && "text-muted-foreground")}>{g ? GROUP_LABEL[g] : DASH}</TableCell>
                    <TableCell className="text-right font-figure">{formatSignedPct(r.reaction, 1)}</TableCell>
                    <TableCell className="text-right font-figure">{formatSignedPct(r.drift_to_date, 1)}</TableCell>
                    <TableCell className="text-right font-figure max-sm:hidden">{r.days_elapsed}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-sm">
            <span className="font-figure text-xs text-muted-foreground">
              Page {page} of {pages}
            </span>
            <span className="flex gap-4">
              {page > 1 && <Link href={href({ page: String(page - 1) })} scroll={false} className="underline hover:text-foreground">Previous</Link>}
              {page < pages && <Link href={href({ page: String(page + 1) })} scroll={false} className="underline hover:text-foreground">Next</Link>}
            </span>
          </nav>
        )}
      </Panel>
    </div>
  )
}
