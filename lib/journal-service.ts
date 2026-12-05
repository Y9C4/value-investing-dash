import { isDataPageEnabled, MARKET_DATA_API_URL } from "@/lib/market-data-service"

/** A token-protected GET to the market-data service; null when the local flag is off or the service is unreachable. */
export async function serviceGet(path: string): Promise<Response | null> {
  if (!isDataPageEnabled()) return null
  const token = process.env.BACKFILL_TOKEN
  try {
    return await fetch(`${MARKET_DATA_API_URL}${path}`, {
      headers: token ? { "X-Backfill-Token": token } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return null
  }
}

export async function serviceRows<T>(path: string): Promise<T[]> {
  const res = await serviceGet(path)
  if (!res?.ok) return []
  const body = await res.json().catch(() => [])
  return Array.isArray(body) ? body : []
}
