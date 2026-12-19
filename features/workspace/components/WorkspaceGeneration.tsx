"use client"

import dynamic from "next/dynamic"
import { useRef, useState, useSyncExternalStore } from "react"
import { Menu } from "@base-ui/react/menu"
import { Tabs } from "@base-ui/react/tabs"
import { Box, Download, Ellipsis, SlidersHorizontal } from "lucide-react"
import type { Id } from "@/convex/_generated/dataModel"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty"
import { useModelGeneration } from "../hook/useModelGeneration"
import { getModelDownloadUrl, getWorkspaceImageUrl } from "@/shared/workspace"
import WorkspaceSidebar from "./WorkspaceSidebar"
import ModelLoading from "./ModelLoading"
import ModelShareDialog from "./ModelShareDialog"
import ModelControls from "./model-controls/ModelControls"
import {
  defaultModelRenderSettings,
  type ModelRenderSettings,
} from "./model-controls/settings"
import styles from "./WorkspaceGeneration.module.css"

const ModelViewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <ModelLoading />,
})

function subscribeToDesktop(onChange: () => void) {
  const media = window.matchMedia("(min-width: 768px)")
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

function getDesktopSnapshot() {
  return window.matchMedia("(min-width: 768px)").matches
}

function getServerDesktopSnapshot() {
  return false
}

export default function WorkspaceGeneration({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">
}) {
  const generation = useModelGeneration(workspaceId)
  const [lightingStatus, setLightingStatus] = useState<{
    modelId: Id<"models">
    message: string
  } | null>(null)
  const [selectedId, setSelectedId] = useState<Id<"models"> | null>(null)
  const [propertiesOpen, setPropertiesOpen] = useState(false)
  const [renderSettings, setRenderSettings] = useState<
    Record<string, ModelRenderSettings>
  >({})
  const [mobileView, setMobileView] = useState<string | null>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const isDesktop = useSyncExternalStore(
    subscribeToDesktop,
    getDesktopSnapshot,
    getServerDesktopSnapshot
  )
  const model =
    generation.models?.find((item) => item._id === selectedId) ??
    generation.models?.[0]
  const activeView = model ? (mobileView ?? "preview") : "settings"
  const appearance =
    (model && renderSettings[model._id]) ?? defaultModelRenderSettings

  return (
    <Tabs.Root
      className={styles.workspace}
      value={activeView}
      onValueChange={(value) => setMobileView(String(value))}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b bg-background px-3 py-2 md:col-span-2">
        <div className="flex min-w-0 items-center gap-2">
          <Box className="size-4 shrink-0" aria-hidden="true" />
          <label htmlFor="generation-history" className="sr-only">
            Generation
          </label>
          <select
            id="generation-history"
            className="min-w-0 rounded-md border bg-background px-2 py-1 text-sm"
            value={model?._id ?? ""}
            disabled={!generation.models?.length}
            onChange={(event) =>
              setSelectedId(event.target.value as Id<"models">)
            }
          >
            {!generation.models?.length && (
              <option value="">No models yet</option>
            )}
            {generation.models?.map((item, index) => (
              <option key={item._id} value={item._id}>
                {index === 0 ? "Latest" : `Previous ${index}`} · {item.status}
              </option>
            ))}
          </select>
        </div>
        <ModelShareDialog
          key={model?._id ?? "empty"}
          modelId={model?.status === "completed" ? model._id : undefined}
        />
      </header>
      {model && (
        <header className={styles.mobileHeader}>
          <Tabs.List className={styles.mobileTabs} aria-label="Workspace view">
            <Tabs.Tab value="settings" className={styles.mobileTab}>
              Settings
            </Tabs.Tab>
            <Tabs.Tab value="preview" className={styles.mobileTab}>
              Preview
            </Tabs.Tab>
          </Tabs.List>
        </header>
      )}
      <Tabs.Panel
        value="settings"
        keepMounted
        className={styles.settingsPanel}
        hidden={!isDesktop && activeView !== "settings"}
        inert={!isDesktop && activeView !== "settings"}
      >
        {generation.error && (
          <div className="shrink-0 p-3">
            <Alert variant="destructive">
              <AlertDescription>{generation.error}</AlertDescription>
            </Alert>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <WorkspaceSidebar
            workspaceId={workspaceId}
            isSubmitting={generation.isSubmitting}
            hasPendingRequest={generation.hasPendingRequest}
            onGenerate={async (settings, randomize, expected) => {
              const modelId = await generation.submit(settings, randomize, expected)
              if (modelId) {
                setSelectedId(modelId)
                setMobileView("preview")
              }
            }}
          />
        </div>
      </Tabs.Panel>
      <Tabs.Panel
        value="preview"
        keepMounted
        className={styles.previewPanel}
        hidden={!isDesktop && activeView !== "preview"}
        inert={!isDesktop && activeView !== "preview"}
      >
        <section
          aria-label="3D preview"
          className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col bg-muted/20"
        >
          <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex justify-end">
            <div className="pointer-events-auto ml-auto flex items-center gap-2 rounded-lg border bg-background/95 p-1 shadow-sm">
              <ModelControls
                key={model?._id ?? "empty"}
                disabled={model?.status !== "completed"}
                settings={appearance}
                lightingMessage={
                  lightingStatus && lightingStatus.modelId === model?._id
                    ? lightingStatus.message
                    : ""
                }
                onChange={(settings) => {
                  if (!settings.imageLighting) setLightingStatus(null)
                  if (model)
                    setRenderSettings((current) => ({
                      ...current,
                      [model._id]: settings,
                    }))
                }}
              />
              {model?.status === "completed" && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <a
                      href={`${getModelDownloadUrl(model._id)}?attachment=1`}
                      download
                    />
                  }
                >
                  <Download data-icon="inline-start" /> Download GLB
                </Button>
              )}
              <Menu.Root>
                <Menu.Trigger
                  ref={menuTriggerRef}
                  disabled={!model}
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Model options"
                    />
                  }
                >
                  <Ellipsis aria-hidden="true" />
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner align="end" sideOffset={8}>
                    <Menu.Popup
                      className={styles.propertiesMenu}
                      finalFocus={propertiesOpen ? false : menuTriggerRef}
                    >
                      <Menu.Group>
                        <Menu.Item
                          className={styles.propertiesItem}
                          onClick={() => setPropertiesOpen(true)}
                        >
                          <SlidersHorizontal aria-hidden="true" />
                          Properties
                        </Menu.Item>
                      </Menu.Group>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </div>
          </div>
          <Dialog open={propertiesOpen} onOpenChange={setPropertiesOpen}>
            <DialogContent
              finalFocus={menuTriggerRef}
              className="max-h-[85dvh] overflow-y-auto"
            >
              <DialogHeader>
                <DialogTitle>Model properties</DialogTitle>
                <DialogDescription>
                  Generation settings for the selected model.
                </DialogDescription>
              </DialogHeader>
              {model && (
                <dl className="grid grid-cols-2 gap-x-6 gap-y-5 text-sm">
                  {[
                    ["Status", model.status],
                    ["Format", "GLB"],
                    ["Resolution", model.resolution ?? "Not available"],
                    ["Seed", model.seed ?? "Not available"],
                    [
                      "Texture size",
                      model.textureSize
                        ? `${model.textureSize} × ${model.textureSize} px`
                        : "Not available",
                    ],
                    [
                      "Decimation target",
                      model.decimationTarget
                        ? `${model.decimationTarget.toLocaleString()} triangles`
                        : "Not available",
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="flex min-w-0 flex-col gap-1.5">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-medium break-words tabular-nums">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              <DialogFooter showCloseButton />
            </DialogContent>
          </Dialog>
          {model?.status === "completed" ? (
            <ModelViewer
              key={model._id}
              url={getModelDownloadUrl(model._id)}
              imageUrl={getWorkspaceImageUrl(workspaceId)}
              onLightingMessage={(message) =>
                setLightingStatus({ modelId: model._id, message })
              }
              settings={appearance}
            />
          ) : model?.status === "queued" || model?.status === "generating" ? (
            <ModelLoading status={model.status} />
          ) : (
            <Empty className="flex-1">
              <EmptyHeader className="w-full">
                <EmptyTitle>
                  <span role="status">
                    {model?.status === "failed"
                      ? "Generation failed"
                      : "Your 3D model will appear here"}
                  </span>
                </EmptyTitle>
                <EmptyDescription>
                  {model?.status === "failed"
                    ? model.errorMessage
                    : model
                      ? "You can leave this page and return when the model is ready."
                      : "Choose your settings and select Generate GLB."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      </Tabs.Panel>
    </Tabs.Root>
  )
}
