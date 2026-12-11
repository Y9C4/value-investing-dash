import Link from "next/link"
import { Fragment } from "react"

import { AnomalyEvidence } from "@/components/anomaly-evidence"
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
import { RESEARCH } from "@/lib/anomaly-research"
import { withVol, type AnomalyId } from "@/lib/anomaly-signals"
import { loadDriftRecent, loadDriftStudy, loadSignalSetups, loadTodaySetups } from "@/lib/drift"
import { averagePath, fifthPaths } from "@/lib/drift-paths"
import { assessSignal, type Signal } from "@/lib/drift-signal"
import { DASH, formatPct, formatSignedPct, formatSignedPctFine } from "@/lib/format"
import { daysLabel, FLAG_INFO, latestRun, legsLabel, NO_TRADE, type Choice, type TodaySetup } from "@/lib/drift-setups"
import { driftGap, median, rowKind, sided, summarise, type RowKind } from "@/lib/drift-today"
import { addSessions, DEFAULTS } from "@/lib/option-lab"
import { ROUND_TRIP, type ShareTrade } from "@/lib/shares"
import { loadStudyResults } from "@/lib/studies"
import { loadUniverse } from "@/lib/universe"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Anomalies today",
  description:
    "Open trade setups from each tracked market anomaly: the option or spread where one is priced, the hedged share trade, when to buy and when to sell.",
}

const drift = ANOMALIES.find((a) => a.id === "earnings-drift")!
const SIGNALS = ANOMALIES.filter((a) => a !== drift)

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

type Search = { side?: string | string[]; kind?: string | string[]; type?: string | string[]; sort?: string | string[]; dir?: string | string[] }

const expiryDate = fmt({ day: "numeric", month: "short", year: "2-digit" })

/** One list entry, from an earnings-drift setup or another anomaly's signal. */
type Listed = Pick<TodaySetup["setup"], "ticker" | "side" | "days_elapsed" | "entry_date" | "fetched_at" | "spot_at" | "note"> & {
  id: string
  href: string
  /** Sessions in the study's window. */
  horizon: number
  decile?: number
  detail?: string
  drift_to_date?: number | null
}
type Entry = { setup: Listed; choices: TodaySetup["choices"]; shares: ShareTrade | null }
type Row = Omit<Entry, "choices"> & {
  kind: RowKind
  best?: Choice
  /** The figures the list sorts by: the option trade's, or the share trade's where there are no options. */
  fig?: { expectedReturn: number; probProfit: number | null; h: number; exitDate: string }
  signal: Signal
  why?: string
}
const RANK = { edge: 0, noedge: 1, none: 2 }

// Drift the trade needs beyond what the study expects; smaller is closer to an edge.
const gapOf = (r: Row) => {
  const g = r.best && driftGap(r.setup.side, r.best)
  return g ? g.need - g.have : undefined
}
const byGap = (a: Row, b: Row) => {
  const [x, y] = [gapOf(a) ?? Infinity, gapOf(b) ?? Infinity]
  return x === y ? 0 : x < y ? -1 : 1
}

const SORTS = {
  ret: (r: Row) => r.fig?.expectedReturn,
  pop: (r: Row) => r.fig?.probProfit ?? undefined,
  gap: gapOf,
  day: (r: Row) => r.setup.days_elapsed,
}
type SortKey = keyof typeof SORTS
const ASC_FIRST: SortKey[] = ["day", "gap"]

const SPREAD = formatPct(DEFAULTS.spreadFraction, 0)
// How many setups that qualify with plain shares are named under "No qualifying setups".
const SHARES_NAMED = 5
const TILE_COLS: Record<number, string> = {
  3: "sm:grid-cols-3 max-sm:[&>div:last-child]:col-span-2",
  4: "sm:grid-cols-4",
  5: "sm:grid-cols-3 xl:grid-cols-5 max-xl:[&>div:last-child]:col-span-2",
}

const etDate = fmt({}, "en-CA")
const asOfDate = fmt({ day: "numeric", month: "short", year: "numeric" })

/** Whole sessions between a quote date and today, counted only up to 4. */
const sessionsSince = (iso: string) => {
  const today = etDate.format(new Date())
  let n = 0
  while (n < 4 && addSessions(iso, n + 1) <= today) n++
  return n
}

const KIND_LABEL = { any: "Option trades", option: "Single options", debit: "Debit spreads", credit: "Credit spreads" }

const sign = (x: number) => (x > 0 ? "text-undervalued" : x < 0 ? "text-overvalued" : "")

function Segmented({ label, options }: { label: string; options: { text: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex max-w-full flex-wrap rounded-md border border-border p-0.5 text-sm">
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

type Head = { label: string; title?: string; info: React.ReactNode; sort?: { href: string; dir?: "asc" | "desc" } }

/** A column heading; columns that stack two figures take one entry for each. */
function Th({ items, className }: { items: Head[]; className?: string }) {
  const sort = items.find((i) => i.sort)?.sort
  return (
    <TableHead className={cn("h-auto py-2 align-bottom", className)} aria-sort={sort ? (sort.dir === "asc" ? "ascending" : sort.dir === "desc" ? "descending" : "none") : undefined}>
      <span className={cn("flex flex-col gap-1", className?.includes("text-right") && "items-end")}>
        {items.map(({ label, title, info, sort }) => (
          <span key={label} className="inline-flex items-center gap-1">
            {sort ? (
              <Link href={sort.href} scroll={false} className="hover:text-foreground">
                {label}
                <span aria-hidden="true">{sort.dir ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}</span>
              </Link>
            ) : (
              label
            )}
            <Info title={title ?? label} side="bottom">{info}</Info>
          </span>
        ))}
      </span>
    </TableHead>
  )
}

function StockCell({ s }: { s: Listed }) {
  return (
    <TableCell>
      <Link href={s.href} className="font-medium text-foreground after:absolute after:inset-0 hover:underline">
        {s.ticker}
      </Link>
      {s.decile !== undefined && <span className="ml-2 rounded border border-border px-1 text-xs text-muted-foreground">D{s.decile}</span>}
      {s.detail && <div className="mt-1 w-44 text-xs whitespace-normal">{s.detail}</div>}
      <div className="mt-1 font-figure text-xs">day {s.days_elapsed} / {s.horizon}</div>
      <div
        role="progressbar"
        aria-label="Progress through the drift window"
        aria-valuemin={0}
        aria-valuemax={s.horizon}
        aria-valuenow={s.days_elapsed}
        className="mt-1 h-1 w-16 rounded-full bg-border"
      >
        <div className="h-full rounded-full bg-muted-foreground" style={{ width: `${(s.days_elapsed / s.horizon) * 100}%` }} />
      </div>
    </TableCell>
  )
}

/** The trade's flags and the signal's warnings as chips, each with its explanation behind an info trigger. */
function Notes({ flags, signal }: { flags: string[]; signal: Signal }) {
  const notes = [...flags.map((f) => ({ label: f, detail: FLAG_INFO[f] })), ...signal.warnings]
  if (!notes.length) return null
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      {notes.map((n) => (
        <span key={n.label} className="flex items-center gap-1">
          <span className="rounded border border-border px-1 text-[10px] text-overvalued">{n.label}</span>
          <Info title={n.label[0].toUpperCase() + n.label.slice(1)} side="bottom" className="relative z-10 text-overvalued">{n.detail}</Info>
        </span>
      ))}
    </div>
  )
}

const CHIP = "flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground"

export default async function TradesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams
  const anomaly = ANOMALIES.find((a) => a.id === query.type) ?? drift
  const pead = anomaly === drift
  // Options cannot be priced across the report, which this one holds through by design.
  const sharesOnly = anomaly.id === "announcement-premium"
  const bear = query.side === "bear"
  const kind = query.kind === "option" || query.kind === "debit" || query.kind === "credit" ? query.kind : "any"
  const sortKey = typeof query.sort === "string" && query.sort in SORTS ? (query.sort as SortKey) : undefined
  const sortDir: "asc" | "desc" = query.dir === "asc" || query.dir === "desc" ? query.dir : sortKey && ASC_FIRST.includes(sortKey) ? "asc" : "desc"
  const link = (over: Record<string, string | undefined>) => {
    const q = { type: pead ? undefined : anomaly.id, side: bear ? "bear" : "bull", kind, sort: sortKey, dir: sortKey && sortDir, ...over }
    return `?${new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v ? [[k, v]] : [])))}`
  }
  const sortLink = (key: SortKey) => {
    const active = sortKey === key
    const flip = sortDir === "asc" ? "desc" : "asc"
    return { href: link({ sort: key, dir: active ? flip : ASC_FIRST.includes(key) ? "asc" : "desc" }), dir: active ? sortDir : undefined }
  }

  const [all, signals, study, recent, results, universe] = await Promise.all([
    loadTodaySetups(),
    Promise.all(SIGNALS.map((a) => loadSignalSetups(a.id as AnomalyId))),
    pead ? loadDriftStudy() : null,
    pead ? loadDriftRecent() : [],
    pead ? [] : loadStudyResults(anomaly.id),
    loadUniverse().catch(() => null),
  ])
  const vols = new Map(universe?.stocks.map((st) => [st.ticker, st.volatility]))
  const reactions = new Map(recent.map((r) => [r.ticker, r.reaction]))
  const counts = new Map([[drift.id, all.length], ...SIGNALS.map((a, i) => [a.id, signals[i].length] as const)])
  const entries: Entry[] = pead
    ? all.map(({ setup: s, choices, shares }) => ({ choices, shares, setup: { ...s, id: `${s.ticker}-${s.report_date}`, href: drift.setupHref(s.ticker), horizon: WINDOW_DAYS } }))
    : signals[SIGNALS.indexOf(anomaly)].map((row) => {
        const { signal: s, choices, shares } = withVol(row, vols.get(row.signal.ticker))
        return { choices, shares, setup: { ...s, id: `${s.ticker}-${s.event_date}-${s.side}`, href: `${anomaly.setupHref(s.ticker)}?side=${s.side}&event=${s.event_date}` } }
      })
  const latest = latestRun(entries.map((e) => e.setup))
  // The dots are against the index; take off the average reporting stock's own path so they match the lines.
  const average = study ? averagePath(study.curve) : []
  const averageAt = (day: number) => average.filter((p) => p.day <= day).at(-1)?.car ?? 0
  const rows = entries
    .filter((t) => (t.setup.side === "bear") === bear)
    .map(({ setup, choices, shares }): Row => {
      const slot = choices?.[kind]
      const best = typeof slot === "object" ? slot : undefined
      const stale = setup.fetched_at !== latest
      const any = choices?.any
      const signal = assessSignal({
        side: setup.side,
        daysElapsed: setup.days_elapsed,
        driftToDate: setup.drift_to_date,
        vol: vols.get(setup.ticker) ?? (typeof any === "object" ? any.legs[0].iv : null),
        reaction: reactions.get(setup.ticker),
      })
      const status: RowKind = sharesOnly ? (shares && !stale ? (shares.edge ? "edge" : "noedge") : "none") : rowKind({ best, stale })
      const why = sharesOnly
        ? "no holding period left in the study's window"
        : best && stale ? `quotes from ${shortDate.format(new Date(setup.fetched_at))} were not refreshed in the latest run` : typeof slot === "string" ? NO_TRADE[slot] : (setup.note && NO_TRADE[setup.note]) || setup.note || "no usable option quotes"
      return { setup, shares, best, fig: sharesOnly ? (shares ?? undefined) : best?.best, signal, kind: status, why: status === "none" ? why : undefined }
    })
  const byReturn = (a: Row, b: Row) => (b.fig?.expectedReturn ?? -Infinity) - (a.fig?.expectedReturn ?? -Infinity)
  const value = sortKey && SORTS[sortKey]
  const shown = rows
    .filter((r) => r.kind !== "none")
    .sort((a, b) => {
      if (!value) return RANK[a.kind] - RANK[b.kind] || (a.kind === "noedge" && !sharesOnly ? byGap(a, b) : byReturn(a, b))
      const [x, y] = [value(a), value(b)]
      if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1
      return (sortDir === "asc" ? 1 : -1) * (x - y)
    })
  const untradable = rows.filter((r) => r.kind === "none").sort((a, b) => (sortKey === "day" ? (sortDir === "asc" ? 1 : -1) * (a.setup.days_elapsed - b.setup.days_elapsed) : 0))

  const quotedAt = rows.reduce<string | null>((max, { setup: s }) => (s.spot_at && (!max || s.spot_at > max) ? s.spot_at : max), null)
  const asOf = quotedAt ?? latest
  const outdated = asOf !== null && sessionsSince(etDate.format(new Date(asOf))) > 3
  const sum = summarise(rows)
  // Option quotes are not needed, but a stale setup is no more current for shares than for options.
  const sharePassing = rows
    .filter(({ setup: s, shares }) => shares?.edge && s.fetched_at === latest)
    .sort((a, b) => b.shares!.cautiousReturn! - a.shares!.cautiousReturn!)
  // One link a stock: an anomaly can match it on more than one event.
  const sharePass = sharePassing.map((r) => r.setup).filter((s, i, all) => all.findIndex((o) => o.ticker === s.ticker) === i)
  const named = (
    <>
      {sharePass.slice(0, SHARES_NAMED).map(({ ticker, href }, i) => (
        <Fragment key={ticker}>
          {i > 0 && ", "}
          <Link href={href} className="underline hover:text-foreground">{ticker}</Link>
        </Fragment>
      ))}
      {sharePass.length > SHARES_NAMED && ` and ${sharePass.length - SHARES_NAMED} more`}
    </>
  )
  const holdDays = median(shown.filter((r) => r.kind === "edge").map((r) => r.fig!.h))
  const fifth = bear ? "Bottom-fifth" : "Top-fifth"
  const group = bear ? anomaly.bear : anomaly.bull
  const benchmark = pead ? "the average reporting stock" : "the average stock"
  const passInfo = "Expected return after costs is positive and the study's drift, at the low end of its 95% range, still covers them."
  const stats: { label: string; info: string; value: React.ReactNode }[] = [
    {
      label: "Open setups",
      info: pead
        ? `${fifth} reports (the biggest earnings ${bear ? "misses" : "beats"}) that are still inside their 60-trading-day drift window.`
        : `${group}: matches still inside the study's holding window.`,
      value: String(sum.open),
    },
    ...(sharesOnly
      ? [{ label: "Pass the cost test", info: `${passInfo} Index-hedged shares; setups not refreshed in the latest run do not count.`, value: `${sum.edge} of ${sum.open}` }]
      : [
          {
            label: "With liquid options",
            info: "Setups with at least one tradable option or spread. The rest are listed below the table.",
            value: `${sum.tested} of ${sum.open}`,
          },
          {
            label: pead ? "Qualifying setups" : "Pass the cost test",
            info: "Best trade has a positive expected return after costs, and drift alone, at the 95% low end, covers round-trip costs; out of setups with a priced trade. Shares: the same test on a hedged share position, out of all open setups, without option quotes; setups not refreshed in the latest run do not count.",
            value: (
              <>
                {sum.edge} of {sum.tested}
                <span className="block text-sm text-muted-foreground">
                  Shares: {sharePassing.length} of {sum.open}
                </span>
              </>
            ),
          },
          {
            label: "Drift needed vs expected",
            info: `Median, over setups with a priced trade, of the drift alone the best trade needs by its sell date to cover costs, against the study's expectation for those days. Need: return against the S&P 500, what the hedged trade earns. Expected: drift against ${benchmark}. For bearish setups a fall counts as positive.`,
            value:
              sum.medianNeed === null || sum.medianHave === null ? (
                DASH
              ) : (
                <>
                  {formatSignedPct(sum.medianNeed, 1)} <span className="text-sm text-muted-foreground">vs {formatSignedPct(sum.medianHave, 1)}</span>
                </>
              ),
          },
        ]),
    ...(holdDays === null
      ? []
      : [{
          label: "Median holding period",
          info: sharesOnly
            ? "Trading days from the buy date to the latest exit, over the setups that pass the cost test."
            : "The typical number of trading days between buying and the sell-on date, over only the setups with an edge.",
          value: daysLabel(holdDays),
        }]),
  ]
  const stockInfo = pead
    ? `The company and its surprise decile (${bear ? "D1 is the biggest misses, D2 the next tenth" : "D10 is the biggest beats, D9 the next tenth"}). Click a row for the full analysis.`
    : "The company and what matched it. Click a row for the full analysis."
  const dayInfo = pead
    ? "Trading days since the report, out of the 60-day window in which the drift is measured."
    : "Trading days into the study's holding window."
  const stockHead = <Th items={[{ label: "Stock", info: stockInfo }, { label: "Day", sort: sortLink("day"), info: dayInfo }]} />

  return (
    <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="font-heading text-2xl leading-snug">Today</h2>
          {asOf && (
            <span className="flex items-center gap-1 font-figure text-xs text-muted-foreground">
              {outdated ? `Demonstration data as of ${asOfDate.format(new Date(asOf))}` : quotedAt ? `Quotes ${stamp(quotedAt)} · delayed` : `Signals as of ${asOfDate.format(new Date(asOf))}`}
              <Info title="Data source" side="bottom">
                Prices come from Yahoo Finance, delayed rather than streaming. A snapshot is taken after each daily data refresh, so
                the figures can be hours old{outdated ? ", and this site is a demonstration whose data is not currently refreshed" : ""}.
              </Info>
            </span>
          )}
        </div>
        {pead ? (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            Open earnings-drift setups, each with the option trade that best expresses the signal.
            <Info title="Post-earnings drift" side="bottom">
              After a company reports earnings, its stock tends to keep drifting in the direction of the surprise for weeks. D10 is the biggest earnings beat and
              D1 the biggest miss. Each row is a stock still inside the 60-day window after its report.
            </Info>
          </p>
        ) : (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <span>
              Claim tested: {anomaly.blurb}
              {sharesOnly && " Shares only: options cannot be priced across the report."}
            </span>
            <Info title="Rule tested" side="bottom">
              {RESEARCH[anomaly.id as AnomalyId].selection} Entry: {RESEARCH[anomaly.id as AnomalyId].entry} Exit: {RESEARCH[anomaly.id as AnomalyId].exit}
            </Info>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Segmented
            label="Anomaly type"
            options={ANOMALIES.map((a) => ({
              text: `${a.name} · ${counts.get(a.id)}`,
              href: link({ type: a === drift ? undefined : a.id }),
              active: a === anomaly,
            }))}
          />
          <Segmented
            label="Direction"
            options={[
              { text: `Bullish · ${pead ? "top fifth" : anomaly.bull.toLowerCase()}`, href: link({ side: "bull" }), active: !bear },
              { text: pead ? "Bearish · bottom fifth" : anomaly.bear ? `Bearish · ${anomaly.bear.toLowerCase()}` : "Bearish", href: link({ side: "bear" }), active: bear },
            ]}
          />
          {!sharesOnly && (
            <Segmented
              label="Trade"
              options={[
                { text: "Any", href: link({ kind: "any" }), active: kind === "any" },
                { text: "Option", href: link({ kind: "option" }), active: kind === "option" },
                { text: "Debit spread", href: link({ kind: "debit" }), active: kind === "debit" },
                { text: "Credit spread", href: link({ kind: "credit" }), active: kind === "credit" },
              ]}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={CHIP}>
            Market-neutral
            <Info title="Market-neutral" side="bottom">
              S&amp;P 500 exposure is assumed hedged, so a rising market neither helps nor hurts and each return is what the drift pays after costs. The hedge
              is sized at the position&rsquo;s delta times the stock&rsquo;s beta on the index, bullish and bearish alike. Its own cost isn&rsquo;t modelled.
            </Info>
          </span>
          {pead && (
            <span className={CHIP}>
              Large-company evidence: contested
              <Info title="Large-company evidence" side="bottom">
                Whether the drift still pays in large companies is contested: Martineau (2022) finds it faded by the mid-2000s, other studies find it persists.
                Treat every row as an illustration.
              </Info>
            </span>
          )}
          <span className={CHIP}>
            Illustration, not advice
            <Info title="Illustration, not advice" side="bottom">
              Educational display of how the study&rsquo;s signal could be traded. Options can lose their whole price, and
              historical averages are not forecasts.
            </Info>
          </span>
        </div>
        {pead && (
          <p className="text-sm text-muted-foreground">
            Stocks that have reported and await their first open are on the{" "}
            <Link href="/anomalies/calendar" className="underline hover:text-foreground">calendar</Link>.
          </p>
        )}
      </header>

      {!pead && (
        <AnomalyEvidence anomaly={anomaly} results={results} side={bear ? "bear" : "bull"}>
          {rows.length > 0 && (
            <>
              <p>
                Shares: {sharePassing.length} of {sum.open} open setups pass the cost test{sharePass.length > 0 && <> ({named})</>}.
              </p>
              {!sharesOnly && (
                <p>
                  {KIND_LABEL[kind]}: {sum.edge} of {sum.tested} priced setups pass the cost test on modelled prices; the study tested share returns only.
                </p>
              )}
              <p className="text-muted-foreground">Passing the cost test does not change the verdict above.</p>
            </>
          )}
        </AnomalyEvidence>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {sharesOnly && bear
            ? "No bearish side tested: the study covers only buying ahead of a scheduled report."
            : `No open ${bear ? "bearish" : "bullish"} setups; check after the next data refresh.`}
        </p>
      ) : (
        <>
          <dl className={cn("grid grid-cols-2 gap-px overflow-clip rounded-lg border border-border bg-border [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5", TILE_COLS[stats.length])}>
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

          {pead && sum.edge === 0 && (
            <section aria-labelledby="no-edge" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-muted px-4 py-2.5 text-sm">
              <h3 id="no-edge" className="font-semibold">No qualifying setups today</h3>
              <p className="text-muted-foreground">
                {sum.tested > 0 ? "No priced option trade both earns after costs and covers them on drift alone (95% low end)" : "No open setup has a priced option trade"}
                {sharePass.length === 0 ? (
                  "; plain shares: none qualify either."
                ) : (
                  <>
                    ; qualifying with plain shares: {named}.
                  </>
                )}
              </p>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  Criteria
                  <Info title="Qualification criteria" side="bottom">
                    A setup qualifies when its best trade has a positive expected return after costs and the study&rsquo;s drift still covers the round-trip costs
                    on its own at the low end of its 95% range.
                    {sum.medianNeed !== null && sum.medianHave !== null && ` The typical trade needs ${formatSignedPct(sum.medianNeed, 1)} of drift to cover its costs against ${formatSignedPct(sum.medianHave, 1)} expected.`}{" "}
                    Plain shares are charged {formatPct(ROUND_TRIP, 2)} round trip, plus borrow on shorts.
                  </Info>
                </span>
                {sum.tested > 0 && (
                  <span className="flex items-center gap-1">
                    Sample
                    <Info title="Benchmark and sample" side="bottom">
                      Before costs, {sum.sure} of {sum.tested} setups have a drift whose 95% low end is above zero: the test of the anomaly itself; option costs
                      are the second hurdle. The sample is today&rsquo;s index members, which flatters the bullish side.
                    </Info>
                  </span>
                )}
                {sum.tested > 0 && (
                  <span className="flex items-center gap-1">
                    Benchmark
                    <Info title="Expected drift" side="bottom">
                      Covers only the days left until the sell date, against the average reporting stock in the same quarter (see{" "}
                      <Link href="/anomalies/research/earnings-drift" className="underline hover:text-foreground">Research</Link>), because today&rsquo;s S&amp;P 500
                      members beat the index by about 0.7% per 60 sessions in this sample, a survivorship effect that would not repeat.
                    </Info>
                  </span>
                )}
              </span>
            </section>
          )}

          <Panel>
            {shown.length > 0 && (sharesOnly ? (
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {stockHead}
                    <Th
                      items={[
                        { label: "Buy by", info: "The first session after the data\u2019s as-of date." },
                        { label: "Sell by", info: "The session after the report. The date shown is the latest exit, used if the report has not arrived; d = trading days to it." },
                      ]}
                    />
                    <Th className="text-right" items={[{ label: "Exp. return", title: "Expected return", sort: sortLink("ret"), info: "The study\u2019s average return from here to the exit on index-hedged shares, after costs." }]} />
                    <Th className="text-right" items={[{ label: "Lower bound", info: "The same with the drift at the low end of its 95% range." }]} />
                    <Th className="text-right" items={[{ label: "Chance", title: "Chance of profit", sort: sortLink("pop"), info: "The chance the position ends above zero after costs, from the stock\u2019s own volatility." }]} />
                    <Th className="text-right" items={[{ label: "Range", info: "10th to 90th percentile of the position\u2019s return: one outcome in ten is worse than the first number, one in ten better than the second." }]} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map(({ setup: s, shares, kind: state }) => (
                    <TableRow key={s.id} className={cn("relative", state !== "edge" && "text-muted-foreground")}>
                      <StockCell s={s} />
                      <TableCell className="font-figure">
                        <div>{shortDate.format(dateOnly(s.entry_date))}</div>
                        <div>{shortDate.format(dateOnly(shares!.exitDate))} <span className="text-muted-foreground">· {shares!.h}d</span></div>
                      </TableCell>
                      <TableCell className={cn("text-right font-figure", state === "edge" && sign(shares!.expectedReturn))}>{formatSignedPct(shares!.expectedReturn, 2)}</TableCell>
                      <TableCell className="text-right font-figure">{formatSignedPct(shares!.cautiousReturn, 2)}</TableCell>
                      <TableCell className="text-right font-figure">{formatPct(shares!.probProfit, 0)}</TableCell>
                      <TableCell className="text-right font-figure">{shares!.p10 === null ? DASH : `${formatSignedPct(shares!.p10, 0)} to ${formatSignedPct(shares!.p90, 0)}`}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {stockHead}
                    <Th
                      items={[
                        { label: "Trade", info: "The recommended trade: the best return per unit of risk among trades with liquidity of at least 40 and no sold leg in the money, over nearby strikes at every listed expiry with enough open interest and a bid-ask gap within 15% of mid." },
                        { label: "Expiry and flags", info: "A credit spread sells the nearer leg and buys a further one. The expiry keeps at least a week of life after the sell date, clear of final-week decay. Chips flag a wide market, assignment risk, an expiry past the next report, or a price moving against the signal." },
                      ]}
                    />
                    <Th
                      items={[
                        { label: "Buy by", info: "The first session after the data\u2019s as-of date. The model prices the trade as bought then, at the estimated fill rather than the full ask." },
                        { label: "Sell on", info: "The holding period (d = trading days held) with the best return per unit of risk: growth per session at the best size for a moderately cautious investor, penalising rare large losses. Never past the session before the next report. No edge: no hold both earns after costs and covers them on drift alone (95% low end)." },
                      ]}
                    />
                    <Th className="text-right" items={[{ label: "Cost", info: `Net amount per share times 100, since one contract covers 100 shares, at the estimated fill: each leg at its mid price plus ${SPREAD} of its half-spread against you. A debit is the cost; a credit (shown with cr) is money received.` }]} />
                    <Th className="text-right" items={[{ label: "Exp. return", title: "Expected return", sort: sortLink("ret"), info: `Average return on capital at risk (debit, or width minus credit) if sold on the sell date. Assumes realised volatility ${formatPct(DEFAULTS.rvRatio, 0)} of the option's implied (single-stock average), unchanged IV, ${SPREAD} of the bid-ask gap paid each way (Muravyev & Pearson 2020), the study's drift as measured, market-neutral on both sides. A model, not a forecast.` }]} />
                    <Th className="text-right" items={[{ label: "Drift needed", sort: sortLink("gap"), info: "The stock's abnormal return against the S&P 500 by the sell date at which drift alone just covers round-trip costs, with the study's expectation for the same days underneath. For bearish setups a fall counts as positive." }]} />
                    <Th className="text-right" items={[{ label: "Chance", title: "Chance of profit", sort: sortLink("pop"), info: "The share of modelled outcomes in which the trade sells for more than it cost." }]} />
                    <Th className="text-right" items={[{ label: "Range", info: "The 10th to 90th percentile of the return on capital at risk: one outcome in ten is worse than the first number, one in ten better than the second." }]} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map(({ setup: s, best, kind: state, signal }) => {
                    const r = best!.best
                    const edge = state === "edge"
                    const gap = driftGap(s.side, best!)
                    return (
                      <TableRow key={s.id} className={cn("relative", !edge && "text-muted-foreground")}>
                        <StockCell s={s} />
                        <TableCell className="min-w-44 whitespace-normal">
                          {legsLabel(best!.legs)}
                          <div className="text-xs text-muted-foreground">exp {expiryDate.format(dateOnly(best!.expiry))}</div>
                          <Notes flags={r.flags} signal={signal} />
                        </TableCell>
                        <TableCell className="font-figure">
                          <div>{shortDate.format(dateOnly(s.entry_date))}</div>
                          {edge ? (
                            <div>
                              {shortDate.format(dateOnly(r.exitDate))} <span className="text-muted-foreground">· {r.h}d</span>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              No edge
                              <Info title="No edge" side="bottom" className="relative z-10">
                                {r.expectedReturn > 0
                                  ? best!.cautiousDriftReturn === null
                                    ? "The drift has no confidence interval for this setup yet, so its trade is not recommended."
                                    : `The best trade is expected to make ${formatSignedPct(r.expectedReturn, 1)} after costs, but the drift alone, at the cautious end of its 95% range, earns ${formatSignedPct(best!.cautiousDriftReturn, 1)} after costs.`
                                  : "The least-bad structure is still shown, but every combination of expiry, strikes and holding period is expected to lose after costs."}
                                {gap && ` To cover its costs the drift must be ${formatSignedPct(gap.need, 1)} by the sell date; the study expects ${formatSignedPct(gap.have, 1)}.`}
                              </Info>
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-figure">
                          {r.entryCost < 0 ? `$${Math.round(-r.entryCost * 100).toLocaleString("en-US")} cr` : `$${Math.round(r.entryCost * 100).toLocaleString("en-US")}`}
                        </TableCell>
                        <TableCell className={cn("text-right font-figure", edge && sign(r.expectedReturn))}>{formatSignedPct(r.expectedReturn, 1)}</TableCell>
                        <TableCell className="text-right font-figure">
                          {gap ? formatSignedPct(gap.need, 1) : <span className="text-muted-foreground">none in ±50%</span>}
                          <div className="text-xs text-muted-foreground">study {formatSignedPct(sided(s.side, best!.studyDrift), 1)}</div>
                        </TableCell>
                        <TableCell className="text-right font-figure">{formatPct(r.probProfit, 0)}</TableCell>
                        <TableCell className="text-right font-figure">{formatSignedPct(r.p10, 0)} to {formatSignedPct(r.p90, 0)}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            ))}
            {untradable.length > 0 && (
              <details open={shown.length === 0} className={cn(shown.length > 0 && "border-t border-border")}>
                <summary className="cursor-pointer px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground">{pead ? "No tradable trade" : sharesOnly ? "Not assessed" : "No option trade"} ({untradable.length})</summary>
                <Table className="[&_td]:px-2 [&_th]:px-2">
                  <TableBody>
                    {untradable.map(({ setup: s, why }) => (
                      <TableRow key={s.id} className="relative text-muted-foreground">
                        <StockCell s={s} />
                        <TableCell className="w-full whitespace-normal">{why}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </details>
            )}
          </Panel>
        </>
      )}

      {study && (
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Earnings drift: open setups against the average path
              <Info title="Open setups against the average path" side="bottom">
                Lines: average move of the biggest beats and misses after reporting, against the average reporting stock; the shaded zone is the first
                reaction, the rest the slow drift. Dots: stocks that reported in the last 60 sessions, by days since the report and return so far, same benchmark. Above its line means
                ahead of the average.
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
                car: r.reaction + (r.drift_to_date ?? 0) - averageAt(r.days_elapsed),
                group: r.decile >= 9 ? "top" : "bottom",
                detail: `Surprise ${formatSignedPctFine(r.surprise, 2)} of price · ${r.decile >= 9 ? "top" : "bottom"} fifth`,
              }))}
              xLabel="Trading days since the report"
              yLabel="return vs the average reporting stock"
            />
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
