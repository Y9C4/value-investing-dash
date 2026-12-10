"use client"

import { useMemo } from "react"
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts"

import { Info } from "@/components/info"
import { fmtDate, usd } from "@/components/trade-format"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import type { Leg, Result } from "@/lib/option-lab"
import { payoffCurve } from "@/lib/trade-plan"

const CONFIG: ChartConfig = {
  atExpiry: { label: "At expiry", color: "var(--color-foreground)" },
  atExit: { label: "On the sell date", color: "var(--cat-3)" },
}
const tag = { fill: "var(--color-foreground)", fontSize: 11 }
const halo = { stroke: "var(--card)", strokeWidth: 3, paintOrder: "stroke" } as const

/** Round-dollar ticks (1, 2 or 5 times a power of ten) covering [lo, hi]; the ends are ticks, so 0 is one when lo < 0 < hi. */
export function niceTicks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 5
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = pow * ([1, 2, 5, 10].find((m) => m * pow >= raw) ?? 10)
  const out: number[] = []
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

export function TradePayoff({ legs, expiry, r, spot, rate, ivShift }: { legs: Leg[]; expiry: string; r: Result; spot: number; rate: number; ivShift: number }) {
  const data = useMemo(() => {
    const strikes = legs.map((l) => l.strike)
    const lo = Math.min(spot * 0.7, ...strikes, r.exitPrice[0]) * 0.95
    const hi = Math.max(spot * 1.3, ...strikes, r.exitPrice[2]) * 1.05
    return payoffCurve(legs, r, rate, expiry, ivShift, lo, hi)
  }, [legs, r, rate, expiry, ivShift, spot])

  const be = r.breakevenMove === null ? null : spot * (1 + r.breakevenMove)
  const gain = r.maxGain === null ? null : r.maxGain * 100
  const loss = -r.maxLoss * 100
  const top = gain ?? Math.max(...data.map((d) => Math.max(d.atExpiry, d.atExit)))
  const pad = 0.1 * (top - loss)
  const ticks = niceTicks(loss - pad, top + pad)

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Profit and loss by stock price
          <Info title="Profit and loss by stock price" side="bottom">
            Dollars per contract against the stock&rsquo;s price. Dashed vertical lines mark spot and the break-even for the sell date; dotted horizontal lines mark the most the trade can make or lose at expiry.
          </Info>
        </PanelTitle>
        <PanelMeta>per contract · sell {fmtDate(r.exitDate)}</PanelMeta>
      </PanelHeader>
      <PanelBody>
        <ChartContainer config={CONFIG} className="aspect-auto h-72 w-full" role="img" aria-label={`Profit and loss per contract against stock price, at expiry and on ${fmtDate(r.exitDate)}. Maximum loss ${usd(-loss)}${gain === null ? ", gain unlimited" : `, maximum gain ${usd(gain)}`}.`}>
          <ComposedChart data={data} margin={{ left: 4, right: 12, top: 20, bottom: 12 }}>
            <CartesianGrid vertical={false} stroke="var(--color-grid)" />
            <ReferenceArea x1={r.exitPrice[0]} x2={r.exitPrice[2]} fill="var(--color-muted-foreground)" fillOpacity={0.14} />
            <ReferenceLine y={0} stroke="var(--color-axis)" />
            <XAxis dataKey="price" type="number" domain={["dataMin", "dataMax"]} allowDataOverflow tickLine={false} axisLine={false} tickMargin={6} tickCount={8} tickFormatter={(v: number) => usd(v)} label={{ value: "Stock price", position: "insideBottom", offset: -8, fill: "var(--color-muted-foreground)", fontSize: 11 }} height={44} />
            <YAxis tickLine={false} axisLine={false} width={64} domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} allowDataOverflow tickFormatter={(v: number) => usd(v)} />
            <ReferenceLine x={spot} stroke="var(--color-foreground)" strokeDasharray="4 3" label={{ value: "Spot", position: "top", ...tag }} />
            {be !== null && (
              <ReferenceLine
                x={be}
                stroke="var(--cat-3)"
                strokeDasharray="4 3"
                label={({ viewBox }: { viewBox: { x: number; y: number; height: number } }) => (
                  <text x={viewBox.x + (be >= spot ? 5 : -5)} y={viewBox.y + viewBox.height / 2} textAnchor={be >= spot ? "start" : "end"} fill="var(--cat-3)" fontSize={11} {...halo}>
                    Break-even
                  </text>
                )}
              />
            )}
            {gain !== null && <ReferenceLine y={gain} stroke="var(--color-undervalued)" strokeDasharray="2 3" label={{ value: `Max gain ${usd(gain)}`, position: "insideTopLeft", fill: "var(--color-undervalued)", fontSize: 11, ...halo }} />}
            <ReferenceLine y={loss} stroke="var(--color-overvalued)" strokeDasharray="2 3" label={{ value: `Max loss ${usd(-loss)}`, position: "insideBottomRight", fill: "var(--color-overvalued)", fontSize: 11, ...halo }} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => `Stock at ${usd(Number(payload?.[0]?.payload?.price), 2)}`}
                  formatter={(value, name) => (
                    <span className="flex w-full justify-between gap-4">
                      <span className="text-muted-foreground">{CONFIG[String(name)]?.label}</span>
                      <span className="font-figure">{usd(Number(value))}</span>
                    </span>
                  )}
                />
              }
            />
            <Line dataKey="atExpiry" type="linear" stroke="var(--color-atExpiry)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="atExit" type="monotone" stroke="var(--color-atExit)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ChartContainer>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 shrink-0 bg-foreground" aria-hidden="true" />
            At expiry ({fmtDate(expiry)})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 shrink-0 bg-muted-foreground/30" aria-hidden="true" />
            Expected exit range (p10 to p90)
            <Info title="Expected exit range" side="top">The model&rsquo;s 10th to 90th percentile for the stock on the sell date.</Info>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 shrink-0" style={{ background: "var(--cat-3)" }} aria-hidden="true" />
            On the sell date{ivShift ? `, IV ${ivShift > 0 ? "+" : "−"}${Math.abs(ivShift)} pts` : ""}
            <Info title="On the sell date" side="top">Black-Scholes value with each leg&rsquo;s implied volatility held, moved by the IV change in Assumptions, after paying the exit half-spread.</Info>
          </span>
        </p>
      </PanelBody>
    </Panel>
  )
}
