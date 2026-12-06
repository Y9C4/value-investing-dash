export type Anomaly = {
  id: string
  name: string
  short: string
  blurb: string
  researchHref: string
  setupHref: (ticker: string) => string
}

export const ANOMALIES: Anomaly[] = [
  {
    id: "earnings-drift",
    name: "Earnings drift",
    short: "PEAD",
    blurb: "Do prices keep moving in the direction of an earnings surprise for weeks after the report?",
    researchHref: "/anomalies/research/earnings-drift",
    setupHref: (ticker) => `/anomalies/earnings-drift/${encodeURIComponent(ticker)}`,
  },
]

/** Falls back to the raw id so a row from a newer anomaly type still renders. */
export const anomalyName = (id: string) => ANOMALIES.find((a) => a.id === id)?.name ?? id
