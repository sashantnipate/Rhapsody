import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { ConvexError, v } from "convex/values"

import { getWorkspaceImageKey } from "../shared/workspace"
import { backgroundCredits, backgroundFunding } from "../shared/trial"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import {
  type ActionCtx,
  env,
  internalAction,
  internalMutation,
  mutation,
  query,
} from "./_generated/server"
import schema from "./schema"
import { verifyAuth, verifyWorkspace } from "./verifyAuth"
import { activeJob, chargeBackground, settle, wallet } from "./credits"
import { admit } from "./trialPricing"

const backgroundRequestTimeoutMs = 1.5 * 60 * 1000 // 1.5 minutes.
const sourceImageLifetimeMs = 5 * 60 * 1000 // 5 minutes from upload.
const modelDeletionBatchSize = 50
// Leave room to read and delete the next model and its share, including large legacy rows.
const modelDeletionByteReserve = 5 * 1024 * 1024
// Modal image and model workers can write after deletion. The longest worker
// timeout is 15 minutes, so sweep the workspace prefix again after it expires.
const lateAssetCleanupDelayMs = 20 * 60 * 1000

// Store the upload before responding so the scheduled action can read it
// independently of the HTTP request and browser navigation.
export async function createWorkspace(
  ctx: ActionCtx,
  image: Blob,
  requestId: string
): Promise<Id<"workspaces">> {
  if (!(await ctx.auth.getUserIdentity())) {
    throw new ConvexError("You must be signed in.")
  }

  const storageId = await ctx.storage.store(image)
  try {
    return await ctx.runMutation(internal.workspace.create, { storageId, requestId })
  } catch (error) {
    await ctx.runMutation(internal.workspace.deleteSourceImage, { storageId })
    throw error
  }
}

export const create = internalMutation({
  args: { storageId: v.id("_storage"), requestId: v.string() },
  returns: v.id("workspaces"),
  handler: async (ctx, args) => {
    const userId = await verifyAuth(ctx)
    const sourceImage = await ctx.db.system.get("_storage", args.storageId)
    if (!sourceImage) throw new ConvexError("Workspace source image not found.")
    const idempotencyKey = `background:${userId}:${args.requestId}`
    const previous = await ctx.db.query("creditEntries")
      .withIndex("by_idempotencyKey", q => q.eq("idempotencyKey", idempotencyKey))
      .unique()
    if (previous) {
      if (!previous.workspaceId) throw new ConvexError("Invalid background removal entry.")
      await verifyWorkspace(ctx, userId, previous.workspaceId)
      // A retried HTTP upload stored a separate, unused copy.
      await ctx.storage.delete(args.storageId)
      return previous.workspaceId
    }
    const funding = backgroundFunding(await wallet(ctx, userId))
    if (!funding) throw new ConvexError(
      `Background removal needs ${backgroundCredits} available credits in one balance. Redeem a code on /trial.`
    )
    await admit(ctx, "background")

    const workspaceId = await ctx.db.insert("workspaces", {
      userId,
      name: "Untitled generation",
      status: "removing_background",
    })
    // Charge once at admission. Processing failures still consume an attempt.
    await chargeBackground(ctx, funding, workspaceId, idempotencyKey)
    // Creation and scheduling commit together; only IDs enter the job arguments.
    await ctx.scheduler.runAfter(0, internal.workspace.removeBackground, {
      workspaceId,
      storageId: args.storageId,
    })
    // Independent of the processing action, with transient-error retries from
    // Convex's scheduled mutation execution. Safe if the file was deleted early.
    await ctx.scheduler.runAt(
      sourceImage._creationTime + sourceImageLifetimeMs,
      internal.workspace.deleteSourceImage,
      { storageId: args.storageId }
    )
    return workspaceId
  },
})

export const deleteSourceImage = internalMutation({
  args: { storageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (await ctx.db.system.get("_storage", args.storageId)) {
      await ctx.storage.delete(args.storageId)
    }
    return null
  },
})

export const removeBackground = internalAction({
  args: {
    workspaceId: v.id("workspaces"),
    storageId: v.id("_storage"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    try {
      const image = await ctx.storage.get(args.storageId)
      if (!image) throw new Error("Workspace source image not found.")

      await sendToModal(image, args.workspaceId)
      await ctx.runMutation(internal.workspace.markImageReady, {
        workspaceId: args.workspaceId,
      })
    } catch (error) {
      console.error(
        "Workspace background removal failed",
        args.workspaceId,
        error
      )
      await ctx.runMutation(internal.workspace.markFailed, {
        workspaceId: args.workspaceId,
      })
    } finally {
      // Cleanup errors must not turn a successfully processed workspace into a failure.
      try {
        await ctx.runMutation(internal.workspace.deleteSourceImage, {
          storageId: args.storageId,
        })
      } catch (error) {
        console.error(
          "Workspace source image cleanup failed",
          args.storageId,
          error
        )
      }
    }
    return null
  },
})

export const markFailed = internalMutation({
  args: { workspaceId: v.id("workspaces") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await ctx.db.get("workspaces", args.workspaceId))) return null

    await ctx.db.patch("workspaces", args.workspaceId, {
      status: "failed",
      errorMessage: "Background removal failed. Please try again.",
    })
    return null
  },
})

export const markImageReady = internalMutation({
  args: { workspaceId: v.id("workspaces") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const workspace = await ctx.db.get("workspaces", args.workspaceId)
    if (!workspace) return null

    await ctx.db.patch("workspaces", args.workspaceId, {
      status: "image_ready",
      errorMessage: undefined,
    })
    return null
  },
})

// Keep callable for removeBackground actions started before markImageReady was
// introduced. Remove only in a later deploy after those executions have drained.
export const update = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.union(
      schema.doc("workspaces").fields.status,
      v.literal("generating"),
      v.literal("completed")
    ),
    objectKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    if (args.objectKey !== getWorkspaceImageKey(args.workspaceId)) {
      throw new ConvexError("Invalid workspace image key.")
    }
    const result: null = await ctx.runMutation(
      internal.workspace.markImageReady,
      {
        workspaceId: args.workspaceId,
      }
    )
    return result
  },
})

async function sendToModal(
  image: Blob,
  workspaceId: Id<"workspaces">
): Promise<void> {
  const url = env.BACKGROUND_URL
  const key = env.MODAL_KEY
  const secret = env.MODAL_SECRET
  if (!url || !key || !secret) {
    throw new Error(
      "Configure BACKGROUND_URL, MODAL_KEY, and MODAL_SECRET in the Convex deployment."
    )
  }

  const form = new FormData()
  form.append("file", image)
  form.append("workspace_id", workspaceId)
  const objectKey = getWorkspaceImageKey(workspaceId)
  form.append("object_key", objectKey)

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Modal-Key": key,
      "Modal-Secret": secret,
    },
    body: form,
    signal: AbortSignal.timeout(backgroundRequestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Background removal failed with HTTP ${response.status}.`)
  }
  const result: unknown = await response.json()
  if (
    !result ||
    typeof result !== "object" ||
    !("workspace_id" in result) ||
    result.workspace_id !== workspaceId ||
    !("status" in result) ||
    // Accept the previous service response until Modal is redeployed.
    (result.status !== "image_ready" && result.status !== "completed") ||
    !("object_key" in result) ||
    result.object_key !== objectKey
  ) {
    throw new Error("Invalid background-removal response.")
  }
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(schema.doc("workspaces")),
  handler: async (ctx, args) => {
    const userId = await verifyAuth(ctx)
    return await ctx.db
      .query("workspaces")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .order("desc")
      .paginate(args.paginationOpts)
  },
})

export const get = query({
  args: { workspaceId: v.id("workspaces") },
  returns: schema.doc("workspaces"),
  handler: async (ctx, args) => {
    const userId = await verifyAuth(ctx)
    return await verifyWorkspace(ctx, userId, args.workspaceId)
  },
})

export const rename = mutation({
  args: { workspaceId: v.id("workspaces"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { workspaceId, name }) => {
    const userId = await verifyAuth(ctx)
    await verifyWorkspace(ctx, userId, workspaceId)

    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length > 100) {
      throw new ConvexError(
        "Enter a workspace name between 1 and 100 characters."
      )
    }

    await ctx.db.patch("workspaces", workspaceId, { name: trimmedName })
    return null
  },
})

export const remove = mutation({
  args: { workspaceId: v.id("workspaces") },
  returns: v.null(),
  handler: async (ctx, { workspaceId }) => {
    const userId = await verifyAuth(ctx)
    const workspace = await ctx.db.get("workspaces", workspaceId)
    if (!workspace) return null
    if (workspace.userId !== userId) {
      throw new ConvexError("Workspace not found or you do not have access.")
    }

    if (
      !env.R2_ACCOUNT_ID ||
      !env.R2_ACCESS_KEY_ID ||
      !env.R2_SECRET_ACCESS_KEY ||
      !env.R2_BUCKET_NAME
    ) {
      throw new ConvexError(
        "Workspace file storage is not configured for deletion."
      )
    }

    const pending = await activeJob(ctx, userId)
    if (pending?.workspaceId === workspaceId) {
      await settle(ctx, pending, false)
      await ctx.db.patch("models", pending._id, { status: "failed", finishedAt: Date.now() })
    }
    const deletionId = await ctx.db.insert("workspaceDeletions", { workspaceId })
    // Removing the workspace closes access and prevents new models in the same
    // transaction that records and schedules its cleanup.
    await ctx.db.delete("workspaces", workspaceId)
    await ctx.scheduler.runAfter(0, internal.workspace.deleteModelBatch, {
      deletionId,
    })
    return null
  },
})

export const deleteModelBatch = internalMutation({
  args: { deletionId: v.id("workspaceDeletions") },
  returns: v.null(),
  handler: async (ctx, { deletionId }): Promise<null> => {
    const deletion = await ctx.db.get("workspaceDeletions", deletionId)
    if (!deletion) return null

    const { workspaceId } = deletion
    const models = ctx.db
      .query("models")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
    let deleted = 0
    for await (const model of models) {
      const share = await ctx.db
        .query("modelShares")
        .withIndex("by_modelId", (q) => q.eq("modelId", model._id))
        .unique()
      if (share) await ctx.db.delete("modelShares", share._id)
      await ctx.db.delete("models", model._id)

      deleted += 1
      const { bytesRead, bytesWritten } = await ctx.meta.getTransactionMetrics()
      if (
        deleted === modelDeletionBatchSize ||
        bytesRead.remaining < modelDeletionByteReserve ||
        bytesWritten.remaining < modelDeletionByteReserve
      ) {
        await ctx.scheduler.runAfter(0, internal.workspace.deleteModelBatch, {
          deletionId,
        })
        return null
      }
    }

    await ctx.scheduler.runAfter(0, internal.workspaceAssets.remove, {
      workspaceId,
    })
    await ctx.scheduler.runAfter(
      lateAssetCleanupDelayMs,
      internal.workspaceAssets.remove,
      { workspaceId, deletionId }
    )
    return null
  },
})

export const finishDeletion = internalMutation({
  args: { deletionId: v.id("workspaceDeletions") },
  returns: v.null(),
  handler: async (ctx, { deletionId }) => {
    if (await ctx.db.get("workspaceDeletions", deletionId)) {
      await ctx.db.delete("workspaceDeletions", deletionId)
    }
    return null
  },
})
