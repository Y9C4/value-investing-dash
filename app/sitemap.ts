import type { MetadataRoute } from "next"

import { SITE_URL } from "@/lib/site-url"
import { loadUniverse } from "@/lib/universe"

const PAGES = [
  "/",
  "/screener",
  "/portfolio",
  "/research",
  "/research/evidence",
  "/research/backtest",
  "/anomalies",
  "/anomalies/calendar",
  "/anomalies/research",
  "/anomalies/research/earnings-drift",
  "/methodology",
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The sample universe is made-up example data: its tickers are not pages worth indexing.
  const { stocks, isBaseline } = await loadUniverse().catch(() => ({ stocks: [], isBaseline: true }))
  const paths = [...PAGES, ...(isBaseline ? [] : stocks.map((s) => `/stocks/${encodeURIComponent(s.ticker)}`))]
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` }))
}
