import { notFound } from "next/navigation"

import { StockDetail } from "@/components/stock-detail"
import { StockStanding, StockVerdict } from "@/components/stock-verdict"
import { PriceChartCard, PriceChartLoader } from "@/components/ticker-history"
import { readStoredCloses } from "@/lib/closes"
import { loadLatestDrift } from "@/lib/drift"
import { rankUniverse } from "@/lib/screen"
import { ratioContext } from "@/lib/sectors"
import { loadUniverse } from "@/lib/universe"

/**
 * Rendered on first visit, then cached and revalidated with the universe it
 * reads (incremental static regeneration). The empty list is what opts a
 * dynamic segment into runtime ISR rather than a render per request.
 */
export function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: PageProps<"/stocks/[ticker]">) {
  const { ticker } = await params
  return { title: decodeURIComponent(ticker).toUpperCase() }
}

export default async function StockPage({ params }: PageProps<"/stocks/[ticker]">) {
  const { ticker } = await params
  const symbol = decodeURIComponent(ticker).toUpperCase()

  // The universe first, so a made-up ticker costs no price read. It is cached,
  // so this is not a second round trip for a real one.
  const { stocks, riskFreeRate, marketReturn } = await loadUniverse()
  const stock = stocks.find((item) => item.ticker === symbol)

  if (!stock) notFound()

  const [closes, drift] = await Promise.all([
    readStoredCloses(symbol).catch(() => null),
    loadLatestDrift(symbol).catch(() => null),
  ])

  // Ranked over the whole index at all four models, as the screener opens.
  const valueMomentum = rankUniverse(stocks, [], ["value", "momentum"])
  const momentumSurprise = rankUniverse(stocks, [], ["momentum", "surprise"])
  const valueRank = valueMomentum.value.get(stock.ticker) ?? null
  const score = valueMomentum.score.get(stock.ticker) ?? null

  return (
    <>
      {/* The verdict first; every panel below is its evidence. */}
      <StockVerdict
        stock={stock}
        valueRank={valueRank}
        chart={
          closes && closes.length > 0 ? (
            <PriceChartCard data={{ ticker: stock.ticker, candles: closes }} />
          ) : (
            <PriceChartLoader ticker={stock.ticker} />
          )
        }
      />

      <StockDetail
        stock={stock}
        riskFreeRate={riskFreeRate}
        marketReturn={marketReturn}
        valueRank={valueRank}
        ratios={ratioContext(stocks, stock)}
        drift={drift}
        standing={<StockStanding stock={stock} stocks={stocks} />}
        blends={[
          { label: "Value + momentum composite", score },
          { label: "Momentum + earnings surprise composite", score: momentumSurprise.score.get(stock.ticker) ?? null },
        ]}
      />
    </>
  )
}
