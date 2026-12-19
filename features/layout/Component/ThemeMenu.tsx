"use client"

import { Menu } from "@base-ui/react/menu"
import { Tooltip } from "@base-ui/react/tooltip"
import { Check, Monitor, Moon, Sun, SunMoon } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"

const themeOptions = [
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
] as const

export default function ThemeMenu({
  iconOnly = false,
  placement,
}: {
  iconOnly?: boolean
  placement: "sidebar" | "header"
}) {
  const { theme, setTheme } = useTheme()
  const inSidebar = placement === "sidebar"
  const trigger = (
    <Button
      variant="ghost"
      size={iconOnly ? (inSidebar ? "icon" : "icon-lg") : "lg"}
      className={iconOnly ? "self-start" : "w-full justify-start"}
    />
  )

  const menu = (
    <Menu.Root>
      <Menu.Trigger
        render={inSidebar ? <Tooltip.Trigger render={trigger} /> : trigger}
        aria-label="Theme"
        title={iconOnly && !inSidebar ? "Theme" : undefined}
      >
        <SunMoon data-icon="inline-start" aria-hidden="true" />
        {!iconOnly && "Theme"}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align={inSidebar ? "start" : "end"}
          sideOffset={6}
        >
          <Menu.Popup className="min-w-36 rounded-xl border bg-popover p-1 text-sm text-popover-foreground shadow-md outline-none">
            <Menu.RadioGroup value={theme ?? "system"} onValueChange={setTheme}>
              {themeOptions.map(({ value, label, icon: Icon }) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  closeOnClick
                  className="flex min-h-9 cursor-default items-center gap-2 rounded-lg px-2 outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                  <Menu.RadioItemIndicator className="ml-auto">
                    <Check className="size-4" aria-hidden="true" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )

  if (!inSidebar) return menu

  return (
    <Tooltip.Root>
      {menu}
      <Tooltip.Portal>
        <Tooltip.Positioner side="bottom" sideOffset={6}>
          <Tooltip.Popup className="flex items-center gap-1 rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-md">
            Press <kbd className="rounded border border-current px-1">D</kbd> to
            toggle theme
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
