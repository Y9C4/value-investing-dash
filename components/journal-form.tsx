"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"

import { Info } from "@/components/info"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Panel, PanelBody, PanelHeader, PanelTitle } from "@/components/ui/panel"
import { parseManualTrade } from "@/lib/drift-journal"

// Each structure fixes its legs' type and side, so the form asks only for strikes and prices.
const STRUCTURES = {
  call: { side: "bull", legs: [["C", 1]] },
  "bull call spread": { side: "bull", legs: [["C", 1], ["C", -1]] },
  "bull put spread": { side: "bull", legs: [["P", -1], ["P", 1]] },
  put: { side: "bear", legs: [["P", 1]] },
  "bear put spread": { side: "bear", legs: [["P", 1], ["P", -1]] },
  "bear call spread": { side: "bear", legs: [["C", -1], ["C", 1]] },
} as const
type Structure = keyof typeof STRUCTURES

const today = () => new Date().toISOString().slice(0, 10)
const field = "flex flex-col gap-1"
const num = (v: string) => (v.trim() === "" ? undefined : Number(v))

export function JournalForm() {
  const router = useRouter()
  const [structure, setStructure] = useState<Structure>("call")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const spec = STRUCTURES[structure]

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const get = (k: string) => String(f.get(k) ?? "")
    const parsed = parseManualTrade({
      ticker: get("ticker").trim().toUpperCase(),
      report_date: get("report_date"),
      side: spec.side,
      structure,
      expiry: get("expiry"),
      legs: spec.legs.map(([type, qty], i) => ({
        type,
        qty,
        strike: num(get(`strike${i}`)),
        entry_price: num(get(`price${i}`)),
        entry_iv: (num(get(`iv${i}`)) ?? 0) / 100 || null,
      })),
      contracts: num(get("contracts")),
      opened_on: get("opened_on"),
      entry_spot: num(get("entry_spot")),
      planned_exit: get("planned_exit") || null,
      notes: get("notes") || null,
    })
    setDone(false)
    if ("error" in parsed) return setError(parsed.error)
    setError(null)
    setBusy(true)
    try {
      const res = await fetch("/api/drift/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.trade) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return setError(body.detail ?? `The service returned ${res.status}.`)
      setDone(true)
      router.refresh()
    } catch {
      setError("Could not reach the server.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel className="print:hidden">
      <PanelHeader>
        <PanelTitle>
          Log a trade you made
          <Info title="Log a trade you made" side="bottom">
            Local only. Enter the fills you got: the ask for a leg you bought, the bid for one you sold. Implied volatility, in percent, is optional and is solved from the price when left blank. The trade is marked daily like the paper ones.
          </Info>
        </PanelTitle>
      </PanelHeader>
      <PanelBody>
        <form onSubmit={submit} noValidate className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <div className={field}>
            <Label htmlFor="ticker">Ticker</Label>
            <Input id="ticker" name="ticker" placeholder="AAPL" autoComplete="off" />
          </div>
          <div className={field}>
            <Label htmlFor="structure">Structure</Label>
            <select id="structure" value={structure} onChange={(e) => setStructure(e.target.value as Structure)} className="h-10 border-b border-input bg-transparent text-sm outline-none focus-visible:border-ring">
              {Object.keys(STRUCTURES).map((s) => <option key={s} value={s} className="bg-card">{s}</option>)}
            </select>
          </div>
          <div className={field}><Label htmlFor="report_date">Report date</Label><Input id="report_date" name="report_date" type="date" /></div>
          <div className={field}><Label htmlFor="opened_on">Opened</Label><Input id="opened_on" name="opened_on" type="date" defaultValue={today()} /></div>
          <div className={field}><Label htmlFor="expiry">Expiry</Label><Input id="expiry" name="expiry" type="date" /></div>
          <div className={field}><Label htmlFor="planned_exit">Planned exit</Label><Input id="planned_exit" name="planned_exit" type="date" /></div>
          <div className={field}><Label htmlFor="entry_spot">Stock price at entry</Label><Input id="entry_spot" name="entry_spot" inputMode="decimal" /></div>
          <div className={field}><Label htmlFor="contracts">Contracts</Label><Input id="contracts" name="contracts" inputMode="numeric" defaultValue="1" /></div>
          {spec.legs.map(([type, qty], i) => (
            <fieldset key={`${structure}-${i}`} className="col-span-2 grid grid-cols-3 gap-x-3 sm:col-span-4 sm:grid-cols-[8rem_1fr_1fr_1fr]">
              <legend className="sr-only">Leg {i + 1}</legend>
              <span className="col-span-3 self-end pb-2 text-sm font-medium sm:col-span-1">{qty > 0 ? "Buy" : "Sell"} a {type === "C" ? "call" : "put"}</span>
              <div className={field}><Label htmlFor={`strike${i}`}>Strike</Label><Input id={`strike${i}`} name={`strike${i}`} inputMode="decimal" /></div>
              <div className={field}><Label htmlFor={`price${i}`}>Fill price</Label><Input id={`price${i}`} name={`price${i}`} inputMode="decimal" /></div>
              <div className={field}><Label htmlFor={`iv${i}`}>IV % (optional)</Label><Input id={`iv${i}`} name={`iv${i}`} inputMode="decimal" /></div>
            </fieldset>
          ))}
          <div className={`${field} col-span-2 sm:col-span-4`}><Label htmlFor="notes">Notes</Label><Input id="notes" name="notes" /></div>
          <div className="col-span-2 flex flex-wrap items-center gap-3 sm:col-span-4">
            <Button type="submit" size="sm" disabled={busy}>{busy ? "Logging…" : "Log trade"}</Button>
            <p role="status" className={error ? "text-sm text-overvalued" : "text-sm text-muted-foreground"}>{error ?? (done ? "Logged. It appears in the table below." : "")}</p>
          </div>
        </form>
      </PanelBody>
    </Panel>
  )
}
