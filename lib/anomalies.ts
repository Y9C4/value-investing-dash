export type Anomaly = {
  id: string
  name: string
  short: string
  /** The one-line claim. */
  blurb: string
  bull: string
  /** Absent where the anomaly has no bearish side. */
  bear?: string
  researchHref: string
  setupHref: (ticker: string) => string
}

const anomaly = (a: Omit<Anomaly, "researchHref" | "setupHref">): Anomaly => ({
  ...a,
  researchHref: `/anomalies/research/${a.id}`,
  setupHref: (ticker) => `/anomalies/${a.id}/${encodeURIComponent(ticker)}`,
})

export const ANOMALIES: Anomaly[] = [
  anomaly({
    id: "earnings-drift",
    name: "Earnings drift",
    short: "PEAD",
    blurb: "Prices keep drifting in the direction of an earnings surprise for weeks after the report.",
    bull: "Biggest earnings beats",
    bear: "Biggest earnings misses",
  }),
  anomaly({
    id: "announcement-premium",
    name: "Earnings announcement premium",
    short: "Premium",
    blurb: "Stocks earn more than average around a scheduled earnings report.",
    bull: "A report is due",
  }),
  anomaly({
    id: "price-shocks",
    name: "Large moves without earnings",
    short: "Shocks",
    blurb: "Large price moves with no earnings report behind them partly reverse.",
    bull: "After large falls",
    bear: "After large rises",
  }),
  anomaly({
    id: "dividend-changes",
    name: "Dividend changes",
    short: "Dividends",
    blurb: "Prices drift up after large dividend raises and down after cuts.",
    bull: "Large raises",
    bear: "Cuts",
  }),
  anomaly({
    id: "insider-trades",
    name: "Insider trades",
    short: "Insiders",
    blurb: "Prices follow insiders who trade outside their usual pattern.",
    bull: "Opportunistic buying",
    bear: "Opportunistic selling",
  }),
  anomaly({
    id: "short-interest",
    name: "Short interest",
    short: "Short interest",
    blurb: "Heavily shorted stocks go on to lag lightly shorted ones.",
    bull: "Fewest days to cover",
    bear: "Most days to cover",
  }),
]

/** Falls back to the raw id so a row from a newer anomaly type still renders. */
export const anomalyName = (id: string) => ANOMALIES.find((a) => a.id === id)?.name ?? id
