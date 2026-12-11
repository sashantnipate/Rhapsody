import { ConvexError } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import type { QueryCtx } from "./_generated/server"

export async function verifyAuth(ctx: QueryCtx): Promise<Id<"users">> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new ConvexError("You must be signed in.")
  }
  if (!identity.tokenIdentifier || !identity.subject) {
    throw new ConvexError("Your authentication identifier is missing. Please sign in again.")
  }

  // Match the Clerk subject stored by users.syncCurrent.
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique()

  if (!user) {
    throw new ConvexError("Your user profile was not found. Please finish account setup.")
  }

  return user._id
}

// Pass the user ID returned by verifyAuth(ctx), never a client-supplied user ID.
export async function verifyWorkspace(
  ctx: QueryCtx,
  userId: Id<"users">,
  workspaceId: Id<"workspaces">
): Promise<Doc<"workspaces">> {
  const workspace = await ctx.db.get("workspaces", workspaceId)
  if (!workspace || workspace.userId !== userId) {
    throw new ConvexError("Workspace not found or you do not have access.")
  }

  return workspace
}

