"use client"

import { Dialog } from "@base-ui/react/dialog"
import { UserButton } from "@clerk/nextjs"
import { Menu, X } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import Sidebar from "@/features/layout/Component/Sidebar"
import ThemeMenu from "@/features/layout/Component/ThemeMenu"

export default function AppHeader() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)")
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false)
    }

    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-sidebar-border bg-sidebar px-3 text-sidebar-foreground md:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <Dialog.Trigger
            render={<Button variant="ghost" size="icon-lg" />}
            aria-label="Open navigation menu"
          >
            <Menu data-icon="inline-start" aria-hidden="true" />
          </Dialog.Trigger>
          <span className="truncate text-lg font-semibold">Rhapsody</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeMenu iconOnly placement="header" />
          <UserButton />
        </div>
      </header>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-background/80" />
        <Dialog.Viewport className="fixed inset-0 overflow-hidden">
          <Dialog.Popup className="flex h-dvh w-full flex-col bg-sidebar text-sidebar-foreground transition-transform duration-200 outline-none data-ending-style:-translate-x-full data-starting-style:-translate-x-full motion-reduce:transition-none">
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-sidebar-border px-3">
              <div className="flex min-w-0 items-center gap-3">
                <Dialog.Close
                  render={<Button variant="ghost" size="icon-lg" />}
                  aria-label="Close navigation menu"
                >
                  <X data-icon="inline-start" aria-hidden="true" />
                </Dialog.Close>
                <Dialog.Title className="truncate text-lg font-semibold">
                  Rhapsody
                </Dialog.Title>
              </div>
              <UserButton />
            </header>
            <Dialog.Description className="sr-only">
              Main navigation and account settings.
            </Dialog.Description>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <Sidebar mobile onNavigate={() => setOpen(false)} />
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
