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
    imageUrl: v.string(),
    modelUrl: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
  }).index("by_userId", ["userId"]),
})
