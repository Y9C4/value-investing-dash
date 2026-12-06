// Run with: node --test lib/journal-merge.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import type { DriftJournalRow } from "./drift"
import { mergeJournal } from "./journal-merge.ts"

const row = (id: number, source: "paper" | "manual", opened_on: string) => ({ id, source, opened_on }) as DriftJournalRow

const paper = [row(1, "paper", "2026-12-05"), row(2, "paper", "2026-12-07")]
const manual = [row(3, "manual", "2026-12-06")]

test("manual rows stay out when the flag is off", () => {
  assert.deepEqual(mergeJournal(paper, manual, false).map((r) => r.id), [2, 1])
  assert.deepEqual(mergeJournal([...paper, ...manual], [], false).map((r) => r.id), [2, 1])
})

test("manual rows merge in newest first when the flag is on", () => {
  assert.deepEqual(mergeJournal(paper, manual, true).map((r) => r.id), [2, 3, 1])
})
