// Run with: node --test lib/new-york-date.test.ts
import { test } from "node:test"
import assert from "node:assert/strict"

import { todayNewYork } from "./new-york-date.ts"

test("the date is New York's, not UTC's", () => {
  assert.equal(todayNewYork(new Date("2026-12-06T02:30:00Z")), "2026-12-05")
  assert.equal(todayNewYork(new Date("2026-07-06T03:59:00Z")), "2026-07-05")
  assert.equal(todayNewYork(new Date("2026-07-06T04:00:00Z")), "2026-07-06")
})
