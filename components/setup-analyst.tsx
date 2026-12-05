"use client"

import { useMemo, useState } from "react"
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts"

import { Info } from "@/components/info"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { daysLabel, legsLabel } from "@/lib/drift-setups"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { DEFAULTS, search, type Candidate, type Quote, type Result, type Setup } from "@/lib/option-lab"
import { cn } from "@/lib/utils"

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const fmtDate = (iso: string) => date.format(new Date(`${iso}T12:00:00Z`))
const usd = (v: number, digits = 0) =>
  `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`

const KINDS = [
  { key: "any", text: "Any" },
  { key: "option", text: "Option" },
  { key: "spread", text: "Spread" },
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
const CHART_CONFIG: ChartConfig = Object.fromEntries(PARTS.map((p) => [p.key, { label: p.label, color: p.color }]))

const PART_INFO: Record<(typeof PARTS)[number]["key"], string> = {
  drift: "What the stock's average post-announcement drift adds to the position's value.",
  market: "What the equity premium adds. Zero when the market is hedged.",
  carry: "The position's value change with no drift and no market premium: time decay, net of what the stock's growth at the risk-free rate adds. Usually negative for a bought option.",
  costs: "The bid-ask gap paid on the way in and again on the way out.",
  cash: "Interest on the money tied up in the premium, so the position is compared with cash.",
}

const key = (c: Candidate) => `${c.expiry}|${legsLabel(c.legs)}`

type Cell = { cand: Candidate; r: Result }

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { key: T; text: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-border p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
          className={cn("rounded px-2.5 py-0.5", o.key === value ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {o.text}
        </button>
      ))}
    </div>
  )
}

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

const tone = (x: number) => (x > 0 ? "text-undervalued" : x < 0 ? "text-overvalued" : "")

export function SetupAnalyst({ ticker, setup, quotes }: { ticker: string; setup: Setup; quotes: Quote[] }) {
  const [rvRatio, setRvRatio] = useState(DEFAULTS.rvRatio)
  const [erp, setErp] = useState(DEFAULTS.erp)
  const [hedgeMarket, setHedgeMarket] = useState(setup.side === "bear")
  const [kind, setKind] = useState<Kind>("any")
  const [picked, setPicked] = useState<{ id: string; h: number } | null>(null)

  const all = useMemo(() => search(setup, quotes, { rvRatio, erp, hedgeMarket }), [setup, quotes, rvRatio, erp, hedgeMarket])
  const list = useMemo(() => all.filter((c) => kind === "any" || (c.legs.length > 1) === (kind === "spread")), [all, kind])

  const { expiries, holds, cells, optimal, scale } = useMemo(() => {
    const cells = new Map<string, Cell>()
    for (const cand of list) {
      for (const r of cand.curve) {
        const k = `${cand.expiry}|${r.h}`
        const cur = cells.get(k)
        if (!cur || r.expectedReturn > cur.r.expectedReturn) cells.set(k, { cand, r })
      }
    }
    let optimal: Cell | null = null
    let scale = 0
    for (const cell of cells.values()) {
      if (!optimal || cell.r.expectedReturn > optimal.r.expectedReturn) optimal = cell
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
  const sel: Cell | null = chosenCand && chosenResult ? { cand: chosenCand, r: chosenResult } : optimal
  const isSel = (cell: Cell) => sel !== null && key(cell.cand) === key(sel.cand) && cell.r.h === sel.r.h

  const parts = sel
    ? sel.cand.curve.map((r) => ({
        h: r.h,
        total: r.expectedReturn,
        ...Object.fromEntries(PARTS.map((p) => [p.key, r.parts[p.key] / r.entryCost])),
      }))
    : []
  const bestExit = sel?.cand.best.h


  return (
    <div className="flex flex-col gap-6">
      <Panel>
        <PanelBody className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <Slider
            id="rv-ratio"
            label="Realised / implied vol"
            info={`How volatile the stock is expected to be in practice compared with what the option prices imply. The default is ${formatPct(DEFAULTS.rvRatio, 0)}. Lower makes bought options look worse.`}
            value={rvRatio}
            min={0.7}
            max={1.1}
            step={0.05}
            display={formatPct(rvRatio, 0)}
            onChange={setRvRatio}
          />
          <Slider
            id="erp"
            label="Equity premium"
            info="The extra yearly return the model credits the stock for carrying market risk, on top of the risk-free rate. A bull trade gains from it and a bear trade loses."
            value={erp}
            min={0}
            max={0.08}
            step={0.005}
            display={formatPct(erp, 1)}
            disabled={hedgeMarket}
            onChange={setErp}
          />
          <div className="flex items-center gap-2 text-sm">
            <Checkbox id="hedge" checked={hedgeMarket} onChange={(e) => setHedgeMarket(e.target.checked)} />
            <label htmlFor="hedge" className="cursor-pointer">Hedge the market</label>
            <Info title="Hedge the market" side="bottom">
              {setup.side === "bear"
                ? "The put\u2019s expected return assumes you also hold S&P 500 exposure matching the position\u2019s delta, so the index\u2019s rise doesn\u2019t count against it. The hedge\u2019s own cost isn\u2019t modelled. On by default for bearish setups."
                : "Removes the equity premium, as if the trade were paired with an offsetting index position. What is left is the drift against the market, which is what the study measures."}
            </Info>
          </div>
          <Segmented label="Trade" value={kind} options={KINDS} onChange={setKind} />
        </PanelBody>
      </Panel>

      {!sel ? (
        <p className="text-sm text-muted-foreground">No {kind === "any" ? "option" : kind} for {ticker} passes the liquidity filters.</p>
      ) : (
        <>
          <Panel>
            <PanelHeader>
              <PanelTitle>
                Expected return by expiry and holding period
                <Info title="Expected return by expiry and holding period" side="bottom">
                  Each cell is the best structure for that expiry if sold after that many trading days, as an average return on its cost. Teal is a gain and magenta a loss. The outlined cell is the best overall. Click a cell to inspect it.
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

          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <Panel>
              <PanelHeader>
                <PanelTitle>
                  Where decay overtakes drift
                  <Info title="Where decay overtakes drift" side="bottom">
                    The selected trade&rsquo;s expected return if sold after each number of trading days, split into what drives it. The line is the total. The best exit is where holding one more day stops adding to it: the drift gained no longer covers the time decay.
                  </Info>
                </PanelTitle>
                <PanelMeta>{legsLabel(sel.cand.legs)} · {fmtDate(sel.cand.expiry)}</PanelMeta>
              </PanelHeader>
              <PanelBody>
                <ChartContainer
                  config={CHART_CONFIG}
                  className="aspect-auto h-72 w-full"
                  role="img"
                  aria-label={`Chart of expected return against trading days held for ${legsLabel(sel.cand.legs)}, split into drift, market, carry, costs and cash. The best exit is after ${bestExit} days.`}
                >
                  <ComposedChart data={parts} stackOffset="sign" margin={{ left: 4, right: 12, top: 20, bottom: 12 }}>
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
                    {PARTS.map((p) => (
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
                  {PARTS.map((p) => (
                    <span key={p.key} className="flex items-center gap-1.5">
                      <span
                        className="size-2 shrink-0 rounded-[2px]"
                        style={{ background: p.color, opacity: p.hollow ? 0.35 : 1, outline: p.hollow ? `1.5px solid ${p.color}` : undefined }}
                        aria-hidden="true"
                      />
                      {p.label}
                      <Info title={p.label} side="bottom">{PART_INFO[p.key]}</Info>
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
                <PanelTitle>Selected trade</PanelTitle>
                <PanelMeta>{sel === optimal ? (sel.r.expectedReturn > 0 ? "best overall" : "least bad") : daysLabel(sel.r.h)}</PanelMeta>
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
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
                  <Fact label="Cost" info="Net debit per share times 100 (one contract covers 100 shares), at the ask for what you buy and the bid for what you sell. The most you can lose." value={usd(sel.r.entryCost * 100)} />
                  <Fact label="Buy by" info="The next session after the latest price data." value={fmtDate(setup.entryDate)} />
                  <Fact label="Sell on" info="The session after the chosen number of trading days held." value={`${fmtDate(sel.r.exitDate)} · ${daysLabel(sel.r.h)}`} />
                  <Fact label="Expected return" info="Average return on the cost at the sell date, after paying the bid-ask gap in and out, under the controls above." value={formatSignedPct(sel.r.expectedReturn, 1)} className={tone(sel.r.expectedReturn)} />
                  <Fact label="Chance of profit" info="The share of modelled outcomes in which the trade sells for more than it cost." value={formatPct(sel.r.probProfit, 0)} />
                  <Fact
                    label="Break-even move"
                    info="How far the stock must move from today by the sell date for the position to repay its cost. Negative for a put."
                    value={sel.r.breakevenMove === null ? DASH : formatSignedPct(sel.r.breakevenMove, 1)}
                  />
                  <Fact label="Bad case (p10)" info="One modelled outcome in ten is worse than this return." value={formatSignedPct(sel.r.p10, 0)} />
                  <Fact label="Median (p50)" info="Half of modelled outcomes are better than this return and half worse." value={formatSignedPct(sel.r.p50, 0)} />
                  <Fact label="Good case (p90)" info="One modelled outcome in ten is better than this return." value={formatSignedPct(sel.r.p90, 0)} />
                </dl>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                  <Fact label="Delta" info="Shares of stock the position behaves like, per contract. Positive gains when the stock rises." value={(sel.r.greeks.delta * 100).toFixed(1)} />
                  <Fact label="Gamma" info="How many shares delta changes by for each $1 move in the stock, per contract." value={(sel.r.greeks.gamma * 100).toFixed(2)} />
                  <Fact label="Theta / day" info="Dollars the position loses to the passing of one calendar day, per contract, if nothing else moves." value={usd(sel.r.greeks.theta * 100, 2)} />
                  <Fact label="Vega / pt" info="Dollars gained per contract if implied volatility rises one percentage point." value={usd(sel.r.greeks.vega * 100, 2)} />
                </dl>
              </PanelBody>
            </Panel>
          </div>
        </>
      )}
    </div>
  )
}
