import { Info } from "@/components/info"
import { Panel, PanelBody, PanelHeader, PanelMeta, PanelTitle } from "@/components/ui/panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { DriftCalibrationRow } from "@/lib/drift"
import { DASH } from "@/lib/format"
import { DEFAULTS } from "@/lib/option-lab"

const IV_BUCKETS = ["0", "1", "2-3", "4-7", "8-14", "15-30", "31+"]
const bucketLabel = (b: string) => (b === "0" || b === "1" ? `Day ${b}` : `Days ${b}`)

export function Calibration({ rows }: { rows: DriftCalibrationRow[] }) {
  const ratio = rows.find((r) => r.metric === "rv_iv_ratio")
  const changes = IV_BUCKETS.flatMap((b) => rows.find((r) => r.metric === "iv_change" && r.bucket === b) ?? [])
  const collecting = !ratio?.n && changes.every((c) => !c.n)
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          Calibration
          <Info title="Calibration" side="bottom">
            Checks the model&rsquo;s two volatility assumptions against what the market then did, from the daily at-the-money implied volatility the snapshot keeps. Realised over implied is the stock&rsquo;s volatility over the next 20 sessions divided by the implied volatility at 20 to 60 days to expiry. IV change is the median day-over-day move in that implied volatility, in vol points, by days since the report.
          </Info>
        </PanelTitle>
        <PanelMeta>{collecting ? "collecting since 5 Dec 2026" : "median, with sample size"}</PanelMeta>
      </PanelHeader>
      {collecting ? (
        <PanelBody className="text-sm text-muted-foreground">
          Collecting since 5 Dec 2026. The numbers appear after 20 sessions of history.
        </PanelBody>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Measure</TableHead>
                <TableHead className="text-right">n</TableHead>
                <TableHead className="text-right">Median</TableHead>
                <TableHead className="text-right">Model assumes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Realised / implied volatility</TableCell>
                <TableCell className="text-right font-figure text-muted-foreground">{ratio?.n ?? 0}</TableCell>
                <TableCell className="text-right font-figure">{ratio?.median == null ? DASH : ratio.median.toFixed(2)}</TableCell>
                <TableCell className="text-right font-figure text-muted-foreground">{DEFAULTS.rvRatio.toFixed(2)}</TableCell>
              </TableRow>
              {changes.map((c) => (
                <TableRow key={c.bucket}>
                  <TableCell>IV change, {bucketLabel(c.bucket).toLowerCase()} after the report</TableCell>
                  <TableCell className="text-right font-figure text-muted-foreground">{c.n}</TableCell>
                  <TableCell className="text-right font-figure">{c.median == null ? DASH : `${c.median > 0 ? "+" : ""}${(c.median * 100).toFixed(1)} pts`}</TableCell>
                  <TableCell className="text-right font-figure text-muted-foreground">{DEFAULTS.ivShift > 0 ? "+" : ""}{DEFAULTS.ivShift} pts</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Panel>
  )
}
