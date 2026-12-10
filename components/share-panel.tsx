import { Info } from "@/components/info"
import { fmtDate } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelTitle, Stat } from "@/components/ui/panel"
import { formatPct, formatSignedPct } from "@/lib/format"
import type { Side } from "@/lib/option-lab"
import { shareVerdict, type ShareTrade } from "@/lib/shares"
import { cn } from "@/lib/utils"

const verdictText = (verdict: ReturnType<typeof shareVerdict>, side: Side) =>
  ({
    passes: "Passes the same test as the option trades: it is expected to earn after costs, and still does with the drift at the low end of its 95% range.",
    uncertain: "Fails: the drift is too uncertain. Even before costs, the low end of its 95% range earns nothing or less.",
    costs: `Fails: costs${side === "bear" ? " plus borrow" : ""} exceed what the drift earns at the low end of its 95% range.`,
    unjudged: "Not judged: there is no uncertainty estimate for this drift.",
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
            {basis} Costs include the index hedge and are partly judgment. The range uses the stock&rsquo;s full volatility, like the option figures; a hedge would narrow it somewhat.
          </Info>
        </PanelTitle>
      </PanelHeader>
      <PanelBody className="flex flex-col gap-3">
        {!shares || !verdict ? (
          <p className="text-sm text-muted-foreground">No holding period is left before the next report.</p>
        ) : (
          <>
            <p className="text-sm">
              <span className="font-medium">{bull ? "Buy" : "Short"} the stock</span> and {bull ? "short" : "buy"}{" "}
              {beta !== null && `${beta.toFixed(2)} times as much of `}the S&amp;P 500 against it. Hold both until {fmtDate(shares.exitDate)} ({shares.h} trading day{shares.h === 1 ? "" : "s"}).
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-5">
              <Stat label="Expected return" value={formatSignedPct(shares.expectedReturn, 2)} hint="after costs" />
              <Stat label="Low end" value={formatSignedPct(shares.cautiousReturn, 2)} hint="drift at the low end of its 95% range, after costs" />
              <Stat label="Costs charged" value={formatPct(shares.costs, 2)} hint={bull ? "trading and hedge" : "trading, hedge and borrow"} />
              {shares.p10 !== null && (
                <Stat label="Range of outcomes" value={`${formatSignedPct(shares.p10, 0)} to ${formatSignedPct(shares.p90, 0)}`} hint="1 in 10 turn out worse, 1 in 10 better" />
              )}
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
