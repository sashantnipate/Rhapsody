"use client"

import { Box, ImageOff, LoaderCircle, RotateCcw } from "lucide-react"
import Image from "next/image"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Id } from "@/convex/_generated/dataModel"
import CreateDialog from "@/features/workspace/components/CreateDialog"
import { useGetWorkspace } from "@/features/workspace/hook/useWorkspace"
import { getWorkspaceImageUrl, isWorkspaceImageReady } from "@/shared/workspace"
import { defaultGenerationSettings, type GenerationSettings } from "@/shared/generation"

import styles from "./WorkspaceSidebar.module.css"

function BackgroundRemovalAnimation() {
  const checkerId = useId()

  return (
    <svg
      viewBox="0 0 160 160"
      className="size-full text-primary"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={checkerId}
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0h8v8H0zm8 8h8v8H8z" fill="currentColor" opacity=".12" />
        </pattern>
      </defs>
      <rect
        x="8"
        y="8"
        width="144"
        height="144"
        rx="16"
        fill={`url(#${checkerId})`}
      />
      <rect
        x="8"
        y="8"
        width="144"
        height="144"
        rx="16"
        fill="var(--muted)"
        className={styles.backgroundWipe}
      />
      <path
        d="m80 37 37 27-9 44-28 16-28-16-9-44Z"
        fill="currentColor"
        opacity=".18"
      />
      <path d="m80 37 14 39-14 48-14-48Z" fill="currentColor" opacity=".65" />
      <path
        d="m43 64 23 12 14-39m37 27L94 76l14 32M52 108l14-32 28 0-14 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity=".7"
      />
      <path
        d="m80 37 37 27-9 44-28 16-28-16-9-44Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <g className={styles.scan}>
        <rect
          x="4"
          y="16"
          width="8"
          height="128"
          rx="4"
          fill="currentColor"
          opacity=".12"
        />
        <path
          d="M8 18v124"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="8" cy="18" r="3" fill="currentColor" />
        <circle cx="8" cy="142" r="3" fill="currentColor" />
      </g>
    </svg>
  )
}

function NumericSetting({
  label,
  min,
  max,
  step = 1,
  defaultValue,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string
  min: number
  max: number
  step?: number
  defaultValue: number
  value: number
  onValueChange: (value: number) => void
  disabled?: boolean
}) {
  const id = useId()

  return (
    <Field className="gap-2">
      <div className="flex items-center justify-between gap-3">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <InputGroup className="w-32 shrink-0">
          <InputGroupInput
            id={id}
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            onChange={(event) => {
              const next = event.target.valueAsNumber
              if (Number.isFinite(next))
                onValueChange(Math.min(max, Math.max(min, next)))
            }}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              className="cursor-pointer"
              aria-label={`Reset ${label.toLowerCase()}`}
              disabled={disabled}
              onClick={() => onValueChange(defaultValue)}
            >
              <RotateCcw aria-hidden="true" />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        disabled={disabled}
        className="w-full cursor-pointer py-2 [&_[data-slot=slider-range]]:h-full [&_[data-slot=slider-thumb]]:cursor-pointer [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:w-full"
        onValueChange={(next) => onValueChange(Array.isArray(next) ? next[0] : next)}
      />
      <div className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </Field>
  )
}

export default function WorkspaceSidebar({
  workspaceId,
  onGenerate,
  isSubmitting,
  hasPendingRequest,
}: {
  workspaceId: Id<"workspaces">
  onGenerate: (settings: GenerationSettings, randomize: boolean) => void
  isSubmitting: boolean
  hasPendingRequest: boolean
}) {
  const workspace = useGetWorkspace(workspaceId)
  const imageUrl = isWorkspaceImageReady(workspace)
    ? getWorkspaceImageUrl(workspaceId, "thumbnail")
    : undefined
  const id = useId()
  const [loadedImageUrl, setLoadedImageUrl] = useState("")
  const [failedImageUrl, setFailedImageUrl] = useState("")
  const [createOpen, setCreateOpen] = useState(false)
  const notifiedFailure = useRef("")
  const [settings, setSettings] = useState(defaultGenerationSettings)
  const [randomize, setRandomize] = useState(true)
  const settingsLocked = isSubmitting || hasPendingRequest
  const imageProcessing = workspace?.status === "removing_background"
  const imageMissing =
    !!workspace &&
    !imageProcessing &&
    (imageUrl ? failedImageUrl === imageUrl : true)
  const imageLoading =
    !imageProcessing &&
    !imageMissing &&
    (!imageUrl || loadedImageUrl !== imageUrl)

  useEffect(() => {
    if (!imageMissing) return
    const failureKey = `${workspaceId}:${imageUrl ?? "missing"}`
    if (notifiedFailure.current === failureKey) return
    notifiedFailure.current = failureKey
    toast.error("Image can't be found. Please retry.", {
      id: `workspace-image-${workspaceId}`,
    })
    setCreateOpen(true)
  }, [imageMissing, imageUrl, workspaceId])

  return (
    <aside
      aria-label="Generation settings"
      className="flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden bg-background md:w-80 md:border-r md:border-border"
    >
      <header className="shrink-0 p-3">
        <div
          aria-label="Workspace image"
          aria-busy={imageProcessing || imageLoading}
          className="relative flex aspect-square max-h-[36dvh] w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-border bg-muted/30 text-muted-foreground select-none"
          onContextMenu={(event) => event.preventDefault()}
          onDragStart={(event) => event.preventDefault()}
          onCopy={(event) => event.preventDefault()}
        >
          {imageUrl && !imageMissing && !imageProcessing && (
            <Image
              key={imageUrl}
              src={imageUrl}
              alt="Workspace image"
              fill
              unoptimized
              draggable={false}
              sizes="(max-width: 767px) calc(100vw - 24px), 296px"
              className="pointer-events-none object-contain select-none"
              onLoad={() => setLoadedImageUrl(imageUrl)}
              onError={() => setFailedImageUrl(imageUrl)}
            />
          )}
          {imageProcessing ? (
            <div
              role="status"
              className="absolute inset-0 flex items-center justify-center bg-background/80"
            >
              <BackgroundRemovalAnimation />
              <span className="sr-only">Removing background</span>
            </div>
          ) : imageLoading ? (
            <div
              role="status"
              className="absolute inset-0 flex items-center justify-center bg-background/80"
            >
              <LoaderCircle
                className="size-6 animate-spin text-primary motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span className="sr-only">Loading workspace image</span>
            </div>
          ) : null}
          {imageMissing && (
            <>
              <ImageOff className="size-8" aria-hidden="true" />
              <span className="text-sm">Image can&apos;t be found</span>
            </>
          )}
        </div>
      </header>
      <Separator />
      <div className="workspace-settings min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        <FieldGroup className="gap-4">
          <Field>
            <FieldTitle id={`${id}-resolution`}>Resolution</FieldTitle>
            <ToggleGroup
              aria-labelledby={`${id}-resolution`}
              variant="outline"
              value={[String(settings.resolution)]}
              disabled={settingsLocked}
              onValueChange={(next) => {
                if (next.length) setSettings(previous => ({ ...previous, resolution: Number(next[0]) as GenerationSettings["resolution"] }))
              }}
              className="w-full"
            >
              {["512", "1024", "1536"].map((value) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="flex-1 cursor-pointer"
                >
                  {value}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          <NumericSetting
            label="Seed"
            min={0}
            max={2147483647}
            defaultValue={0}
            value={settings.seed}
            onValueChange={seed => setSettings(previous => ({ ...previous, seed }))}
            disabled={settingsLocked}
          />
          <Field orientation="horizontal">
            <Checkbox
              id={`${id}-randomize`}
              className="cursor-pointer"
              checked={randomize}
              onCheckedChange={setRandomize}
              disabled={settingsLocked}
            />
            <FieldLabel htmlFor={`${id}-randomize`} className="cursor-pointer">
              Randomize Seed
            </FieldLabel>
          </Field>
          <NumericSetting
            label="Decimation Target"
            min={100000}
            max={500000}
            step={10000}
            defaultValue={300000}
            value={settings.decimationTarget}
            onValueChange={decimationTarget => setSettings(previous => ({ ...previous, decimationTarget }))}
            disabled={settingsLocked}
          />
          <NumericSetting
            label="Texture Size"
            min={1024}
            max={4096}
            step={1024}
            defaultValue={2048}
            value={settings.textureSize}
            onValueChange={textureSize => setSettings(previous => ({ ...previous, textureSize }))}
            disabled={settingsLocked}
          />
        </FieldGroup>
      </div>
      <Separator />
      <footer className="flex shrink-0 flex-col p-3">
        <Button size="lg" className="w-full enabled:cursor-pointer"
          disabled={isSubmitting || !isWorkspaceImageReady(workspace) || imageMissing}
          onClick={() => onGenerate(settings, randomize)}>
          {isSubmitting ? <LoaderCircle data-icon="inline-start" className="animate-spin" aria-hidden="true" /> : <Box data-icon="inline-start" aria-hidden="true" />}
          {isSubmitting ? "Submitting…" : hasPendingRequest ? "Retry submission" : "Generate GLB"}
        </Button>
      </footer>
      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} />
    </aside>
  )
}
