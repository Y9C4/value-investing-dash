"use client"

import { useEffect } from "react"

let saved: string | null = null

/** Print uses the light tokens, as the dark theme's pale ink vanishes on unprinted paper. */
export function PrintTheme() {
  useEffect(() => {
    const root = document.documentElement
    const before = () => {
      if (saved !== null) return
      saved = root.dataset.theme ?? ""
      root.dataset.theme = "light"
    }
    const after = () => {
      if (saved === null) return
      if (saved) root.dataset.theme = saved
      else delete root.dataset.theme
      saved = null
    }
    window.addEventListener("beforeprint", before)
    window.addEventListener("afterprint", after)
    return () => {
      window.removeEventListener("beforeprint", before)
      window.removeEventListener("afterprint", after)
    }
  }, [])
  return null
}
