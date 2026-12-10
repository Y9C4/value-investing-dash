"use client"

import { useMemo, useState } from "react"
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
import { breakEvenDrift, cautiousDriftReturn, clampRvRatio, DEFAULTS, EARNINGS_FLAG, hasEdge, kindOf, pickRecommended, RV_RATIO_MAX, RV_RATIO_MIN, search, sharpeEquivalent, SPREAD_FRACTION, type Candidate, type Quote, type Result, type Setup } from "@/lib/option-lab"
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
  costs: "The share of the bid-ask gap paid on the way in and again on the way out, set by Spread paid above.",
  cash: "Interest on the money tied up in the premium, so the position is compared with cash.",
  delta: "What the stock's expected move adds, at the position's delta on the buy date.",
  gamma: "Delta changing as the stock moves: half of gamma times the expected squared move. Helps a bought option and hurts a sold one.",
  theta: "Time decay over the calendar days held, at the buy-date rate. Negative for a bought option and positive for a credit spread.",
  vega: "What the IV change by the sell date, set above, does at the buy-date vega. Zero when IV is unchanged.",
  residual: "What the buy-date Greeks do not explain: delta, gamma and vega themselves changing as time passes and the stock moves.",
}

const FLAGS_INFO = Object.entries(FLAG_INFO).map(([flag, text]) => `${flag[0].toUpperCase()}${flag.slice(1)}: ${text}`).join(" ")

const COLS: { key: string; label: string; info: React.ReactNode; num?: boolean; sort: (c: Candidate) => number | string }[] = [
  { key: "structure", label: "Structure", info: "The kind of trade. Debit structures are bought; credit spreads sell the near leg and buy a further one for protection.", sort: (c) => c.structure },
  { key: "trade", label: "Trade", info: "The contracts to buy and sell.", sort: (c) => legsLabel(c.legs) },
  { key: "expiry", label: "Expiry", info: "When the contracts expire.", sort: (c) => c.expiry },
  { key: "cost", label: "Cost / credit", num: true, info: "Net amount per contract (100 shares) at the estimated fill: mid price plus the share of each leg's half-spread set by Spread paid. A credit is money received.", sort: (c) => c.best.entryCost },
  { key: "capital", label: "At risk", num: true, info: "Capital at risk per contract: the debit paid, or for a credit spread the strike width minus the credit. Expected return is measured against it.", sort: (c) => c.best.capitalAtRisk },
  { key: "gain", label: "Max gain", num: true, info: "The most the trade can make per contract at expiry. A long call or put has no practical cap.", sort: (c) => c.best.maxGain ?? Infinity },
  { key: "ret", label: "Exp. return", num: true, info: "Average return on capital at risk at the best holding period, after the bid-ask gap in and out, under the controls above.", sort: (c) => c.best.expectedReturn },
  { key: "score", label: "Return/risk", num: true, info: "Growth per session at the best position size for a moderately cautious investor (half Kelly), shown as the equivalent annualised Sharpe ratio. Unlike a Sharpe ratio it penalises a rare large loss, such as a credit spread's maximum loss. Trades are ranked by it, and each trade's best holding period is the one with the highest.", sort: (c) => c.best.score },
  { key: "pop", label: "Chance", num: true, info: "Chance of profit: the share of modelled outcomes in which the trade sells for more than it cost.", sort: (c) => c.best.probProfit },
  { key: "delta", label: "Δ", num: true, info: "Delta: shares of stock the position behaves like, per contract.", sort: (c) => c.best.greeks.delta },
  { key: "theta", label: "Θ/day", num: true, info: "Theta: dollars lost (or earned, if positive) per contract to one calendar day passing.", sort: (c) => c.best.greeks.theta },
  { key: "vega", label: "ν", num: true, info: "Vega: dollars gained per contract if implied volatility rises one point.", sort: (c) => c.best.greeks.vega },
  {
    key: "dpt",
    label: "Δ/|Θ|",
    num: true,
    info: "Directional exposure bought per dollar of daily decay. It is not the ranking because it ignores what the trade costs and can return, it blows up when theta is near zero (a credit spread can even earn theta), and it says nothing about liquidity.",
    sort: (c) => c.best.deltaPerTheta ?? -Infinity,
  },
  { key: "liq", label: "Liquidity", num: true, info: "0 to 100, from the widest bid-ask gap and the thinnest open interest among the legs. Under 40 is thin.", sort: (c) => c.best.liquidity },
  { key: "flags", label: "Flags", info: FLAGS_INFO, sort: (c) => c.best.flags.length },
]

const Flags = ({ flags }: { flags: string[] }) =>
  flags.length ? (
    <span className="inline-flex gap-1">
      {flags.map((f) => (
        <span key={f} className="rounded border border-border px-1 text-[10px] text-overvalued">{f}</span>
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

const fixed = (v: number, d: number) => v.toFixed(d).replace("-", "−")
const tone = (x: number) => (x > 0 ? "text-undervalued" : x < 0 ? "text-overvalued" : "")

export function SetupAnalyst({ ticker, setup, quotes, estimatedRvRatio, signal, why }: { ticker: string; setup: Setup; quotes: Quote[]; estimatedRvRatio: number | null; signal: Signal; why: React.ReactNode }) {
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
    const get = COLS.find((c) => c.key === sort.key)!.sort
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
  const contradicted = signal.status === "contradicted"
  const edge = rec !== null && !contradicted && hasEdge(rec.best.expectedReturn, cautious)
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
    setSort((s) => (s.key === k ? { key: k, dir: s.dir === 1 ? -1 : 1 } : { key: k, dir: k === "structure" || k === "trade" || k === "expiry" ? 1 : -1 }))

  const controls = (
    <Panel>
      <PanelBody className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <Slider
          id="rv-ratio"
          label="Realised / implied vol"
          info={`How volatile the stock is expected to be in practice compared with the implied volatility of the option you trade. ${estimatedRvRatio === null ? `Starts at ${formatPct(DEFAULTS.rvRatio, 0)}, the average for single stocks: Driessen, Maenhout and Vilkov (2013) find about 0.97 for single names against about 0.90 for the S&P 500, and Carr and Wu (2009) agree on a small single-name premium. Low-to-moderate confidence.` : `Starts at ${formatPct(clampRvRatio(estimatedRvRatio), 0)}, estimated from this stock's own past reports.`} Lower makes bought options look worse. Limited to ${formatPct(RV_RATIO_MIN, 0)} to ${formatPct(RV_RATIO_MAX, 0)}.`}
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
          info="How far every leg's implied volatility moves by the sell date, in volatility points. Implied volatility usually falls once earnings are out (IV crush), which cuts the value of bought options and helps sold ones. Drag left to see how much of a trade's edge survives. Zero leaves it unchanged."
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
          info={`The share of each leg's quoted bid-ask gap that a fill pays, in and again out. Muravyev and Pearson (2020) find that timed trades pay under 40% of the quoted spread and that the average effective spread is about a quarter below the quoted one; ${formatPct(SPREAD_FRACTION, 0)} is a middle assumption. At 100% every trade pays the full quoted gap. Liquidity and wide-market checks always use the quoted spread.`}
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
            Both sides are market-neutral by default: the expected return assumes you also hold S&amp;P 500 exposure matching the position&rsquo;s delta times the stock&rsquo;s beta, so the index&rsquo;s moves neither help nor hurt. What is left is the drift against the market, which is what the study measures. The hedge&rsquo;s own cost isn&rsquo;t modelled. Unchecking it adds the stock&rsquo;s beta times the equity premium.
          </Info>
        </div>
        <Segmented label="Trade" value={kind} options={KINDS} onChange={setKind} />
      </PanelBody>
    </Panel>
  )

  if (!list.length) {
    return (
      <div className="flex flex-col gap-6">
        {controls}
        <p className="text-sm text-muted-foreground">No {kind === "any" ? "option" : kindText.trim()} for {ticker} passes the liquidity filters.</p>
      </div>
    )
  }

  // Below xl the wrappers are `contents` and the `order` classes interleave the rail and the left column; at xl they are two columns.
  return (
    <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start xl:gap-x-8 print:gap-5">
      <div className="contents xl:flex xl:flex-col xl:gap-6">
        <div className="max-xl:order-3">{why}</div>

        <section aria-labelledby="which-trade" className="flex min-w-0 flex-col gap-6 max-xl:order-4">
          <h3 id="which-trade" className="font-heading text-xl leading-snug">Which trade</h3>
          {controls}

          <Panel>
            <PanelHeader>
              <PanelTitle>
                Every strategy at its best hold
                <Info title="Every strategy at its best hold" side="bottom">
                  Each structure, expiry and strike choice at the holding period with the best return per unit of risk. Click a header to sort and a row to inspect it. The shaded row is the recommended trade: the best return per unit of risk among liquid trades with no assignment risk, if it earns above zero after costs and its drift alone, at the low end of its 95% range, still covers the round-trip costs.
                </Info>
              </PanelTitle>
              <PanelMeta>{Math.min(rows.length, showAll ? rows.length : TOP)} of {rows.length} trades · per contract</PanelMeta>
            </PanelHeader>
            <Table className="[&_td]:px-2 [&_th]:px-2">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {COLS.map((c) => (
                    <TableHead key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={c.num ? "text-right" : undefined}>
                      <span className={cn("inline-flex items-center gap-1", c.num && "justify-end")}>
                        <button type="button" onClick={() => setSortKey(c.key)} className="hover:text-foreground">
                          {c.label}
                          <span aria-hidden="true">{sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</span>
                        </button>
                        <Info title={c.label} side="bottom">{c.info}</Info>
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
                    <TableRow key={key(c)} aria-selected={isSel(cell)} className={cn("relative font-figure", c.recommended && !contradicted && "bg-primary/10", isSel(cell) && "shadow-[inset_3px_0_0_var(--foreground)]")}>
                      <TableCell className="font-sans">
                        <button type="button" onClick={() => setPicked({ id: key(c), h: b.h })} className="text-left font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-foreground">
                          {c.structure}
                        </button>
                        {c.recommended && !contradicted && <span className="ml-2 rounded border border-primary px-1 text-[10px] text-primary">recommended</span>}
                      </TableCell>
                      <TableCell className="font-sans">{legsLabel(c.legs)}</TableCell>
                      <TableCell>{fmtDate(c.expiry)}</TableCell>
                      <TableCell className="text-right">{b.entryCost < 0 ? `${usd(-b.entryCost * 100)} cr` : usd(b.entryCost * 100)}</TableCell>
                      <TableCell className="text-right">{usd(b.capitalAtRisk * 100)}</TableCell>
                      <TableCell className="text-right">{b.maxGain === null ? "Unlimited" : usd(b.maxGain * 100)}</TableCell>
                      <TableCell className={cn("text-right", tone(b.expectedReturn))}>{formatSignedPct(b.expectedReturn, 1)}</TableCell>
                      <TableCell className="text-right">{fixed(sharpeEquivalent(b.score), 2)}</TableCell>
                      <TableCell className="text-right">{formatPct(b.probProfit, 0)}</TableCell>
                      <TableCell className="text-right">{fixed(b.greeks.delta * 100, 1)}</TableCell>
                      <TableCell className="text-right">{usd(b.greeks.theta * 100, 2)}</TableCell>
                      <TableCell className="text-right">{usd(b.greeks.vega * 100, 2)}</TableCell>
                      <TableCell className="text-right">{b.deltaPerTheta === null ? DASH : fixed(b.deltaPerTheta, 1)}</TableCell>
                      <TableCell className="text-right">{b.liquidity}</TableCell>
                      <TableCell className="font-sans"><Flags flags={b.flags} /></TableCell>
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

          <Panel>
            <PanelHeader>
              <PanelTitle>
                Expected return by expiry and holding period
                <Info title="Expected return by expiry and holding period" side="bottom">
                  Each cell is the structure with the best return per unit of risk for that expiry if sold after that many trading days, shown as its average return on capital at risk. Teal is a gain and magenta a loss. The outlined cell has the best return per unit of risk overall. Click a cell to inspect it.
                </Info>
              </PanelTitle>
              <PanelMeta>holding period in trading days</PanelMeta>
            </PanelHeader>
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

          {sel && (
            <>
              <Panel>
                <PanelHeader>
                  <PanelTitle>
                    Where decay overtakes drift
                    <Info title="Where decay overtakes drift" side="bottom">
                      The selected trade&rsquo;s expected return if sold after each number of trading days, split into what drives it. The line is the total. The best exit is the holding period with the best return per unit of risk, not necessarily the peak of the line. Sources splits it by where the money comes from; Greeks splits it by the position&rsquo;s buy-date delta, gamma, theta and vega.
                    </Info>
                  </PanelTitle>
                  <div className="flex flex-wrap items-center gap-3">
                    <PanelMeta>{legsLabel(sel.cand.legs)} · {fmtDate(sel.cand.expiry)}</PanelMeta>
                    <Segmented label="Split by" value={mode} options={MODES} onChange={setMode} />
                  </div>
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
                        <Info title={p.label} side="bottom">{PART_INFO[p.key as keyof typeof PART_INFO]}</Info>
                      </span>
                    ))}
                    <span className="flex items-center gap-1.5">
                      <span className="h-0.5 w-3 shrink-0 bg-foreground" aria-hidden="true" />
                      Total
                    </span>
                  </p>
                </PanelBody>
              </Panel>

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
            </>
          )}
        </section>

        {sel && (
          <>
            <section aria-labelledby="risk" className="flex min-w-0 flex-col gap-3 max-xl:order-5">
              <h3 id="risk" className="font-heading text-xl leading-snug">Risk</h3>
              <TradePayoff legs={sel.cand.legs} expiry={sel.cand.expiry} r={sel.r} spot={setup.spot} rate={setup.rate} ivShift={ivShift} />
            </section>

            <section aria-labelledby="chain" className="flex min-w-0 flex-col gap-6 max-xl:order-8">
              <h3 id="chain" className="font-heading text-xl leading-snug">Chain detail</h3>
              <ChainHeatmap quotes={quotes} spot={setup.spot} legs={sel.cand.legs} expiry={sel.cand.expiry} />
              <SmileTerm quotes={quotes} spot={setup.spot} expiry={sel.cand.expiry} nextReport={setup.nextReport} />
            </section>
          </>
        )}
      </div>

      <div className="contents xl:sticky xl:top-14 xl:col-start-2 xl:row-start-1 xl:flex xl:max-h-[calc(100vh-4.5rem)] xl:flex-col xl:gap-6 xl:overflow-y-auto print:static print:max-h-none print:overflow-visible">
        <Panel className="max-xl:order-1">
          <PanelHeader>
            <PanelTitle>
              Verdict
              <Info title="How the verdict is set" side="bottom">
                A trade is dropped when the price since the report has moved against the signal by more than one standard deviation of the stock&rsquo;s usual movement over that many days (its one-year realised volatility), and flagged when it is past half a standard deviation or when the first reaction to the report went the other way in the first five days. These thresholds are judgement calls, not published rules.
              </Info>
            </PanelTitle>
            <PanelMeta>{contradicted ? "contradicted" : !rec ? "not recommended" : !edge ? "no edge" : sel && same(sel, recCell) ? "recommended" : sel && same(sel, optimal) ? (sel.r.expectedReturn > 0 ? "best overall" : "least bad") : sel ? daysLabel(sel.r.h) : ""}</PanelMeta>
          </PanelHeader>
          <PanelBody className="flex flex-col gap-4">
            {contradicted && (
              <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                <span className="font-medium text-overvalued">Contradicted: no trade recommended.</span> {signal.reason}.
                {rec && " The trades below show what the model would otherwise pick."}
              </p>
            )}
            {!contradicted && !rec && <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">No tradable {kindText}trade: every {kindText}candidate fails liquidity or carries assignment risk. Click a cell to inspect one anyway.</p>}
            {!contradicted && rec && !edge && <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">No edge: the best tradable {kindText}trade, {legsLabel(rec.legs)}, {fmtDate(rec.expiry)} ({rec.structure}), {rec.best.expectedReturn <= 0
                ? <>is expected to lose {formatPct(-rec.best.expectedReturn, 1)} of capital at risk after costs.</>
                : cautious === null
                  ? <>has no confidence interval on its drift yet.</>
                  : <>is expected to make {formatPct(rec.best.expectedReturn, 1)} of capital at risk after costs, but the drift alone, at the cautious end of its 95% range, earns {formatPct(cautious, 1)} after costs.</>}{" "}
              {breakEven !== null && `To cover its costs by ${fmtDate(rec.best.exitDate)} the drift alone must be ${formatSignedPct(breakEven, 1)}; the study expects ${formatSignedPct(studyDrift, 1)}${studySe === null ? "" : ` (95% range ${formatSignedPct(studyDrift - 1.96 * studySe, 1)} to ${formatSignedPct(studyDrift + 1.96 * studySe, 1)})`}. `}
              It is shown below so you can see why.</p>}
            {rec && edge && (
              <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">
                <span className="font-medium">Recommended: {legsLabel(rec.legs)}, {fmtDate(rec.expiry)} ({rec.structure}).</span>{" "}
                {rec === recommended && <span className="text-muted-foreground">{reason}</span>}
              </p>
            )}
            {notes.length > 0 && (
              <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                {notes.map((n) => (
                  <li key={n.label}>
                    <span className="mr-1.5 rounded border border-border px-1 text-[10px] text-overvalued">{n.label}</span>
                    {n.detail}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Whether post-earnings drift still pays in large companies is contested: Martineau (2022) finds it faded by the mid-2000s, other studies find it persists.
            </p>
          </PanelBody>
        </Panel>

        {sel && (
          <>
            <Panel className="max-xl:order-2">
              <PanelHeader>
                <PanelTitle>Selected trade</PanelTitle>
                <PanelMeta>{legsLabel(sel.cand.legs)} · {fmtDate(sel.cand.expiry)}</PanelMeta>
              </PanelHeader>
              <PanelBody>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <Fact
                    label={credit ? "Credit" : "Cost"}
                    info="Net amount per share times 100 (one contract covers 100 shares) at the estimated fill: mid price plus the share of each leg's half-spread set by Spread paid. For a credit spread it is money received up front."
                    value={usd(Math.abs(sel.r.entryCost) * 100)}
                  />
                  <Fact label="Capital at risk" info="The most you can lose per contract by holding to expiry: the debit paid, or for a credit spread the strike width minus the credit. Expected return is measured against it." value={usd(sel.r.capitalAtRisk * 100)} />
                  <Fact label="Expected return" info="Average return on capital at risk at the sell date, after paying the bid-ask gap in and out, under the controls above." value={formatSignedPct(sel.r.expectedReturn, 1)} className={edge ? tone(sel.r.expectedReturn) : undefined} />
                  <Fact label="Chance of profit" info="The share of modelled outcomes in which the trade sells for more than it cost, or for a credit spread, for more than it was sold for." value={formatPct(sel.r.probProfit, 0)} />
                  <Fact label="Buy by" info="The next session after the latest price data." value={fmtDate(setup.entryDate)} />
                  <Fact label="Sell on" info="The session after the chosen number of trading days held." value={`${fmtDate(sel.r.exitDate)} · ${daysLabel(sel.r.h)}`} />
                </dl>
              </PanelBody>
            </Panel>

            <TradePlan ticker={ticker} setup={setup} cand={sel.cand} r={sel.r} ivShift={ivShift} selKey={`${key(sel.cand)}|${sel.r.h}`} sizingClass="max-xl:order-6" ticketClass="max-xl:order-7" />
          </>
        )}
      </div>
    </div>
  )
}
