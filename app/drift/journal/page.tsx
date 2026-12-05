import Link from "next/link"

import { DriftTabs } from "@/components/drift-tabs"
import { Info } from "@/components/info"
import { JournalForm } from "@/components/journal-form"
import { ExpectedVsRealised, type ReturnDot } from "@/components/journal-charts"
import { signClass, todayIso, tradeLabel } from "@/components/journal-format"
import { fmtDate, usd } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { loadCalibration, loadJournal, loadJournalMarks, type DriftCalibrationRow, type DriftJournalMark } from "@/lib/drift"
import { daysBetween, pnlToDate } from "@/lib/journal-greeks"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { isDataPageEnabled } from "@/lib/market-data-service"
import { addSessions, DEFAULTS } from "@/lib/option-lab"
import { cn } from "@/lib/utils"

export const metadata = {
  title: "Drift trade journal",
  description: "Paper trades from the live setups page and trades logged by hand, marked to market daily against what the model expected.",
}

const IV_BUCKETS = ["0", "1", "2-3", "4-7", "8-14", "15-30", "31+"]
const bucketLabel = (b: string) => (b === "0" || b === "1" ? `Day ${b}` : `Days ${b}`)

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

function Calibration({ rows }: { rows: DriftCalibrationRow[] }) {
  const ratio = rows.find((r) => r.metric === "rv_iv_ratio")
  const changes = IV_BUCKETS.flatMap((b) => rows.find((r) => r.metric === "iv_change" && r.bucket === b) ?? [])
  const collecting = !ratio?.n && changes.every((c) => !c.n)
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Calibration
          <Info title="Calibration" side="bottom">
            Checks the model&rsquo;s two volatility assumptions against what the market then did, from the daily at-the-money implied volatility the snapshot keeps. Realised over implied is the stock&rsquo;s volatility over the next 20 sessions divided by the implied volatility at 20 to 60 days to expiry. IV change is the median day-over-day move in that implied volatility, in vol points, by days since the report.
          </Info>
        </PanelTitle>
        <PanelMeta>{collecting ? "collecting since 5 Dec 2026" : "median, with sample size"}</PanelMeta>
      </PanelHeader>
      {collecting ? (
        <PanelBody className="text-sm text-muted-foreground">
          Collecting since 5 Dec 2026. The numbers appear after 20 sessions of history.
        </PanelBody>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Measure</TableHead>
                <TableHead className="text-right">n</TableHead>
                <TableHead className="text-right">Median</TableHead>
                <TableHead className="text-right">Model assumes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Realised / implied volatility</TableCell>
                <TableCell className="text-right font-figure text-muted-foreground">{ratio?.n ?? 0}</TableCell>
                <TableCell className="text-right font-figure">{ratio?.median == null ? DASH : ratio.median.toFixed(2)}</TableCell>
                <TableCell className="text-right font-figure text-muted-foreground">{DEFAULTS.rvRatio.toFixed(2)}</TableCell>
              </TableRow>
              {changes.map((c) => (
                <TableRow key={c.bucket}>
                  <TableCell>IV change, {bucketLabel(c.bucket).toLowerCase()} after the report</TableCell>
                  <TableCell className="text-right font-figure text-muted-foreground">{c.n}</TableCell>
                  <TableCell className="text-right font-figure">{c.median == null ? DASH : `${c.median > 0 ? "+" : ""}${(c.median * 100).toFixed(1)} pts`}</TableCell>
                  <TableCell className="text-right font-figure text-muted-foreground">{DEFAULTS.ivShift > 0 ? "+" : ""}{DEFAULTS.ivShift} pts</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Panel>
  )
}

export default async function DriftJournalPage() {
  const [rows, allMarks, calibration] = await Promise.all([loadJournal(), loadJournalMarks(), loadCalibration()])
  const latest = new Map<number, DriftJournalMark>()
  for (const m of allMarks) latest.set(m.journal_id, m)
  const today = todayIso()

  const items = rows.map((row) => {
    const mark = latest.get(row.id)
    const end = row.closed_on ?? today
    return { row, pnl: pnlToDate(row, mark), days: Math.max(0, daysBetween(row.opened_on, end)) }
  })
  const open = items.filter((i) => i.row.status === "open")
  const closed = items.filter((i) => i.row.status === "closed")
  const sum = (xs: typeof items) => xs.reduce((s, i) => s + (i.pnl?.dollars ?? 0), 0)
  const wins = closed.filter((i) => (i.pnl?.dollars ?? 0) > 0).length
  const marked = open.filter((i) => i.pnl).length

  const dots: ReturnDot[] = items.flatMap(({ row, pnl }) =>
    pnl?.returnPct != null && row.expected_return != null
      ? [{ id: row.id, label: `${row.ticker} ${row.structure}`, expected: row.expected_return, realised: pnl.returnPct, detail: row.status === "closed" ? "closed" : "open, at the latest mark" }]
      : []
  )

  const stats = [
    { label: "Open trades", info: "Trades still held to their planned exit or the session before the next report.", value: String(open.length) },
    { label: "Closed trades", info: "Trades that reached their planned exit or the next report and were closed at the bid and ask.", value: String(closed.length) },
    { label: "Realised P&L", info: "Dollars across closed trades, at the fills the paper ledger assumes, before commissions.", value: closed.length ? usd(sum(closed)) : DASH, tone: closed.length ? sum(closed) : 0 },
    { label: "Unrealised P&L", info: "Dollars across open trades at the latest mark's mid price, which is better than a real exit would get.", value: marked ? usd(sum(open)) : DASH, tone: marked ? sum(open) : 0 },
    { label: "Hit rate", info: "The share of closed trades with a profit.", value: closed.length ? formatPct(wins / closed.length, 0) : DASH },
  ]

  return (
    <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
      <DriftTabs active="journal" />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">Drift trade journal</h2>
        <span className="flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">
          Illustration, not advice
          <Info title="Illustration, not advice" side="bottom">
            Paper trades the live setups page recommended, filled at the ask and bid and marked from delayed Yahoo quotes. Not a record of real fills.
          </Info>
        </span>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-clip rounded-lg border border-border bg-border lg:grid-cols-5 [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5 max-lg:[&>div:last-child]:col-span-2">
        {stats.map(({ label, info, value, tone }) => (
          <div key={label}>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              {label}
              <Info title={label} side="bottom">{info}</Info>
            </dt>
            <dd className={cn("font-figure text-xl", signClass(tone ?? 0))}>{value}</dd>
          </div>
        ))}
      </dl>

      {isDataPageEnabled() && <JournalForm />}

      <Panel>
        <PanelHeader>
          <PanelTitle>
            Expected vs realised
            <Info title="Expected vs realised" side="bottom">
              Each dot is a trade. Across is the return the model expected at entry, up is the return so far, both on capital at risk. Open trades are at the latest mark&rsquo;s mid and are still moving. Dots on the dashed line did what the model expected.
            </Info>
          </PanelTitle>
          <PanelMeta>return on capital at risk</PanelMeta>
        </PanelHeader>
        <PanelBody>
          {dots.length ? (
            <ExpectedVsRealised dots={dots} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {rows.length
                ? `No marks yet. The first mark is expected after the next trading day's run, ${fmtDate(addSessions(today, 1))}.`
                : "No trades yet."}
            </p>
          )}
        </PanelBody>
      </Panel>

      <Panel>
        {rows.length === 0 ? (
          <PanelBody className="text-sm text-muted-foreground">No trades yet. Paper trades appear after the next daily run.</PanelBody>
        ) : (
          <div className="overflow-x-auto">
            <Table className="[&_td]:px-2 [&_th]:px-2">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <Th label="Stock" info="Paper trades come from the live setups page; manual ones you logged yourself. Click a row for the write-up." />
                  <TableHead>Side</TableHead>
                  <TableHead>Trade</TableHead>
                  <TableHead>Opened</TableHead>
                  <Th label="Planned exit" info="When the trade is due to close, never later than the session before the next report." />
                  <Th label="Expected" className="text-right" info="The model's average return on capital at risk at entry, if held to the planned exit." />
                  <Th label="P&L to date" className="text-right" info="Realised when closed, otherwise at the latest mark's mid. A dash means no mark yet." />
                  <Th label="Days held" className="text-right" info="Calendar days from opening to the close, or to today while open." />
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map(({ row, pnl, days }) => (
                  <TableRow key={row.id} className="relative">
                    <TableCell>
                      <Link href={`/drift/journal/${row.id}`} className="font-medium text-foreground after:absolute after:inset-0 hover:underline">
                        {row.ticker}
                      </Link>
                      <span className="ml-2 rounded border border-border px-1 text-xs text-muted-foreground">{row.source}</span>
                    </TableCell>
                    <TableCell className="capitalize">{row.side === "bull" ? "Bullish" : "Bearish"}</TableCell>
                    <TableCell className="min-w-44 whitespace-normal">{tradeLabel(row)}</TableCell>
                    <TableCell className="font-figure">{fmtDate(row.opened_on)}</TableCell>
                    <TableCell className="font-figure">{row.planned_exit ? fmtDate(row.planned_exit) : DASH}</TableCell>
                    <TableCell className="text-right font-figure">{row.expected_return == null ? DASH : formatSignedPct(row.expected_return, 1)}</TableCell>
                    <TableCell className={cn("text-right font-figure", pnl && signClass(pnl.dollars))}>
                      {pnl ? <>{usd(pnl.dollars)}{pnl.returnPct != null && <span className="text-xs"> ({formatSignedPct(pnl.returnPct, 0)})</span>}</> : DASH}
                    </TableCell>
                    <TableCell className="text-right font-figure">{days}</TableCell>
                    <TableCell>{row.status === "open" ? "Open" : "Closed"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      <Calibration rows={calibration} />
    </div>
  )
}
