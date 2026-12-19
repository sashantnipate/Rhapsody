import { ConvexError, v } from "convex/values"
import { internalMutation, mutation, type QueryCtx } from "./_generated/server"
import { verifyAuth } from "./verifyAuth"
import { grant } from "./credits"
import { integer } from "./trialPricing"

function lookup(ctx: QueryCtx, normalizedCode: string) {
  return ctx.db
    .query("promoCodes")
    .withIndex("by_normalizedCode", (q) =>
      q.eq("normalizedCode", normalizedCode)
    )
    .unique()
}

export const create = internalMutation({
  args: {
    code: v.string(),
    creditAmount: v.number(),
    maxRedemptions: v.number(),
    expiresAt: v.optional(v.number()),
  },
  returns: v.id("promoCodes"),
  handler: async (ctx, { code, ...rules }) => {
    const normalizedCode = code.trim().toUpperCase()
    if (!normalizedCode || (await lookup(ctx, normalizedCode)))
      throw new ConvexError("Choose a unique, nonempty code.")
    integer(rules.creditAmount)
    integer(rules.maxRedemptions)
    if (rules.expiresAt !== undefined) integer(rules.expiresAt)
    return await ctx.db.insert("promoCodes", {
      ...rules,
      normalizedCode,
      enabled: true,
      redemptionCount: 0,
    })
  },
})

export const disable = internalMutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const promo = await lookup(ctx, code.trim().toUpperCase())
    if (!promo) throw new ConvexError("Code not found.")
    await ctx.db.patch("promoCodes", promo._id, { enabled: false })
    return null
  },
})

export const redeem = mutation({
  args: { code: v.string() },
  returns: v.number(),
  handler: async (ctx, { code }) => {
    const userId = await verifyAuth(ctx)
    const promo = await lookup(ctx, code.trim().toUpperCase())
    if (
      !promo?.enabled ||
      promo.redemptionCount >= promo.maxRedemptions ||
      (promo.expiresAt !== undefined && Date.now() >= promo.expiresAt)
    )
      throw new ConvexError(
        "This code is invalid, expired or no longer available."
      )
    await grant(ctx, userId, promo)
    await ctx.db.patch("promoCodes", promo._id, {
      redemptionCount: promo.redemptionCount + 1,
    })
    return promo.creditAmount
  },
})
