"use client"

import { Menu } from "@base-ui/react/menu"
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

  return (
    <Menu.Root>
      <Menu.Trigger
        render={
          <Button
            variant="ghost"
            size={iconOnly ? (inSidebar ? "icon" : "icon-lg") : "lg"}
            className={iconOnly ? "self-start" : "w-full justify-start"}
          />
        }
        aria-label="Theme"
        title={iconOnly ? "Theme" : undefined}
      >
        <SunMoon data-icon="inline-start" aria-hidden="true" />
        {!iconOnly && "Theme"}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side={inSidebar ? "top" : "bottom"}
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
}
