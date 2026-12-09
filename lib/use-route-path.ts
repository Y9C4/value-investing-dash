"use client"

import { usePathname } from "next/navigation"

/** On Vercel the root is prerendered as /index, so the server reports that where the browser has /, and text derived from it fails to hydrate. */
export function useRoutePath() {
  const pathname = usePathname()
  return pathname === "/index" ? "/" : pathname
}
