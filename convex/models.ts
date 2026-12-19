import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { ConvexError, v } from "convex/values"

import { isWorkspaceImageReady } from "../shared/workspace"
import { generationSettingsError } from "../shared/generation"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server"
import schema from "./schema"
import {
  GENERATION_FAILED_MESSAGE,
  JOB_CHECK_INTERVAL_MS,
  QUEUED_JOB_TIMEOUT_MS,
  RECENT_MODELS_LIMIT,
  RUNNING_JOB_TIMEOUT_MS,
  getTrellisConfig,
  hasSameGenerationSettings,
  isFinishedModel,
} from "./trellisHelpers"
import { verifyAuth, verifyWorkspace } from "./verifyAuth"
import { activeJob, reserve, settle, wallet } from "./credits"
import { admit } from "./trialPricing"
import { quote } from "../shared/trial"

const settingsFields = {
  // Supported TRELLIS spatial resolutions; these are not texture dimensions.
  resolution: v.union(v.literal(512), v.literal(1024), v.literal(1536)),
  seed: v.number(),
  decimationTarget: v.number(),
  textureSize: v.number(),
}

// Public entry point: validate ownership/settings, then create and schedule once.
export const generate = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    requestId: v.string(),
    expected: v.object({
      fundingBalanceId: v.id("creditBalances"),
      pricingVersionId: v.id("generationPricingVersions"),
      quotedCredits: v.number(),
    }),
    ...settingsFields,
  },
  returns: v.id("models"),
  handler: async (ctx, args): Promise<Id<"models">> => {
    const userId = await verifyAuth(ctx)
    const workspace = await verifyWorkspace(ctx, userId, args.workspaceId)

    // Accept browser UUIDs (36 characters) and similar bounded request tokens.
    // The 16-64 character range rejects empty/oversized deduplication keys.
    if (!/^[a-zA-Z0-9-]{16,64}$/.test(args.requestId)) {
      throw new ConvexError("Invalid request ID.")
    }

    const error = generationSettingsError(args)

    if (error) {
      throw new ConvexError(error)
    }

    // Retrying the same browser request must return the same row, not bill twice.
    const existing = await ctx.db
      .query("models")
      .withIndex("by_workspaceId_and_requestId", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("requestId", args.requestId)
      )
      .unique()

    if (existing) {
      if (!hasSameGenerationSettings(existing, args)) {
        throw new ConvexError("This request ID already belongs to different settings.")
      }

      return existing._id
    }

    if (!isWorkspaceImageReady(workspace)) {
      throw new ConvexError("Workspace image is not ready.")
    }

    getTrellisConfig()

    if (await activeJob(ctx, userId)) {
      throw new ConvexError("Wait for your current generation to finish.")
    }
    const { expected, ...job } = args
    const current = quote(await wallet(ctx, userId), job.resolution, job.textureSize)
    const funding = current.accepted
    if (!funding) {
      throw new ConvexError(`No single balance covers this combination. You are at least ${current.shortfall} credits short. Visit /trial to redeem a code.`)
    }
    if (funding.fundingBalanceId !== expected.fundingBalanceId ||
        funding.pricingVersionId !== expected.pricingVersionId ||
        funding.quotedCredits !== expected.quotedCredits) {
      throw new ConvexError(`Your quote changed to ${current.charge} credits. Review the new rate and select Generate again to confirm.`)
    }
    await admit(ctx, "generation")
    const modelId = await ctx.db.insert("models", {
      ...job, ...funding, billingUserId: userId, creditState: "reserved", status: "queued",
    })
    await reserve(ctx, funding.fundingBalanceId, modelId, funding.quotedCredits)

    // Zero delay means dispatch after this transaction commits successfully.
    await ctx.scheduler.runAfter(0, internal.trellis.submit, { modelId })
    await ctx.scheduler.runAfter(
      JOB_CHECK_INTERVAL_MS,
      internal.models.watchdog,
      { modelId }
    )

    return modelId
  },
})

export const get = query({
  args: { modelId: v.id("models") },
  returns: schema.doc("models"),
  handler: async (ctx, { modelId }) => {
    const userId = await verifyAuth(ctx)
    const model = await ctx.db.get("models", modelId)

    if (!model) {
      throw new ConvexError("Model not found.")
    }

    await verifyWorkspace(ctx, userId, model.workspaceId)

    return model
  },
})

export const recent = query({
  args: { workspaceId: v.id("workspaces") },
  returns: v.array(schema.doc("models")),
  handler: async (ctx, { workspaceId }) => {
    const userId = await verifyAuth(ctx)
    await verifyWorkspace(ctx, userId, workspaceId)

    return await ctx.db
      .query("models")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", workspaceId))
      .order("desc")
      .take(RECENT_MODELS_LIMIT)
  },
})

// Missing models and workspaces stop delayed background work.
export const getJob = internalQuery({
  args: { modelId: v.id("models") },
  returns: v.union(schema.doc("models"), v.null()),
  handler: async (ctx, { modelId }) => {
    const model = await ctx.db.get("models", modelId)
    if (!model || !(await ctx.db.get("workspaces", model.workspaceId))) return null
    return model
  },
})

// Mutations with no response payload return null, as required by their Convex
// return validator. claim/finish return booleans because callers need acceptance.
export const attachCall = internalMutation({
  args: { modelId: v.id("models"), callId: v.string() },
  returns: v.null(),
  handler: async (ctx, { modelId, callId }) => {
    const model = await ctx.db.get("models", modelId)

    // The worker's claim callback can arrive before the submit response.
    if (model && !model.modalCallId) {
      await ctx.db.patch("models", modelId, { modalCallId: callId })
    }

    return null
  },
})

export const claim = internalMutation({
  args: { modelId: v.id("models"), callId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { modelId, callId }) => {
    const model = await ctx.db.get("models", modelId)

    if (!model?.requestId || isFinishedModel(model)) {
      return false
    }
    if (!(await ctx.db.get("workspaces", model.workspaceId))) return false

    // Recover a lost claim response without allowing another call to take over.
    if (model.status === "generating") {
      return model.modalCallId === callId
    }

    if (model.modalCallId && model.modalCallId !== callId) {
      return false
    }

    const now = Date.now()

    if (now - model._creationTime > QUEUED_JOB_TIMEOUT_MS) {
      return false
    }

    await ctx.db.patch("models", modelId, {
      status: "generating",
      modalCallId: callId,
      startedAt: now,
    })

    return true
  },
})

export const finish = internalMutation({
  args: {
    modelId: v.id("models"),
    callId: v.optional(v.string()),
    status: v.union(v.literal("completed"), v.literal("failed")),
    errorMessage: v.optional(v.string()),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const model = await ctx.db.get("models", args.modelId)

    // Ignore duplicate/late callbacks; a final status must never be overwritten.
    if (!model || isFinishedModel(model)) {
      return false
    }

    if (args.callId && model.modalCallId !== args.callId) {
      return false
    }

    // Only a worker that claimed this job can complete it. Submission rejection
    // may fail a queued row before a Modal call ID has been assigned.
    if (
      args.status === "completed" &&
      (model.status !== "generating" || !args.callId)
    ) {
      return false
    }

    await settle(ctx, model, args.status === "completed")
    await ctx.db.patch("models", args.modelId, {
      status: args.status,
      finishedAt: Date.now(),
      errorMessage: args.status === "failed"
        ? (args.errorMessage ?? GENERATION_FAILED_MESSAGE)
        : undefined,
    })

    return true
  },
})

// Keep recovery alive even if a network action fails. Stop at a terminal state
// or deadline so an abandoned job cannot poll forever.
export const watchdog = internalMutation({
  args: { modelId: v.id("models") },
  returns: v.null(),
  handler: async (ctx, { modelId }): Promise<null> => {
    const model = await ctx.db.get("models", modelId)

    if (!model || !model.requestId || isFinishedModel(model)) {
      return null
    }

    const now = Date.now()
    const expired = model.startedAt !== undefined
      ? now - model.startedAt > RUNNING_JOB_TIMEOUT_MS
      : now - model._creationTime > QUEUED_JOB_TIMEOUT_MS

    if (expired) {
      // A lost final reconciliation action must not strand the reservation.
      await ctx.scheduler.runAfter(60_000, internal.models.timeout, {
        modelId, callId: model.modalCallId ?? null,
      })
      await ctx.scheduler.runAfter(0, internal.trellis.reconcile, {
        modelId,
        finalCheck: true,
      })

      return null
    }

    // Schedule the next check transactionally so an action/network failure cannot stop monitoring.
    await ctx.scheduler.runAfter(
      JOB_CHECK_INTERVAL_MS,
      internal.models.watchdog,
      { modelId }
    )

    // Zero delay checks the result as soon as this scheduling transaction commits.
    await ctx.scheduler.runAfter(0, internal.trellis.reconcile, { modelId })

    return null
  },
})

// Recheck ownership and the deadline after the final external status request.
export const timeout = internalMutation({
  args: {
    modelId: v.id("models"),
    callId: v.union(v.string(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, { modelId, callId }) => {
    const model = await ctx.db.get("models", modelId)
    if (!model || isFinishedModel(model)) {
      return null
    }
    if ((model.modalCallId ?? null) !== callId) {
      await ctx.scheduler.runAfter(0, internal.models.watchdog, { modelId })
      return null
    }

    const now = Date.now()
    const expired = model.startedAt !== undefined
      ? now - model.startedAt > RUNNING_JOB_TIMEOUT_MS
      : now - model._creationTime > QUEUED_JOB_TIMEOUT_MS
    if (expired) {
      await settle(ctx, model, false)
      await ctx.db.patch("models", modelId, {
        status: "failed",
        finishedAt: now,
        errorMessage: "Generation timed out. You can start a new generation.",
      })
    }
    return null
  },
})

// Compatibility for pre-TRELLIS internal callers. New requests use generate.
export const create = internalMutation({
  args: { workspaceId: v.id("workspaces") },
  returns: v.id("models"),
  handler: async (ctx, args) => {
    const workspace = await ctx.db.get("workspaces", args.workspaceId)

    if (!isWorkspaceImageReady(workspace)) {
      throw new ConvexError("Workspace image is not ready.")
    }

    return await ctx.db.insert("models", {
      workspaceId: args.workspaceId,
      status: "queued",
    })
  },
})

export const list = query({
  args: {
    workspaceId: v.id("workspaces"),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(schema.doc("models")),
  handler: async (ctx, args) => {
    const userId = await verifyAuth(ctx)
    await verifyWorkspace(ctx, userId, args.workspaceId)

    return await ctx.db
      .query("models")
      .withIndex("by_workspaceId", (q) => q.eq("workspaceId", args.workspaceId))
      .order("desc")
      .paginate(args.paginationOpts)
  },
})

export const update = internalMutation({
  args: {
    modelId: v.id("models"),
    status: schema.doc("models").fields.status,
    errorMessage: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const model = await ctx.db.get("models", args.modelId)

    if (model?.requestId) {
      throw new ConvexError("Use the TRELLIS lifecycle operations for this model.")
    }

    await ctx.db.patch("models", args.modelId, {
      status: args.status,
      errorMessage: args.status === "failed" ? args.errorMessage : undefined,
    })

    return null
  },
})
