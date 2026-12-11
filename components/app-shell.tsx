"use client"

import { Fragment, useSyncExternalStore } from "react"
import Link from "next/link"
import { Tooltip } from "@base-ui/react/tooltip"
import {
  RiBookOpenLine,
  RiCalendarEventLine,
  RiDashboardLine,
  RiDatabase2Line,
  RiFilter3Line,
  RiFlashlightLine,
  RiFlaskLine,
  RiInformationLine,
  RiLineChartLine,
  RiPieChartLine,
  RiSidebarFoldLine,
  RiSidebarUnfoldLine,
} from "@remixicon/react"

import { ProfileLinks } from "@/components/profile-links"
import { ThemeToggle } from "@/components/theme-toggle"
import { ANOMALIES } from "@/lib/anomalies"
import { PROFILE } from "@/lib/profile"
import { useRoutePath } from "@/lib/use-route-path"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/", label: "Overview", hint: "What this does and what we found", icon: RiDashboardLine },
  { href: "/screener", label: "Stock screener", hint: "Rank and filter the S&P 500", icon: RiFilter3Line },
  { href: "/portfolio", label: "Portfolio optimiser", hint: "Build a mix from your picks", icon: RiPieChartLine },
  { href: "/research", label: "Backtest results", hint: "How well the ranking worked", icon: RiFlaskLine },
  { href: "/anomalies", label: "Anomalies", hint: "Trade ideas from market anomalies", icon: RiLineChartLine },
  { href: "/methodology", label: "Methodology", hint: "Models and assumptions", icon: RiInformationLine },
]

const ANOMALY_NAV = [
  { href: "/anomalies", label: "Today", icon: RiFlashlightLine, match: (p: string) => p === "/anomalies" || ANOMALIES.some((a) => p.startsWith(`/anomalies/${a.id}/`)) },
  { href: "/anomalies/calendar", label: "Calendar", icon: RiCalendarEventLine, match: (p: string) => p.startsWith("/anomalies/calendar") },
  { href: "/anomalies/research", label: "Research", icon: RiBookOpenLine, match: (p: string) => p.startsWith("/anomalies/research") },
]

/* The collapsed state lives on `<html data-sidebar>` (set while the page is
   parsed, by the script below) and in localStorage. */
const SIDEBAR_SCRIPT = `try{if(localStorage.getItem("sidebar")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const isCollapsed = () => document.documentElement.dataset.sidebar === "collapsed"

function applyCollapsed(collapsed: boolean) {
  if (collapsed) document.documentElement.dataset.sidebar = "collapsed"
  else delete document.documentElement.dataset.sidebar
  listeners.forEach((listener) => listener())
}

/** Names an icon-only control on hover and keyboard focus; off while the sidebar is open. */
function RailTip({
  label,
  collapsed,
  children,
}: {
  label: string
  collapsed: boolean
  children: React.ReactElement
}) {
  return (
    <Tooltip.Root disabled={!collapsed}>
      <Tooltip.Trigger delay={100} render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={10} className="z-50 hidden lg:block">
          <Tooltip.Popup className="border border-border bg-popover px-2 py-1 text-xs font-medium whitespace-nowrap text-popover-foreground shadow-md">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/** `/` would prefix-match every route, so it is matched exactly. */
function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href)
}

export function AppShell({
  children,
  contextBar,
  /** Maintenance is local-only; see `isDataPageEnabled`. */
  showDataLink = false,
}: {
  children: React.ReactNode
  /**
   * The as-of strip. Rendered on the server and handed down, because this
   * shell is a client component and the data behind the strip is a cached
   * server read.
   */
  contextBar?: React.ReactNode
  showDataLink?: boolean
}) {
  const pathname = useRoutePath()
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false)
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar"

  function toggleSidebar() {
    applyCollapsed(!collapsed)
    try {
      localStorage.setItem("sidebar", collapsed ? "expanded" : "collapsed")
    } catch {}
    // useScrollPane re-measures its pane height only on window resize.
    window.dispatchEvent(new Event("resize"))
  }

  return (
    <div className="flex min-h-full flex-col lg:flex-row print:block">
      {/* Runs during parsing, ahead of the sidebar. text/plain on the client
          keeps React from warning about a script tag. */}
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: SIDEBAR_SCRIPT }}
      />
      <a
        href="#main-content"
        className="sr-only z-[60] bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="flex shrink-0 flex-col print:hidden border-b border-border bg-card lg:h-screen lg:w-60 lg:border-r lg:border-b-0 lg:bg-sidebar rail:w-14">
        <div className="flex items-center justify-between gap-3 px-5 py-3 lg:gap-1 lg:py-5 lg:pr-3 rail:justify-center rail:px-0">
          <Link
            href="/"
            className="font-heading text-lg leading-none whitespace-nowrap transition-opacity hover:opacity-70 rail:hidden"
          >
            Value Investing Dash
          </Link>
          {/* Below lg the sidebar footer is hidden; the toggle moves up here. */}
          <span className="lg:hidden">
            <ThemeToggle />
          </span>
          <RailTip label={toggleLabel} collapsed={collapsed}>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-label={toggleLabel}
              className="hidden shrink-0 p-1 text-muted-foreground transition-colors hover:text-foreground lg:block rail:p-2"
            >
              <RiSidebarFoldLine className="size-4 rail:hidden" aria-hidden="true" />
              <RiSidebarUnfoldLine className="hidden size-4 rail:block" aria-hidden="true" />
            </button>
          </RailTip>
        </div>

        {/* Below lg: one scrolling row, faded at the right edge so the items
            past it read as "more", not as missing. */}
        <nav
          aria-label="Sections"
          className="flex gap-1 overflow-x-auto px-2 pb-2 [mask-image:linear-gradient(to_right,black_85%,transparent)] lg:flex-col lg:overflow-visible lg:pb-0 lg:[mask-image:none]"
        >
          {NAV.map(({ href, label, hint, icon: Icon }) => {
            const active = isActive(pathname, href)
            // The sub-items carry the highlight, so the parent only darkens.
            const expanded = active && href === "/anomalies"
            return (
              <Fragment key={href}>
                <RailTip label={label} collapsed={collapsed}>
                  <Link
                    href={href}
                    aria-current={active && !expanded ? "page" : undefined}
                    className={cn(
                      "flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1.5 transition-colors lg:gap-3 lg:px-3 lg:py-2 rail:justify-center rail:px-0 rail:py-2.5",
                      expanded
                        ? "text-foreground"
                        : active
                          ? "bg-sidebar-accent text-foreground"
                          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
                    <span className="flex flex-col rail:sr-only">
                      <span className="text-sm font-medium whitespace-nowrap">{label}</span>
                      <span className="hidden text-xs text-muted-foreground lg:block">{hint}</span>
                    </span>
                  </Link>
                </RailTip>
                {expanded &&
                  ANOMALY_NAV.map((item) => {
                    const here = item.match(pathname)
                    return (
                      <RailTip key={item.href} label={item.label} collapsed={collapsed}>
                        <Link
                          href={item.href}
                          aria-current={here ? "page" : undefined}
                          className={cn(
                            "shrink-0 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors lg:ml-6 lg:py-1.5 rail:ml-2 rail:flex rail:justify-center rail:px-0 rail:py-2",
                            here
                              ? "bg-sidebar-accent font-medium text-foreground"
                              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                          )}
                        >
                          <item.icon className="hidden size-3.5 shrink-0 rail:block" aria-hidden="true" />
                          <span className="rail:sr-only">{item.label}</span>
                        </Link>
                      </RailTip>
                    )
                  })}
              </Fragment>
            )
          })}
        </nav>

        <div className="hidden border-t border-border px-5 py-4 lg:mt-auto lg:flex lg:flex-col lg:items-start lg:gap-3 rail:items-center rail:px-0 rail:[&_button]:p-2 rail:[&_button>span]:hidden">
          <ThemeToggle />
          {showDataLink && (
            <RailTip label="Data maintenance" collapsed={collapsed}>
              <Link
                href="/data"
                className={cn(
                  "text-xs transition-colors hover:text-foreground rail:p-2",
                  pathname.startsWith("/data") ? "text-foreground" : "text-muted-foreground"
                )}
              >
                <RiDatabase2Line className="hidden size-4 rail:block" aria-hidden="true" />
                <span className="rail:sr-only">Data maintenance</span>
              </Link>
            </RailTip>
          )}

          {/* Who built it: information, so only the name and the icons are links. */}
          <div className="mt-1 flex w-full flex-col gap-3 border-t border-border pt-4 rail:hidden">
            <div className="flex flex-col">
              <Link
                href="/methodology#about"
                className="font-heading text-sm transition-opacity hover:opacity-70"
              >
                {PROFILE.name}
              </Link>
              <span className="mt-1 text-xs text-primary">{PROFILE.university}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{PROFILE.degree}</span>
              <span className="text-xs text-muted-foreground">{PROFILE.graduating}</span>
            </div>
            <ProfileLinks />
          </div>
        </div>
      </aside>

      {/* `relative` so absolutely positioned descendants (sr-only labels)
          are contained by main's scroll box instead of stretching the page. */}
      <main id="main-content" tabIndex={-1} className="relative min-w-0 flex-1 outline-none lg:h-screen lg:overflow-y-auto print:h-auto print:overflow-visible">
        {/* Sticky against the main column's own scroll at lg and up, where the
            as-of state stays beside the numbers it describes. On a phone it
            scrolls away: a pinned strip would cover an eighth of the screen. */}
        {contextBar && <div className="z-30 bg-card lg:sticky lg:top-0 print:hidden">{contextBar}</div>}
        {children}
      </main>
    </div>
  )
}
