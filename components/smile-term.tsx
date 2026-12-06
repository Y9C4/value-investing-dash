"use client"

import { useMemo } from "react"
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts"

import { Info } from "@/components/info"
import { fmtDate, usd } from "@/components/trade-format"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { formatPct } from "@/lib/format"
import type { Quote } from "@/lib/option-lab"
import { shortExpiry } from "@/lib/trade-plan"

const SMILE: ChartConfig = { C: { label: "Calls", color: "var(--cat-1)" }, P: { label: "Puts", color: "var(--cat-2)" } }
const TERM: ChartConfig = { before: { label: "Before next report", color: "var(--cat-1)" }, after: { label: "After next report", color: "var(--cat-2)" } }

const pct0 = (v: number) => `${(v * 100).toFixed(0)}%`
const axisLabel = { fill: "var(--color-muted-foreground)", fontSize: 11 }

export function SmileTerm({ quotes, spot, expiry, nextReport }: { quotes: Quote[]; spot: number; expiry: string; nextReport: string }) {
  const priced = useMemo(() => quotes.filter((q) => q.bid > 0 && q.iv > 0), [quotes])

  const smile = useMemo(() => {
    const rows = new Map<number, { strike: number; C?: number; P?: number }>()
    for (const q of priced) {
      if (q.expiry !== expiry || Math.abs(q.strike / spot - 1) > 0.3) continue
      const row = rows.get(q.strike) ?? { strike: q.strike }
      row[q.type] = q.iv
      rows.set(q.strike, row)
    }
    return [...rows.values()].sort((a, b) => a.strike - b.strike)
  }, [priced, expiry, spot])

  const term = useMemo(() => {
    const nearest = new Map<string, Quote[]>()
    for (const q of priced) {
      const list = nearest.get(q.expiry)
      if (!list) nearest.set(q.expiry, [q])
      else {
        const d = Math.abs(list[0].strike - spot)
        const e = Math.abs(q.strike - spot)
        if (e < d) nearest.set(q.expiry, [q])
        else if (e === d) list.push(q)
      }
    }
    return [...nearest.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([e, qs]) => {
        const iv = qs.reduce((s, q) => s + q.iv, 0) / qs.length
        return { expiry: e, label: shortExpiry(e), before: e <= nextReport ? iv : undefined, after: e > nextReport ? iv : undefined }
      })
  }, [priced, spot, nextReport])

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Smile and term structure
          <Info title="Smile and term structure" side="bottom">
            Implied volatility, always solved from each contract&rsquo;s mid price. Left: volatility by strike for the selected trade&rsquo;s expiry, calls and puts, with spot marked. A steeper left side means the market pays more for downside protection. Right: volatility at the strike nearest spot for each expiry. Expiries after the next report span that earnings event, so they carry its premium.
          </Info>
        </PanelTitle>
        <PanelMeta>next report {fmtDate(nextReport)}</PanelMeta>
      </PanelHeader>
      <PanelBody className="grid gap-6 lg:grid-cols-2">
        <figure className="min-w-0">
          <figcaption className="mb-2 text-xs text-muted-foreground">IV by strike · {fmtDate(expiry)}</figcaption>
          <ChartContainer config={SMILE} className="aspect-auto h-64 w-full" role="img" aria-label={`Implied volatility by strike for the ${fmtDate(expiry)} expiry, calls and puts, spot ${usd(spot, 2)}.`}>
            <ComposedChart data={smile} margin={{ left: 4, right: 12, top: 20, bottom: 12 }}>
              <CartesianGrid vertical={false} stroke="var(--color-grid)" />
              <XAxis dataKey="strike" type="number" domain={["dataMin", "dataMax"]} tickLine={false} axisLine={false} tickMargin={6} tickFormatter={(v: number) => usd(v)} label={{ value: "Strike", position: "insideBottom", offset: -8, ...axisLabel }} height={44} />
              <YAxis tickLine={false} axisLine={false} width={40} domain={["auto", "auto"]} tickFormatter={pct0} />
              <ReferenceLine x={spot} stroke="var(--color-foreground)" strokeDasharray="4 3" label={{ value: "Spot", position: "top", fill: "var(--color-foreground)", fontSize: 11 }} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, payload) => `Strike ${usd(Number(payload?.[0]?.payload?.strike), 2)}`}
                    formatter={(value, name) => (
                      <span className="flex w-full justify-between gap-4">
                        <span className="text-muted-foreground">{SMILE[String(name)]?.label}</span>
                        <span className="font-figure">{formatPct(Number(value), 1)}</span>
                      </span>
                    )}
                  />
                }
              />
              <Line dataKey="C" type="linear" stroke="var(--color-C)" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
              <Line dataKey="P" type="linear" stroke="var(--color-P)" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
            </ComposedChart>
          </ChartContainer>
          <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
            {(["C", "P"] as const).map((k) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 shrink-0" style={{ background: `var(--cat-${k === "C" ? 1 : 2})` }} aria-hidden="true" />
                {SMILE[k].label}
              </span>
            ))}
          </p>
        </figure>

        <figure className="min-w-0">
          <figcaption className="mb-2 text-xs text-muted-foreground">ATM IV by expiry</figcaption>
          <ChartContainer config={TERM} className="aspect-auto h-64 w-full" role="img" aria-label="At-the-money implied volatility by expiry; expiries after the next report are highlighted.">
            <BarChart data={term} margin={{ left: 4, right: 12, top: 20, bottom: 12 }}>
              <CartesianGrid vertical={false} stroke="var(--color-grid)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} interval={0} fontSize={11} height={44} />
              <YAxis tickLine={false} axisLine={false} width={40} tickFormatter={pct0} />
              <ReferenceLine x={shortExpiry(expiry)} stroke="var(--color-foreground)" strokeDasharray="4 3" label={{ value: "Selected", position: "top", fill: "var(--color-foreground)", fontSize: 11 }} />
              <ChartTooltip
                cursor={{ fill: "var(--color-muted)", opacity: 0.4 }}
                content={
                  <ChartTooltipContent
                    formatter={(value, name) => (
                      <span className="flex w-full justify-between gap-4">
                        <span className="text-muted-foreground">{TERM[String(name)]?.label}</span>
                        <span className="font-figure">{formatPct(Number(value), 1)}</span>
                      </span>
                    )}
                  />
                }
              />
              <Bar dataKey="before" stackId="iv" fill="var(--color-before)" isAnimationActive={false} />
              <Bar dataKey="after" stackId="iv" fill="var(--color-after)" isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
          <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
            {(["before", "after"] as const).map((k, i) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-[2px]" style={{ background: `var(--cat-${i + 1})` }} aria-hidden="true" />
                {TERM[k].label}
              </span>
            ))}
          </p>
        </figure>
      </PanelBody>
    </Panel>
  )
}
