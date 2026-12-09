"use client"

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { MODELS_DISAGREE, confidenceNotes } from "@/lib/aggregate"
import { valueReading, type MethodId, type Stock } from "@/lib/valuation"

/**
 * A neutral marker on a valuation whose models disagree or are too few
 * (lib/aggregate.ts). Renders nothing for a confident one. Stops clicks so a
 * table row it sits in does not navigate.
 */
export function ModelsDisagree({ stock, methods = [] }: { stock: Stock; methods?: MethodId[] }) {
  const reading = valueReading(stock, methods)
  if (reading.lowConfidence !== true) return null
  const notes = confidenceNotes(reading, methods.length || 4)

  return (
    <span className="inline-flex" onClick={(event) => event.stopPropagation()}>
      <Popover>
        <PopoverTrigger
          openOnHover
          delay={200}
          aria-label={`${MODELS_DISAGREE} on ${stock.ticker}: why`}
          className="border border-border px-1.5 py-0.5 text-[0.65rem] leading-none whitespace-nowrap"
        >
          <span aria-hidden="true" className="sm:hidden">!</span>
          <span className="hidden sm:inline">{MODELS_DISAGREE}</span>
        </PopoverTrigger>
        <PopoverContent side="top" className="max-w-xs">
          <PopoverTitle>{MODELS_DISAGREE}</PopoverTitle>
          {notes.map((note) => (
            <p key={note} className="text-xs leading-relaxed text-muted-foreground">
              {note}
            </p>
          ))}
        </PopoverContent>
      </Popover>
    </span>
  )
}
