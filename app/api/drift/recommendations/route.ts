import { loadDriftSetups, loadDriftStudy } from "@/lib/drift"
import { toEngine } from "@/lib/drift-setups"
import { search } from "@/lib/option-lab"

/** What the live setups page recommends, for the paper journal; the same engine and defaults as the list page. */
export async function GET() {
  const [setups, study] = await Promise.all([loadDriftSetups(), loadDriftStudy()])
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
            expected_return: best.best.expectedReturn,
            expected: { parts, greekParts, probProfit, p10, p50, p90 },
            entry_greeks: best.best.greeks,
          },
        ]
      })
    : []
  const fetched_at = setups.reduce<string | null>((max, s) => (!max || s.fetched_at > max ? s.fetched_at : max), null)
  return Response.json({ fetched_at, recommendations })
}
