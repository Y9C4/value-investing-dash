import Link from "next/link"
import { Fragment } from "react"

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
import { averagePath, fifthPaths } from "@/lib/drift-paths"
import { assessSignal, type Signal } from "@/lib/drift-signal"
import { DASH, formatPct, formatSignedPct, formatSignedPctFine } from "@/lib/format"
import { daysLabel, FLAG_INFO, latestRun, legsLabel, type Choice, type TodaySetup } from "@/lib/drift-setups"
import { driftGap, median, rowKind, sided, summarise, type RowKind } from "@/lib/drift-today"
import { addSessions, DEFAULTS } from "@/lib/option-lab"
import { ROUND_TRIP, type ShareTrade } from "@/lib/shares"
import { loadUniverse } from "@/lib/universe"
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

type Search = { side?: string | string[]; kind?: string | string[]; type?: string | string[]; sort?: string | string[]; dir?: string | string[] }

const expiryDate = fmt({ day: "numeric", month: "short", year: "2-digit" })

const NO_TRADE: Record<string, string> = {
  "thin quotes": "quotes too wide or too thinly traded",
  "assignment risk": "assignment risk: a sold leg is already in the money",
  "no listed expiry in range": "no listed options expire in range",
  "no quoted strikes": "no option strikes are quoted",
}

type Row = { setup: TodaySetup["setup"]; shares: ShareTrade | null; kind: RowKind; best?: Choice; signal: Signal; why?: string }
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
  ret: (r: Row) => r.best?.best.expectedReturn,
  pop: (r: Row) => r.best?.best.probProfit,
  gap: gapOf,
  day: (r: Row) => r.setup.days_elapsed,
}
type SortKey = keyof typeof SORTS
const ASC_FIRST: SortKey[] = ["day", "gap"]

const SPREAD = formatPct(DEFAULTS.spreadFraction, 0)
// How many setups that qualify with plain shares are named under "No qualifying setups".
const SHARES_NAMED = 5
const TILE_COLS: Record<number, string> = {
  4: "sm:grid-cols-4",
  5: "sm:grid-cols-3 xl:grid-cols-5 max-xl:[&>div:last-child]:col-span-2",
}

const LEGEND = [
  ["Day x / 60", "Trading days since the report, out of the 60-day window in which the drift is measured."],
  ["Buy by", "The first session after the data's as-of date. The model buys then, at the estimated fill."],
  ["Sell on", "The planned exit date and days held: the holding period with the best return for its risk. No edge means no holding period earns after costs, or its drift alone, at the low end of its 95% range, does not cover them."],
  ["Cost", `The estimated fill: each leg at its mid price plus ${SPREAD} of its half-spread, per contract. A credit (cr) is money received.`],
  ["Exp. return", `The model's average return on the money at risk by the sell date, after paying ${SPREAD} of the quoted bid-ask gap in and out. An average over modelled outcomes, not a forecast.`],
  ["Drift needed", "The stock's return against the S&P 500 by the sell date at which the drift alone just covers the trade's round-trip costs, with what the study expects underneath."],
  ["Chance", "The model's chance that the trade sells for more than it cost."],
  ["Range", "The 10th to 90th percentile outcome: one in ten does worse than the first figure, one in ten better than the second."],
  ["Spans next earnings", "The option outlives the next report (its date is estimated), so its implied volatility includes a jump premium the model does not price separately."],
]

const etDate = fmt({}, "en-CA")
const asOfDate = fmt({ day: "numeric", month: "short", year: "numeric" })

/** Whole sessions between a quote date and today, counted only up to 4. */
const sessionsSince = (iso: string) => {
  const today = etDate.format(new Date())
  let n = 0
  while (n < 4 && addSessions(iso, n + 1) <= today) n++
  return n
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

function Th({ label, title, info, className, sort }: { label: string; title?: string; info: React.ReactNode; className?: string; sort?: { href: string; dir?: "asc" | "desc" } }) {
  return (
    <TableHead className={className} aria-sort={sort ? (sort.dir === "asc" ? "ascending" : sort.dir === "desc" ? "descending" : "none") : undefined}>
      <span className={cn("inline-flex items-center gap-1", className?.includes("text-right") && "justify-end")}>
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
    </TableHead>
  )
}

function StockCell({ s }: { s: TodaySetup["setup"] }) {
  return (
    <TableCell>
      <Link href={drift.setupHref(s.ticker)} className="font-medium text-foreground after:absolute after:inset-0 hover:underline">
        {s.ticker}
      </Link>
      <span className="ml-2 rounded border border-border px-1 text-xs text-muted-foreground">D{s.decile}</span>
    </TableCell>
  )
}

function DayCell({ days }: { days: number }) {
  return (
    <TableCell>
      <span className="font-figure">{days} / {WINDOW_DAYS}</span>
      <div
        role="progressbar"
        aria-label="Progress through the drift window"
        aria-valuemin={0}
        aria-valuemax={WINDOW_DAYS}
        aria-valuenow={days}
        className="mt-1 h-1 w-16 rounded-full bg-border"
      >
        <div className="h-full rounded-full bg-muted-foreground" style={{ width: `${(days / WINDOW_DAYS) * 100}%` }} />
      </div>
    </TableCell>
  )
}

/** The trade's flags and the signal's warnings as chips, with their explanations behind one info trigger. */
function Notes({ flags, signal }: { flags: string[]; signal: Signal }) {
  const notes = [...flags.map((f) => ({ label: f, detail: FLAG_INFO[f] })), ...signal.warnings]
  if (!notes.length) return null
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {notes.map((n) => (
        <span key={n.label} className="rounded border border-border px-1 text-[10px] text-overvalued">{n.label}</span>
      ))}
      <Info title={notes.map((n) => n.label).join(" and ")} side="bottom" className="relative z-10 text-overvalued">
        {notes.map((n) => `${n.label[0].toUpperCase()}${n.label.slice(1)}: ${n.detail}`).join(" ")}
      </Info>
    </div>
  )
}

export default async function DriftTradesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams
  const bear = query.side === "bear"
  const kind = query.kind === "option" || query.kind === "debit" || query.kind === "credit" ? query.kind : "any"
  // Every setup is earnings drift for now, so the chip is the only type to filter on.
  const type = ANOMALIES.find((a) => a.id === query.type)?.id
  const sortKey = typeof query.sort === "string" && query.sort in SORTS ? (query.sort as SortKey) : undefined
  const sortDir: "asc" | "desc" = query.dir === "asc" || query.dir === "desc" ? query.dir : sortKey && ASC_FIRST.includes(sortKey) ? "asc" : "desc"
  const link = (over: Record<string, string | undefined>) => {
    const q = { side: bear ? "bear" : "bull", kind, type, sort: sortKey, dir: sortKey && sortDir, ...over }
    return `?${new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v ? [[k, v]] : [])))}`
  }
  const sortLink = (key: SortKey) => {
    const active = sortKey === key
    const flip = sortDir === "asc" ? "desc" : "asc"
    return { href: link({ sort: key, dir: active ? flip : ASC_FIRST.includes(key) ? "asc" : "desc" }), dir: active ? sortDir : undefined }
  }

  const [all, study, recent, universe] = await Promise.all([loadTodaySetups(), loadDriftStudy(), loadDriftRecent(), loadUniverse().catch(() => null)])
  const latest = latestRun(all.map((t) => t.setup))
  const vols = new Map(universe?.stocks.map((st) => [st.ticker, st.volatility]))
  const reactions = new Map(recent.map((r) => [r.ticker, r.reaction]))
  // The dots are against the index; take off the average reporting stock's own path so they match the lines.
  const average = study ? averagePath(study.curve) : []
  const averageAt = (day: number) => average.filter((p) => p.day <= day).at(-1)?.car ?? 0
  const rows = all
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
      const status = rowKind({ best, stale })
      const why = best && stale ? `quotes from ${shortDate.format(new Date(setup.fetched_at))} were not refreshed in the latest run` : typeof slot === "string" ? NO_TRADE[slot] : (setup.note && NO_TRADE[setup.note]) || setup.note || "no usable option quotes"
      return { setup, shares, best, signal, kind: status, why: status === "none" ? why : undefined }
    })
  const byReturn = (a: Row, b: Row) => (b.best?.best.expectedReturn ?? -Infinity) - (a.best?.best.expectedReturn ?? -Infinity)
  const value = sortKey && SORTS[sortKey]
  const shown = rows
    .filter((r) => r.kind !== "none")
    .sort((a, b) => {
      if (!value) return RANK[a.kind] - RANK[b.kind] || (a.kind === "noedge" ? byGap(a, b) : byReturn(a, b))
      const [x, y] = [value(a), value(b)]
      if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1
      return (sortDir === "asc" ? 1 : -1) * (x - y)
    })
  const untradable = rows.filter((r) => r.kind === "none").sort((a, b) => (sortKey === "day" ? (sortDir === "asc" ? 1 : -1) * (a.setup.days_elapsed - b.setup.days_elapsed) : 0))

  const quotedAt = rows.reduce<string | null>((max, { setup: s }) => (s.spot_at && (!max || s.spot_at > max) ? s.spot_at : max), null)
  const outdated = quotedAt !== null && sessionsSince(etDate.format(new Date(quotedAt))) > 3
  const sum = summarise(rows)
  // Option quotes are not needed, but a stale setup is no more current for shares than for options.
  const sharePass = rows
    .flatMap(({ setup: s, shares }) => (shares?.edge && s.fetched_at === latest ? [{ ticker: s.ticker, low: shares.cautiousReturn! }] : []))
    .sort((a, b) => b.low - a.low)
  const holdDays = median(shown.filter((r) => r.kind === "edge").map((r) => r.best!.best.h))
  const fifth = bear ? "Bottom-fifth" : "Top-fifth"
  const stats: { label: string; info: string; value: React.ReactNode }[] = [
    {
      label: "Open setups",
      info: `${fifth} reports (the biggest earnings ${bear ? "misses" : "beats"}) that are still inside their 60-trading-day drift window.`,
      value: String(sum.open),
    },
    {
      label: "With liquid options",
      info: "Setups with at least one tradable option or spread. The rest are in the 'No tradable trade' list below the table.",
      value: `${sum.tested} of ${sum.open}`,
    },
    {
      label: "Qualifying setups",
      info: "Setups whose best trade has a positive expected return after costs, and whose drift on its own, at the low end of its 95% range, still covers the round-trip costs. Out of those with a priced trade. Shares: the same test on a hedged share position, out of all open setups; no option quotes are needed, and setups not refreshed in the latest run do not count.",
      value: (
        <>
          {sum.edge} of {sum.tested}
          <span className="block text-sm text-muted-foreground">
            Shares: {sharePass.length} of {sum.open}
          </span>
        </>
      ),
    },
    {
      label: "Drift needed vs expected",
      info: `The median, over setups with a priced trade, of the drift the best trade needs by its sell date for the drift alone to cover its costs, against the drift the study expects over the same days. The need is the stock's return against the S&P 500, what the hedged trade earns; the expectation is the study's drift against the average reporting stock. For a bearish setup a fall counts as positive.`,
      value:
        sum.medianNeed === null || sum.medianHave === null ? (
          DASH
        ) : (
          <>
            {formatSignedPct(sum.medianNeed, 1)} <span className="text-sm text-muted-foreground">vs {formatSignedPct(sum.medianHave, 1)}</span>
          </>
        ),
    },
    ...(holdDays === null
      ? []
      : [{
          label: "Median holding period",
          info: "The typical number of trading days between buying and the sell-on date, over only the setups with an edge.",
          value: daysLabel(holdDays),
        }]),
  ]

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <header className="flex flex-col gap-3">
        <h2 className="font-heading text-2xl leading-snug">Today</h2>
        <div className="flex max-w-3xl flex-col gap-1.5 text-sm text-muted-foreground">
          <p>
            After a company reports earnings, its stock tends to keep drifting in the direction of the surprise for weeks: post-earnings drift. D10 is the biggest earnings
            beat and D1 the biggest miss. Each row is a stock still inside the 60-day window after its report, with the option trade that best expresses that view.
          </p>
          <p className="text-xs">
            Whether the drift still pays in large companies is contested: Martineau (2022) finds it faded by the mid-2000s, other studies find it persists. Treat every row as an illustration.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Segmented
            label="Anomaly type"
            options={ANOMALIES.map((a) => ({
              text: `${a.name} · ${all.length}`,
              href: link({ type: type === a.id ? undefined : a.id }),
              active: !type || type === a.id,
            }))}
          />
          <Segmented
            label="Direction"
            options={[
              { text: "Bullish · top fifth", href: link({ side: "bull" }), active: !bear },
              { text: "Bearish · bottom fifth", href: link({ side: "bear" }), active: bear },
            ]}
          />
          <Segmented
            label="Trade"
            options={[
              { text: "Any", href: link({ kind: "any" }), active: kind === "any" },
              { text: "Option", href: link({ kind: "option" }), active: kind === "option" },
              { text: "Debit spread", href: link({ kind: "debit" }), active: kind === "debit" },
              { text: "Credit spread", href: link({ kind: "credit" }), active: kind === "credit" },
            ]}
          />
          {quotedAt && (
            <span className="flex items-center gap-1 font-figure text-xs text-muted-foreground">
              {outdated ? `Demonstration data as of ${asOfDate.format(new Date(quotedAt))}` : `Quotes ${stamp(quotedAt)} · delayed`}
              <Info title="Quote source" side="bottom">
                Prices come from Yahoo Finance, delayed rather than streaming. A snapshot is taken after each daily data refresh, so
                the figures can be hours old{outdated ? ", and this site is a demonstration whose data is not currently refreshed" : ""}.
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
        </div>
        <p className="flex max-w-3xl items-start gap-1 text-xs text-muted-foreground">
          <span>
            <span className="font-medium text-foreground">Market-neutral:</span> S&amp;P 500 exposure is assumed hedged, so a rising market neither helps nor hurts and each return is what the drift pays after costs.
          </span>
          <Info title="Market-neutral" side="bottom">
            The hedge is sized at the position&rsquo;s delta times the stock&rsquo;s beta on the index, on both the bullish and the bearish side. The hedge&rsquo;s own cost isn&rsquo;t modelled.
          </Info>
        </p>
      </header>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No setups of this kind are open right now. Check back after the next data refresh.</p>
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

          {sum.tested > 0 && sum.edge === 0 && (
            <section aria-labelledby="no-edge" className="flex max-w-3xl flex-col gap-1.5 rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
              <h3 id="no-edge" className="flex items-center gap-1 font-medium text-foreground">
                No qualifying setups today
                <Info title="Qualification criteria" side="bottom">
                  <span className="block">
                    A setup qualifies when its best trade has a positive expected return after costs and the study&rsquo;s drift still covers the round-trip costs on its own at the low end of its 95% range.
                    {sum.medianNeed !== null && sum.medianHave !== null && ` The typical trade needs ${formatSignedPct(sum.medianNeed, 1)} of drift to cover its costs against ${formatSignedPct(sum.medianHave, 1)} expected.`}
                  </span>
                  <span className="mt-2 block">Plain shares are charged {formatPct(ROUND_TRIP, 2)} round trip, plus borrow on shorts.</span>
                  <span className="mt-2 block">
                    Before any trading cost, {sum.sure} of {sum.tested} setups have a drift whose 95% low end is above zero, which is the test of the anomaly itself (the sample is today&rsquo;s index members, which flatters the bullish side); the option costs are the second hurdle.
                    The expected drift covers only the days left until the sell date. It is measured against the average reporting stock in the same quarter, as on the{" "}
                    <Link href="/anomalies/research/earnings-drift" className="underline hover:text-foreground">Research page</Link>, because today&rsquo;s S&amp;P 500 members beat the index by about 0.7% per 60 sessions in this sample, a survivorship effect that would not repeat.
                  </span>
                </Info>
              </h3>
              <p>
                {sharePass.length === 0 ? (
                  "Plain shares: none qualify either."
                ) : (
                  <>
                    Qualifying with plain shares:{" "}
                    {sharePass.slice(0, SHARES_NAMED).map(({ ticker }, i) => (
                      <Fragment key={ticker}>
                        {i > 0 && ", "}
                        <Link href={drift.setupHref(ticker)} className="underline hover:text-foreground">{ticker}</Link>
                      </Fragment>
                    ))}
                    {sharePass.length > SHARES_NAMED && ` and ${sharePass.length - SHARES_NAMED} more`}.
                  </>
                )}
              </p>
            </section>
          )}

          <details className="text-sm">
            <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">How to read the table</summary>
            <dl className="mt-2 grid max-w-3xl gap-x-6 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-[max-content_1fr]">
              {LEGEND.map(([term, text]) => (
                <Fragment key={term}>
                  <dt className="font-medium text-foreground">{term}</dt>
                  <dd>{text}</dd>
                </Fragment>
              ))}
            </dl>
          </details>

          <Panel>
            <div className="overflow-x-auto">
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <Th label="Stock" info={`The company and its surprise decile (${bear ? "D1 is the biggest misses, D2 the next tenth" : "D10 is the biggest beats, D9 the next tenth"}). Click a row for the full analysis.`} />
                    <Th label="Day" sort={sortLink("day")} info="Trading days since the report, out of the 60-day drift window." />
                    <Th label="Buy by" info="The first session after the data's as-of date. The model prices the trade as bought then, at the estimated fill rather than the full ask." />
                    <Th label="Sell on" info="The holding period with the best return per unit of risk: growth per session at the best position size for a moderately cautious investor, which penalises a rare large loss. The number is trading days held. It is never later than the session before the next report. No edge means no holding period earns after costs, or its drift alone, at the low end of its 95% range, does not cover them." />
                    <Th label="Trade" info="The recommended trade for this setup: the best return per unit of risk among trades with liquidity of at least 40 and no sold leg in the money, from nearby strikes at every listed expiry with enough open interest and a bid-ask gap within 15% of the mid price. A credit spread sells the nearer leg and buys a further one. The second line is the expiry; the model keeps at least a week of life after the sell date, clear of the final-week decay. Chips flag a wide market, assignment risk, an expiry past the next report, or a price moving against the signal." />
                    <Th label="Cost" className="text-right" info={`Net amount per share times 100, since one contract covers 100 shares, at the estimated fill: each leg at its mid price plus ${SPREAD} of its half-spread against you. A debit is the cost; a credit (shown with cr) is money received.`} />
                    <Th label="Exp. return" title="Expected return" className="text-right" sort={sortLink("ret")} info={`Average return on capital at risk (the debit, or for a credit spread the strike width minus the credit) if sold on the sell-on date. The model assumes realised volatility is ${formatPct(DEFAULTS.rvRatio, 0)} of the traded option's own implied volatility (the single-stock average), implied volatility unchanged, ${SPREAD} of the quoted bid-ask gap paid each way (Muravyev & Pearson 2020), the study's drift as measured, and the trade market-neutral on both sides. A model, not a forecast.`} />
                    <Th label="Drift needed" className="text-right" sort={sortLink("gap")} info="The stock's abnormal return against the S&P 500 by the sell date at which the drift alone just covers the round-trip costs, against what the study expects over the same days. For a bearish setup a fall counts as positive." />
                    <Th label="Chance" title="Chance of profit" className="text-right" sort={sortLink("pop")} info="The share of modelled outcomes in which the trade sells for more than it cost." />
                    <Th label="Range" className="text-right" info="The 10th to 90th percentile of the return on capital at risk: one outcome in ten is worse than the first number, one in ten better than the second." />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map(({ setup: s, best, kind: state, signal }) => {
                    const r = best!.best
                    const edge = state === "edge"
                    const gap = driftGap(s.side, best!)
                    return (
                      <TableRow key={`${s.ticker}-${s.report_date}`} className={cn("relative", !edge && "text-muted-foreground")}>
                        <StockCell s={s} />
                        <DayCell days={s.days_elapsed} />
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
                                  ? best!.cautiousDriftReturn === null
                                    ? "The drift has no confidence interval for this setup yet, so its trade is not recommended."
                                    : `The best trade is expected to make ${formatSignedPct(r.expectedReturn, 1)} after costs, but the drift alone, at the cautious end of its 95% range, earns ${formatSignedPct(best!.cautiousDriftReturn, 1)} after costs.`
                                  : "The least-bad structure is still shown, but every combination of expiry, strikes and holding period is expected to lose after costs."}
                                {gap && ` To cover its costs the drift must be ${formatSignedPct(gap.need, 1)} by the sell date; the study expects ${formatSignedPct(gap.have, 1)}.`}
                              </Info>
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="min-w-44 whitespace-normal">
                          {legsLabel(best!.legs)}
                          <div className="text-xs text-muted-foreground">exp {expiryDate.format(dateOnly(best!.expiry))}</div>
                          <Notes flags={r.flags} signal={signal} />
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
            </div>
            {untradable.length > 0 && (
              <details className="border-t border-border">
                <summary className="cursor-pointer px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground">No tradable trade ({untradable.length})</summary>
                <Table className="[&_td]:px-2 [&_th]:px-2">
                  <TableBody>
                    {untradable.map(({ setup: s, why }) => (
                      <TableRow key={`${s.ticker}-${s.report_date}`} className="relative text-muted-foreground">
                        <StockCell s={s} />
                        <DayCell days={s.days_elapsed} />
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
        <section aria-labelledby="drift-context" className="flex flex-col gap-3">
          <h3 id="drift-context" className="font-heading text-xl leading-snug">Earnings drift context</h3>
          <Panel>
            <PanelHeader>
              <PanelTitle>
                Who is drifting now
                <Info title="Who is drifting now" side="bottom">
                  Lines show how the biggest beats and misses moved on average after reporting, against the average
                  reporting stock; the shaded zone is the first reaction, the rest is the slow drift. Each dot is a stock that
                  reported in the last 60 sessions, placed by days since its report and its return so far, also against the
                  average reporting stock. Dots above their line are ahead of the average.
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
        </section>
      )}
    </div>
  )
}
