import Link from "next/link"

import { ExcessReturnHistogram } from "@/components/excess-return-histogram"
import { Info } from "@/components/info"
import { CumulativeIcChart } from "@/components/research-charts"
import { TStat } from "@/components/t-stat"
import {
  Panel,
  PanelBody,
  PanelHeader,
  PanelMeta,
  PanelTitle,
  Stat,
  StatStrip,
} from "@/components/ui/panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { buttonVariants } from "@/components/ui/button"
import { WorkedExample } from "@/components/worked-example"
import type { FrontierResponse } from "@/lib/baseline-frontier"
import { DEVELOPMENT_SPAN, EVIDENCE, HOLDOUT_SPAN, cumulativeIc, evidenceFor } from "@/lib/evidence"
import { formatPct as percent, formatPp as pp } from "@/lib/format"
import { median } from "@/lib/rank"
import { rankUniverse } from "@/lib/screen"
import { DEFAULT_SIGNALS } from "@/lib/signals"
import { selectSnapshotRow } from "@/lib/supabase"
import { VALUATIONS_CACHE_TAG, loadUniverse } from "@/lib/universe"
import { impliedAndRequired, valueReading } from "@/lib/valuation"

export const metadata = {
  title: "Overview",
}

export default async function OverviewPage() {
  const { stocks } = await loadUniverse()
  const ranking = rankUniverse(stocks, [], DEFAULT_SIGNALS)

  // The backtest: the default composite against the other candidates.
  const chosen = evidenceFor(DEFAULT_SIGNALS)!
  const dev = chosen.development
  const holdout = chosen.holdout
  const bestInDevelopment = EVIDENCE.signals.every((s) => s.development.ic <= dev.ic)
  const clearing = EVIDENCE.signals.filter((s) => s.holdout.t >= 3)
  const kept = Math.round((holdout.ic / dev.ic) * 100)
  const verdict =
    holdout.t >= 2
      ? "the ranking held up."
      : holdout.ic > 0
        ? "positive, but too weak to rule out luck."
        : "the ranking did not work."

  // The worked example: today's top stock on the default composite, among valuations the models agree on.
  const ranked = stocks
    .filter((s) => ranking.score.has(s.ticker) && valueReading(s).lowConfidence !== true)
    .sort((a, b) => ranking.score.get(b.ticker)! - ranking.score.get(a.ticker)!)
  const top = ranked[0]
  // The scheduled default solve, the same snapshot the portfolio page opens on.
  const frontierRow = await selectSnapshotRow<{ payload: FrontierResponse }>(
    "frontier_snapshot",
    "select=payload&cache_key=eq.default",
    { revalidate: process.env.NODE_ENV === "development" ? 0 : 3600, tags: [VALUATIONS_CACHE_TAG] }
  )

  // Today's market reading.
  const pairs = stocks.flatMap((s): [number, number][] => {
    const p = impliedAndRequired(s)
    return p ? [[p.implied, p.required]] : []
  })
  const impliedMedian = median(pairs.map(([r]) => r))
  const requiredMedian = median(pairs.map(([, k]) => k))
  const gapMedian = median(pairs.map(([r, k]) => r - k))
  const above = pairs.filter(([r, k]) => r > k).length
  const notValued = stocks.length - pairs.length

  return (
    <div className="flex flex-col gap-10 px-6 py-6 lg:px-10">
      {/* What the site is, and the honest answer to whether it works. */}
      <section aria-labelledby="question" className="flex flex-col gap-5">
        <div className="flex max-w-3xl flex-col gap-3">
          <h2 id="question" className="font-heading text-2xl leading-snug sm:text-3xl">
            S&amp;P 500 value and momentum ranking
          </h2>
          <p className="text-base leading-relaxed">
            Stocks ranked on implied versus required return and price momentum.{" "}
            <Info title="Ranking method" className="align-middle">
              The yearly return each stock&rsquo;s current price implies is compared with the return its risk
              calls for. The index is ranked on that gap together with recent price momentum.
            </Info>
          </p>
          <p className="text-base leading-relaxed">
            <span className="font-semibold">Unseen test, {holdout.months} months:</span> {verdict}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <Link href="/screener" className={buttonVariants({ size: "sm" })}>
              View ranking
            </Link>
            <Link href="/research" className={buttonVariants({ size: "sm", variant: "outline" })}>
              Backtest results
            </Link>
          </div>
        </div>

        <StatStrip className="sm:grid-cols-3 xl:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
          <Stat
            size="lead"
            label={
              <>
                Rank IC, design period
                <Info title="Design period" side="bottom">
                  {bestInDevelopment ? (
                    <>
                      {EVIDENCE.signals.length} signals were tried on {dev.months} months ({DEVELOPMENT_SPAN}).
                      Value plus momentum did best (rank IC {dev.ic.toFixed(3)}, t = {dev.t.toFixed(2)}), so it
                      became the default.
                    </>
                  ) : (
                    <>
                      Over {dev.months} months ({DEVELOPMENT_SPAN}), the default value plus momentum signal had a
                      rank IC of {dev.ic.toFixed(3)} (t = {dev.t.toFixed(2)}).
                    </>
                  )}
                </Info>
              </>
            }
            value={dev.ic.toFixed(3)}
            hint={`t = ${dev.t.toFixed(2)}${bestInDevelopment ? ` · best of ${EVIDENCE.signals.length} signals tried` : ""}`}
          />
          <Stat
            size="lead"
            label={
              <>
                Rank IC, unseen test
                <Info title="Unseen test" side="bottom">
                  The rules were locked, then scored on {holdout.months} later months ({HOLDOUT_SPAN}). The way the models are combined changed after that, so those months have been viewed twice. The
                  signal kept {kept}% of its strength (rank IC {holdout.ic.toFixed(3)}, t ={" "}
                  {holdout.t.toFixed(2)}).
                </Info>
              </>
            }
            value={holdout.ic.toFixed(3)}
            hint={`t = ${holdout.t.toFixed(2)} · ${holdout.months} months`}
          />
          <Stat
            size="lead"
            label="Positive test months"
            value={`${Math.round(holdout.hit * 100)}%`}
            hint={`${Math.round(holdout.hit * holdout.months)} of ${holdout.months} months`}
          />
        </StatStrip>
      </section>

      <section aria-label="Backtest results" className="grid items-start gap-6 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Cumulative rank IC
              <Info title="Cumulative rank IC" side="bottom">
                Running total of each month&rsquo;s rank IC. Rank IC measures how closely a month&rsquo;s ranking
                matched the order of next month&rsquo;s returns: 0 is chance, 1 perfect. A rising line means the
                ranking kept working; flat or falling means it did not.
              </Info>
            </PanelTitle>
            <PanelMeta>unseen test shaded</PanelMeta>
          </PanelHeader>
          <PanelBody className="flex flex-col gap-2">
            <CumulativeIcChart {...cumulativeIc()} />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader>
            <PanelTitle>
              Signals tested
              <Info title="Signals tested" side="bottom">
                Each signal is scored against {EVIDENCE.target[0].toLowerCase() + EVIDENCE.target.slice(1)}. The
                t-stat measures how far the average monthly rank IC is from zero given its variation. 2 is the
                usual bar; Harvey, Liu and Zhu (2016) recommend 3 after many factors.
              </Info>
            </PanelTitle>
            <PanelMeta>rank IC and t-stat</PanelMeta>
          </PanelHeader>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead rowSpan={2} className="align-bottom">Signal</TableHead>
                <TableHead colSpan={2} className="border-l border-border text-center">Design period</TableHead>
                <TableHead colSpan={2} className="border-l border-border text-center">Unseen test</TableHead>
              </TableRow>
              <TableRow className="hover:bg-transparent">
                <TableHead className="border-l border-border text-right">IC</TableHead>
                <TableHead className="text-right">t</TableHead>
                <TableHead className="border-l border-border text-right">IC</TableHead>
                <TableHead className="text-right">t</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {EVIDENCE.signals.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-normal">
                    <span className="font-medium">{s.label}</span>
                    {s.id === chosen.id && (
                      <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                        default
                        {clearing.length === 1 && clearing[0].id !== chosen.id && (
                          <Info title="Default signal">
                            {clearing[0].label} on its own passed the stricter bar of t ≥ 3 in the test (t ={" "}
                            {clearing[0].holdout.t.toFixed(2)}). The original default was kept: picking a new winner
                            after seeing the test would leave nothing tested on unseen data.
                          </Info>
                        )}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="border-l border-border text-right font-figure">{s.development.ic.toFixed(3)}</TableCell>
                  <TableCell className="text-right"><TStat t={s.development.t} /></TableCell>
                  <TableCell className="border-l border-border text-right font-figure">{s.holdout.ic.toFixed(3)}</TableCell>
                  <TableCell className="text-right"><TStat t={s.holdout.t} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PanelBody className="flex flex-col gap-2 border-t border-border">
            <p className="text-sm text-muted-foreground">
              * t of 2 or more · ** t of 3 or more.{" "}
              <Link href="/research" className="underline underline-offset-2 hover:text-foreground">
                Full results
              </Link>
            </p>
          </PanelBody>
        </Panel>
      </section>

      {top && (
        <WorkedExample
          stock={top}
          stocks={stocks}
          ranked={ranked}
          ranking={ranking}
          gaps={pairs.map(([r, k]) => r - k)}
          frontier={frontierRow?.payload ?? null}
        />
      )}

      {/* Today's reading: the live output of step 3 across the whole index. */}
      <section aria-labelledby="gauge" className="grid gap-x-10 gap-y-5 xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-1.5 xl:col-span-2">
          <h2 id="gauge" className="max-w-4xl font-heading text-xl leading-snug sm:text-2xl">
            {gapMedian === null ? (
              "No stock in the index could be valued at today's prices."
            ) : (
              <>
                Median S&amp;P 500 stock priced {pp(Math.abs(gapMedian)).replace(/^[+−]/, "")} a year{" "}
                {gapMedian < 0 ? "below" : "above"} its required return
              </>
            )}
          </h2>
        </div>
        <div className="flex flex-col gap-4">
          {gapMedian !== null && (
            <dl className="grid grid-cols-3 gap-px overflow-clip rounded-lg border border-border bg-border [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5">
              <div>
                <dt className="text-xs text-muted-foreground">Median implied return</dt>
                <dd className="font-figure text-xl">{percent(impliedMedian)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Median required return</dt>
                <dd className="font-figure text-xl">{percent(requiredMedian)}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                  Median return gap
                  <Info title="Median return gap">
                    The middle of each stock&rsquo;s own gap, so it is not {percent(impliedMedian)} −{" "}
                    {percent(requiredMedian)}.
                  </Info>
                </dt>
                <dd className={`font-figure text-xl ${gapMedian < 0 ? "text-overvalued" : gapMedian > 0 ? "text-undervalued" : ""}`}>
                  {pp(gapMedian)}
                </dd>
              </div>
            </dl>
          )}
          <p className="text-sm leading-relaxed text-muted-foreground">
            {above} of {pairs.length} stocks ({Math.round((above / Math.max(pairs.length, 1)) * 100)}%)
            exceed their required return; a relative ranking, not a forecast.{" "}
            <Info title="What is counted" className="align-middle">
              In testing, the order was informative but the size of the gap was not. Figures cover the{" "}
              {pairs.length} stocks at least one model can value; the other {notValued} have no valuation.{" "}
              <Link href="/methodology" className="underline underline-offset-2 hover:text-foreground">
                Methodology
              </Link>
            </Info>
          </p>
        </div>
        {gapMedian !== null && (
          <div className="flex flex-col pt-1">
            <ExcessReturnHistogram values={pairs.map(([r, k]) => r - k)} median={gapMedian} />
          </div>
        )}
      </section>
    </div>
  )
}
