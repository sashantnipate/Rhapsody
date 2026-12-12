import { v } from "convex/values"

import { getWorkspaceImageKey, getWorkspaceModelKey } from "../shared/workspace"
import { internal } from "./_generated/api"
import { internalAction } from "./_generated/server"
import {
  GENERATION_FAILED_MESSAGE,
  MODAL_REQUEST_TIMEOUT_MS,
  getTrellisConfig,
  hasGenerationSettings,
  isExpectedModelOutput,
  isFinishedModel,
  isModalCallId,
  isRecord,
} from "./trellisHelpers"

// Bad input, missing credentials, forbidden access, missing endpoint, validation
// failure: these responses explicitly reject submission. Timeouts/5xx do not.
const SUBMISSION_REJECTION_STATUSES = new Set([400, 401, 403, 404, 422])

class ModalRequestError extends Error {
  constructor(readonly status: number) {
    super(`TRELLIS HTTP ${status}`)
  }
}

async function modalRequest(path: "submit" | "status", body: object) {
  const config = getTrellisConfig()
  const endpoint = new URL(path, `${config.baseUrl.origin}/`)

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...config.headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(MODAL_REQUEST_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new ModalRequestError(response.status)
  }

  const result: unknown = await response.json()

  if (!isRecord(result)) {
    throw new Error("Invalid TRELLIS response.")
  }

  return result
}

// These scheduled actions communicate through the model row. Convex uses null
// for functions with no response payload; it does NOT mean generation failed.
export const submit = internalAction({
  args: { modelId: v.id("models") },
  returns: v.null(),
  handler: async (ctx, { modelId }): Promise<null> => {
    const job = await ctx.runQuery(internal.models.getJob, { modelId })

    // A delayed action may encounter a deleted, already-started, or legacy row.
    if (!job || job.status !== "queued" || !hasGenerationSettings(job)) {
      return null
    }

    try {
      const result = await modalRequest("submit", {
        modelId,
        workspaceId: job.workspaceId,
        inputKey: getWorkspaceImageKey(job.workspaceId),
        outputKey: getWorkspaceModelKey(job.workspaceId, modelId),
        resolution: job.resolution,
        seed: job.seed,
        decimationTarget: job.decimationTarget,
        textureSize: job.textureSize,
      })

      if (!isModalCallId(result.callId)) {
        throw new Error("Missing Modal call ID.")
      }

      await ctx.runMutation(internal.models.attachCall, {
        modelId,
        callId: result.callId,
      })
    } catch (error) {
      const submissionRejected =
        error instanceof ModalRequestError &&
        SUBMISSION_REJECTION_STATUSES.has(error.status)

      if (submissionRejected) {
        await ctx.runMutation(internal.models.finish, {
          modelId,
          status: "failed",
          errorMessage: "The generation service could not accept this request. Please check its configuration.",
        })
      } else {
        // Timeout may mean submission succeeded. Never spawn a second paid job.
        console.error("TRELLIS submission outcome unknown", modelId, error)
      }
    }

    return null
  },
})

// Recover missed callbacks using the saved result; never rerun GPU inference.
export const reconcile = internalAction({
  args: { modelId: v.id("models") },
  returns: v.null(),
  handler: async (ctx, { modelId }): Promise<null> => {
    const job = await ctx.runQuery(internal.models.getJob, { modelId })

    if (!job || isFinishedModel(job)) {
      return null
    }

    try {
      const result = await modalRequest("status", {
        modelId,
        workspaceId: job.workspaceId,
        // Queued jobs may not have received a Modal call ID yet.
        callId: job.modalCallId ?? null,
      })

      if (result.modelId !== modelId) {
        return null
      }

      const outputIsConfirmed =
        result.status === "completed" &&
        result.callId === job.modalCallId &&
        isExpectedModelOutput(job, result.objectKey)

      if (outputIsConfirmed) {
        await ctx.runMutation(internal.models.finish, {
          modelId,
          callId: job.modalCallId,
          status: "completed",
        })
      } else if (result.status === "failed" && job.modalCallId) {
        await ctx.runMutation(internal.models.finish, {
          modelId,
          callId: job.modalCallId,
          status: "failed",
          errorMessage: GENERATION_FAILED_MESSAGE,
        })
      }
      // Pending results need no write. The watchdog schedules the next check.
    } catch (error) {
      console.error("TRELLIS reconciliation unavailable", modelId, error)
    }

    return null
  },
})
