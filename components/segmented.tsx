import { cn } from "@/lib/utils"

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { key: T; text: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-border p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
          className={cn("rounded px-2.5 py-0.5", o.key === value ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {o.text}
        </button>
      ))}
    </div>
  )
}
