import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { ConvexError, v } from "convex/values"

import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  type ActionCtx,
  env,
  internalAction,
  internalMutation,
  query,
} from "./_generated/server"
import schema from "./schema"
import { verifyAuth, verifyWorkspace } from "./verifyAuth"

const backgroundRequestTimeoutMs = 1.5 * 60 * 1000 // 1.5 minutes.
const sourceImageLifetimeMs = 5 * 60 * 1000 // 5 minutes from upload.
const workspaceStatus = schema.doc("workspaces").fields.status

// Store the upload before responding so the scheduled action can read it
// independently of the HTTP request and browser navigation.
export async function createWorkspace(
  ctx: ActionCtx,
  image: Blob
): Promise<Id<"workspaces">> {
  if (!(await ctx.auth.getUserIdentity())) {
    throw new ConvexError("You must be signed in.")
  }

  const storageId = await ctx.storage.store(image)
  try {
    return await ctx.runMutation(internal.workspace.create, { storageId })
  } catch (error) {
    await ctx.runMutation(internal.workspace.deleteSourceImage, { storageId })
    throw error
  }
}

export const create = internalMutation({
  args: { storageId: v.id("_storage") },
  returns: v.id("workspaces"),
  handler: async (ctx, args) => {
    const userId = await verifyAuth(ctx)
    const sourceImage = await ctx.db.system.get("_storage", args.storageId)
    if (!sourceImage) throw new ConvexError("Workspace source image not found.")

    const workspaceId = await ctx.db.insert("workspaces", {
      userId,
      name: "Untitled generation",
      imageKey: "",
      modelKey: "",
      status: "removing_background",
    })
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

      const result = await sendToModal(image, args.workspaceId)
      await ctx.runMutation(internal.workspace.update, result)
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
    await ctx.db.patch("workspaces", args.workspaceId, {
      status: "failed",
      errorMessage: "Background removal failed. Please try again.",
    })
    return null
  },
})

export const update = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    status: workspaceStatus,
    objectKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const workspace = await ctx.db.get("workspaces", args.workspaceId)
    if (!workspace) throw new ConvexError("Workspace not found.")

    await ctx.db.patch("workspaces", args.workspaceId, {
      status: args.status,
      imageKey: args.objectKey,
    })
    return null
  },
})

async function sendToModal(
  image: Blob,
  workspaceId: Id<"workspaces">
): Promise<{
  workspaceId: Id<"workspaces">
  status: Doc<"workspaces">["status"]
  objectKey: string
}> {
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
    !workspaceStatus.members.some(({ value }) => value === result.status) ||
    !("object_key" in result) ||
    typeof result.object_key !== "string" ||
    !result.object_key.trim()
  ) {
    throw new Error("Invalid background-removal response.")
  }

  return {
    workspaceId,
    status: result.status as Doc<"workspaces">["status"],
    objectKey: result.object_key,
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
