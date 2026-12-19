"use client"

import { useAuth } from "@clerk/nextjs"
import { useConvexAuth, useQuery_experimental } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { GenerationSettings } from "@/shared/generation"
import { Field, FieldTitle } from "@/components/ui/field"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { presets } from "@/shared/trial"

export function useTrial() {
  return useTrialStatus().account
}

export function useTrialStatus() {
  const { isAuthenticated, isLoading } = useConvexAuth()
  const { isLoaded, userId } = useAuth()
  const result = useQuery_experimental({
    query: api.credits.account,
    args: isLoaded && userId && isAuthenticated && !isLoading ? {} : "skip",
  })
  const account = result.status === "success" ? result.data : null
  return {
    account: account && account.clerkId === userId ? account : null,
    unavailable: result.status === "error",
  }
}

export function TrialUnavailable() {
  return (
    <div role="alert" className="rounded-md border bg-background p-3 text-sm">
      Trial credits are temporarily unavailable.{" "}
      <button className="underline" onClick={() => window.location.reload()}>
        Reload to retry
      </button>
    </div>
  )
}

export function TrialControls({
  settings,
  onChange,
}: {
  settings: GenerationSettings
  onChange: (settings: GenerationSettings) => void
}) {
  const selected = presets.find(
    (p) =>
      p.resolution === settings.resolution &&
      p.textureSize === settings.textureSize
  )
  return (
    <div className="grid gap-4">
      <Field className="gap-2">
        <FieldTitle>Preset{!selected && " · Custom"}</FieldTitle>
        <ToggleGroup
          aria-label="Preset"
          className="w-full flex-wrap"
          variant="outline"
          spacing={1}
          value={selected ? [selected.name] : []}
          onValueChange={([name]) => {
            const choice = presets.find((p) => p.name === name)
            if (choice)
              onChange({
                ...settings,
                resolution: choice.resolution,
                textureSize: choice.textureSize,
              })
          }}
        >
          {presets.map(({ name }) => (
            <ToggleGroupItem key={name} className="flex-1" value={name}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      {(
        [
          ["resolution", "Resolution", "3D shape detail", [512, 1024, 1536]],
          [
            "textureSize",
            "Texture size",
            "Surface detail",
            [1024, 2048, 3072, 4096],
          ],
        ] as const
      ).map(([key, label, hint, values]) => (
        <Field key={key} className="gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldTitle>{label}</FieldTitle>
            <span className="text-xs text-muted-foreground">{hint}</span>
          </div>
          <ToggleGroup
            aria-label={label}
            value={[String(settings[key])]}
            variant="outline"
            spacing={1}
            className="w-full flex-wrap"
            onValueChange={([value]) => {
              if (value) onChange({ ...settings, [key]: Number(value) })
            }}
          >
            {values.map((n) => (
              <ToggleGroupItem key={n} value={String(n)} className="flex-1">
                {n}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
      ))}
    </div>
  )
}
