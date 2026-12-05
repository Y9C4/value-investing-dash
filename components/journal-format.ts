import { fmtDate } from "@/components/trade-format"
import type { DriftJournalRow } from "@/lib/drift"

export const tradeLabel = (r: Pick<DriftJournalRow, "structure" | "legs" | "expiry">) =>
  `${r.structure} ${r.legs.map((l) => `$${l.strike}`).join("/")}, ${fmtDate(r.expiry)}`

export const signClass = (x: number) => (x > 0 ? "text-undervalued" : x < 0 ? "text-overvalued" : "")

export const todayIso = () => new Date().toISOString().slice(0, 10)
