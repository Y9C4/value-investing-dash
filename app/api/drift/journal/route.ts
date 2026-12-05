import { revalidateTag } from "next/cache"

import { parseManualTrade } from "@/lib/drift-journal"
import { serviceGet } from "@/lib/journal-service"
import { isDataPageEnabled, MARKET_DATA_API_URL } from "@/lib/market-data-service"
import { VALUATIONS_CACHE_TAG } from "@/lib/universe"

/** Manual rows (default) or one row's marks (`?marks=id`) from the service; local only, since they are real fills. */
export async function GET(request: Request) {
  if (!isDataPageEnabled()) return new Response(null, { status: 404 })

  const marks = new URL(request.url).searchParams.get("marks")
  if (marks !== null && !/^\d+$/.test(marks)) return Response.json({ detail: "marks must be a journal id." }, { status: 400 })
  const upstream = await serviceGet(marks === null ? "/drift/journal?source=manual" : `/drift/journal/${marks}/marks`)
  if (!upstream) return Response.json({ detail: "The data service is unavailable right now. Try again shortly." }, { status: 502 })
  return Response.json(await upstream.json().catch(() => ({ detail: `Market data service returned ${upstream.status}` })), { status: upstream.status })
}

/** Log a trade you actually made; local only, like the backfill routes. */
export async function POST(request: Request) {
  // 404 rather than 403, as in proxyBackfill: on the deployed site this route does not exist.
  if (!isDataPageEnabled()) return new Response(null, { status: 404 })

  const parsed = parseManualTrade(await request.json().catch(() => null))
  if ("error" in parsed) return Response.json({ detail: parsed.error }, { status: 400 })

  const token = process.env.BACKFILL_TOKEN
  let upstream: Response
  try {
    upstream = await fetch(`${MARKET_DATA_API_URL}/drift/journal`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { "X-Backfill-Token": token } : {}) },
      body: JSON.stringify(parsed.trade),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return Response.json({ detail: "The data service is unavailable right now. Try again shortly." }, { status: 502 })
  }

  // Without this the new row waits out the hour-long read cache.
  if (upstream.ok) revalidateTag(VALUATIONS_CACHE_TAG, { expire: 0 })

  const raw = await upstream.text()
  try {
    return Response.json(JSON.parse(raw), { status: upstream.status })
  } catch {
    return Response.json({ detail: raw.slice(0, 500) || `Market data service returned ${upstream.status}` }, { status: upstream.ok ? 502 : upstream.status })
  }
}
