import { loadDriftSetups, loadDriftStudy } from "@/lib/drift"
import { latestRun, toEngine } from "@/lib/drift-setups"
import { search } from "@/lib/option-lab"

/** What the live setups page recommends, for the paper journal; the same engine and defaults as the list page. */
export async function GET() {
  const [all, study] = await Promise.all([loadDriftSetups(undefined, true), loadDriftStudy(true)])
  const fetched_at = latestRun(all)
  // A ticker the latest run could not fetch keeps its old row; its prices are not today's.
  const setups = all.filter((s) => s.fetched_at === fetched_at)
  const recommendations = study
    ? setups.flatMap((setup) => {
        const input = toEngine(setup, study.curve)
        const best = input && search(input.setup, input.quotes, { hedgeMarket: setup.side === "bear" }).recommended
        if (!best || !(best.best.expectedReturn > 0)) return []
        const { parts, greekParts, probProfit, p10, p50, p90 } = best.best
        return [
          {
            ticker: setup.ticker,
            report_date: setup.report_date,
            side: setup.side,
            structure: best.structure,
            expiry: best.expiry,
            legs: best.legs.map((l) => ({
              type: l.type,
              strike: l.strike,
              qty: l.qty,
              entry_price: l.qty > 0 ? l.ask : l.bid,
              entry_iv: l.iv,
            })),
            entry_spot: setup.spot,
            planned_exit: best.best.exitDate,
            next_report: setup.next_report,
            expected_return: best.best.expectedReturn,
            expected: { parts, greekParts, probProfit, p10, p50, p90 },
            entry_greeks: best.best.greeks,
          },
        ]
      })
    : []
  return Response.json({ fetched_at, recommendations })
}
