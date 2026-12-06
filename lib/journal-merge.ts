import type { DriftJournalRow } from "./drift"

/** Paper rows, plus manual ones only when the local flag is on; a manual row in `paper` is dropped when it is off. */
export function mergeJournal(paper: DriftJournalRow[], manual: DriftJournalRow[], includeManual: boolean): DriftJournalRow[] {
  const rows = includeManual ? [...paper, ...manual] : paper.filter((r) => r.source === "paper")
  return rows.sort((a, b) => b.opened_on.localeCompare(a.opened_on) || b.id - a.id)
}
