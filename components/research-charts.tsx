"use client"

import { useRouter } from "next/navigation"
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { STRATEGIES, formatMonth, type StrategyKey } from "@/lib/evidence"
import { formatSignedPct } from "@/lib/format"

/**
 * The backtest charts on /research. Data arrives from the server already
 * shaped; these only draw. Colours are the `--cat-*` tokens (validated with the
 * dataviz skill against both card surfaces) and follow the strategy, never its
 * rank, so a strategy is the same colour in every chart.
 */

const STRATEGY_CONFIG: ChartConfig = STRATEGIES
const KEYS = Object.keys(STRATEGIES) as StrategyKey[]

/** Evenly spaced ticks from −lim to lim, in steps of `step`. */
const ticks = (lim: number, step: number) =>
  Array.from({ length: Math.round((2 * lim) / step) + 1 }, (_, i) => Math.round((-lim + i * step) * 1e6) / 1e6)

const signed = (x: number, digits: number) =>
  `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(digits)}`

export function CumulativeIcChart({
  rows,
  holdoutStart,
  holdoutEnd,
}: {
  rows: ({ date: string } & Record<StrategyKey, number>)[]
  holdoutStart: string
  holdoutEnd: string
}) {
  return (
    <ChartContainer config={STRATEGY_CONFIG} className="aspect-auto h-72 w-full">
      <LineChart data={rows} margin={{ left: 4, right: 12, top: 20 }}>
        <CartesianGrid vertical={false} stroke="var(--color-grid)" />
        <ReferenceArea
          x1={holdoutStart}
          x2={holdoutEnd}
          fill="var(--color-muted)"
          fillOpacity={0.6}
          label={{ value: "Unseen test", position: "insideTopLeft", fill: "var(--color-muted-foreground)", fontSize: 11 }}
        />
        <ReferenceLine y={0} stroke="var(--color-axis)" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={28}
          tickFormatter={formatMonth}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={40}
          tickFormatter={(v: number) => v.toFixed(1)}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(value) => `Through ${formatMonth(String(value))}`}
              formatter={(value, name) => (
                <span className="flex w-full justify-between gap-4">
                  <span className="text-muted-foreground">
                    {STRATEGIES[name as StrategyKey]?.label}
                  </span>
                  <span className="font-figure">{Number(value).toFixed(2)}</span>
                </span>
              )}
            />
          }
        />
        <ChartLegend
          content={<ChartLegendContent />}
          itemSorter={(item) => KEYS.indexOf(item.dataKey as StrategyKey)}
        />
        {(Object.keys(STRATEGIES) as StrategyKey[]).map((key) => (
          <Line
            key={key}
            dataKey={key}
            type="linear"
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        ))}
      </LineChart>
    </ChartContainer>
  )
}

const SAMPLE_LABELS = { development: "Design period", holdout: "Unseen test" }

/** Mean next-month factor-adjusted return by quintile, development beside holdout. */
export function QuintileChart({
  strategy,
  rows,
  lim,
}: {
  strategy: StrategyKey
  rows: { quintile: string; development: number; holdout: number }[]
  /** Shared y-limit, so the three panels compare on one scale. */
  lim: number
}) {
  const color = STRATEGIES[strategy].color
  return (
    <ChartContainer
      config={{
        development: { label: "Design period", color },
        holdout: { label: "Unseen test", color },
      }}
      className="aspect-auto h-52 w-full"
    >
      <BarChart data={rows} margin={{ left: 4, right: 4, top: 8 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--color-grid)" />
        <ReferenceLine y={0} stroke="var(--color-axis)" />
        <XAxis dataKey="quintile" tickLine={false} axisLine={false} tickMargin={6} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          domain={[-lim, lim]}
          ticks={ticks(lim, lim / 2)}
          tickFormatter={(v: number) => `${signed(v * 100, 1)}%`}
        />
        <ChartTooltip
          cursor={{ fill: "var(--color-muted)", opacity: 0.4 }}
          content={
            <ChartTooltipContent
              formatter={(value, name) => (
                <span className="flex w-full justify-between gap-4">
                  <span className="text-muted-foreground">
                    {SAMPLE_LABELS[name as keyof typeof SAMPLE_LABELS]}
                  </span>
                  <span className="font-figure">{signed(Number(value) * 100, 2)}% / month</span>
                </span>
              )}
            />
          }
        />
        <Bar dataKey="development" fill="var(--color-development)" radius={[2, 2, 0, 0]} />
        {/* Holdout: the same hue, hollow, so the two samples differ by more than colour. */}
        <Bar dataKey="holdout" radius={[2, 2, 0, 0]}>
          {rows.map((row) => (
            <Cell
              key={row.quintile}
              fill="var(--color-holdout)"
              fillOpacity={0.25}
              stroke="var(--color-holdout)"
              strokeWidth={1.5}
            />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

/**
 * Calibration: decile mean predicted alpha against realised, with the 45°
 * line a calibrated forecast would follow.
 */
export function CalibrationChart({
  development,
  holdout,
}: {
  development: [number, number][]
  holdout: [number, number][]
}) {
  const toPoints = (rows: [number, number][]) =>
    rows.map(([predicted, realised], i) => ({ predicted, realised, decile: i + 1 }))
  const all = [...development, ...holdout].flat()
  const lim = Math.ceil(Math.max(...all.map(Math.abs)) * 20) / 20

  return (
    <ChartContainer
      config={{
        development: { label: "Design period", color: "var(--cat-3)" },
        holdout: { label: "Unseen test", color: "var(--cat-3)" },
      }}
      className="aspect-square max-h-80 w-full"
    >
      <ScatterChart margin={{ left: 4, right: 12, top: 8, bottom: 8 }}>
        <CartesianGrid stroke="var(--color-grid)" />
        <ReferenceLine
          segment={[
            { x: -lim, y: -lim },
            { x: lim, y: lim },
          ]}
          stroke="var(--color-muted-foreground)"
          strokeDasharray="3 3"
          label={{ value: "perfect forecast", position: "insideTopRight", fill: "var(--color-muted-foreground)", fontSize: 11 }}
        />
        <ReferenceLine x={0} stroke="var(--color-axis)" />
        <ReferenceLine y={0} stroke="var(--color-axis)" />
        <XAxis
          type="number"
          dataKey="predicted"
          domain={[-lim, lim]}
          ticks={ticks(lim, lim > 0.15 ? 0.1 : 0.05)}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: number) => `${signed(v * 100, 0)}`}
          label={{ value: "Predicted gap, pp a year", position: "insideBottom", offset: -4, fill: "var(--color-muted-foreground)", fontSize: 11 }}
        />
        <YAxis
          type="number"
          dataKey="realised"
          domain={[-lim, lim]}
          ticks={ticks(lim, lim > 0.15 ? 0.1 : 0.05)}
          tickLine={false}
          axisLine={false}
          width={36}
          tickFormatter={(v: number) => `${signed(v * 100, 0)}`}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(_, __, item) => {
                const p = item.payload as { predicted: number; realised: number; decile: number }
                return (
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">Group {p.decile} of 10</span>
                    <span className="text-muted-foreground">
                      Predicted <span className="font-figure text-foreground">{signed(p.predicted * 100, 1)} pp</span>, earned{" "}
                      <span className="font-figure text-foreground">{signed(p.realised * 100, 1)} pp</span>
                    </span>
                  </span>
                )
              }}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Scatter name="development" data={toPoints(development)} fill="var(--color-development)" shape="circle" line={{ strokeWidth: 1.5 }} />
        <Scatter
          name="holdout"
          data={toPoints(holdout)}
          fill="var(--color-holdout)"
          fillOpacity={0.2}
          stroke="var(--color-holdout)"
          strokeWidth={1.5}
          shape="triangle"
          line={{ stroke: "var(--color-holdout)", strokeWidth: 1.5, strokeDasharray: "4 3" }}
        />
      </ScatterChart>
    </ChartContainer>
  )
}

export type EventPath = { key: string; label: string; color: string; points: { day: number; car: number }[] }
export type EventDot = {
  id: string
  label: string
  href?: string
  day: number
  car: number
  /** The key of the path this event belongs to; sets its colour and the average it is compared with. */
  group: string
  detail?: string
}

type PlottedDot = EventDot & { y: number; pinned: boolean; average?: number }

const ROUND_TO = 0.05

/** Average paths after an announcement, plus one dot per recent one; outliers pin to the edge. */
export function EventDriftChart({
  paths,
  band,
  events = [],
  xLabel,
  yLabel,
  eventLabel = "a stock that reported recently",
  lastDay = 60,
}: {
  paths: EventPath[]
  band?: [string, string]
  events?: EventDot[]
  xLabel: string
  yLabel: string
  eventLabel?: string
  /** Right edge of the x axis; the studies on other events can run past day 60. */
  lastDay?: number
}) {
  const router = useRouter()
  const rows = new Map<number, Record<string, number | number[]>>()
  for (const p of paths) {
    for (const { day, car } of p.points) {
      const row = rows.get(day) ?? { day }
      row[p.key] = car
      rows.set(day, row)
    }
  }
  const data = [...rows.values()]
    .sort((a, b) => Number(a.day) - Number(b.day))
    .map((row) => (band ? { ...row, band: [row[band[0]], row[band[1]]] } : row))

  const colorOf = Object.fromEntries(paths.map((p) => [p.key, p.color]))
  const averageAt = (group: string, day: number) => paths.find((p) => p.key === group)?.points.find((q) => q.day === day)?.car

  const pathMax = Math.max(0, ...paths.flatMap((p) => p.points.map((q) => Math.abs(q.car))))
  const dotAbs = events.map((e) => Math.abs(e.car)).sort((a, b) => a - b)
  const p90 = dotAbs.length ? dotAbs[Math.floor(0.9 * (dotAbs.length - 1))] : 0
  // Rounded up to the next 5%, never tighter than ±5%.
  const limit = Math.max(ROUND_TO, Math.ceil((Math.max(p90, pathMax) - 1e-9) / ROUND_TO) * ROUND_TO)
  const step = limit <= 0.2 ? 0.05 : 0.1
  const half = Math.floor(limit / step)
  const ticks = Array.from({ length: half * 2 + 1 }, (_, i) => Number(((i - half) * step).toFixed(4)))

  const dots: PlottedDot[] = events.map((e) => ({
    ...e,
    y: Math.max(-limit, Math.min(limit, e.car)),
    pinned: Math.abs(e.car) > limit,
    average: averageAt(e.group, e.day),
  }))

  const config: ChartConfig = Object.fromEntries(paths.map((p) => [p.key, { label: p.label, color: p.color }]))
  const axisLabel = { fill: "var(--color-muted-foreground)", fontSize: 11 }

  return (
    <div className="flex flex-col gap-2">
      <ChartContainer
        config={config}
        className="aspect-auto h-72 w-full sm:h-80"
        role="img"
        aria-label={`Chart of ${yLabel} against ${xLabel}, from the announcement to day ${lastDay}, for ${paths.map((p) => p.label).join(" and ")}${events.length ? `, with ${events.length} dots, one per recent announcement` : ""}. The groups separate during the reaction, then drift slowly.`}
      >
        <ComposedChart data={data} margin={{ left: 4, right: 12, top: 12, bottom: 12 }}>
          <CartesianGrid vertical={false} stroke="var(--color-grid)" />
          <ReferenceArea x1={-1} x2={1} fill="var(--color-muted-foreground)" fillOpacity={0.12} label={{ value: "Reaction", position: "insideBottomLeft", offset: -16, ...axisLabel }} />
          <ReferenceArea x1={1} x2={lastDay} fillOpacity={0} label={{ value: "Drift", position: "insideBottom", offset: -16, ...axisLabel }} />
          <ReferenceLine y={0} stroke="var(--color-axis)" />
          <XAxis
            type="number"
            dataKey="day"
            domain={[-1, lastDay]}
            ticks={[-1, 1, ...[10, 20, 30, 40, 50, 60, 70, 80, 90].filter((t) => t < lastDay), lastDay]}
            tickLine={false}
            axisLine={false}
            tickMargin={22}
            label={{ value: xLabel, position: "insideBottom", offset: -4, ...axisLabel }}
            height={58}
          />
          <YAxis
            type="number"
            domain={[-limit, limit]}
            ticks={ticks}
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={(v: number) => formatSignedPct(v, 0)}
          />
          <ChartTooltip
            cursor={false}
            shared={false}
            content={(props) => {
              const d = props.payload?.map((x) => x.payload as PlottedDot).find((x) => x && "id" in x)
              if (!props.active || !d) return null
              return (
                <div className="grid gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
                  <span className="font-medium">{d.label}</span>
                  {d.detail && <span className="text-muted-foreground">{d.detail}</span>}
                  <span className="flex justify-between gap-4">
                    <span className="text-muted-foreground">So far, day {d.day}</span>
                    <span className="font-figure">{formatSignedPct(d.car, 1)}</span>
                  </span>
                  <span className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Group average</span>
                    <span className="font-figure">{formatSignedPct(d.average, 1)}</span>
                  </span>
                </div>
              )
            }}
          />
          {band && <Area dataKey="band" stroke="none" fill="var(--color-muted-foreground)" fillOpacity={0.12} activeDot={false} isAnimationActive={false} />}
          {paths.map((p) => (
            <Line key={p.key} dataKey={p.key} type="linear" stroke={p.color} strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} />
          ))}
          {events.length > 0 && (
            <Scatter
              data={dots}
              dataKey="y"
              isAnimationActive={false}
              shape={(props: unknown) => {
                const { cx = 0, cy = 0, payload } = props as { cx?: number; cy?: number; payload: PlottedDot }
                const fill = colorOf[payload.group]
                const open = payload.href ? () => router.push(payload.href!) : undefined
                return payload.pinned ? (
                  <path
                    d={payload.car > 0 ? `M${cx},${cy - 2} l5,8 h-10 z` : `M${cx},${cy + 2} l5,-8 h-10 z`}
                    fill={fill}
                    fillOpacity={0.6}
                    className={payload.href ? "cursor-pointer" : undefined}
                    onClick={open}
                  />
                ) : (
                  <circle cx={cx} cy={cy} r={3.5} fill={fill} fillOpacity={0.8} className={payload.href ? "cursor-pointer" : undefined} onClick={open} />
                )
              }}
            />
          )}
        </ComposedChart>
      </ChartContainer>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {paths.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 shrink-0" style={{ background: p.color }} aria-hidden="true" />
            {p.label}
          </span>
        ))}
        {events.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
            {eventLabel}
          </span>
        )}
      </p>
    </div>
  )
}
