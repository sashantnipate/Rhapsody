"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"

import { SculptureFallback } from "@/components/auth/sculpture-fallback"

export function AuthShowcase() {
  const viewportRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return

    const desktop = window.matchMedia("(min-width: 768px)")
    let disposed = false
    let cleanup: (() => void) | undefined
    let revision = 0

    async function updateScene() {
      const current = ++revision
      cleanup?.()
      cleanup = undefined
      if (!desktop.matches) return

      try {
        // The renderer and Three.js are never requested on mobile.
        const { mountSculpture } = await import("./sculpture-scene")
        if (disposed || current !== revision || !desktop.matches) return
        cleanup = mountSculpture(viewport!)
      } catch {
        // Keep the illustration for blocked imports or unsupported WebGL.
      }
    }

    void updateScene()
    desktop.addEventListener("change", updateScene)
    return () => {
      disposed = true
      revision++
      desktop.removeEventListener("change", updateScene)
      cleanup?.()
    }
  }, [])

  return (
    <aside
      className="hidden min-h-0 p-3 pr-0 md:block"
      aria-label="Rhapsody creative showcase"
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-2xl bg-card">
        <Link
          href="/"
          className="absolute top-8 left-8 z-10 rounded-sm text-xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring lg:top-10 lg:left-10"
        >
          Rhapsody<span className="text-primary">.</span>
        </Link>

        <div
          className="relative mt-20 min-h-0 flex-1"
          role="img"
          aria-label="An abstract pink 3D knot evolving into a blue wireframe"
        >
          <div className="absolute inset-0" data-sculpture-fallback>
            <SculptureFallback />
          </div>
          <div
            ref={viewportRef}
            className="absolute inset-0"
            aria-hidden="true"
          />
        </div>

        <div className="relative flex shrink-0 flex-col gap-4 px-8 pt-4 pb-8 lg:px-10 lg:pb-10">
          <h2 className="max-w-md text-3xl leading-[1.25] font-medium tracking-tight lg:text-4xl">
            A new dimension to your imagination.
          </h2>
          <p className="max-w-sm text-sm leading-7 text-muted-foreground">
            Transform ordinary images into extraordinary 3D assets.
          </p>
        </div>
      </div>
    </aside>
  )
}
