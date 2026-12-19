import { defineTable } from "convex/server"
import { v } from "convex/values"

const row = v.object({
  t1024: v.number(),
  t2048: v.number(),
  t3072: v.number(),
  t4096: v.number(),
})
export const matrix = v.object({ r512: row, r1024: row, r1536: row })
export const trialTables = {
  trialSettings: defineTable({
    key: v.string(),
    activePricingVersionId: v.id("generationPricingVersions"),
    welcomeEnabled: v.boolean(),
    welcomeCredits: v.number(),
    generationPaused: v.boolean(),
    // Legacy caps are removed on the next settings write or admission.
    generationAttemptLimit: v.optional(v.number()),
    generationAttempts: v.number(),
    backgroundAttemptLimit: v.optional(v.number()),
    backgroundAttempts: v.number(),
  }).index("by_key", ["key"]),
  generationPricingVersions: defineTable({
    version: v.number(),
    label: v.string(),
    pricesByResolution: matrix,
    publishedAt: v.number(),
  }).index("by_version", ["version"]),
  creditBalances: defineTable({
    userId: v.id("users"),
    pricingVersionId: v.id("generationPricingVersions"),
    availableCredits: v.number(),
    reservedCredits: v.number(),
  }).index("by_userId_and_pricingVersionId", ["userId", "pricingVersionId"]),
  promoCodes: defineTable({
    normalizedCode: v.string(),
    creditAmount: v.number(),
    enabled: v.boolean(),
    expiresAt: v.optional(v.number()),
    maxRedemptions: v.number(),
    redemptionCount: v.number(),
  }).index("by_normalizedCode", ["normalizedCode"]),
  creditEntries: defineTable({
    userId: v.id("users"),
    balanceId: v.id("creditBalances"),
    kind: v.union(
      v.literal("welcome"),
      v.literal("promo"),
      v.literal("background"),
      v.literal("reserve"),
      v.literal("charge"),
      v.literal("release")
    ),
    availableDelta: v.number(),
    reservedDelta: v.number(),
    idempotencyKey: v.string(),
    promoCodeId: v.optional(v.id("promoCodes")),
    workspaceId: v.optional(v.id("workspaces")),
    modelId: v.optional(v.id("models")),
  })
    .index("by_userId", ["userId"])
    .index("by_idempotencyKey", ["idempotencyKey"]),
}
