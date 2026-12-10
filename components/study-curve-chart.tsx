"use client"

import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts"

import type { EventPath } from "@/components/research-charts"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { formatSignedPct, nicePercentAxis } from "@/lib/format"

// Finer than the portfolio charts' steps, and each prints exactly with two decimals.
const STEPS = [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02]

/** Mean cumulative return by session, scaled to the data: these effects are fractions of a percent. */
export function StudyCurveChart({
  paths,
  xLabel,
  mark,
}: {
  paths: (EventPath & { dashed: boolean })[]
  xLabel: string
  mark?: { day: number; label: string }
}) {
  const rows = new Map<number, Record<string, number>>()
  for (const p of paths) for (const { day, car } of p.points) rows.set(day, { ...rows.get(day), day, [p.key]: car })
  const data = [...rows.values()].sort((a, b) => a.day - b.day)
  const axisLabel = { fill: "var(--color-muted-foreground)", fontSize: 11 }
  const axis = nicePercentAxis(paths.flatMap((p) => p.points.map((q) => q.car)), 5, STEPS)
  const ends = paths.map((p) => `${p.label} ends at ${formatSignedPct(p.points.at(-1)?.car, 2)}`).join("; ")

  return (
    <div className="flex flex-col gap-2">
      {/* No colours in the config: group ids such as "cut >50%" are not valid CSS variable names. */}
      <ChartContainer
        config={Object.fromEntries(paths.map((p) => [p.key, { label: p.label }]))}
        className="aspect-auto h-72 w-full"
        role="img"
        aria-label={`Mean cumulative return against the average stock, by session. ${ends}.`}
      >
        <LineChart data={data} margin={{ left: 4, right: 12, top: 20, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--color-grid)" />
          <ReferenceLine y={0} stroke="var(--color-axis)" />
          {mark && (
            <ReferenceLine
              x={mark.day}
              stroke="var(--color-muted-foreground)"
              strokeDasharray="3 3"
              label={{ value: mark.label, position: "top", ...axisLabel }}
            />
          )}
          <XAxis
            type="number"
            dataKey="day"
            domain={[0, "dataMax"]}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            allowDecimals={false}
            label={{ value: xLabel, position: "insideBottom", offset: -2, ...axisLabel }}
            height={46}
          />
          <YAxis
            type="number"
            domain={axis.domain}
            ticks={axis.ticks}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(v: number) => formatSignedPct(v, 2)}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => `Day ${payload?.[0]?.payload.day}`}
                formatter={(value, name) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">{paths.find((p) => p.key === name)?.label}</span>
                    <span className="font-figure">{formatSignedPct(Number(value), 2)}</span>
                  </span>
                )}
              />
            }
          />
          {paths.map((p) => (
            <Line
              key={p.key}
              dataKey={p.key}
              type="linear"
              stroke={p.color}
              strokeWidth={2}
              strokeDasharray={p.dashed ? "5 3" : undefined}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {paths.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5">
            <span
              className="w-4 shrink-0 border-t-2"
              style={{ borderColor: p.color, borderStyle: p.dashed ? "dashed" : "solid" }}
              aria-hidden="true"
            />
            {p.label}
          </span>
        ))}
      </p>
    </div>
  )
}
