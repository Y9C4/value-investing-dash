import Link from "next/link"

import { cn } from "@/lib/utils"

const TABS = [
  { key: "study", href: "/drift", label: "Study" },
  { key: "setups", href: "/drift/trades", label: "Live setups" },
  { key: "journal", href: "/drift/journal", label: "Journal" },
] as const

export function DriftTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Earnings drift views" className="flex w-fit gap-0.5 print:hidden rounded-lg border border-border p-0.5 text-sm">
      {TABS.map(({ key, href, label }) => (
        <Link
          key={key}
          href={href}
          aria-current={key === active ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground",
            key === active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
