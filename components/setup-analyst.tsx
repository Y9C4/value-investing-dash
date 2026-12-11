"use client"

import { useId, useMemo, useState } from "react"
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts"

import { ChainHeatmap } from "@/components/chain-heatmap"
import { Info } from "@/components/info"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Segmented } from "@/components/segmented"
import { SmileTerm } from "@/components/smile-term"
import { TradePayoff } from "@/components/trade-payoff"
import { TradePlan } from "@/components/trade-plan"
import { fmtDate, usd } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { daysLabel, FLAG_INFO, legsLabel } from "@/lib/drift-setups"
import type { Signal } from "@/lib/drift-signal"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { breakEvenDrift, cautiousDriftReturn, clampRvRatio, DEFAULTS, EARNINGS_FLAG, hasEdge, hasHold, kindOf, pickRecommended, RV_RATIO_MAX, RV_RATIO_MIN, search, sharpeEquivalent, SPREAD_FRACTION, type Candidate, type Quote, type Result, type Setup } from "@/lib/option-lab"
import { cn } from "@/lib/utils"

const KINDS = [
  { key: "any", text: "Any" },
  { key: "option", text: "Option" },
  { key: "debit", text: "Debit spread" },
  { key: "credit", text: "Credit spread" },
] as const
type Kind = (typeof KINDS)[number]["key"]

// Cash is hollow, as the backtest charts do for a second sample of the same hue.
const PARTS = [
  { key: "drift", label: "Drift", color: "var(--cat-3)", hollow: false },
  { key: "market", label: "Market", color: "var(--cat-1)", hollow: false },
  { key: "carry", label: "Carry", color: "var(--cat-2)", hollow: false },
  { key: "costs", label: "Costs", color: "var(--valuation-neutral)", hollow: false },
  { key: "cash", label: "Cash", color: "var(--muted-foreground)", hollow: true },
] as const
const GREEK_PARTS = [
  { key: "delta", label: "Delta", color: "var(--cat-3)", hollow: false },
  { key: "gamma", label: "Gamma", color: "var(--cat-3)", hollow: true },
  { key: "theta", label: "Theta", color: "var(--cat-2)", hollow: false },
  { key: "vega", label: "Vega", color: "var(--cat-1)", hollow: false },
  { key: "residual", label: "Residual", color: "var(--muted-foreground)", hollow: true },
  { key: "costs", label: "Costs", color: "var(--valuation-neutral)", hollow: false },
] as const
const CHART_CONFIG: ChartConfig = Object.fromEntries([...PARTS, ...GREEK_PARTS].map((p) => [p.key, { label: p.label, color: p.color }]))

const MODES = [
  { key: "sources", text: "Sources" },
  { key: "greeks", text: "Greeks" },
] as const

const PART_INFO: Record<(typeof PARTS)[number]["key"] | (typeof GREEK_PARTS)[number]["key"], string> = {
  drift: "What the stock's average post-announcement drift adds to the position's value.",
  market: "What the equity premium adds. Zero when the market is hedged.",
  carry: "The position's value change with no drift and no market premium: time decay, net of what the stock's growth at the risk-free rate adds. Usually negative for a bought option.",
  costs: "The share of the bid-ask gap paid on the way in and again on the way out, set by Spread paid in Assumptions.",
  cash: "Interest on the money tied up in the premium, so the position is compared with cash.",
  delta: "What the stock's expected move adds, at the position's delta on the buy date.",
  gamma: "Delta changing as the stock moves: half of gamma times the expected squared move. Helps a bought option and hurts a sold one.",
  theta: "Time decay over the calendar days held, at the buy-date rate. Negative for a bought option and positive for a credit spread.",
  vega: "What the IV change by the sell date, set in Assumptions, does at the buy-date vega. Zero when IV is unchanged.",
  residual: "What the buy-date Greeks do not explain: delta, gamma and vega themselves changing as time passes and the stock moves.",
}

const FLAGS_INFO =
  "Assignment risk: a sold leg is already in the money and can be exercised early. Wide market: a leg’s bid-ask gap exceeds 10% of mid, so fills may be worse than modelled. Spans next earnings: the option outlives the next report, so its implied volatility includes a jump premium not priced separately."

type Field = { key: string; label: string; info: React.ReactNode; sort: (c: Candidate) => number | string; show?: (b: Result) => React.ReactNode }

const fixed = (v: number, d: number) => v.toFixed(d).replace("-", "−")
const tone = (x: number) => (x > 0 ? "text-undervalued" : x < 0 ? "text-overvalued" : "")

// One entry per table column; fields sharing a column are stacked, each keeping its own sort.
const COLS: Field[][] = [
  [
    { key: "trade", label: "Trade", info: "The contracts to buy and sell.", sort: (c) => legsLabel(c.legs) },
    { key: "structure", label: "Structure", info: "The kind of trade. Debit structures are bought; credit spreads sell the near leg and buy a further one for protection.", sort: (c) => c.structure },
    { key: "expiry", label: "Expiry", info: "When the contracts expire.", sort: (c) => c.expiry },
    { key: "flags", label: "Flags", info: FLAGS_INFO, sort: (c) => c.best.flags.length },
  ],
  [
    { key: "cost", label: "Cost / credit", info: "Net amount per contract (100 shares) at the estimated fill: mid price plus the share of each leg's half-spread set by Spread paid. A credit is money received.", sort: (c) => c.best.entryCost, show: (b) => (b.entryCost < 0 ? `${usd(-b.entryCost * 100)} cr` : usd(b.entryCost * 100)) },
    { key: "capital", label: "At risk", info: "Capital at risk per contract: the debit paid, or for a credit spread the strike width minus the credit. Expected return is measured against it.", sort: (c) => c.best.capitalAtRisk, show: (b) => usd(b.capitalAtRisk * 100) },
  ],
  [
    { key: "ret", label: "Exp. return", info: "Average return on capital at risk at the best holding period, after the bid-ask gap in and out, under the current assumptions.", sort: (c) => c.best.expectedReturn, show: (b) => <span className={tone(b.expectedReturn)}>{formatSignedPct(b.expectedReturn, 1)}</span> },
    { key: "score", label: "Return/risk", info: "Growth per session at the best position size for a moderately cautious investor (half Kelly), as an equivalent annualised Sharpe ratio. Unlike Sharpe, it penalises a rare large loss, such as a credit spread’s maximum. Trades rank by it, and each trade’s best hold maximises it.", sort: (c) => c.best.score, show: (b) => fixed(sharpeEquivalent(b.score), 2) },
  ],
  [
    { key: "pop", label: "Chance", info: "Chance of profit: the share of modelled outcomes in which the trade sells for more than it cost.", sort: (c) => c.best.probProfit, show: (b) => formatPct(b.probProfit, 0) },
    { key: "gain", label: "Max gain", info: "The most the trade can make per contract at expiry. A long call or put has no practical cap.", sort: (c) => c.best.maxGain ?? Infinity, show: (b) => (b.maxGain === null ? "Unlimited" : usd(b.maxGain * 100)) },
  ],
  [
    { key: "delta", label: "Δ", info: "Delta: shares of stock the position behaves like, per contract.", sort: (c) => c.best.greeks.delta, show: (b) => fixed(b.greeks.delta * 100, 1) },
    { key: "theta", label: "Θ/day", info: "Theta: dollars lost (or earned, if positive) per contract to one calendar day passing.", sort: (c) => c.best.greeks.theta, show: (b) => usd(b.greeks.theta * 100, 2) },
  ],
  [
    { key: "vega", label: "ν", info: "Vega: dollars gained per contract if implied volatility rises one point.", sort: (c) => c.best.greeks.vega, show: (b) => usd(b.greeks.vega * 100, 2) },
    { key: "dpt", label: "Δ/|Θ|", info: "Directional exposure per dollar of daily decay. Not the ranking: it ignores cost and return, blows up when theta is near zero (a credit spread can earn theta), and says nothing about liquidity.", sort: (c) => c.best.deltaPerTheta ?? -Infinity, show: (b) => (b.deltaPerTheta === null ? DASH : fixed(b.deltaPerTheta, 1)) },
  ],
  [{ key: "liq", label: "Liquidity", info: "0 to 100, from the widest bid-ask gap and the thinnest open interest among the legs. Under 40 is thin.", sort: (c) => c.best.liquidity, show: (b) => b.liquidity }],
]
const FIELDS = COLS.flat()
const TEXT_SORTS = ["structure", "trade", "expiry"]

const Chip = ({ children }: { children: React.ReactNode }) => <span className="rounded border border-border px-1 text-[10px] text-overvalued">{children}</span>

const Flags = ({ flags }: { flags: string[] }) =>
  flags.length ? (
    <span className="inline-flex flex-wrap gap-1">
      {flags.map((f) => (
        <Chip key={f}>{f}</Chip>
      ))}
    </span>
  ) : (
    DASH
  )

const TOP = 15

const key = (c: Candidate) => `${c.expiry}|${legsLabel(c.legs)}`

type Cell = { cand: Candidate; r: Result }

function Slider({ id, label, info, value, min, max, step, display, disabled, onChange }: { id: string; label: string; info: React.ReactNode; value: number; min: number; max: number; step: number; display: string; disabled?: boolean; onChange: (v: number) => void }) {
  return (
    <div className="flex w-52 flex-col gap-1">
      <Label htmlFor={id} className="flex items-baseline justify-between font-normal">
        <span className="flex items-center gap-1 text-muted-foreground">
          {label}
          <Info title={label} side="bottom">{info}</Info>
        </span>
        <span className="font-figure text-sm tabular-nums">{display}</span>
      </Label>
      <input id={id} type="range" disabled={disabled} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-foreground disabled:opacity-40" />
    </div>
  )
}

function Fact({ label, info, value, className }: { label: string; info: string; value: React.ReactNode; className?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        <Info title={label} side="bottom">{info}</Info>
      </dt>
      <dd className={cn("font-figure text-base", className)}>{value}</dd>
    </div>
  )
}

/** A collapsed block. Its content stays laid out (charts keep their size) and always prints. */
function Section({ title, info, meta, defaultOpen = false, children }: { title: string; info?: React.ReactNode; meta?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col">
      <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-card px-4 py-2.5">
        <h2 className="text-sm font-semibold">
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 text-left after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-foreground">
            <span aria-hidden="true" className="w-3 font-figure text-muted-foreground print:hidden">{open ? "−" : "+"}</span>
            {title}
          </button>
        </h2>
        {info && <Info title={title} side="bottom" className="z-10">{info}</Info>}
        {meta && <PanelMeta className="ml-auto">{meta}</PanelMeta>}
      </div>
      <div id={id} className={cn(!open && "invisible h-0 overflow-hidden print:visible print:h-auto print:overflow-visible")}>
        <div className="flex flex-col gap-4 pt-2">{children}</div>
      </div>
    </div>
  )
}

/** `anomaly` marks one other than earnings drift: its evidence is shown by the page, and no trade is called recommended. */
export function SetupAnalyst({ ticker, setup, quotes, estimatedRvRatio, signal, chart, shares, anomaly }: { ticker: string; setup: Setup; quotes: Quote[]; estimatedRvRatio: number | null; signal: Signal; chart: React.ReactNode; shares: React.ReactNode; anomaly?: boolean }) {
  const verdictWord = anomaly ? "Passes the cost test" : "Recommended"
  const pickWord = anomaly ? "top-ranked" : "recommended"
  const [rvRatio, setRvRatio] = useState(clampRvRatio(estimatedRvRatio ?? DEFAULTS.rvRatio))
  const [erp, setErp] = useState(DEFAULTS.erp)
  const [hedgeMarket, setHedgeMarket] = useState(true)
  const [ivShift, setIvShift] = useState(0)
  const [spreadFraction, setSpreadFraction] = useState(SPREAD_FRACTION)
  const [kind, setKind] = useState<Kind>("any")
  const [mode, setMode] = useState<(typeof MODES)[number]["key"]>("sources")
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "score", dir: -1 })
  const [showAll, setShowAll] = useState(false)
  const [picked, setPicked] = useState<{ id: string; h: number } | null>(null)

  const assumptions = useMemo(() => ({ rvRatio, erp, hedgeMarket, ivShift, spreadFraction }), [rvRatio, erp, hedgeMarket, ivShift, spreadFraction])
  const { candidates: all, recommended, reason } = useMemo(() => search(setup, quotes, assumptions), [setup, quotes, assumptions])
  const list = useMemo(() => all.filter((c) => kind === "any" || kindOf(c.structure) === kind), [all, kind])
  const rows = useMemo(() => {
    const get = FIELDS.find((c) => c.key === sort.key)!.sort
    return [...list].sort((a, b) => {
      const x = get(a)
      const y = get(b)
      return sort.dir * (typeof x === "string" ? x.localeCompare(y as string) : x === y ? 0 : x - (y as number))
    })
  }, [list, sort])

  const { expiries, holds, cells, optimal, scale } = useMemo(() => {
    const cells = new Map<string, Cell>()
    for (const cand of list) {
      for (const r of cand.curve) {
        const k = `${cand.expiry}|${r.h}`
        const cur = cells.get(k)
        if (!cur || r.score > cur.r.score) cells.set(k, { cand, r })
      }
    }
    let optimal: Cell | null = null
    let scale = 0
    for (const cell of cells.values()) {
      if (!optimal || cell.r.score > optimal.r.score) optimal = cell
      scale = Math.max(scale, Math.abs(cell.r.expectedReturn))
    }
    return {
      expiries: [...new Set(list.map((c) => c.expiry))].sort(),
      holds: [...new Set(list.flatMap((c) => c.curve.map((r) => r.h)))].sort((a, b) => a - b),
      cells,
      optimal,
      scale,
    }
  }, [list])

  const chosenCand = picked && list.find((c) => key(c) === picked.id)
  const chosenResult = chosenCand?.curve.find((r) => r.h === picked?.h)
  // The default is the best trade of the chosen kind that passes the filters; with none, the user picks a cell.
  const rec = useMemo(() => pickRecommended(list), [list])
  const cautious = useMemo(() => (rec ? cautiousDriftReturn(setup, rec, assumptions) : null), [rec, setup, assumptions])
  const edge = rec !== null && hasEdge(rec.best.expectedReturn, cautious)
  const breakEven = useMemo(() => (rec && !edge ? breakEvenDrift(setup, rec, assumptions) : null), [rec, edge, setup, assumptions])
  const studyDrift = rec ? setup.curve[setup.daysElapsed + rec.best.h] - setup.curve[setup.daysElapsed] : 0
  const studySe = (rec && setup.driftSe?.[setup.daysElapsed + rec.best.h]) ?? null
  const notes = [...signal.warnings, ...(rec?.best.flags.includes(EARNINGS_FLAG) ? [{ label: EARNINGS_FLAG, detail: FLAG_INFO[EARNINGS_FLAG] }] : [])]
  const recCell: Cell | null = rec ? { cand: rec, r: rec.best } : null
  const sel: Cell | null = chosenCand && chosenResult ? { cand: chosenCand, r: chosenResult } : recCell
  const kindText = kind === "any" ? "" : `${KINDS.find((k) => k.key === kind)!.text.toLowerCase()} `
  const same = (a: Cell, b: Cell | null) => b !== null && key(a.cand) === key(b.cand) && a.r.h === b.r.h
  const isSel = (cell: Cell) => same(cell, sel)

  const defs: readonly { key: string; label: string; color: string; hollow: boolean }[] = mode === "sources" ? PARTS : GREEK_PARTS
  const partOf = (r: Result, k: string) =>
    mode === "sources" ? r.parts[k as keyof Result["parts"]] : k === "costs" ? r.parts.costs : r.greekParts[k as keyof Result["greekParts"]]
  const parts = sel
    ? sel.cand.curve.map((r) => ({
        h: r.h,
        total: r.expectedReturn,
        ...Object.fromEntries(defs.map((p) => [p.key, partOf(r, p.key) / r.capitalAtRisk])),
      }))
    : []
  const bestExit = sel?.cand.best.h
  const credit = sel ? sel.r.entryCost < 0 : false
  const setSortKey = (k: string) =>
    setSort((s) => (s.key === k ? { key: k, dir: s.dir === 1 ? -1 : 1 } : { key: k, dir: TEXT_SORTS.includes(k) ? 1 : -1 }))

  const status = !rec ? "No tradable trade" : edge ? verdictWord : "No edge"
  const statusLine = !hasHold(setup)
    ? "No holding period is left before the next earnings report."
    : !list.length
    ? `No ${kind === "any" ? "option" : kindText.trim()} for ${ticker} passes the liquidity filters.`
    : !rec
      ? `Every ${kindText}candidate fails liquidity or carries assignment risk.`
      : edge
        ? null
        : rec.best.expectedReturn <= 0
          ? "The best tradable trade is expected to lose after costs."
          : cautious === null
            ? "The drift has no confidence interval yet."
            : "Drift alone does not cover costs at the low end of its 95% range."
  const isRec = sel !== null && same(sel, recCell)
  const selTag = !edge || !sel || isRec ? null : same(sel, optimal) ? (sel.r.expectedReturn > 0 ? "best overall" : "least bad") : daysLabel(sel.r.h)
  const tradeName = (c: Candidate) => `${legsLabel(c.legs)}, ${fmtDate(c.expiry)} (${c.structure})`

  const picker = sel && (
    <p className="text-xs text-muted-foreground print:hidden">
      Selected: {legsLabel(sel.cand.legs)}, {fmtDate(sel.cand.expiry)} · <a href="#verdict" className="underline hover:text-foreground">view above</a>
    </p>
  )

  const verdict = (
    <Panel id="verdict" className="scroll-mt-16">
      <PanelHeader>
        <PanelTitle>
          Options verdict
          <Info title="How the verdict is set" side="bottom">
            {verdictWord}: the best return per unit of risk among liquid trades with no assignment risk, if it earns above zero after costs and its drift alone, at the low end of its 95% range, still covers the round-trip costs.
          </Info>
        </PanelTitle>
        <PanelMeta>per contract</PanelMeta>
      </PanelHeader>
      <PanelBody className="flex flex-col gap-3">
        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 text-sm", edge ? "bg-primary/10" : "bg-muted")}>
          <span className="font-semibold">{status}</span>
          {statusLine && <span className="text-muted-foreground">{statusLine}</span>}
          {!rec && list.length > 0 && (
            <Info title="Inspecting a trade" side="bottom">Click a cell in the expiry and holding period grid below to inspect one anyway.</Info>
          )}
          {edge && rec === recommended && <Info title="Why this trade" side="bottom">{reason}</Info>}
        </div>

        {rec && !edge && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            <Fact label="Best trade return" info="Average return of the best tradable trade on capital at risk, after costs." value={formatSignedPct(rec.best.expectedReturn, 1)} />
            {rec.best.expectedReturn > 0 && cautious !== null && (
              <Fact label="Drift only, 95% low" info="What the drift alone earns after costs at the cautious end of its 95% range." value={formatSignedPct(cautious, 1)} />
            )}
            {breakEven !== null && (
              <>
                <Fact label="Drift needed" info={`The drift alone needed by ${fmtDate(rec.best.exitDate)} to cover the trade’s costs.`} value={formatSignedPct(breakEven, 1)} />
                <Fact
                  label="Study expects"
                  info={`The study’s drift by ${fmtDate(rec.best.exitDate)}${studySe === null ? "." : `, 95% range ${formatSignedPct(studyDrift - 1.96 * studySe, 1)} to ${formatSignedPct(studyDrift + 1.96 * studySe, 1)}.`}`}
                  value={formatSignedPct(studyDrift, 1)}
                />
              </>
            )}
          </dl>
        )}

        {sel && (
          <div className="flex flex-col gap-3 border-t border-border pt-3">
            <div>
              <p className="text-xs text-muted-foreground">
                {!isRec ? "Selected trade" : edge ? (anomaly ? "Top-ranked trade" : "Recommended trade") : "Best tradable trade, for reference"}
                {selTag && ` · ${selTag}`}
              </p>
              <p className="text-base font-semibold">{legsLabel(sel.cand.legs)}</p>
              <p className="text-xs text-muted-foreground">
                {sel.cand.structure} · expires {fmtDate(sel.cand.expiry)}
              </p>
              {rec && !isRec && <p className="mt-1 text-xs text-muted-foreground">Verdict refers to {tradeName(rec)}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Fact
                label={credit ? "Credit" : "Cost"}
                info="Net amount per share times 100 (one contract covers 100 shares) at the estimated fill: mid price plus the share of each leg's half-spread set by Spread paid. For a credit spread it is money received up front."
                value={usd(Math.abs(sel.r.entryCost) * 100)}
              />
              <Fact label="Capital at risk" info="The most you can lose per contract by holding to expiry: the debit paid, or for a credit spread the strike width minus the credit. Expected return is measured against it." value={usd(sel.r.capitalAtRisk * 100)} />
              <Fact label="Expected return" info="Average return on capital at risk at the sell date, after paying the bid-ask gap in and out, under the current assumptions." value={formatSignedPct(sel.r.expectedReturn, 1)} className={edge ? tone(sel.r.expectedReturn) : undefined} />
              <Fact label="Chance of profit" info="The share of modelled outcomes in which the trade sells for more than it cost, or for a credit spread, for more than it was sold for." value={formatPct(sel.r.probProfit, 0)} />
              <Fact label="Buy by" info="The next session after the latest price data." value={fmtDate(setup.entryDate)} />
              <Fact label="Sell on" info="The session after the chosen number of trading days held." value={`${fmtDate(sel.r.exitDate)} · ${daysLabel(sel.r.h)}`} />
            </dl>
          </div>
        )}

        {(!anomaly || notes.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
          {!anomaly && (
            <span className="flex items-center gap-1">
              Signal notes{notes.length ? "" : ": none"}
              <Info title="Signal notes" side="bottom">
                A note appears when price has moved against the signal since the report by over half a standard deviation of its usual movement over those days (one-year realised volatility), or, in the first five days, the first reaction went the other way. Neither changes the verdict: in the 2015-26 study, such setups drifted as much afterwards as the rest.
              </Info>
            </span>
          )}
          {notes.map((n) => (
            <span key={n.label} className="flex items-center gap-1">
              <Chip>{n.label}</Chip>
              <Info title={n.label[0].toUpperCase() + n.label.slice(1)} side="bottom">{n.detail}</Info>
            </span>
          ))}
        </div>
        )}
      </PanelBody>
    </Panel>
  )

  return (
    <div className="flex min-w-0 flex-col gap-4 print:gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Segmented label="Trade" value={kind} options={KINDS} onChange={setKind} />
        {!anomaly && (
          <span className="flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">
            Large-company evidence: contested
            <Info title="Large-company evidence" side="bottom">
              Whether post-earnings drift still pays in large companies is contested: Martineau (2022) finds it faded by the mid-2000s, other studies find it persists.
            </Info>
          </span>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
        {verdict}
        {shares}
      </div>

      <Section
        title="Assumptions"
        meta={`Realised/implied ${formatPct(rvRatio, 0)} · IV ${ivShift > 0 ? "+" : ivShift < 0 ? "−" : ""}${Math.abs(ivShift)} pts · spread paid ${formatPct(spreadFraction, 0)} · ${hedgeMarket ? "market hedged" : `equity premium ${formatPct(erp, 1)}`}`}
      >
        <Panel>
          <PanelBody className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <Slider
            id="rv-ratio"
            label="Realised / implied vol"
            info={`Expected realised volatility relative to the traded option's implied volatility. ${estimatedRvRatio === null ? `Starts at ${formatPct(DEFAULTS.rvRatio, 0)}, the single-stock average: Driessen, Maenhout and Vilkov (2013) find about 0.97 for single names against about 0.90 for the S&P 500; Carr and Wu (2009) agree the single-name premium is small. Low-to-moderate confidence.` : `Starts at ${formatPct(clampRvRatio(estimatedRvRatio), 0)}, estimated from this stock's own past reports.`} Lower penalises bought options. Range ${formatPct(RV_RATIO_MIN, 0)} to ${formatPct(RV_RATIO_MAX, 0)}.`}
            value={rvRatio}
            min={RV_RATIO_MIN}
            max={estimatedRvRatio !== null && estimatedRvRatio > 1 ? RV_RATIO_MAX : 1}
            step={0.01}
            display={formatPct(rvRatio, 0)}
            onChange={setRvRatio}
          />
          <Slider
            id="erp"
            label="Equity premium"
            info={`The extra yearly return the model credits the market for carrying risk, on top of the risk-free rate. The stock earns it times its adjusted beta (${setup.beta == null ? "not known yet" : `${setup.beta.toFixed(2)}: 0.67 times its beta on the S&P 500 over the last 252 sessions, plus 0.33`}). A bull trade gains from it and a bear trade loses.`}
            value={erp}
            min={0}
            max={0.08}
            step={0.005}
            display={formatPct(erp, 1)}
            disabled={hedgeMarket}
            onChange={setErp}
          />
          <Slider
            id="iv-shift"
            label="IV change by exit"
            info="Change in every leg's implied volatility by the sell date, in points. Implied volatility usually falls once earnings are out (IV crush), cutting bought options' value and helping sold ones. Drag left to test how much edge survives. Zero leaves it unchanged."
            value={ivShift}
            min={-10}
            max={10}
            step={1}
            display={`${ivShift > 0 ? "+" : ivShift < 0 ? "−" : ""}${Math.abs(ivShift)} pts`}
            onChange={setIvShift}
          />
          <Slider
            id="spread-paid"
            label="Spread paid"
            info={`Share of each leg's quoted bid-ask gap paid, in and out. Muravyev and Pearson (2020): timed trades pay under 40% of the quoted spread; the average effective spread is about a quarter below quoted. ${formatPct(SPREAD_FRACTION, 0)} is a middle assumption; 100% pays the full gap. Liquidity and wide-market checks use the quoted spread.`}
            value={spreadFraction}
            min={0.5}
            max={1}
            step={0.05}
            display={formatPct(spreadFraction, 0)}
            onChange={setSpreadFraction}
          />
            <div className="flex items-center gap-2 text-sm">
              <Checkbox id="hedge" checked={hedgeMarket} onChange={(e) => setHedgeMarket(e.target.checked)} />
              <label htmlFor="hedge" className="cursor-pointer">Hedge the market</label>
              <Info title="Hedge the market" side="bottom">
                Both sides are market-neutral by default: the expected return assumes you also hold S&amp;P 500 exposure matching the position&rsquo;s delta times the stock&rsquo;s beta, so index moves neither help nor hurt, leaving the drift against the market, which the study measures. The hedge&rsquo;s own cost isn&rsquo;t modelled. Unchecking adds beta times the equity premium.
              </Info>
            </div>
          </PanelBody>
        </Panel>
      </Section>

      <div className="grid gap-4 xl:grid-cols-2 xl:items-start [&>:only-child]:xl:col-span-2">
        {chart}
        {sel && <TradePayoff legs={sel.cand.legs} expiry={sel.cand.expiry} r={sel.r} spot={setup.spot} rate={setup.rate} ivShift={ivShift} />}
      </div>

      {sel && (
        <>
          <Panel>
            <PanelHeader>
              <PanelTitle>Trade detail</PanelTitle>
              <PanelMeta>{legsLabel(sel.cand.legs)} · {fmtDate(sel.cand.expiry)}</PanelMeta>
            </PanelHeader>
            <PanelBody className="flex flex-col gap-4">
              <ul className="flex flex-col gap-0.5 text-sm">
                {sel.cand.legs.map((l) => (
                  <li key={`${l.qty}${l.strike}`} className="flex justify-between gap-4">
                    <span>{l.qty > 0 ? "Buy" : "Sell"} ${l.strike} {l.type === "C" ? "call" : "put"}, {fmtDate(sel.cand.expiry)}</span>
                    <span className="font-figure text-muted-foreground">
                      {usd(l.bid, 2)} / {usd(l.ask, 2)} · IV {formatPct(l.iv, 0)}
                    </span>
                  </li>
                ))}
              </ul>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                <Fact label="Max gain" info="The most the trade can make per contract at expiry. A long call or put has no practical cap." value={sel.r.maxGain === null ? "Unlimited" : usd(sel.r.maxGain * 100)} />
                <Fact label="Max loss" info="The most the trade can lose per contract if held to expiry." value={usd(sel.r.maxLoss * 100)} />
                <Fact
                  label="Break-even move"
                  info="How far the stock must move from today by the sell date for the position to repay its cost. Negative for a put."
                  value={sel.r.breakevenMove === null ? DASH : formatSignedPct(sel.r.breakevenMove, 1)}
                />
                <Fact label="Flags" info={FLAGS_INFO} value={<Flags flags={sel.r.flags} />} />
                <Fact label="Liquidity" info="0 to 100, from the widest bid-ask gap and the thinnest open interest among the legs. Under 40 is thin." value={`${sel.r.liquidity} / 100`} />
                <Fact label="Bad case (p10)" info="One modelled outcome in ten is worse than this return." value={formatSignedPct(sel.r.p10, 0)} />
                <Fact label="Median (p50)" info="Half of modelled outcomes are better than this return and half worse." value={formatSignedPct(sel.r.p50, 0)} />
                <Fact label="Good case (p90)" info="One modelled outcome in ten is better than this return." value={formatSignedPct(sel.r.p90, 0)} />
              </dl>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 sm:grid-cols-5">
                <Fact label="Delta" info="Shares of stock the position behaves like, per contract. Positive gains when the stock rises." value={fixed(sel.r.greeks.delta * 100, 1)} />
                <Fact label="Gamma" info="How many shares delta changes by for each $1 move in the stock, per contract." value={fixed(sel.r.greeks.gamma * 100, 2)} />
                <Fact label="Theta / day" info="Dollars the position loses to the passing of one calendar day, per contract, if nothing else moves. Positive for a credit spread." value={usd(sel.r.greeks.theta * 100, 2)} />
                <Fact
                  label="Delta / |theta|"
                  info="Directional exposure per dollar of daily decay. Not the ranking: it ignores price and payoff, blows up when theta is near zero, and says nothing about liquidity."
                  value={sel.r.deltaPerTheta === null ? DASH : fixed(sel.r.deltaPerTheta, 1)}
                />
                <Fact label="Vega / pt" info="Dollars gained per contract if implied volatility rises one percentage point." value={usd(sel.r.greeks.vega * 100, 2)} />
              </dl>
            </PanelBody>
          </Panel>

          <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
            <TradePlan ticker={ticker} setup={setup} cand={sel.cand} r={sel.r} ivShift={ivShift} selKey={`${key(sel.cand)}|${sel.r.h}`} />
          </div>
        </>
      )}

      {list.length > 0 && (
        <>
          <Section
            title="Strategy comparison"
            info="Each structure, expiry and strike choice at its best holding period. Click a header to sort and a row to inspect it. The shaded row is the top-ranked trade that passes the filters (criteria under Options verdict)."
            meta={`${Math.min(rows.length, showAll ? rows.length : TOP)} of ${rows.length} trades · per contract`}
          >
            <Panel>
              <Table className="[&_td]:px-2 [&_th]:px-2">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {COLS.map((col, i) => (
                      <TableHead key={col[0].key} aria-sort={col.some((c) => c.key === sort.key) ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn("h-auto py-2 align-bottom", i > 0 && "text-right")}>
                        <span className={cn("flex", i > 0 ? "flex-col items-end gap-1" : "flex-wrap gap-x-3 gap-y-1")}>
                          {col.map((c) => (
                            <span key={c.key} className="inline-flex items-center gap-1">
                              <button type="button" onClick={() => setSortKey(c.key)} className="hover:text-foreground">
                                {c.label}
                                <span aria-hidden="true">{sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</span>
                              </button>
                              <Info title={c.label} side="bottom">{c.info}</Info>
                            </span>
                          ))}
                        </span>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(showAll ? rows : rows.slice(0, TOP)).map((c) => {
                    const b = c.best
                    const cell = { cand: c, r: b }
                    return (
                      <TableRow key={key(c)} aria-selected={isSel(cell)} className={cn("relative font-figure", c.recommended && "bg-primary/10", isSel(cell) && "shadow-[inset_3px_0_0_var(--foreground)]")}>
                        <TableCell className="min-w-56 font-sans whitespace-normal">
                          <button type="button" onClick={() => setPicked({ id: key(c), h: b.h })} className="text-left font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-foreground">
                            {legsLabel(c.legs)}
                          </button>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                            <span>{c.structure} · {fmtDate(c.expiry)}</span>
                            {c.recommended && <span className="rounded border border-primary px-1 text-[10px] text-primary">{pickWord}</span>}
                            {b.flags.length > 0 && <Flags flags={b.flags} />}
                          </div>
                        </TableCell>
                        {COLS.slice(1).map((col) => (
                          <TableCell key={col[0].key} className="text-right">
                            {col.map((c) => (
                              <div key={c.key}>{c.show!(b)}</div>
                            ))}
                          </TableCell>
                        ))}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              {rows.length > TOP && (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="print:hidden border-t border-border px-4 py-2 text-left text-sm text-muted-foreground hover:text-foreground">
                  {showAll ? `Show top ${TOP}` : `Show all ${rows.length}`}
                </button>
              )}
            </Panel>
            {picker}
          </Section>

          <Section
            key={rec ? "grid" : "grid-open"}
            defaultOpen={!rec}
            title="Expected return by expiry and holding period"
            info="Each cell: that expiry’s best structure by return per unit of risk if sold after that many trading days, as average return on capital at risk. Teal is a gain, magenta a loss; the outlined cell is best overall. Click to inspect."
            meta="holding period in trading days"
          >
            <Panel>
              <PanelBody className="overflow-x-auto">
              <div
                className="grid min-w-max gap-0.5 text-[11px]"
                style={{ gridTemplateColumns: `5.5rem repeat(${holds.length}, minmax(2.75rem, 1fr))` }}
              >
                <span />
                {holds.map((h) => (
                  <span key={h} className="text-center font-figure text-muted-foreground">{h}</span>
                ))}
                {expiries.map((expiry) => (
                  <div key={expiry} className="contents">
                    <span className="flex items-center font-figure text-muted-foreground">{fmtDate(expiry)}</span>
                    {holds.map((h) => {
                      const cell = cells.get(`${expiry}|${h}`)
                      if (!cell) return <span key={h} aria-hidden="true" />
                      const v = cell.r.expectedReturn
                      const strength = scale ? Math.round(10 + 70 * Math.min(Math.abs(v) / scale, 1)) : 10
                      return (
                        <button
                          key={h}
                          type="button"
                          aria-pressed={isSel(cell)}
                          aria-label={`${fmtDate(expiry)}, ${daysLabel(h)}: ${legsLabel(cell.cand.legs)}, expected return ${formatSignedPct(v, 0)}`}
                          title={`${legsLabel(cell.cand.legs)} · ${formatSignedPct(v, 1)}`}
                          onClick={() => setPicked({ id: key(cell.cand), h })}
                          className={cn(
                            "h-7 rounded-sm font-figure text-foreground focus-visible:outline-2 focus-visible:outline-foreground",
                            cell === optimal && "outline-2 -outline-offset-2 outline-foreground",
                            isSel(cell) && cell !== optimal && "outline-2 -outline-offset-2 outline-primary",
                          )}
                          style={{ background: `color-mix(in oklab, var(${v >= 0 ? "--undervalued" : "--overvalued"}) ${strength}%, transparent)` }}
                        >
                          {formatSignedPct(v, 0)}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
              </PanelBody>
            </Panel>
            {picker}
          </Section>
        </>
      )}

      {sel && (
        <>
          <Section
            title="Return decomposition by holding period"
            info="The selected trade’s expected return if sold after each number of trading days, split by driver; the line is the total. Best exit is the hold with the best return per unit of risk, not necessarily the line’s peak. Sources splits by where the money comes from; Greeks by buy-date delta, gamma, theta, vega."
          >
            <Panel>
              <PanelHeader>
                <PanelMeta>{legsLabel(sel.cand.legs)} · {fmtDate(sel.cand.expiry)}</PanelMeta>
                <Segmented label="Split by" value={mode} options={MODES} onChange={setMode} />
              </PanelHeader>
              <PanelBody>
                <ChartContainer
                  config={CHART_CONFIG}
                  className="aspect-auto h-72 w-full"
                  role="img"
                  aria-label={`Chart of expected return against trading days held for ${legsLabel(sel.cand.legs)}, split into ${defs.map((p) => p.label.toLowerCase()).join(", ")}. The best exit is after ${bestExit} days.`}
                >
                  <ComposedChart key={mode} data={parts} stackOffset="sign" margin={{ left: 4, right: 12, top: 20, bottom: 12 }}>
                    <CartesianGrid vertical={false} stroke="var(--color-grid)" />
                    <ReferenceLine y={0} stroke="var(--color-axis)" />
                    <XAxis
                      dataKey="h"
                      type="category"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={6}
                      label={{ value: "Trading days held", position: "insideBottom", offset: -8, fill: "var(--color-muted-foreground)", fontSize: 11 }}
                      height={44}
                    />
                    <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => formatSignedPct(v, 0)} />
                    <ChartTooltip
                      cursor={{ fill: "var(--color-muted)", opacity: 0.4 }}
                      content={
                        <ChartTooltipContent
                          labelFormatter={(_, payload) => `Sold after ${payload?.[0]?.payload?.h} days`}
                          formatter={(value, name) => (
                            <span className="flex w-full justify-between gap-4">
                              <span className="text-muted-foreground">{name === "total" ? "Total" : CHART_CONFIG[String(name)]?.label}</span>
                              <span className="font-figure">{formatSignedPct(Number(value), 1)}</span>
                            </span>
                          )}
                        />
                      }
                    />
                    {defs.map((p) => (
                      <Bar
                        key={p.key}
                        dataKey={p.key}
                        stackId="parts"
                        fill={p.color}
                        fillOpacity={p.hollow ? 0.25 : 1}
                        stroke={p.hollow ? p.color : undefined}
                        strokeWidth={p.hollow ? 1.5 : 0}
                        isAnimationActive={false}
                      />
                    ))}
                    <Line dataKey="total" type="linear" stroke="var(--color-foreground)" strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} isAnimationActive={false} />
                    <ReferenceLine
                      x={bestExit}
                      stroke="var(--color-foreground)"
                      strokeDasharray="4 3"
                      label={{ value: "Best exit", position: "top", fill: "var(--color-foreground)", fontSize: 11 }}
                    />
                  </ComposedChart>
                </ChartContainer>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {defs.map((p) => (
                    <span key={p.key} className="flex items-center gap-1.5">
                      <span
                        className="size-2 shrink-0 rounded-[2px]"
                        style={{ background: p.color, opacity: p.hollow ? 0.35 : 1, outline: p.hollow ? `1.5px solid ${p.color}` : undefined }}
                        aria-hidden="true"
                      />
                      {p.label}
                      <Info title={p.label} side="bottom">{anomaly && p.key === "drift" ? "What the study's average return after the signal adds to the position's value." : PART_INFO[p.key as keyof typeof PART_INFO]}</Info>
                    </span>
                  ))}
                  <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-3 shrink-0 bg-foreground" aria-hidden="true" />
                    Total
                  </span>
                </p>
              </PanelBody>
            </Panel>
          </Section>

          <Section title="Option chain and volatility">
            <ChainHeatmap quotes={quotes} spot={setup.spot} legs={sel.cand.legs} expiry={sel.cand.expiry} />
            <SmileTerm quotes={quotes} spot={setup.spot} expiry={sel.cand.expiry} nextReport={setup.nextReport} />
          </Section>
        </>
      )}
    </div>
  )
}
