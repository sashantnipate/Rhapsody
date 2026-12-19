import { ConvexError, v } from "convex/values"

import { mutation, query } from "./_generated/server"
import { grant } from "./credits"

export const syncCurrent = mutation({
  args: {},
  returns: v.id("users"),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new ConvexError("You must be signed in.")
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique()
    const profile = {
      clerkId: identity.subject,
      email: identity.email,
      name: identity.name,
    }
    if (!user) {
      const userId = await ctx.db.insert("users", profile)
      await grant(ctx, userId)
      return userId
    }
    // Accounts synced before the beta also get one grant, regardless of balance.
    if (user.welcomeGrantedAt === undefined) await grant(ctx, user._id)
    if (
      user.email !== profile.email ||
      user.name !== profile.name
    ) {
      await ctx.db.patch("users", user._id, profile)
    }
    return user._id
  },
})

export const current = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("users"),
      email: v.union(v.string(), v.null()),
      createdAt: v.number(),
    })
  ),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return null
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique()
    if (!user) return null
    return {
      id: user._id,
      email: user.email ?? null,
      createdAt: user._creationTime,
    }
  },
})
