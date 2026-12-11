import { Info } from "@/components/info"
import { fmtDate } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle, Stat } from "@/components/ui/panel"
import { daysLabel } from "@/lib/drift-setups"
import { formatPct, formatSignedPct } from "@/lib/format"
import type { Side } from "@/lib/option-lab"
import { shareVerdict, type ShareTrade } from "@/lib/shares"
import { cn } from "@/lib/utils"

const verdictText = (verdict: ReturnType<typeof shareVerdict>, side: Side) =>
  ({
    passes: "Passes: lower 95% bound of drift exceeds costs",
    uncertain: "Fails: drift not distinguishable from zero",
    costs: `Fails: lower 95% bound of drift does not cover costs${side === "bear" ? " and borrow" : ""}`,
    unjudged: "Not assessed: no uncertainty estimate",
  })[verdict]

/** The hedged share trade beside an option analysis; `basis` says where the expected return comes from. */
export function SharePanel({ side, shares, beta, basis, exitLabel = "Exit" }: { side: Side; shares: ShareTrade | null; beta: number | null; basis: string; exitLabel?: string }) {
  const bull = side === "bull"
  const verdict = shares && shareVerdict(shares)
  const status = "rounded-md px-3 py-2 text-sm"
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Plain shares
          <Info title="Plain shares" side="bottom">
            A hedged share position, put to the same test as the option trades. {basis} The index hedge is an opposite S&amp;P 500 position sized at the
            stock&rsquo;s adjusted beta.
          </Info>
        </PanelTitle>
        <PanelMeta>hedged</PanelMeta>
      </PanelHeader>
      <PanelBody className="flex flex-col gap-3">
        {!shares || !verdict ? (
          <p className={cn(status, "bg-muted text-muted-foreground")}>Not assessed: no holding period before the next report</p>
        ) : (
          <>
            <p className={cn(status, verdict === "passes" ? "bg-primary/10" : "bg-muted text-muted-foreground")}>{verdictText(verdict, side)}</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 xl:grid-cols-2">
              <Stat label="Position" value={bull ? "Long stock" : "Short stock"} />
              <Stat label="Index hedge" value={`${bull ? "Short" : "Long"} ${beta === null ? "" : `${beta.toFixed(2)}× `}S&P 500`} />
              <Stat label={exitLabel} value={`${fmtDate(shares.exitDate)} · ${daysLabel(shares.h)}`} />
              <Stat label="Expected return, net of costs" value={formatSignedPct(shares.expectedReturn, 2)} />
              <Stat
                label={<>Lower bound, net of costs<Info title="Lower bound" side="bottom">Takes the drift at the low end of its 95% range.</Info></>}
                value={formatSignedPct(shares.cautiousReturn, 2)}
              />
              <Stat
                label={<>Costs<Info title="Costs" side="bottom">The round trip including the index hedge, plus borrow on a short. Partly judgment.</Info></>}
                value={formatPct(shares.costs, 2)}
              />
              {shares.p10 !== null && (
                <Stat
                  label={<>10th to 90th percentile<Info title="Percentiles" side="bottom">Uses the stock&rsquo;s full volatility, like the option figures; a hedge would narrow them somewhat.</Info></>}
                  value={`${formatSignedPct(shares.p10, 0)} to ${formatSignedPct(shares.p90, 0)}`}
                />
              )}
              {shares.probProfit !== null && <Stat label="Chance of profit" value={formatPct(shares.probProfit, 0)} />}
            </div>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
