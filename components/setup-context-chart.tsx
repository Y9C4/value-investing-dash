"use client"

import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts"

import { Info } from "@/components/info"
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import type { Candle } from "@/lib/closes"
import { formatSharePrice, formatSignedPct } from "@/lib/format"

const SESSIONS_BEFORE = 30
const VOL_WINDOW = 60

type Row = { x: number; date?: string; close?: number; proj?: number; band?: [number, number] }

const config: ChartConfig = {
  close: { label: "Close", color: "var(--series-1)" },
  proj: { label: "Expected drift", color: "var(--cat-3)" },
}

/** Daily-return standard deviation over the last `VOL_WINDOW` closes. */
function recentVol(closes: number[]) {
  const r = closes.slice(-VOL_WINDOW - 1).flatMap((c, i, a) => (i ? [c / a[i - 1] - 1] : []))
  if (r.length < 2) return 0
  const mean = r.reduce((s, v) => s + v, 0) / r.length
  return Math.sqrt(r.reduce((s, v) => s + (v - mean) ** 2, 0) / (r.length - 1))
}

/** Closes around the report with the side's historical drift projected from today to day 60. */
export function SetupContextChart({
  candles,
  reportDate,
  daysElapsed,
  expected,
  side,
}: {
  candles: Candle[]
  reportDate: string
  daysElapsed: number
  /** The side's mean cumulative return against the average reporting stock by drift day, as `expectedCurve` gives it. */
  expected: { day: number; car: number }[]
  side: "bull" | "bear"
}) {
  const day0 = candles.findIndex((c) => c.date.slice(0, 10) >= reportDate)
  if (day0 < 0 || candles.length - day0 < 2) return null

  const shown = candles.slice(Math.max(0, day0 - SESSIONS_BEFORE))
  const first = Math.max(0, day0 - SESSIONS_BEFORE)
  const rows: Row[] = shown.map((c, i) => ({ x: first + i - day0, date: c.date.slice(0, 10), close: c.close }))
  const today = rows[rows.length - 1]
  const base = today.close!

  const car = (d: number) => expected.find((p) => p.day === d)?.car
  const from = car(daysElapsed)
  const sd = recentVol(candles.map((c) => c.close))
  if (from !== undefined && daysElapsed < 60) {
    today.proj = base
    today.band = [base, base]
    for (let d = daysElapsed + 1; d <= 60; d++) {
      const to = car(d)
      if (to === undefined) continue
      const proj = base * (1 + to - from)
      const spread = proj * sd * Math.sqrt(d - daysElapsed)
      rows.push({ x: today.x + d - daysElapsed, proj, band: [proj - spread, proj + spread] })
    }
  }

  const values = rows.flatMap((r) => [r.close, ...(r.band ?? [])]).filter((v): v is number => v !== undefined)
  const pad = (Math.max(...values) - Math.min(...values)) * 0.05
  const domain: [number, number] = [Math.min(...values) - pad, Math.max(...values) + pad]
  const last = rows[rows.length - 1]
  const end = rows.length > shown.length ? last.proj! : null
  const axisLabel = { fill: "var(--color-muted-foreground)", fontSize: 11 }
  const label = side === "bull" ? "top" : "bottom"

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Price around the report
          <Info title="Price around the report" side="bottom">
            Closes from {SESSIONS_BEFORE} sessions before the report; shaded days are the reaction window (&minus;1 to +1). The dashed line
            applies the {label} fifth&rsquo;s average drift against the average reporting stock, from today to day 60 at full size, to
            today&rsquo;s close: the move if the index is flat.
          </Info>
        </PanelTitle>
        <PanelMeta>
          {end !== null ? `expected day 60 ${formatSharePrice(end)} (${formatSignedPct(end / base - 1, 1)})` : "closing prices"}
        </PanelMeta>
      </PanelHeader>
      <PanelBody>
        <ChartContainer
          config={config}
          className="aspect-auto h-72 w-full"
          role="img"
          aria-label={`Closing prices from ${rows[0].date} to ${today.date}, with the report on ${reportDate}${end !== null ? ` and an expected path to day 60 near ${formatSharePrice(end)}` : ""}.`}
        >
          <ComposedChart data={rows} margin={{ left: 4, right: 12, top: 12, bottom: 12 }}>
            <CartesianGrid vertical={false} stroke="var(--color-grid)" />
            <ReferenceArea x1={-1} x2={1} fill="var(--color-muted-foreground)" fillOpacity={0.12} />
            <ReferenceLine x={0} stroke="var(--color-axis)" label={{ value: "Report", position: "insideTopRight", ...axisLabel }} />
            <XAxis
              type="number"
              dataKey="x"
              domain={[rows[0].x, last.x]}
              tickCount={8}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => (v > 0 ? `+${v}` : String(v))}
              label={{ value: "Sessions from the report", position: "insideBottom", offset: -8, ...axisLabel }}
              height={44}
            />
            <YAxis
              type="number"
              domain={domain}
              tickCount={5}
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(v: number) => `$${v.toFixed(0)}`}
            />
            <ChartTooltip
              cursor={{ stroke: "var(--color-axis)" }}
              content={({ active, payload }) => {
                const r = payload?.[0]?.payload as Row | undefined
                if (!active || !r) return null
                return (
                  <div className="grid gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
                    <span className="font-medium">{r.date ?? `Session ${r.x > 0 ? "+" : ""}${r.x}`}</span>
                    {r.close !== undefined && (
                      <span className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Close</span>
                        <span className="font-figure">{formatSharePrice(r.close)}</span>
                      </span>
                    )}
                    {r.proj !== undefined && r.band && r.close === undefined && (
                      <>
                        <span className="flex justify-between gap-4">
                          <span className="text-muted-foreground">Expected</span>
                          <span className="font-figure">{formatSharePrice(r.proj)}</span>
                        </span>
                        <span className="flex justify-between gap-4">
                          <span className="text-muted-foreground">&plusmn;1 sd of own volatility</span>
                          <span className="font-figure">
                            {formatSharePrice(r.band[0])} to {formatSharePrice(r.band[1])}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                )
              }}
            />
            <Area dataKey="band" stroke="none" fill="var(--cat-3)" fillOpacity={0.15} activeDot={false} isAnimationActive={false} />
            <Line dataKey="close" type="linear" stroke="var(--color-close)" strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} />
            <Line dataKey="proj" type="linear" stroke="var(--cat-3)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} />
          </ComposedChart>
        </ChartContainer>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 shrink-0" style={{ background: "var(--series-1)" }} aria-hidden="true" />
            Close
          </span>
          {end !== null && (
            <>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 shrink-0" style={{ background: "var(--cat-3)" }} aria-hidden="true" />
                Expected drift
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 shrink-0" style={{ background: "var(--cat-3)", opacity: 0.3 }} aria-hidden="true" />
                ±1 sd band
                <Info title="Band" side="top">
                  One standard deviation of this stock&rsquo;s own daily moves over the last {VOL_WINDOW} sessions, scaled by the square root of the days ahead. It is not the historical spread of the drift.
                </Info>
              </span>
            </>
          )}
        </p>
      </PanelBody>
    </Panel>
  )
}
