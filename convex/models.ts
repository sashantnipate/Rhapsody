import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { ConvexError, v } from "convex/values"

import { isWorkspaceImageReady } from "../shared/workspace"
import { internalMutation, query } from "./_generated/server"
import schema from "./schema"
import { verifyAuth, verifyWorkspace } from "./verifyAuth"

// A generation worker creates each record independently of the workspace image.
// Keep writes internal until a generation service is connected.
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
    await ctx.db.patch("models", args.modelId, {
      status: args.status,
      errorMessage: args.status === "failed" ? args.errorMessage : undefined,
    })
    return null
  },
})
