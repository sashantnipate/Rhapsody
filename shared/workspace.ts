import type { Id } from "../convex/_generated/dataModel"

export function getWorkspaceStoragePrefix(workspaceId: Id<"workspaces">) {
  return `workspaces/${workspaceId}/`
}

export function getWorkspaceImageKey(workspaceId: Id<"workspaces">) {
  return `${getWorkspaceStoragePrefix(workspaceId)}input.png`
}

export function getWorkspaceImageUrl(
  workspaceId: Id<"workspaces">,
  variant: "original" | "thumbnail" = "original"
) {
  const path = `/api/workspaces/${encodeURIComponent(workspaceId)}/image`
  return variant === "thumbnail" ? `${path}?thumbnail=1` : path
}

export function getWorkspaceModelKey(
  workspaceId: Id<"workspaces">,
  modelId: Id<"models">
) {
  return `${getWorkspaceStoragePrefix(workspaceId)}models/${modelId}/model.glb`
}

export function isWorkspaceImageReady(
  workspace: { status: string } | null | undefined
) {
  return workspace?.status === "image_ready"
}

export function getModelDownloadUrl(modelId: Id<"models">) {
  return `/api/models/${encodeURIComponent(modelId)}/download`
}
