"use client"

import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis } from "recharts"

import { usd } from "@/components/trade-format"
import { niceTicks } from "@/components/trade-payoff"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { formatSignedPct } from "@/lib/format"
import type { PayoffPoint } from "@/lib/journal-greeks"

const axisLabel = { fill: "var(--color-muted-foreground)", fontSize: 11 }
const colorOf = (key: string, v: number) => (key === "Total" ? "var(--cat-1)" : v >= 0 ? "var(--color-undervalued)" : "var(--color-overvalued)")
const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })

export type ReturnDot = { id: number; label: string; expected: number; realised: number; detail: string }

/** One dot per trade: expected return against return so far, with y = x. */
export function ExpectedVsRealised({ dots }: { dots: ReturnDot[] }) {
  const m = Math.max(0.05, Math.ceil((1.1 * Math.max(...dots.flatMap((d) => [Math.abs(d.expected), Math.abs(d.realised)])) - 1e-9) / 0.05) * 0.05)
  const config: ChartConfig = { realised: { label: "Realised", color: "var(--cat-1)" } }
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full sm:h-80" role="img" aria-label={`Scatter of expected return against realised return to date for ${dots.length} trades, with the line where they are equal.`}>
      <ScatterChart margin={{ left: 4, right: 12, top: 12, bottom: 12 }}>
        <CartesianGrid stroke="var(--color-grid)" />
        <ReferenceLine segment={[{ x: -m, y: -m }, { x: m, y: m }]} stroke="var(--color-muted-foreground)" strokeDasharray="4 3" />
        <XAxis type="number" dataKey="expected" name="Expected" domain={[-m, m]} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatSignedPct(v, 0)} label={{ value: "Expected return", position: "insideBottom", offset: -4, ...axisLabel }} height={44} />
        <YAxis type="number" dataKey="realised" name="Realised" domain={[-m, m]} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => formatSignedPct(v, 0)} />
        <ChartTooltip
          cursor={false}
          content={(props) => {
            const d = props.payload?.[0]?.payload as ReturnDot | undefined
            if (!props.active || !d) return null
            return (
              <div className="grid gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
                <span className="font-medium">{d.label}</span>
                <span className="text-muted-foreground">{d.detail}</span>
                <span className="flex justify-between gap-4"><span className="text-muted-foreground">Expected</span><span className="font-figure">{formatSignedPct(d.expected, 1)}</span></span>
                <span className="flex justify-between gap-4"><span className="text-muted-foreground">So far</span><span className="font-figure">{formatSignedPct(d.realised, 1)}</span></span>
              </div>
            )
          }}
        />
        <Scatter data={dots} fill="var(--cat-1)" fillOpacity={0.8} isAnimationActive={false} />
      </ScatterChart>
    </ChartContainer>
  )
}

export type BarRow = { key: string; realised: number | null; expected: number | null }

/** Realised effects beside the expected ones; positive teal, negative magenta, total blue. */
export function GreeksBars({ rows }: { rows: BarRow[] }) {
  const config: ChartConfig = { realised: { label: "Realised" }, expected: { label: "Expected" } }
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full" role="img" aria-label={`Profit and loss by Greek, realised beside expected: ${rows.map((r) => `${r.key} ${r.realised === null ? "none" : usd(r.realised)}`).join(", ")}.`}>
      <BarChart data={rows} margin={{ left: 4, right: 12, top: 12, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--color-grid)" />
        <ReferenceLine y={0} stroke="var(--color-axis)" />
        <XAxis dataKey="key" tickLine={false} axisLine={false} tickMargin={6} />
        <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => usd(v)} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(value, name) => (
                <span className="flex w-full justify-between gap-4">
                  <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                  <span className="font-figure">{usd(Number(value), 2)}</span>
                </span>
              )}
            />
          }
        />
        <Bar dataKey="realised" isAnimationActive={false}>
          {rows.map((r) => <Cell key={r.key} fill={colorOf(r.key, r.realised ?? 0)} />)}
        </Bar>
        <Bar dataKey="expected" isAnimationActive={false}>
          {rows.map((r) => <Cell key={r.key} fill={colorOf(r.key, r.expected ?? 0)} fillOpacity={0.35} />)}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

/** Position value at each mark against what it cost to open. */
export function MarksChart({ marks, cost }: { marks: { date: string; value: number }[]; cost: number }) {
  const config: ChartConfig = { value: { label: "Position value", color: "var(--cat-1)" } }
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full" role="img" aria-label={`Position value at ${marks.length} daily marks against the entry cost of ${usd(cost)}.`}>
      <ComposedChart data={marks} margin={{ left: 4, right: 12, top: 12, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--color-grid)" />
        <ReferenceLine y={cost} stroke="var(--color-muted-foreground)" strokeDasharray="4 3" label={{ value: "Entry cost", position: "insideTopLeft", ...axisLabel }} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={6} tickFormatter={shortDate} />
        <YAxis tickLine={false} axisLine={false} width={64} domain={[(m: number) => Math.min(m, cost), (m: number) => Math.max(m, cost)]} tickFormatter={(v: number) => usd(v)} />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => shortDate(String(p?.[0]?.payload?.date))} formatter={(v) => <span className="font-figure">{usd(Number(v), 2)}</span>} />} />
        <Line dataKey="value" stroke="var(--cat-1)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
      </ComposedChart>
    </ChartContainer>
  )
}

/** Position P&L by stock price at expiry, and today when there is a mark; vertical line at spot. */
export function JournalPayoff({ points, spot, entry }: { points: PayoffPoint[]; spot: number; entry: number }) {
  const hasNow = points.some((p) => p.now !== null)
  const ys = points.flatMap((p) => (p.now === null ? [p.atExpiry] : [p.atExpiry, p.now]))
  const pad = 0.1 * (Math.max(0, ...ys) - Math.min(0, ...ys))
  const ticks = niceTicks(Math.min(0, ...ys) - pad, Math.max(0, ...ys) + pad)
  const config: ChartConfig = { atExpiry: { label: "At expiry", color: "var(--color-foreground)" }, now: { label: "Latest mark", color: "var(--cat-3)" } }
  return (
    <>
      <ChartContainer config={config} className="aspect-auto h-72 w-full" role="img" aria-label="Position profit and loss by stock price at expiry and at the latest mark, with entry and current spot marked.">
        <ComposedChart data={points} margin={{ left: 4, right: 12, top: 20, bottom: 12 }}>
          <CartesianGrid vertical={false} stroke="var(--color-grid)" />
          <ReferenceLine y={0} stroke="var(--color-axis)" />
          <XAxis dataKey="price" type="number" domain={["dataMin", "dataMax"]} tickLine={false} axisLine={false} tickMargin={6} tickCount={7} tickFormatter={(v: number) => usd(v)} label={{ value: "Stock price", position: "insideBottom", offset: -8, ...axisLabel }} height={44} />
          <YAxis tickLine={false} axisLine={false} width={64} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={(v: number) => usd(v)} />
          <ReferenceLine x={entry} stroke="var(--color-muted-foreground)" strokeDasharray="2 3" label={{ value: "Entry", position: "insideTopLeft", ...axisLabel }} />
          <ReferenceLine x={spot} stroke="var(--color-foreground)" strokeDasharray="4 3" label={{ value: "Spot", position: "top", fill: "var(--color-foreground)", fontSize: 11 }} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, p) => `Stock at ${usd(Number(p?.[0]?.payload?.price), 2)}`}
                formatter={(v, name) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                    <span className="font-figure">{usd(Number(v))}</span>
                  </span>
                )}
              />
            }
          />
          <Line dataKey="atExpiry" type="linear" stroke="var(--color-atExpiry)" strokeWidth={2} dot={false} isAnimationActive={false} />
          {hasNow && <Line dataKey="now" type="monotone" stroke="var(--color-now)" strokeWidth={2} dot={false} isAnimationActive={false} />}
        </ComposedChart>
      </ChartContainer>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 shrink-0 bg-foreground" aria-hidden="true" />At expiry</span>
        {hasNow && <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 shrink-0" style={{ background: "var(--cat-3)" }} aria-hidden="true" />Latest mark</span>}
      </p>
    </>
  )
}
