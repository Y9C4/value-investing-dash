import { DiscountRatePanel } from "@/components/discount-rate-panel"
import { ImpliedReturnPanel } from "@/components/implied-return-panel"
import { RatioPanel } from "@/components/ratio-panel"
import { SignalPanel, type BlendScore } from "@/components/signal-panel"
import Link from "next/link"

import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle, Stat } from "@/components/ui/panel"
import { KeyStatistics } from "@/components/ticker-history"
import type { LatestDrift } from "@/lib/drift"
import { DASH, formatSignedPct } from "@/lib/format"
import type { RatioContext } from "@/lib/sectors"
import type { Stock } from "@/lib/valuation"

/**
 * The stock page's evidence under the verdict: a row of statistics, then what
 * the price implies, where it ranks and the sector multiples side by side
 * (three across on a wide screen, two at laptop width), and the cost of
 * capital behind the hurdle rates.
 */
export function StockDetail({
  stock,
  riskFreeRate,
  marketReturn,
  valueRank,
  ratios,
  blends,
  standing,
  drift,
}: {
  stock: Stock
  /** The distribution strip, shown inside the ranking panel. */
  standing: React.ReactNode
  valueRank: number | null
  ratios: RatioContext[]
  blends: BlendScore[]
  /** Latest earnings announcement; the panel is hidden without one. */
  drift?: LatestDrift | null
  /** Both scalars ride on the universe payload this page already loaded. */
  riskFreeRate: number | null
  marketReturn: number | null
}) {
  return (
    <div className="flex flex-col gap-4 px-6 pt-4 pb-6 lg:px-10">
      <KeyStatistics
        beta={stock.beta}
        riskFreeRate={riskFreeRate}
        realisedReturn={stock.realisedReturn}
        marketReturn={marketReturn}
        valueRank={valueRank}
        composite={blends[0]?.score ?? null}
      />

      <div className="grid items-start gap-4 xl:max-[1799px]:grid-cols-2 min-[1800px]:grid-cols-3">
        <ImpliedReturnPanel stock={stock} />
        <SignalPanel stock={stock} valueRank={valueRank} blends={blends}>
          {standing}
        </SignalPanel>
        <div className="min-w-0 xl:max-[1799px]:col-span-2">
          <RatioPanel sector={stock.sector} context={ratios} />
        </div>
      </div>

      {drift && (
        <Panel>
          <PanelHeader>
            <PanelTitle>Latest earnings</PanelTitle>
            <PanelMeta>
              <Link href="/anomalies/research/earnings-drift" className="underline underline-offset-2 hover:text-foreground">
                Earnings drift study
              </Link>
            </PanelMeta>
          </PanelHeader>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
            <Stat label="Reported" value={drift.report_date} />
            <Stat
              label="Earnings per share"
              value={`$${drift.reported_eps.toFixed(2)}`}
              hint={`estimate $${drift.eps_estimate.toFixed(2)}`}
            />
            <Stat
              label="Surprise rank"
              value={drift.decile ? `${drift.decile} of 10` : "Unranked"}
              hint={`${formatSignedPct(drift.surprise, 2)} of price · 10 is the biggest beat`}
            />
            <Stat label="Reaction" value={formatSignedPct(drift.reaction, 1)} hint="vs S&P 500, days −1 to +1" />
            <Stat
              label="Drift so far"
              value={drift.drift_to_date === null ? DASH : formatSignedPct(drift.drift_to_date, 1)}
              hint={`day ${drift.days_elapsed} of 60`}
            />
          </PanelBody>
        </Panel>
      )}

      {/* Absent on the offline sample, which has no rates to report. */}
      {stock.discountRates && (
        <Panel>
          <PanelHeader>
            <PanelTitle>Cost of capital</PanelTitle>
            <PanelMeta>CAPM · WACC</PanelMeta>
          </PanelHeader>
          <DiscountRatePanel stock={stock} rates={stock.discountRates} />
        </Panel>
      )}
    </div>
  )
}
