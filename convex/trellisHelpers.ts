import { ConvexError } from "convex/values"

import type { GenerationSettings } from "../shared/generation"
import { getWorkspaceModelKey } from "../shared/workspace"
import type { Doc } from "./_generated/dataModel"
import { env } from "./_generated/server"

const MINUTE_MS = 60 * 1000

// Recover missed callbacks once a minute without continuously polling.
export const JOB_CHECK_INTERVAL_MS = MINUTE_MS
// Allow cold starts and waiting behind other jobs before a worker claims the row.
export const QUEUED_JOB_TIMEOUT_MS = 30 * MINUTE_MS
// Worker limit: 15 minutes. Allow 5 more minutes for result recovery.
export const RUNNING_JOB_TIMEOUT_MS = 20 * MINUTE_MS
// HTTP calls submit/check jobs; they do not wait for GPU inference.
export const MODAL_REQUEST_TIMEOUT_MS = 20 * 1000
// Bound the sidebar query to the latest 20 generations.
export const RECENT_MODELS_LIMIT = 20
// Callbacks contain identifiers and status only; cap them at 16 KiB.
export const MAX_CALLBACK_BYTES = 16 * 1024
export const GENERATION_FAILED_MESSAGE = "Generation failed. Please try again."

/** Validate configuration before accepting or sending a job. */
export function getTrellisConfig() {
  const url = env.TRELLIS_URL
  const key = env.MODAL_KEY
  const secret = env.MODAL_SECRET

  if (!url || !key || !secret || !env.TRELLIS_CALLBACK_SECRET) {
    throw new ConvexError("3D generation has not been configured yet.")
  }

  let baseUrl: URL

  try {
    baseUrl = new URL(url)
  } catch {
    throw new ConvexError("TRELLIS_URL must be a valid HTTPS URL.")
  }

  if (baseUrl.protocol !== "https:") {
    throw new ConvexError("TRELLIS_URL must use HTTPS.")
  }

  return {
    baseUrl,
    headers: {
      "Modal-Key": key,
      "Modal-Secret": secret,
    },
  }
}

// Incoming callbacks need only their shared secret, not outbound API config.
export function isTrellisCallbackAuthorized(request: Request) {
  const secret = env.TRELLIS_CALLBACK_SECRET

  return Boolean(
    secret && request.headers.get("Authorization") === `Bearer ${secret}`
  )
}

export function isFinishedModel(model: Doc<"models">) {
  return model.status === "completed" || model.status === "failed"
}

// Older rows have optional settings. Narrow them before calling the worker.
export function hasGenerationSettings(
  model: Doc<"models">
): model is Doc<"models"> & GenerationSettings {
  return (
    model.resolution !== undefined &&
    model.seed !== undefined &&
    model.decimationTarget !== undefined &&
    model.textureSize !== undefined
  )
}

export function hasSameGenerationSettings(
  model: Doc<"models">,
  settings: GenerationSettings
) {
  return (
    model.resolution === settings.resolution &&
    model.seed === settings.seed &&
    model.decimationTarget === settings.decimationTarget &&
    model.textureSize === settings.textureSize
  )
}

// Callbacks and recovery must refer to this model's canonical R2 object.
export function isExpectedModelOutput(model: Doc<"models">, objectKey: unknown) {
  return objectKey === getWorkspaceModelKey(model.workspaceId, model._id)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function isModalCallId(value: unknown): value is string {
  return typeof value === "string" && /^fc-[a-zA-Z0-9_-]+$/.test(value)
}

type TrellisEvent = {
  modelId: string
  callId: string
  event: "claim" | "completed" | "failed"
  objectKey?: unknown
}

export function isTrellisEvent(value: unknown): value is TrellisEvent {
  if (!isRecord(value)) {
    return false
  }

  return (
    typeof value.modelId === "string" &&
    isModalCallId(value.callId) &&
    (value.event === "claim" ||
      value.event === "completed" ||
      value.event === "failed")
  )
}
