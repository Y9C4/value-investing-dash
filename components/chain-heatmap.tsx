"use client"

import { useMemo, useState } from "react"

import { Info } from "@/components/info"
import { Segmented } from "@/components/segmented"
import { fmtDate, usd } from "@/components/trade-format"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { formatPct } from "@/lib/format"
import { failedFilter, type Leg, type OptType, type Quote } from "@/lib/option-lab"
import { shortExpiry } from "@/lib/trade-plan"

const TYPES = [
  { key: "C", text: "Calls" },
  { key: "P", text: "Puts" },
] as const

const MAX_ROWS = 40
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n))

export function ChainHeatmap({ quotes, spot, legs, expiry }: { quotes: Quote[]; spot: number; legs: Leg[]; expiry: string }) {
  const [picked, setPicked] = useState<OptType | null>(null)
  const type = picked ?? legs[0].type

  const { expiries, strikes, byKey } = useMemo(() => {
    const inRange = quotes.filter((q) => q.type === type && Math.abs(q.strike / spot - 1) <= 0.15)
    const byKey = new Map(inRange.map((q) => [`${q.expiry}|${q.strike}`, q]))
    const all = [...new Set(inRange.map((q) => q.strike))]
    const strikes = all.sort((a, b) => Math.abs(a - spot) - Math.abs(b - spot)).slice(0, MAX_ROWS).sort((a, b) => b - a)
    return { expiries: [...new Set(inRange.map((q) => q.expiry))].sort(), strikes, byKey }
  }, [quotes, spot, type])

  const spotRow = strikes.findIndex((k) => k <= spot)
  const isLeg = (e: string, k: number) => e === expiry && legs.some((l) => l.type === type && l.strike === k)

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Liquidity by strike and expiry
          <Info title="Liquidity by strike and expiry" side="bottom">
            Each cell is one contract within 15% of spot, shaded by open interest on a log scale and labelled with it. Hatched cells fail one of the engine&rsquo;s filters (a bid, open interest of at least 100, a bid-ask gap within 15% of mid) and are never traded. Hover for the quote and the implied volatility solved from the mid. The line marks spot and outlined cells are the selected trade&rsquo;s legs.
          </Info>
        </PanelTitle>
        <div className="flex flex-wrap items-center gap-3">
          <PanelMeta>open interest · spot {usd(spot, 2)}</PanelMeta>
          <Segmented label="Contract type" value={type} options={TYPES} onChange={setPicked} />
        </div>
      </PanelHeader>
      <PanelBody className="overflow-x-auto">
        {strikes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No {type === "C" ? "calls" : "puts"} within 15% of spot in this chain.</p>
        ) : (
          <div className="grid min-w-max gap-0.5 text-[11px]" style={{ gridTemplateColumns: `4.5rem repeat(${expiries.length}, minmax(3.25rem, 1fr))` }}>
            <span />
            {expiries.map((e) => (
              <span key={e} className="text-center font-figure text-muted-foreground">{shortExpiry(e)}</span>
            ))}
            {strikes.map((k, i) => (
              <div key={k} className="contents">
                {i === spotRow && (
                  <span className="col-span-full -my-px flex items-center gap-2 border-t border-foreground font-figure text-[10px] text-foreground" aria-label={`Spot ${usd(spot, 2)}`}>
                    spot {usd(spot, 2)}
                  </span>
                )}
                <span className="flex items-center font-figure text-muted-foreground">{usd(k, k % 1 ? 2 : 0)}</span>
                {expiries.map((e) => {
                  const q = byKey.get(`${e}|${k}`)
                  if (!q) return <span key={e} aria-hidden="true" className="h-6 rounded-sm bg-muted/30" />
                  const fail = failedFilter(q)
                  const strength = Math.round(12 + 70 * Math.min(Math.log10(Math.max(q.openInterest, 1)) / 4, 1))
                  const spreadPct = (q.ask - q.bid) / ((q.ask + q.bid) / 2)
                  const detail = `${fmtDate(e)} ${usd(k, k % 1 ? 2 : 0)} ${type === "C" ? "call" : "put"}: bid ${q.bid.toFixed(2)}, ask ${q.ask.toFixed(2)}, spread ${formatPct(spreadPct, 1)}, open interest ${q.openInterest.toLocaleString("en-US")}, volume ${q.volume.toLocaleString("en-US")}, IV ${formatPct(q.iv, 1)}${fail ? `. Fails: ${fail}` : ""}`
                  return (
                    <span
                      key={e}
                      role="img"
                      aria-label={detail}
                      title={detail}
                      className={`flex h-6 items-center justify-center rounded-sm font-figure ${fail ? "text-muted-foreground" : "text-foreground"} ${isLeg(e, k) ? "outline-2 -outline-offset-2 outline-foreground" : ""}`}
                      style={{
                        background: fail
                          ? "repeating-linear-gradient(135deg, var(--color-muted) 0 3px, transparent 3px 6px)"
                          : `color-mix(in oklab, var(--cat-1) ${strength}%, transparent)`,
                      }}
                    >
                      {compact(q.openInterest)}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}
