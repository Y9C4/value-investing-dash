import { Breadcrumbs } from "@/components/breadcrumbs"
import { Info } from "@/components/info"
import { GreeksBars, JournalPayoff, MarksChart, type BarRow } from "@/components/journal-charts"
import { signClass, tradeLabel } from "@/components/journal-format"
import { PrintButton } from "@/components/print-button"
import { fmtDate, usd } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { DriftJournalMark, DriftJournalRow, LatestDrift } from "@/lib/drift"
import { DASH, formatPct, formatSignedPct } from "@/lib/format"
import {
  capitalAtRisk, daysBetween, decompose, entryCost, expectedEffects, payoffPoints, pnlToDate, positionGreeks, snapshotOf,
} from "@/lib/journal-greeks"
import { todayNewYork } from "@/lib/new-york-date"
import { addSessions } from "@/lib/option-lab"
import { SIZING_DEFAULTS } from "@/lib/trade-plan"
import { cn } from "@/lib/utils"

const CLOSE_REASON: Record<string, string> = {
  planned_exit: "Reached its planned exit date.",
  next_report: "Closed the session before the next earnings report.",
}
const PARTS = [
  ["drift", "Drift", "The extra return the study's average post-surprise drift adds over the holding period."],
  ["carry", "Carry", "Growth of the position's value at the risk-free rate, net of what the option's time value costs."],
  ["market", "Market", "The equity premium for holding the stock, zero for a bearish trade, which assumes a market hedge."],
  ["cash", "Cash", "Interest on the premium paid or received."],
  ["costs", "Costs", "The bid-ask half-spread paid in and out."],
] as const

const Section = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section aria-labelledby={id} className="flex flex-col gap-3">
    <h3 id={id} className="font-heading text-xl leading-snug">{title}</h3>
    {children}
  </section>
)

const Fact = ({ label, info, children }: { label: string; info?: string; children: React.ReactNode }) => (
  <div className="bg-card px-3 py-2.5">
    <dt className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      {info && <Info title={label} side="bottom">{info}</Info>}
    </dt>
    <dd className="font-figure text-lg">{children}</dd>
  </div>
)

const factGrid = "grid grid-cols-2 gap-px overflow-clip rounded-lg border border-border bg-border sm:grid-cols-4"

export function JournalReport({ row, marks, drift }: { row: DriftJournalRow; marks: DriftJournalMark[]; drift: LatestDrift | null }) {
  const k = 100 * row.contracts
  const mark = marks.at(-1)
  const snap = snapshotOf(row, mark)
  const eff = decompose(row, snap)
  const exp = expectedEffects(row, eff?.days ?? 0)
  const pnl = pnlToDate(row, mark)
  const cost = entryCost(row.legs)
  const risk = capitalAtRisk(row.legs) * k
  const horizon = row.planned_exit ? daysBetween(row.opened_on, row.planned_exit) : null
  const sameReport = drift?.report_date === row.report_date ? drift : null
  const firstMark = addSessions(todayNewYork(), 1)

  const bars: BarRow[] | null =
    eff &&
    (
      [
        ["Delta", eff.delta, exp?.delta],
        ["Gamma", eff.gamma, exp?.gamma],
        ["Theta", eff.theta, exp?.theta],
        ["Vega", eff.vega, exp?.vega],
        ["Unexplained", eff.unexplained, exp?.unexplained],
        ["Total", eff.gross, exp?.total],
      ] as const
    ).map(([key, realised, expected]) => ({ key, realised, expected: expected ?? null }))

  const entryG = positionGreeks(row, row.entry_spot, row.opened_on, row.legs.map((l) => l.entry_iv))
  const nowG = snap ? positionGreeks(row, snap.spot, snap.date, snap.legs.map((l) => l.iv)) : null
  const strikes = row.legs.map((l) => l.strike)
  const lo = Math.min(row.entry_spot, snap?.spot ?? Infinity, ...strikes) * 0.75
  const hi = Math.max(row.entry_spot, snap?.spot ?? 0, ...strikes) * 1.25
  const points = payoffPoints(row, snap, lo, hi)

  return (
    <div className="journal-report flex flex-col gap-8 px-6 py-6 lg:px-10 print:gap-5 print:px-0 print:py-0">
      <Breadcrumbs items={[{ label: "Anomalies", href: "/anomalies" }, { label: "Journal", href: "/anomalies/journal" }, { label: `#${row.id}` }]} />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-2xl leading-snug">{row.ticker} <span className="text-muted-foreground">{tradeLabel(row)}</span></h2>
        <span className="rounded border border-border px-1.5 text-xs text-muted-foreground">{row.source}</span>
        <span className="rounded border border-border px-1.5 text-xs text-muted-foreground">{row.status}</span>
        <span className="sm:ml-auto"><PrintButton /></span>
      </header>

      <Section id="description" title="Trade description">
        <dl className={factGrid}>
          <Fact label="Trade">{row.contracts} &times; {row.structure}</Fact>
          <Fact label="Horizon" info="From opening to the planned exit, in calendar days. The planned exit is never later than the session before the next report.">
            {horizon === null ? DASH : `${horizon} days`}
          </Fact>
          <Fact label="Expected return" info="The model's average return on capital at risk if held to the planned exit, after the bid-ask cost. An average over modelled outcomes, not a forecast.">
            {row.expected_return == null ? DASH : formatSignedPct(row.expected_return, 1)}
          </Fact>
          <Fact label="Chance of profit" info="The share of modelled outcomes that sell for more than they cost.">
            {row.expected ? formatPct(row.expected.probProfit, 0) : DASH}
          </Fact>
        </dl>
        {row.expected && (
          <Panel>
            <PanelHeader>
              <PanelTitle>
                Where the expected return comes from
                <Info title="Sources of expected return" side="bottom">
                  Dollars for the position, summing to the expected net P&amp;L over the planned hold. Drift is the signal this page tests; the rest is carry, premium and cost.
                </Info>
              </PanelTitle>
              <PanelMeta>position dollars</PanelMeta>
            </PanelHeader>
            <div className="overflow-x-auto">
              <Table>
                <TableBody>
                  {PARTS.map(([key, label, info]) => (
                    <TableRow key={key}>
                      <TableCell><span className="inline-flex items-center gap-1">{label}<Info title={label} side="right">{info}</Info></span></TableCell>
                      <TableCell className={cn("text-right font-figure", signClass(row.expected!.parts[key]))}>{usd(row.expected!.parts[key] * k, 2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>
        )}
      </Section>

      <Section id="justification" title="Justification">
        <p className="max-w-3xl text-sm leading-relaxed">
          {row.ticker} reported on {fmtDate(row.report_date)}
          {sameReport?.decile
            ? `, in surprise decile ${sameReport.decile}, the ${sameReport.decile >= 9 ? "top" : "bottom"} fifth of reports (surprise ${formatSignedPct(sameReport.surprise, 1)} of price)`
            : ""}
          . The earnings drift study finds the {row.side === "bull" ? "biggest beats keep rising" : "biggest misses keep falling"} for weeks afterwards, so this is a {row.side === "bull" ? "bullish" : "bearish"} {row.structure}.
          <Info title="Why this trade" side="bottom" className="ml-1 inline-block align-text-bottom">
            The setups page picks the structure and expiry with the best expected return on capital at risk among liquid trades. See the Study tab for the evidence behind the drift.
          </Info>
        </p>
      </Section>

      <Section id="execution" title="Execution">
        <Panel>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Leg</TableHead>
                  <TableHead className="text-right">Strike</TableHead>
                  <TableHead className="text-right">Entry price</TableHead>
                  <TableHead className="text-right">Entry IV</TableHead>
                  <TableHead className="text-right">{row.status === "closed" ? "Exit price" : "Latest mid"}</TableHead>
                  <TableHead className="text-right">{row.status === "closed" ? "Exit IV" : "Latest IV"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {row.legs.map((l, i) => (
                  <TableRow key={i}>
                    <TableCell className="whitespace-nowrap">{l.qty > 0 ? "Buy" : "Sell"} {l.type === "C" ? "call" : "put"}</TableCell>
                    <TableCell className="text-right font-figure">{usd(l.strike, 2)}</TableCell>
                    <TableCell className="text-right font-figure">{usd(l.entry_price, 2)}</TableCell>
                    <TableCell className="text-right font-figure">{l.entry_iv == null ? DASH : formatPct(l.entry_iv, 1)}</TableCell>
                    <TableCell className="text-right font-figure">{snap ? usd(snap.legs[i].price, 2) : DASH}</TableCell>
                    <TableCell className="text-right font-figure">{snap?.legs[i].iv == null ? DASH : formatPct(snap.legs[i].iv, 1)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
        <dl className={factGrid}>
          <Fact label="Opened">{fmtDate(row.opened_on)}</Fact>
          <Fact label="Stock at entry">{usd(row.entry_spot, 2)}</Fact>
          <Fact label={cost < 0 ? "Credit received" : "Debit paid"} info="Net of the fills: the ask for what was bought, the bid for what was sold, times 100 per contract.">
            {usd(Math.abs(cost) * k)}
          </Fact>
          <Fact label="Capital at risk" info={`The most the trade can lose: the debit, or for a credit spread the strike width minus the credit. Against a ${usd(SIZING_DEFAULTS.capital)} account the guides are a ${SIZING_DEFAULTS.limitPct}% position limit and a ${SIZING_DEFAULTS.lossPct}% maximum loss.`}>
            {usd(risk)} <span className="text-xs text-muted-foreground">{formatPct(risk / SIZING_DEFAULTS.capital, 2)} of account</span>
          </Fact>
        </dl>
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Position value at each mark
              <Info title="Position value" side="bottom">
                The mid-price value of the whole position at each daily mark, against what it cost to open. Above the line is ahead, though a real exit gets the worse side of the bid-ask spread.
              </Info>
            </PanelTitle>
            <PanelMeta>{marks.length} {marks.length === 1 ? "mark" : "marks"}</PanelMeta>
          </PanelHeader>
          <PanelBody>
            {marks.length ? (
              <MarksChart marks={marks.map((m) => ({ date: m.date, value: (m.value ?? 0) * k }))} cost={cost * k} />
            ) : (
              <p className="text-sm text-muted-foreground">
                {row.status === "open"
                  ? `No marks yet. The first is expected after the next trading day's run, ${fmtDate(firstMark)}.`
                  : "This trade was closed without daily marks."}
              </p>
            )}
          </PanelBody>
        </Panel>
      </Section>

      <Section id="analytics" title="Analytics">
        <Panel>
          <PanelHeader>
            <PanelTitle>
              Profit and loss by Greek
              <Info title="Greek attribution" side="bottom">
                Each leg&rsquo;s Greeks at entry explain the move: delta times the stock&rsquo;s change, half gamma times its square, theta times calendar days, vega times the change in the leg&rsquo;s implied volatility. Unexplained is the rest, including the bid-ask paid on entry, since marks are at mid. Solid bars are realised, faded bars are the model&rsquo;s expectation scaled to the same days held.
              </Info>
            </PanelTitle>
            <PanelMeta>position dollars{eff ? ` · ${eff.days} days` : ""}</PanelMeta>
          </PanelHeader>
          <PanelBody>
            {bars && eff ? (
              <>
                <GreeksBars rows={bars} />
                <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <span>Unexplained <span className="font-figure">{usd(eff.unexplained, 2)}</span></span>
                  <span>
                    Error{" "}
                    <span className="font-figure">{eff.errorPct === null ? DASH : formatSignedPct(eff.errorPct, 1)}</span>
                    <Info title="Error" side="top" className="ml-1 inline-block align-text-bottom">Unexplained over gross P&amp;L. Large when the gross is near zero.</Info>
                  </span>
                  <span className="text-muted-foreground">Commissions are not included.</span>
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Waiting for the first mark. It is expected after the next trading day&rsquo;s run, {fmtDate(firstMark)}.
              </p>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader>
            <PanelTitle>
              Greeks, entry and latest
              <Info title="Greeks" side="bottom">
                For the whole position from Black-Scholes at 4% interest, each leg at its own implied volatility. Delta is shares of stock, gamma is delta per $1, theta is dollars per calendar day, vega is dollars per volatility point.
              </Info>
            </PanelTitle>
            <PanelMeta>position</PanelMeta>
          </PanelHeader>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Greek</TableHead>
                  <TableHead className="text-right">Entry</TableHead>
                  <TableHead className="text-right">{row.status === "closed" ? "At exit" : "Latest"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(["delta", "gamma", "theta", "vega"] as const).map((g) => (
                  <TableRow key={g}>
                    <TableCell className="capitalize">{g}</TableCell>
                    <TableCell className="text-right font-figure">{entryG[g].toFixed(g === "gamma" ? 3 : 2)}</TableCell>
                    <TableCell className="text-right font-figure">{nowG ? nowG[g].toFixed(g === "gamma" ? 3 : 2) : DASH}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>

        <Panel>
          <PanelHeader>
            <PanelTitle>
              Payoff
              <Info title="Payoff" side="bottom">
                Dollars for the position by stock price. The solid line holds to expiry; the teal line is today&rsquo;s Black-Scholes value at the latest implied volatilities, once there is a mark. Dashed lines mark the entry price and the latest spot.
              </Info>
            </PanelTitle>
            <PanelMeta>expiry {fmtDate(row.expiry)}</PanelMeta>
          </PanelHeader>
          <PanelBody>
            <JournalPayoff points={points} spot={snap?.spot ?? row.entry_spot} entry={row.entry_spot} />
          </PanelBody>
        </Panel>
      </Section>

      <Section id="post-trade" title="Post-trade">
        {row.status === "closed" ? (
          <dl className={factGrid}>
            <Fact label="Closed">{row.closed_on ? fmtDate(row.closed_on) : DASH}</Fact>
            <Fact label="Reason">
              <span className="font-sans text-sm">{row.close_reason ? (CLOSE_REASON[row.close_reason] ?? row.close_reason) : DASH}</span>
            </Fact>
            <Fact label="Realised P&L" info="Closed at the bid for what was bought and the ask for what was sold, before commissions.">
              <span className={pnl ? signClass(pnl.dollars) : ""}>{pnl ? usd(pnl.dollars, 2) : DASH}</span>
            </Fact>
            <Fact label="Return on capital at risk">
              <span className={pnl?.returnPct != null ? signClass(pnl.returnPct) : ""}>{pnl?.returnPct == null ? DASH : formatSignedPct(pnl.returnPct, 1)}</span>
            </Fact>
          </dl>
        ) : (
          <p className="text-sm">Open, planned exit {row.planned_exit ? fmtDate(row.planned_exit) : "not set"}.</p>
        )}
        {row.notes && <p className="max-w-3xl text-sm text-muted-foreground">{row.notes}</p>}
      </Section>
    </div>
  )
}
