import type { Id } from "../convex/_generated/dataModel"

function workspacePrefix(workspaceId: Id<"workspaces">) {
  return `workspaces/${workspaceId}`
}

export function getWorkspaceImageKey(workspaceId: Id<"workspaces">) {
  return `${workspacePrefix(workspaceId)}/input.png`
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
  return `${workspacePrefix(workspaceId)}/models/${modelId}/model.glb`
}

export function isWorkspaceImageReady(
  workspace: { status: string } | null | undefined
) {
  return workspace?.status === "image_ready"
}

export function getModelDownloadUrl(modelId: Id<"models">) {
  return `/api/models/${encodeURIComponent(modelId)}/download`
}
