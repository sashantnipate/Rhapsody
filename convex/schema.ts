import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

// Clerk handles authentication; use the Convex _id for app relationships.
export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
  }).index("by_clerkId", ["clerkId"]),
  workspaces: defineTable({
    userId: v.id("users"),
    name: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("removing_background"),
      v.literal("image_ready"),
      v.literal("failed")
    ),
    errorMessage: v.optional(v.string()),
  }).index("by_userId", ["userId"]),
  models: defineTable({
    workspaceId: v.id("workspaces"),
    status: v.union(
      v.literal("queued"),
      v.literal("generating"),
      v.literal("completed"),
      v.literal("failed")
    ),
    errorMessage: v.optional(v.string()),
  }).index("by_workspaceId", ["workspaceId"]),
})
