import Link from "next/link"

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="print:hidden">
      <ol className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
        {items.map(({ label, href }, i) => (
          <li key={label} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">&rsaquo;</span>}
            {href ? (
              <Link href={href} className="hover:text-foreground hover:underline">{label}</Link>
            ) : (
              <span aria-current="page" className="text-foreground">{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
