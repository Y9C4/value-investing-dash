import { Info } from "@/components/info"
import { fmtDate } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelTitle, Stat } from "@/components/ui/panel"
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
export function SharePanel({ side, shares, beta, basis }: { side: Side; shares: ShareTrade | null; beta: number | null; basis: string }) {
  const bull = side === "bull"
  const verdict = shares && shareVerdict(shares)
  return (
    <Panel className="max-w-3xl">
      <PanelHeader>
        <PanelTitle>
          Plain shares
          <Info title="Plain shares" side="bottom">
            A hedged share position, put to the same test as the option trades. {basis} The index hedge is an opposite S&amp;P 500 position sized at the
            stock&rsquo;s adjusted beta. Costs cover the round trip including the hedge, plus borrow on a short, and are partly judgment. The lower bound
            takes the drift at the low end of its 95% range. The percentiles use the stock&rsquo;s full volatility, like the option figures; a hedge
            would narrow them somewhat.
          </Info>
        </PanelTitle>
      </PanelHeader>
      <PanelBody className="flex flex-col gap-3">
        {!shares || !verdict ? (
          <p className="text-sm text-muted-foreground">Not assessed: no holding period before the next report</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              <Stat label="Position" value={bull ? "Long stock" : "Short stock"} />
              <Stat label="Index hedge" value={`${bull ? "Short" : "Long"} ${beta === null ? "" : `${beta.toFixed(2)}× `}S&P 500`} />
              <Stat label="Exit" value={`${fmtDate(shares.exitDate)} · ${daysLabel(shares.h)}`} />
              <Stat label="Expected return, net of costs" value={formatSignedPct(shares.expectedReturn, 2)} />
              <Stat label="Lower bound, net of costs" value={formatSignedPct(shares.cautiousReturn, 2)} />
              <Stat label="Costs" value={formatPct(shares.costs, 2)} />
              {shares.p10 !== null && <Stat label="10th to 90th percentile" value={`${formatSignedPct(shares.p10, 0)} to ${formatSignedPct(shares.p90, 0)}`} />}
              {shares.probProfit !== null && <Stat label="Chance of profit" value={formatPct(shares.probProfit, 0)} />}
            </div>
            <p className={cn("rounded-md px-3 py-2 text-sm", verdict === "passes" ? "bg-primary/10" : "bg-muted text-muted-foreground")}>
              {verdictText(verdict, side)}
            </p>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
