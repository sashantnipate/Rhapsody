import { ConvexError, v } from "convex/values"
import {
  internalMutation,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { matrix } from "./trialSchema"

export function integer(n: number, min = 1) {
  if (!Number.isSafeInteger(n) || n < min)
    throw new ConvexError(`Expected a safe integer of at least ${min}.`)
  return n
}

export function settings(ctx: QueryCtx) {
  return ctx.db
    .query("trialSettings")
    .withIndex("by_key", (q) => q.eq("key", "beta"))
    .unique()
}

export async function initialize(ctx: MutationCtx) {
  const existing = await settings(ctx)
  if (existing) return existing
  const activePricingVersionId = await ctx.db.insert(
    "generationPricingVersions",
    {
      version: 1,
      label: "Beta",
      publishedAt: Date.now(),
      pricesByResolution: {
        r512: { t1024: 10, t2048: 11, t3072: 12, t4096: 14 },
        r1024: { t1024: 16, t2048: 17, t3072: 18, t4096: 20 },
        r1536: { t1024: 22, t2048: 23, t3072: 24, t4096: 26 },
      },
    }
  )
  const id = await ctx.db.insert("trialSettings", {
    key: "beta",
    activePricingVersionId,
    welcomeEnabled: true,
    welcomeCredits: 10,
    generationPaused: false,
    generationAttemptLimit: 100,
    generationAttempts: 0,
    backgroundAttemptLimit: 200,
    backgroundAttempts: 0,
  })
  return (await ctx.db.get("trialSettings", id))!
}

export const publish = internalMutation({
  args: { label: v.string(), pricesByResolution: matrix },
  returns: v.number(),
  handler: async (ctx, args) => {
    for (const row of Object.values(args.pricesByResolution))
      for (const price of Object.values(row)) integer(price)
    const trial = await initialize(ctx)
    const active = await ctx.db.get(
      "generationPricingVersions",
      trial.activePricingVersionId
    )
    if (!active) throw new ConvexError("Missing active prices.")
    const version = integer(active.version + 1)
    const activePricingVersionId = await ctx.db.insert(
      "generationPricingVersions",
      { ...args, version, publishedAt: Date.now() }
    )
    await ctx.db.patch("trialSettings", trial._id, { activePricingVersionId })
    return version
  },
})

export const configure = internalMutation({
  args: {
    welcomeEnabled: v.optional(v.boolean()),
    welcomeCredits: v.optional(v.number()),
    generationPaused: v.optional(v.boolean()),
    generationAttemptLimit: v.optional(v.number()),
    backgroundAttemptLimit: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.welcomeCredits !== undefined) integer(args.welcomeCredits)
    for (const cap of [
      args.generationAttemptLimit,
      args.backgroundAttemptLimit,
    ])
      if (cap !== undefined) integer(cap, 0)
    const trial = await initialize(ctx)
    await ctx.db.patch("trialSettings", trial._id, args)
    return null
  },
})

export async function admit(
  ctx: MutationCtx,
  kind: "generation" | "background"
) {
  const trial = await initialize(ctx)
  if (trial.generationPaused)
    throw new ConvexError("Trial processing is paused.")
  if (trial.generationAttempts >= trial.generationAttemptLimit)
    throw new ConvexError("The trial generation limit has been reached.")
  if (kind === "background") {
    if (trial.backgroundAttempts >= trial.backgroundAttemptLimit)
      throw new ConvexError("The background removal limit has been reached.")
    await ctx.db.patch("trialSettings", trial._id, {
      backgroundAttempts: trial.backgroundAttempts + 1,
    })
  } else
    await ctx.db.patch("trialSettings", trial._id, {
      generationAttempts: trial.generationAttempts + 1,
    })
}
