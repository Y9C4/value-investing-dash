import Link from "next/link"
import { RiArrowRightLine } from "@remixicon/react"

import {
  CalibrationChart,
  CumulativeIcChart,
  QuintileChart,
} from "@/components/research-charts"
import { TStat } from "@/components/t-stat"
import { Details, Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DEVELOPMENT_SPAN,
  EVIDENCE,
  HOLDOUT_SPAN,
  cumulativeIc,
  STRATEGIES,
  type SampleStats,
  type StrategyKey,
  formatStat,
} from "@/lib/evidence"
import evidenceNotebook from "./_data/notebook-evidence.json"
import backtestNotebook from "./_data/notebook-backtest.json"

export const metadata = {
  title: "Backtest results",
  description:
    "How well the stock ranking predicted later returns, including a test on data it had never seen, with the Jupyter notebooks behind the numbers.",
}

const KEYS = Object.keys(STRATEGIES) as StrategyKey[]

const NOTEBOOKS = [
  {
    slug: "evidence",
    data: evidenceNotebook,
    blurb:
      "Recalculates every backtest figure on this site, for the design period and the unseen test. Source of the charts and table above.",
  },
  {
    slug: "backtest",
    data: backtestNotebook,
    blurb:
      "Design study: the four reverse-DCF models against simple ratios, growth assumptions, the required-return benchmark and other candidate signals. Models are combined by plain mean, the rule used before the switch to the median.",
  },
]

const signed = (x: number, digits: number) =>
  `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(digits)}`

const byId = (id: string) => EVIDENCE.signals.find((s) => s.id === id)!

function SampleCells({ s }: { s: Pick<SampleStats, "ic" | "t" | "hit" | "spread"> }) {
  return (
    <>
      <TableCell className="border-l border-border text-right font-figure">{s.ic.toFixed(3)}</TableCell>
      <TableCell className="text-right"><TStat t={s.t} /></TableCell>
      <TableCell className="text-right font-figure text-muted-foreground">{Math.round(s.hit * 100)}%</TableCell>
      <TableCell className="text-right font-figure">{signed(s.spread * 100, 2)}%</TableCell>
    </>
  )
}

export default function ResearchPage() {
  const vm = byId(STRATEGIES.vm.id)
  const passing = EVIDENCE.signals.filter((s) => s.holdout.t >= 2)
  const keptShare = vm.holdout.ic / vm.development.ic

  const bestInDevelopment = EVIDENCE.signals.every((s) => s.development.ic <= vm.development.ic)

  const quintileRows = (key: StrategyKey) => {
    const s = byId(STRATEGIES[key].id)
    return s.development.quintiles.map((d, i) => ({
      quintile: `Q${i + 1}`,
      development: d,
      holdout: s.holdout.quintiles[i],
    }))
  }

  // One y-scale for the three quintile panels, rounded up to the next 0.5% a month.
  const quintileLim =
    Math.ceil(
      Math.max(...KEYS.flatMap((k) => quintileRows(k).flatMap((r) => [Math.abs(r.development), Math.abs(r.holdout)]))) * 200
    ) / 200

  return (
    <div className="flex flex-col gap-8 px-6 py-6 lg:px-10">
      <section aria-labelledby="verdict" className="grid gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <h2 id="verdict" className="font-heading text-2xl leading-snug">
            {vm.holdout.t >= 2
              ? "On unseen data, the ranking held up."
              : vm.holdout.ic > 0
                ? "On unseen data, the ranking weakened and may reflect chance."
                : "On unseen data, the ranking did not work."}
          </h2>
          <p className="text-sm leading-relaxed">
            The value + momentum score was designed on {vm.development.months}{" "}
            months of history, locked, then tested on {vm.holdout.months} later
            months. It retained {Math.round(keptShare * 100)}% of its predictive
            strength, measured by rank IC: agreement between a month&rsquo;s
            ranking and next-month returns, where 0 is chance. The method for
            combining the four models changed after that first test (below), so
            the test months have been viewed twice.
          </p>
          <dl className="grid grid-cols-3 gap-px overflow-clip rounded-lg border border-border bg-border [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5">
            <div>
              <dt className="text-xs text-muted-foreground">Design period IC</dt>
              <dd className="font-figure text-xl">{vm.development.ic.toFixed(3)}</dd>
              <dd className="font-figure text-xs text-muted-foreground">t = {vm.development.t.toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Unseen test IC</dt>
              <dd className="font-figure text-xl">{vm.holdout.ic.toFixed(3)}</dd>
              <dd className="font-figure text-xs text-muted-foreground">t = {vm.holdout.t.toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Positive months</dt>
              <dd className="font-figure text-xl">{Math.round(vm.holdout.hit * 100)}%</dd>
              <dd className="font-figure text-xs text-muted-foreground">
                {Math.round(vm.holdout.hit * vm.holdout.months)} of {vm.holdout.months} test months
              </dd>
            </div>
          </dl>
          <Details summary="How the test was run">
            <p>
              Every design choice used {DEVELOPMENT_SPAN}
              {bestInDevelopment && (
                <>, where value + momentum had the highest rank IC of the {EVIDENCE.signals.length} signals tried</>
              )}. The unseen test (holdout) covers {HOLDOUT_SPAN}. A three-month
              gap separates the samples, so no return is counted in both.
            </p>
            <p>
              {passing.length > 0 ? (
                <>
                  In the test, only{" "}
                  {passing.map((s, i) => (
                    <span key={s.id}>
                      {i > 0 && (i === passing.length - 1 ? " and " : ", ")}
                      {s.label.toLowerCase()} (t = {s.holdout.t.toFixed(2)})
                    </span>
                  ))}{" "}
                  reached t = 2, the usual bar for ruling out luck.
                </>
              ) : (
                <>Nothing reached t = 2 in the test, the usual bar for ruling out luck.</>
              )}{" "}
              The default was not switched on that evidence: choosing again
              after seeing the test would leave nothing tested on unseen data.
            </p>
          </Details>
        </div>

        <Panel className="self-start">
          <PanelHeader>
            <PanelTitle>Cumulative rank IC</PanelTitle>
            <PanelMeta>{DEVELOPMENT_SPAN.split(" - ")[0]} - {HOLDOUT_SPAN.split(" - ")[1]}</PanelMeta>
          </PanelHeader>
          <PanelBody className="flex flex-col gap-2">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Running sum of monthly rank IC. A steady rise indicates the ranking
              worked in most months. Shading marks the unseen test.
            </p>
            <CumulativeIcChart {...cumulativeIc()} />
          </PanelBody>
        </Panel>
      </section>

      <Panel>
        <PanelHeader>
          <PanelTitle>Signals tested</PanelTitle>
          <PanelMeta>* t of 2 or more · ** t of 3 or more</PanelMeta>
        </PanelHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead rowSpan={2} className="align-bottom">Signal</TableHead>
                <TableHead colSpan={4} className="border-l border-border text-center">
                  Design period · {DEVELOPMENT_SPAN}
                </TableHead>
                <TableHead colSpan={4} className="border-l border-border text-center">
                  Unseen test · {HOLDOUT_SPAN}
                </TableHead>
              </TableRow>
              <TableRow className="hover:bg-transparent">
                {["design", "test"].flatMap((sample) => [
                  <TableHead key={`${sample}-ic`} className="border-l border-border text-right">Rank IC</TableHead>,
                  <TableHead key={`${sample}-t`} className="text-right">t-stat</TableHead>,
                  <TableHead key={`${sample}-hit`} className="text-right">Positive months</TableHead>,
                  <TableHead key={`${sample}-q`} className="text-right">Top − bottom / month</TableHead>,
                ])}
              </TableRow>
            </TableHeader>
            <TableBody>
              {EVIDENCE.signals.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium whitespace-nowrap">{s.label}</TableCell>
                  <SampleCells s={s.development} />
                  <SampleCells s={s.holdout} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <PanelBody className="flex flex-col gap-2 border-t border-border">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Top − bottom: monthly return of the top fifth less the bottom fifth,
            after removing common market factors.
          </p>
          <Details>
            <p>
              Target: {EVIDENCE.target[0].toLowerCase() + EVIDENCE.target.slice(1)}.
              Rank IC is the average monthly Spearman rank correlation. Its t-stat
              is Fama-MacBeth: the mean divided by its standard error. 2 is the
              conventional bar; Harvey, Liu and Zhu (2016) recommend 3 once many
              factors have been tried. Fifths are equal-weighted.
            </p>
          </Details>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>
          <PanelTitle>Mean versus median</PanelTitle>
          <PanelMeta>same months, same target</PanelMeta>
        </PanelHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Signal · model combination rule</TableHead>
                <TableHead className="border-l border-border text-right">Design IC</TableHead>
                <TableHead className="text-right">t-stat</TableHead>
                <TableHead className="text-right">Positive months</TableHead>
                <TableHead className="text-right whitespace-normal">Top − bottom / month</TableHead>
                <TableHead className="border-l border-border text-right">Test IC</TableHead>
                <TableHead className="text-right">t-stat</TableHead>
                <TableHead className="text-right">Positive months</TableHead>
                <TableHead className="text-right whitespace-normal">Top − bottom / month</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {EVIDENCE.oldRule.flatMap((old) => {
                const live = byId(old.id)
                return [
                  { key: `${old.id}-mean`, label: `${live.label} · mean (first run)`, row: old },
                  { key: `${old.id}-median`, label: `${live.label} · median (live)`, row: live },
                ]
              }).map(({ key, label, row }) => (
                <TableRow key={key}>
                  <TableCell className="font-medium whitespace-nowrap">{label}</TableCell>
                  <SampleCells s={row.development} />
                  <SampleCells s={row.holdout} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <PanelBody className="flex flex-col gap-2 border-t border-border">
          <p className="text-sm leading-relaxed text-muted-foreground">
            The first design and test used the plain mean of the four models. The
            rule changed to the median (each model&rsquo;s implied return first
            capped at −20% to +50%) <em>after</em> the unseen test had been run,
            because one outlying model could set a stock&rsquo;s whole reading.
            This was a robustness fix rather than a search for a better score, but
            the unseen months were viewed twice and are no longer a clean test of
            the final rule.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The adoption rule was set in advance: use the median unless its unseen
            rank IC was worse than the mean&rsquo;s by more than 0.01. It was worse
            by about 0.004, so the median is in use, slightly weaker on the unseen
            months. About {Math.round(EVIDENCE.lowConfidenceShare.holdout * 100)}% of stock-months in the test
            are marked Models disagree; the cut-offs behind that mark are judgement
            calls, not research findings.
          </p>
        </PanelBody>
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader>
            <PanelTitle>Next-month return by quintile</PanelTitle>
            <PanelMeta>average, factor-adjusted</PanelMeta>
          </PanelHeader>
          <PanelBody className="grid gap-4 md:grid-cols-3">
            {KEYS.map((key) => (
              <figure key={key} className="flex min-w-0 flex-col gap-1">
                <figcaption className="flex items-center gap-2 text-xs font-semibold">
                  <span className="size-2.5 shrink-0" style={{ background: STRATEGIES[key].color }} aria-hidden="true" />
                  {STRATEGIES[key].label}
                </figcaption>
                <QuintileChart strategy={key} rows={quintileRows(key)} lim={quintileLim} />
              </figure>
            ))}
          </PanelBody>
          <PanelBody className="border-t border-border text-sm leading-relaxed text-muted-foreground">
            Q1 is the lowest-ranked fifth of the index and Q5 the highest. Solid
            bars show the design period, hollow bars the unseen test. A working
            ranking rises steadily from Q1 to Q5; a U shape, or an effect
            concentrated at one end, is weaker evidence.
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader>
            <PanelTitle>Return-gap calibration</PanelTitle>
            <PanelMeta>
              slope {formatStat(EVIDENCE.calibration.development.slope)} / {formatStat(EVIDENCE.calibration.holdout.slope)}
            </PanelMeta>
          </PanelHeader>
          <PanelBody>
            <CalibrationChart
              development={EVIDENCE.calibration.development.deciles}
              holdout={EVIDENCE.calibration.holdout.deciles}
            />
          </PanelBody>
          <PanelBody className="flex flex-col gap-2 border-t border-border">
            <p className="text-sm leading-relaxed text-muted-foreground">
              The return gap does not forecast returns: the points do not follow
              the dashed perfect-forecast line. The site therefore ranks stocks on
              the gap and does not present it as expected return.
            </p>
            <Details>
              <p>
                Stocks are split into ten groups by return gap, and each group is
                plotted against what it went on to earn, in percentage points a
                year. A perfect forecast has a slope of 1. The slope was{" "}
                {formatStat(EVIDENCE.calibration.development.slope)} in the design
                period and {formatStat(EVIDENCE.calibration.holdout.slope)} in the
                unseen test.
              </p>
            </Details>
          </PanelBody>
        </Panel>
      </div>

      <Panel>
        <PanelHeader>
          <PanelTitle>Jupyter notebooks</PanelTitle>
          <PanelMeta>python-api/notebooks</PanelMeta>
        </PanelHeader>
        <ul className="grid gap-px bg-border md:grid-cols-2">
          {NOTEBOOKS.map(({ slug, data, blurb }) => {
            const figures = (data.cells as { outputs?: { kind: string }[] }[])
              .flatMap((c) => c.outputs ?? [])
              .filter((o) => o.kind === "image").length
            return (
              <li key={slug} className="bg-card">
                <Link href={`/research/${slug}`} className="group flex h-full flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-muted/50">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {data.title}
                    <RiArrowRightLine className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">{blurb}</span>
                  <span className="font-figure text-xs text-muted-foreground">
                    {slug}.ipynb · {data.cells.length} cells · {figures} figures
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </Panel>

      <p className="text-sm leading-relaxed text-muted-foreground">
        The test uses today&rsquo;s S&amp;P 500 members, so companies that
        dropped out are missing (survivorship bias). Portfolios rebalance at
        month-end and company accounts are used 60 days after the period ends.
        Generated {EVIDENCE.generated}. Full details:{" "}
        <Link href="/methodology" className="underline underline-offset-2 hover:text-foreground">
          methodology
        </Link>
        .
      </p>
    </div>
  )
}
