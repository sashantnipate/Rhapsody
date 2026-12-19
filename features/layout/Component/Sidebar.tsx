"use client"

import { Tooltip } from "@base-ui/react/tooltip"
import { UserButton } from "@clerk/nextjs"
import {
  BoxDashed,
  CreditCard,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, type ReactElement } from "react"

import { Button } from "@/components/ui/button"
import ThemeMenu from "@/features/layout/Component/ThemeMenu"
import { useTrial } from "@/features/trial/TrialControls"
import { availableTotal } from "@/shared/trial"
import CreateDialog from "@/features/workspace/components/CreateDialog"
import { cn } from "@/lib/utils"

const navigationItems = [
  { label: "Home", href: "/home", icon: House },
  { label: "My Creation", href: "/my-creation", icon: BoxDashed },
] as const

const footerItems = [
  { label: "Trial credits", href: "/trial", icon: CreditCard },
] as const

function SidebarTooltip({
  label,
  disabled,
  children,
}: {
  label: string
  disabled: boolean
  children: ReactElement
}) {
  return (
    <Tooltip.Root disabled={disabled}>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={8}>
          <Tooltip.Popup className="rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-md">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export default function Sidebar({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean
  onNavigate?: () => void
}) {
  const [desktopCollapsed, setCollapsed] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const collapsed = !mobile && desktopCollapsed
  const pathname = usePathname()
  const account = useTrial()
  const total = account ? availableTotal(account) : null
  const trialLabel = total === null ? "Trial credits" : `Trial credits, ${total} available`
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar"

  return (
    <Tooltip.Provider delay={300}>
      <aside
        aria-label="Sidebar"
        data-state={collapsed ? "collapsed" : "expanded"}
        className={cn(
          "shrink-0 flex-col gap-4 bg-sidebar p-3 text-sidebar-foreground",
          mobile
            ? "flex min-h-full w-full"
            : "sticky top-0 hidden h-dvh self-start border-r border-sidebar-border transition-[width] duration-200 motion-reduce:transition-none md:flex",
          !mobile && (collapsed ? "w-14" : "w-64")
        )}
      >
        {!mobile && (
          <header
            className={cn(
              "flex gap-2",
              collapsed ? "flex-col" : "h-8 items-center justify-between"
            )}
          >
            {!collapsed && (
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-lg font-semibold">Rhapsody</span>
                <ThemeMenu iconOnly placement="sidebar" />
              </div>
            )}
            <SidebarTooltip label={toggleLabel} disabled={!collapsed}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={toggleLabel}
                aria-expanded={!collapsed}
                className="cursor-pointer aria-expanded:bg-transparent aria-expanded:hover:bg-muted"
                onClick={() => setCollapsed((previous) => !previous)}
              >
                {collapsed ? (
                  <PanelLeftOpen aria-hidden="true" />
                ) : (
                  <PanelLeftClose aria-hidden="true" />
                )}
              </Button>
            </SidebarTooltip>
            {collapsed && <ThemeMenu iconOnly placement="sidebar" />}
          </header>
        )}
        <SidebarTooltip label="New Generation" disabled={!collapsed}>
          <Button
            type="button"
            variant="outline"
            size={collapsed ? "icon" : "lg"}
            aria-label="New Generation"
            aria-haspopup="dialog"
            onClick={() => setCreateOpen(true)}
            className={cn("cursor-pointer", !collapsed && "w-full")}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            {!collapsed && <span>New Generation</span>}
          </Button>
        </SidebarTooltip>
        <nav aria-label="Main navigation" className="flex flex-col gap-2">
          {navigationItems.map(({ label, href, icon: Icon }) => (
            <SidebarTooltip key={href} label={label} disabled={!collapsed}>
              <Link
                href={href}
                onClick={onNavigate}
                prefetch={false}
                aria-label={label}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
                  collapsed ? "size-8 justify-center" : "h-9 w-full px-3 py-2"
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <span className="translate-y-px leading-none">{label}</span>
                )}
              </Link>
            </SidebarTooltip>
          ))}
        </nav>
        <footer className="mt-auto flex flex-col gap-3">
          <nav aria-label="Account navigation" className="flex flex-col gap-2">
            {footerItems.map(({ label, href, icon: Icon }) => (
              <SidebarTooltip key={href} label={href === "/trial" ? trialLabel : label} disabled={!collapsed}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  prefetch={false}
                  aria-label={href === "/trial" ? trialLabel : label}
                  aria-current={pathname === href ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-md text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
                    collapsed ? "size-8 justify-center" : "h-9 w-full px-3 py-2"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  {!collapsed && (
                    <span className="translate-y-px leading-none">{label}</span>
                  )}
                  {!collapsed && href === "/trial" && total !== null && (
                    <span title={trialLabel} className="ml-auto truncate rounded-full bg-sidebar-primary px-2 py-0.5 text-xs font-medium tabular-nums text-sidebar-primary-foreground">
                      {total}
                    </span>
                  )}
                </Link>
              </SidebarTooltip>
            ))}
          </nav>
          {!mobile && (
            <div className="flex w-full min-w-0 items-center">
              <UserButton
                showName={!collapsed}
                appearance={{
                  elements: {
                    rootBox: { width: "100%", minWidth: 0 },
                    userButtonTrigger: {
                      width: "100%",
                      padding: collapsed ? "4px" : "6px 8px",
                      borderRadius: "var(--radius-md)",
                      color: "var(--sidebar-foreground)",
                      "&:hover": {
                        backgroundColor: "var(--sidebar-accent)",
                        color: "var(--sidebar-accent-foreground)",
                      },
                    },
                    userButtonBox: {
                      width: "100%",
                      minWidth: 0,
                      flexDirection: "row-reverse",
                      justifyContent: collapsed ? "center" : "flex-end",
                      gap: "8px",
                    },
                    userButtonAvatarBox: {
                      width: "24px",
                      height: "24px",
                      flexShrink: 0,
                    },
                    userButtonOuterIdentifier: {
                      padding: 0,
                      minWidth: 0,
                      fontSize: "14px",
                      lineHeight: "1",
                      transform: "translateY(1px)",
                      textAlign: "left",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    },
                  },
                }}
              />
            </div>
          )}
        </footer>
      </aside>
      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} />
    </Tooltip.Provider>
  )
}
