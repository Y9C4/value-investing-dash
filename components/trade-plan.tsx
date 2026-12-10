"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import { RiAlertLine } from "@remixicon/react"

import { Info } from "@/components/info"
import { fmtDate, usd } from "@/components/trade-format"
import { Button } from "@/components/ui/button"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import type { Candidate, Result, Setup } from "@/lib/option-lab"
import { LEGGING_WARNING, SIZING_DEFAULTS, closingOrders, openingOrders, sizePosition, ticketText, type Sizing } from "@/lib/trade-plan"

const STORAGE_KEY = "drift-sizing"

const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}
let memory = ""
const read = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memory
  } catch {
    return memory
  }
}
function save(z: Sizing) {
  memory = JSON.stringify(z)
  try {
    localStorage.setItem(STORAGE_KEY, memory)
  } catch {}
  listeners.forEach((l) => l())
}

const FIELDS: { key: keyof Sizing; label: string; info: string; step: number; unit: string }[] = [
  { key: "capital", label: "Capital", info: "The account the position is sized against.", step: 10000, unit: "$" },
  { key: "limitPct", label: "Position limit", info: "The most capital at risk (the debit, or width minus credit) as a share of capital.", step: 0.5, unit: "%" },
  { key: "lossPct", label: "Max-loss guide", info: "The most you are willing to lose on the trade, commissions included, as a share of capital.", step: 0.5, unit: "%" },
  { key: "commission", label: "Commission per order", info: "Charged once per leg to open and once per leg to close.", step: 1, unit: "$" },
]

function Stat({ label, info, value }: { label: string; info: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        <Info title={label} side="bottom">{info}</Info>
      </dt>
      <dd className="font-figure text-base">{value}</dd>
    </div>
  )
}

function Ticket({ ticker, cand, r, qty, setup, ivShift }: { ticker: string; cand: Candidate; r: Result; qty: number; setup: Setup; ivShift: number }) {
  const mids = cand.legs.map((l) => ((l.bid + l.ask) / 2).toFixed(2))
  const [typed, setTyped] = useState<string[]>(mids)
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle")
  const limits = typed.map((t, i) => (Number.isFinite(Number(t)) && t.trim() !== "" ? Number(t) : Number(mids[i])))
  const open = openingOrders(ticker, cand.expiry, cand.legs, qty, limits)
  const medianExit = r.exitPrice[1]
  const close = closingOrders(ticker, cand.expiry, cand.legs, qty, medianExit, setup.rate, r.exitDate, ivShift)
  const net = open.reduce((s, o) => s + (o.action.startsWith("Buy") ? o.limit : -o.limit) * o.qty * 100, 0)
  const text = ticketText({ ticker, structure: cand.structure, expiry: cand.expiry, buyBy: fmtDate(setup.entryDate), sellOn: fmtDate(r.exitDate), open, close, medianExit })
  const spread = cand.legs.length > 1

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied("done")
    } catch {
      setCopied("failed")
    }
    setTimeout(() => setCopied("idle"), 2000)
  }

  const th = "py-1 pr-3 text-left text-xs font-semibold text-muted-foreground"
  return (
    <PanelBody className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={th}>Action</th>
              <th className={th}>Qty</th>
              <th className={th}>Contract</th>
              <th className={th}>Limit</th>
              <th className={th}>Natural</th>
            </tr>
          </thead>
          <tbody className="font-figure">
            {open.map((o, i) => (
              <tr key={o.contract} className="border-t border-border">
                <td className="py-1 pr-3 font-sans">{o.action}</td>
                <td className="py-1 pr-3">{o.qty}</td>
                <td className="py-1 pr-3 whitespace-nowrap">{o.contract}</td>
                <td className="py-1 pr-3">
                  <input
                    aria-label={`Limit price for ${o.contract}`}
                    inputMode="decimal"
                    value={typed[i]}
                    onChange={(e) => setTyped((t) => t.map((x, j) => (j === i ? e.target.value : x)))}
                    className="w-20 border-b border-input bg-transparent py-0.5 text-right outline-none focus-visible:border-ring print:border-0"
                  />
                </td>
                <td className="py-1 text-muted-foreground">{o.natural.toFixed(2)}</td>
              </tr>
            ))}
            <tr className="border-t border-border">
              <td className="py-1 pr-3 font-sans text-muted-foreground" colSpan={3}>Net at limits</td>
              <td className="py-1 pr-3 text-right" colSpan={2}>{net < 0 ? `${usd(-net)} credit` : `${usd(net)} debit`}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {spread && (
        <p className="flex items-start gap-2 text-sm" style={{ color: "var(--status-warning)" }}>
          <RiAlertLine className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="flex items-center gap-1">
            {LEGGING_WARNING}
            <Info title="Legging risk" side="top">
              If your broker will not take a spread as one order, each leg is a separate order and can fill at a different time. Selling the short leg first leaves a naked short option until the long leg fills, which has far more risk than the spread, and a gap in the stock in between can turn a planned limit loss into a larger one. Buying the long leg first leaves only a defined loss if the second fill never comes.
            </Info>
          </span>
        </p>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3">
        <Stat label="Buy by" info="The next session after the latest price data." value={fmtDate(setup.entryDate)} />
        <Stat label="Sell on" info="The planned exit: the session after the chosen number of trading days held." value={fmtDate(r.exitDate)} />
      </dl>

      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
          Closing orders at the expected exit
          <Info title="Closing orders" side="top">
            What the exit would look like if the stock is at its modelled median of {usd(medianExit, 2)} on the sell date: each leg valued by Black-Scholes with its implied volatility held, moved by the IV slider. An estimate for planning the limit prices, not a quote.
          </Info>
        </p>
        <ul className="font-figure text-sm">
          {close.map((c) => (
            <li key={c.contract} className="flex justify-between gap-4">
              <span>
                <span className="font-sans">{c.action}</span> {c.qty} {c.contract}
              </span>
              <span className="text-muted-foreground">about {c.est.toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="print:hidden">
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          {copied === "done" ? "Copied" : copied === "failed" ? "Copy failed" : "Copy ticket"}
        </Button>
      </div>
    </PanelBody>
  )
}

export function TradePlan({ ticker, setup, cand, r, ivShift, selKey, sizingClass, ticketClass }: { ticker: string; setup: Setup; cand: Candidate; r: Result; ivShift: number; selKey: string; sizingClass?: string; ticketClass?: string }) {
  const raw = useSyncExternalStore(subscribe, read, () => "")
  const z = useMemo<Sizing>(() => {
    try {
      return { ...SIZING_DEFAULTS, ...JSON.parse(raw || "{}") }
    } catch {
      return SIZING_DEFAULTS
    }
  }, [raw])

  const plan = useMemo(() => sizePosition(r, cand.legs, z), [r, cand.legs, z])
  const credit = r.entryCost < 0

  return (
    <>
      <Panel className={sizingClass}>
        <PanelHeader>
          <PanelTitle>
            Position sizing
            <Info title="Position sizing" side="bottom">
              How many contracts the account can hold. The position limit caps capital at risk; the max-loss guide caps the worst case, commissions included. The smaller count binds. Commissions are one order per leg to open and one to close. Your inputs are kept in this browser.
            </Info>
          </PanelTitle>
          <PanelMeta>{plan.contracts} contract{plan.contracts === 1 ? "" : "s"} · {plan.binding} binds</PanelMeta>
        </PanelHeader>
        <PanelBody className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3 print:gap-x-4">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  {f.label} ({f.unit})
                  <Info title={f.label} side="bottom">{f.info}</Info>
                </span>
                <input
                  type="number"
                  min={0}
                  step={f.step}
                  value={z[f.key]}
                  onChange={(e) => save({ ...z, [f.key]: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-32 border-b border-input bg-transparent py-1 font-figure text-sm text-foreground outline-none focus-visible:border-ring"
                />
              </label>
            ))}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 sm:grid-cols-4 xl:grid-cols-2 print:grid-cols-4">
            <Stat label="By position limit" info="Contracts whose capital at risk fits inside the position limit." value={plan.byLimit} />
            <Stat label="By max-loss guide" info="Contracts whose worst case, plus commissions, fits inside the max-loss guide." value={plan.byLoss} />
            <Stat label="Contracts" info="The smaller of the two. Zero means even one contract breaks a rule." value={`${plan.contracts} · ${plan.binding}`} />
            <Stat label={credit ? "Total credit" : "Total cost"} info="Net premium for all contracts at the estimated fill (mid price plus the share of each leg's half-spread set by Spread paid), before commissions." value={usd(Math.abs(plan.cost))} />
            <Stat label="Max loss" info="The worst case at expiry for all contracts, with commissions to open and close." value={usd(plan.maxLoss)} />
            <Stat label="Max gain" info="The best case at expiry for all contracts, after commissions. Unlimited for a long call." value={plan.maxGain === null ? "Unlimited" : usd(plan.maxGain)} />
            <Stat label="Commissions" info="One order per leg to open and one per leg to close." value={usd(plan.commissions)} />
            <Stat label="Break-even at expiry" info="The stock price at expiry where the position, after commissions, neither gains nor loses." value={plan.breakeven === null ? "—" : usd(plan.breakeven, 2)} />
          </dl>
        </PanelBody>
      </Panel>

      <Panel className={ticketClass}>
        <PanelHeader>
          <PanelTitle>
            Order ticket
            <Info title="Order ticket" side="bottom">
              The trade as individual orders, sized above. Limits start at each leg&rsquo;s mid price, with the natural price (the ask to buy, the bid to sell) beside them. Edit a limit and the net and the copied text follow.
            </Info>
          </PanelTitle>
          <PanelMeta>{cand.structure}</PanelMeta>
        </PanelHeader>
        <Ticket key={selKey} ticker={ticker} cand={cand} r={r} qty={plan.contracts} setup={setup} ivShift={ivShift} />
      </Panel>
    </>
  )
}
