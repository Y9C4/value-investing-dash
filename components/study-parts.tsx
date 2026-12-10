import { VERDICT_LABEL, type StudyVerdict } from "@/lib/study-groups"
import { cn } from "@/lib/utils"

/** Below `sm` a table row restacks as a three-column block, each cell under its `data-label`. */
export const STACK_ROW = "max-sm:grid max-sm:grid-cols-3 max-sm:py-2"
export const STACK_CELL =
  "align-top max-sm:text-left max-sm:before:block max-sm:before:font-sans max-sm:before:text-xs max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]"

export function Verdict({ verdict }: { verdict: StudyVerdict | null }) {
  return (
    <span
      className={cn(
        "inline-block rounded border px-1.5 py-0.5 text-xs font-medium",
        verdict === "pass" || verdict === "fail" ? "border-foreground text-foreground" : "border-border text-muted-foreground"
      )}
    >
      {verdict ? VERDICT_LABEL[verdict] : "No verdict"}
    </span>
  )
}
