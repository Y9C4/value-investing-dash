import { Breadcrumbs } from "@/components/breadcrumbs"
import { Info } from "@/components/info"
import { EventDriftChart } from "@/components/research-charts"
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
import { loadDriftDouble, loadDriftStudy } from "@/lib/drift"
import { fifthPaths } from "@/lib/drift-paths"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import { DEFAULTS } from "@/lib/option-lab"

export const metadata = {
  title: "Earnings drift study",
  description:
    "Do stocks keep moving in the direction of an earnings surprise for weeks after the report? The S&P 500 since 2015, by size of surprise.",
}

const quarterLabel = (date: string) => `Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1} ${date.slice(0, 4)}`

const HORIZONS = [
  { horizon: 1, label: "Reaction", span: "days −1 to +1" },
  { horizon: 5, label: "Drift to day 5", span: "from the close of day +1" },
  { horizon: 20, label: "Drift to day 20", span: "from the close of day +1" },
  { horizon: 60, label: "Drift to day 60", span: "from the close of day +1, ending before the next report" },
] as const

const SIDE_HORIZONS = [5, 20, 60] as const

const TODAY_RULES = [
  ["Market-neutral on both sides", "Option returns follow option beta, so the equity premium is not the anomaly (Coval & Shumway 2001)."],
  ["Spread", `${formatPct(DEFAULTS.spreadFraction, 0)} of the quoted bid-ask gap is paid each way, what a marketable retail order pays (Muravyev & Pearson 2020).`],
  ["Drift", "Measured against the average reporting stock in the same quarter, not the index: today's S&P 500 members beat the index by about 0.7% per 60 sessions in this sample while the equal-weight index has lagged the cap-weighted one, so that gain is survivorship, not an anomaly. It is used at full size: McLean & Pontiff (2016) put the selection part of anomaly decay at 26% and the post-publication decline at 58%, but this sample comes after both, so neither is applied again."],
  ["Moves since the report", "No veto. In 2015-26 events the drift still to come did not depend on the drift already seen: regressing it on the move to date at days 10, 20 and 30 gives a slope of -0.04 for bullish and for bearish setups (t -0.7 and -0.9). Setups that had moved more than one standard deviation against the signal went on to drift +1.0% (bullish) and +0.7% (bearish), against +0.3% and +0.2% for the rest, measured against the average reporting stock. A note appears from half a deviation."],
  ["Edge bar", "Expected return after costs is positive, and the drift on its own, at the low end of its 95% range, still covers the round-trip costs."],
  ["Volatility", `Realised volatility is ${formatPct(DEFAULTS.rvRatio, 0)} of the traded option's own implied volatility, the single-stock average (Driessen, Maenhout & Vilkov 2013).`],
] as const

const TODAY_CAVEATS = [
  "Only today's S&P 500 members are in the sample, so stocks that fell out of the index are missing: bullish drift is probably overstated and bearish drift understated. Taking the average reporting stock as the benchmark removes the shared part of that bias, not the part that differs between deciles.",
  "Martineau (2022) finds no drift in non-microcap stocks since about 2006, and Green, Hand & Zhang (2017) find the premia of non-microcap characteristics near zero since 2003. This study measures a drift against the average stock, which is why the edge bar uses the low end of its 95% range.",
  "The bullish drift is concentrated in the second half of the sample: against the average reporting stock it was +0.1% per window in 2015-20 and +1.3% in 2021-26, while the bearish drift was similar in both halves (+0.6% and +0.4%, side-signed). A single sample split is not a holdout, which is another reason the edge bar looks at the low end of the range.",
] as const

const QUINTILES = [1, 2, 3, 4, 5] as const
const quintileLabel = (q: number) => (q === 1 ? "1 (lowest)" : q === 5 ? "5 (highest)" : String(q))

export default async function EarningsDriftResearchPage() {
  const [study, double] = await Promise.all([loadDriftStudy(), loadDriftDouble()])
  const byHorizon = (h: number) => study?.spread.find((s) => s.horizon === h)
  const reaction = byHorizon(1)
  const d20 = byHorizon(20)
  const d60 = byHorizon(60)

  if (!study || !reaction || !d20 || !d60) {
    return (
      <div className="px-6 py-6 lg:px-10">
        <h2 className="font-heading text-2xl leading-snug">The earnings drift study is not available.</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          This page reads the study from the database, which is not connected or has not been
          computed yet. Try again after the next data refresh.
        </p>
      </div>
    )
  }

  const verdict =
    d60.t_stat >= 2 && d60.spread > 0
      ? "After the first reaction, the biggest earnings beats kept pulling ahead."
      : d60.spread > 0
        ? "After the first reaction, the extra drift is too small to tell from luck."
        : "After the first reaction, the biggest earnings beats did not keep pulling ahead."

  // Every ranked report with its whole window observed; the spread rows count only deciles 1 and 10.
  const reports = study.curve.filter((p) => p.day === 1).reduce((n, p) => n + p.events, 0)

  const stats = [
    { label: "Reaction spread", hint: "days −1 to +1", spread: reaction },
    { label: "20-day drift spread", hint: "from day +1", spread: d20 },
    { label: "60-day drift spread", hint: "from day +1", spread: d60 },
  ]

  return (
    <div className="flex flex-col gap-8 px-6 py-6 lg:px-10">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Research", href: "/anomalies/research" }, { label: "Earnings drift" }]} />
      <section aria-labelledby="verdict" className="grid gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <h2 id="verdict" className="font-heading text-2xl leading-snug">{verdict}</h2>
          <p className="text-sm leading-relaxed">
            Each quarter we ranked S&amp;P 500 companies by how far their reported earnings beat or
            missed analysts&rsquo; estimates, split them into ten groups, and followed each group&rsquo;s
            return against the index. Decile 10 is the biggest beats, decile 1 the biggest misses.
            The spread is decile 10 minus decile 1. The market reacts within three days
            ({formatSignedPct(reaction.spread, 2)}), then the gap {d60.spread > 0 ? "widened" : "moved"} by{" "}
            {formatSignedPct(d60.spread, 2)} over the next 60 trading days, or until the next report if it came sooner.
          </p>
          <dl className="grid grid-cols-2 gap-px overflow-clip rounded-lg border border-border bg-border sm:grid-cols-3 [&>div]:bg-card [&>div]:px-3 [&>div]:py-2.5">
            {stats.map(({ label, hint, spread }) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-figure text-xl">{formatSignedPct(spread.spread, 2)}</dd>
                <dd className="text-xs text-muted-foreground">
                  t = <TStat t={spread.t_stat} /> · {hint}
                </dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-muted-foreground">Earnings reports</dt>
              <dd className="font-figure text-xl">{reports.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Quarters</dt>
              <dd className="font-figure text-xl">{reaction.quarters}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Period</dt>
              <dd className="font-figure text-xl">
                {reaction.first_quarter.slice(0, 4)}&ndash;{reaction.last_quarter.slice(2, 4)}
              </dd>
              <dd className="font-figure text-xs text-muted-foreground">
                {quarterLabel(reaction.first_quarter)} to {quarterLabel(reaction.last_quarter)}
              </dd>
            </div>
          </dl>
          <Details summary="How the study was run">
            <p>
              Surprise is reported minus estimated earnings per share, divided by the share price on the
              day before the report. Each report is placed in a decile using the previous calendar
              quarter&rsquo;s cut-offs, so nothing from the future leaks into the ranking.
            </p>
            <p>
              Abnormal return is the stock&rsquo;s total return minus the S&amp;P 500&rsquo;s. The t-stat
              is the mean quarterly spread divided by its standard error; 2 is the usual bar for ruling
              out luck. The data records the day of a report but not the time, so a result released
              after the close shows up the next day. That is why the reaction covers days −1 to +1 and
              drift is counted from the close of day +1.
            </p>
          </Details>
        </div>

        <Panel className="self-start">
          <PanelHeader>
            <PanelTitle>
              How the top and bottom fifths moved
              <Info title="Fifths" side="bottom">
                Each quarter&rsquo;s reports are ranked by surprise. The top fifth is the biggest beats (deciles 9 and 10),
                the bottom fifth the biggest misses (deciles 1 and 2). Lines are their average return against the average
                reporting stock, not the index; the shaded zone is the first reaction, the rest is the drift.
              </Info>
            </PanelTitle>
            <PanelMeta>average return vs the average reporting stock</PanelMeta>
          </PanelHeader>
          <PanelBody>
            <EventDriftChart
              paths={fifthPaths(study.curve)}
              band={["top", "bottom"]}
              xLabel="Trading days from the report"
              yLabel="average return vs the average reporting stock"
            />
          </PanelBody>
        </Panel>
      </section>

      {study.sides.length > 0 && (
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Each side against the average stock
              <Info title="Each side against the average stock" side="bottom">
                The benchmark is the average stock reporting that quarter, so the index&rsquo;s own rise is removed. A
                negative bottom-fifth number is the bearish drift. Quarters ahead is the share of quarters in which
                the fifth beat that average.
              </Info>
            </PanelTitle>
            <PanelMeta>* t of 2 or more · ** t of 3 or more</PanelMeta>
          </PanelHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Side</TableHead>
                  {SIDE_HORIZONS.map((h) => (
                    <TableHead key={h} className="text-right">Day {h}</TableHead>
                  ))}
                  <TableHead className="text-right">Quarters ahead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(["top", "bottom"] as const).map((side) => {
                  const row = (h: number) => study.sides.find((r) => r.side === side && r.horizon === h)
                  const last = row(60)
                  return (
                    <TableRow key={side}>
                      <TableCell className="font-medium">{side === "top" ? "Top fifth" : "Bottom fifth"}</TableCell>
                      {SIDE_HORIZONS.map((h) => {
                        const r = row(h)
                        return (
                          <TableCell key={h} className="text-right font-figure">
                            {r ? (
                              <>
                                {formatSignedPct(r.excess, 2)} <span className="text-xs"><TStat t={r.t_stat} /></span>
                              </>
                            ) : (
                              DASH
                            )}
                          </TableCell>
                        )
                      })}
                      <TableCell className="text-right font-figure text-muted-foreground">
                        {last ? formatPct(last.share_above, 0) : DASH}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </Panel>
      )}

      {double.length > 0 && (() => {
        const cell = (trend: number, analyst: number) => double.find((c) => c.sue_q === trend && c.sueaf_q === analyst)
        const scale = Math.max(...double.map((c) => Math.abs(c.vs_average)))
        return (
          <Panel>
            <PanelHeader>
              <PanelTitle>
                Two surprises, one signal
                <Info title="Two surprises, one signal" side="bottom">
                  Our version of Livnat &amp; Mendenhall (2006) Table 8. Each report is ranked twice, by the analyst
                  surprise and by how far earnings rose on the same quarter a year earlier (scaled by price), both into
                  quintiles on the previous quarter&rsquo;s breakpoints. Cells show drift to day 60 against the average
                  stock reporting that quarter. Their own figures were &minus;3.5% for low on both and +3.4% for high on
                  both.
                </Info>
              </PanelTitle>
              <PanelMeta>drift to day 60 vs the average stock · * t of 2 or more · ** t of 3 or more</PanelMeta>
            </PanelHeader>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Earnings trend ↓ · analyst surprise →</TableHead>
                    {QUINTILES.map((q) => (
                      <TableHead key={q} className="text-right">{quintileLabel(q)}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...QUINTILES].reverse().map((trend) => (
                    <TableRow key={trend} className="hover:bg-transparent">
                      <TableCell className="whitespace-nowrap font-medium">{quintileLabel(trend)}</TableCell>
                      {QUINTILES.map((analyst) => {
                        const c = cell(trend, analyst)
                        if (!c) return <TableCell key={analyst} className="text-right font-figure text-muted-foreground">{DASH}</TableCell>
                        const strength = Math.round(10 + 70 * Math.min(Math.abs(c.vs_average) / scale, 1))
                        const t = c.t_stat === null ? "n/a" : c.t_stat.toFixed(2)
                        return (
                          <TableCell
                            key={analyst}
                            className="text-right font-figure"
                            title={`${c.events.toLocaleString("en-US")} events · ${formatSignedPct(c.vs_index, 2)} vs the index · t = ${t}`}
                            style={{ background: `color-mix(in oklab, var(${c.vs_average >= 0 ? "--undervalued" : "--overvalued"}) ${strength}%, transparent)` }}
                          >
                            {formatSignedPct(c.vs_average, 1)}
                            {c.t_stat !== null && <span className="text-xs">{Math.abs(c.t_stat) >= 3 ? "**" : Math.abs(c.t_stat) >= 2 ? "*" : ""}</span>}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>
        )
      })()}

      <Panel>
        <PanelHeader>
          <PanelTitle>Reaction and drift, top decile minus bottom</PanelTitle>
          <PanelMeta>* t of 2 or more · ** t of 3 or more</PanelMeta>
        </PanelHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Window</TableHead>
                <TableHead className="text-right">Spread</TableHead>
                <TableHead className="text-right">t-stat</TableHead>
                <TableHead className="text-right">Quarters</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {HORIZONS.map(({ horizon, label, span }) => {
                const s = byHorizon(horizon)
                if (!s) return null
                return (
                  <TableRow key={horizon}>
                    <TableCell className="whitespace-nowrap">
                      <span className="font-medium">{label}</span>{" "}
                      <span className="text-xs text-muted-foreground">{span}</span>
                    </TableCell>
                    <TableCell className="text-right font-figure">{formatSignedPct(s.spread, 2)}</TableCell>
                    <TableCell className="text-right"><TStat t={s.t_stat} /></TableCell>
                    <TableCell className="text-right font-figure text-muted-foreground">{s.quarters}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        <PanelBody className="border-t border-border text-sm leading-relaxed text-muted-foreground">
          The reaction is large and unmistakable. Whether anything is left to earn after it is the
          question the drift rows answer.
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>
          <PanelTitle>How the Today page judges a trade</PanelTitle>
        </PanelHeader>
        <PanelBody className="flex flex-col gap-3 text-sm leading-relaxed">
          <ul className="flex flex-col gap-1.5">
            {TODAY_RULES.map(([label, text]) => (
              <li key={label}>
                <span className="font-medium">{label}.</span> <span className="text-muted-foreground">{text}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs font-medium text-foreground">Caveats</p>
          <ul className="flex flex-col gap-1.5 text-muted-foreground">
            {TODAY_CAVEATS.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
    </div>
  )
}
