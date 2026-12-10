import { paginationOptsValidator, paginationResultValidator } from "convex/server"
import { ConvexError, v } from "convex/values"

import { query } from "./_generated/server"
import schema from "./schema"
import { verifyAuth } from "./verifyAuth"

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
    const workspace = await ctx.db.get("workspaces", args.workspaceId)
    if (!workspace || workspace.userId !== userId) {
      throw new ConvexError("Workspace not found or you do not have access.")
    }
    return workspace
  },
})
