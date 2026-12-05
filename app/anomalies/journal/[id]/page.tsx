import { notFound } from "next/navigation"

import { JournalReport } from "@/components/journal-report"
import { loadJournalMarks, loadJournalRow, loadLatestDrift } from "@/lib/drift"

export async function generateMetadata({ params }: PageProps<"/anomalies/journal/[id]">) {
  return { title: `Journal trade ${(await params).id}` }
}

export default async function JournalTradePage({ params }: PageProps<"/anomalies/journal/[id]">) {
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id < 1) notFound()
  const [row, marks] = await Promise.all([loadJournalRow(id), loadJournalMarks(id)])
  if (!row) notFound()
  return <JournalReport row={row} marks={marks} drift={await loadLatestDrift(row.ticker)} />
}
