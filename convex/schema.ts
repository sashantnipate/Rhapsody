import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import { trialTables } from "./trialSchema"

// Clerk handles authentication; use the Convex _id for app relationships.
export default defineSchema({
  ...trialTables,
  users: defineTable({
    welcomeGrantedAt: v.optional(v.number()),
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
  workspaceDeletions: defineTable({
    workspaceId: v.id("workspaces"),
  }),
  models: defineTable({
    billingUserId: v.optional(v.id("users")),
    fundingBalanceId: v.optional(v.id("creditBalances")),
    pricingVersionId: v.optional(v.id("generationPricingVersions")),
    quotedCredits: v.optional(v.number()),
    creditState: v.optional(v.union(v.literal("reserved"), v.literal("charged"), v.literal("released"))),
    workspaceId: v.id("workspaces"),
    // Optional for pre-TRELLIS rows; generate always supplies these fields.
    requestId: v.optional(v.string()),
    resolution: v.optional(v.union(v.literal(512), v.literal(1024), v.literal(1536))),
    seed: v.optional(v.number()),
    decimationTarget: v.optional(v.number()),
    textureSize: v.optional(v.number()),
    modalCallId: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    status: v.union(
      v.literal("queued"),
      v.literal("generating"),
      v.literal("completed"),
      v.literal("failed")
    ),
    errorMessage: v.optional(v.string()),
  })
    .index("by_billingUserId_and_creditState", ["billingUserId", "creditState"])
    .index("by_workspaceId", ["workspaceId"])
    .index("by_workspaceId_and_requestId", ["workspaceId", "requestId"]),
  modelShares: defineTable({
    modelId: v.id("models"),
    token: v.string(),
    expiresAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
  })
    .index("by_modelId", ["modelId"])
    .index("by_token", ["token"]),
})
