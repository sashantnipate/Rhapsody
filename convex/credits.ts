import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { ConvexError, v } from "convex/values"
import { backgroundCredits } from "../shared/trial"
import type { Doc, Id } from "./_generated/dataModel"
import { query, type MutationCtx, type QueryCtx } from "./_generated/server"
import schema from "./schema"
import { initialize, integer, settings } from "./trialPricing"
import { verifyAuth } from "./verifyAuth"

export const history = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    schema
      .doc("creditEntries")
      .pick(
        "_id",
        "_creationTime",
        "kind",
        "balanceId",
        "availableDelta",
        "reservedDelta"
      )
  ),
  handler: async (ctx, { paginationOpts }) => {
    const userId = await verifyAuth(ctx)
    const result = await ctx.db
      .query("creditEntries")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .order("desc")
      .paginate(paginationOpts)
    return {
      ...result,
      page: result.page.map(
        ({
          _id,
          _creationTime,
          kind,
          balanceId,
          availableDelta,
          reservedDelta,
        }) => ({
          _id,
          _creationTime,
          kind,
          balanceId,
          availableDelta,
          reservedDelta,
        })
      ),
    }
  },
})

export async function wallet(ctx: QueryCtx, userId: Id<"users">) {
  const trial = await settings(ctx)
  if (!trial) throw new ConvexError("Trial setup is pending.")
  const active = await ctx.db.get(
    "generationPricingVersions",
    trial.activePricingVersionId
  )
  if (!active) throw new ConvexError("Missing active pricing.")
  const balances = []
  for await (const balance of ctx.db
    .query("creditBalances")
    .withIndex("by_userId_and_pricingVersionId", (q) =>
      q.eq("userId", userId)
    )) {
    const pricing =
      balance.pricingVersionId === active._id
        ? active
        : await ctx.db.get(
            "generationPricingVersions",
            balance.pricingVersionId
          )
    if (!pricing) throw new ConvexError("Missing balance pricing.")
    balances.push({ balance, pricing })
  }
  return {
    active,
    balances: balances.sort((a, b) => a.pricing.version - b.pricing.version),
  }
}

export function activeJob(ctx: QueryCtx, userId: Id<"users">) {
  return ctx.db
    .query("models")
    .withIndex("by_billingUserId_and_creditState", (q) =>
      q.eq("billingUserId", userId).eq("creditState", "reserved")
    )
    .unique()
}

export const account = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      clerkId: v.string(),
      active: schema.doc("generationPricingVersions"),
      balances: v.array(
        v.object({
          balance: schema.doc("creditBalances"),
          pricing: schema.doc("generationPricingVersions"),
        })
      ),
    })
  ),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return null
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique()
    if (!user || !(await settings(ctx))) return null
    const data = await wallet(ctx, user._id)
    return { ...data, clerkId: user.clerkId }
  },
})

type Entry = Omit<
  Doc<"creditEntries">,
  "_creationTime" | "_id" | "userId" | "balanceId"
>
async function post(
  ctx: MutationCtx,
  balance: Doc<"creditBalances">,
  entry: Entry
) {
  const availableCredits = integer(
    balance.availableCredits + entry.availableDelta,
    0
  )
  const reservedCredits = integer(
    balance.reservedCredits + entry.reservedDelta,
    0
  )
  // Leave room for a full release even when a promo arrives mid-job.
  integer(availableCredits + reservedCredits, 0)
  await ctx.db.patch("creditBalances", balance._id, {
    availableCredits,
    reservedCredits,
  })
  await ctx.db.insert("creditEntries", {
    ...entry,
    userId: balance.userId,
    balanceId: balance._id,
  })
}

export async function grant(
  ctx: MutationCtx,
  userId: Id<"users">,
  promo?: Doc<"promoCodes">
) {
  const trial = await initialize(ctx)
  if (!promo && !trial.welcomeEnabled) return
  const idempotencyKey = promo
    ? `promo:${userId}:${promo._id}`
    : `welcome:${userId}`
  const previous = await ctx.db
    .query("creditEntries")
    .withIndex("by_idempotencyKey", (q) =>
      q.eq("idempotencyKey", idempotencyKey)
    )
    .unique()
  if (previous) {
    if (promo) throw new ConvexError("Already redeemed.")
    // Repair a missing timestamp without issuing a second welcome grant.
    await ctx.db.patch("users", userId, {
      welcomeGrantedAt: previous._creationTime,
    })
    return
  }
  const pricingVersionId = trial.activePricingVersionId
  let balance = await ctx.db
    .query("creditBalances")
    .withIndex("by_userId_and_pricingVersionId", (q) =>
      q.eq("userId", userId).eq("pricingVersionId", pricingVersionId)
    )
    .unique()
  if (!balance) {
    const id = await ctx.db.insert("creditBalances", {
      userId,
      pricingVersionId,
      availableCredits: 0,
      reservedCredits: 0,
    })
    balance = await ctx.db.get("creditBalances", id)
  }
  if (!balance) throw new ConvexError("Balance unavailable.")
  await post(ctx, balance, {
    kind: promo ? "promo" : "welcome",
    promoCodeId: promo?._id,
    idempotencyKey,
    availableDelta: integer(promo?.creditAmount ?? trial.welcomeCredits),
    reservedDelta: 0,
  })
  if (!promo)
    await ctx.db.patch("users", userId, { welcomeGrantedAt: Date.now() })
}

export async function chargeBackground(
  ctx: MutationCtx,
  balance: Doc<"creditBalances">,
  workspaceId: Id<"workspaces">,
  idempotencyKey: string
) {
  await post(ctx, balance, {
    kind: "background",
    workspaceId,
    idempotencyKey,
    availableDelta: -backgroundCredits,
    reservedDelta: 0,
  })
}

export async function reserve(
  ctx: MutationCtx,
  balanceId: Id<"creditBalances">,
  modelId: Id<"models">,
  amount: number
) {
  const balance = await ctx.db.get("creditBalances", balanceId)
  if (!balance) throw new ConvexError("Balance unavailable.")
  await post(ctx, balance, {
    modelId,
    kind: "reserve",
    idempotencyKey: `reserve:${modelId}`,
    availableDelta: -amount,
    reservedDelta: amount,
  })
}

export async function settle(
  ctx: MutationCtx,
  model: Doc<"models">,
  success: boolean
) {
  if (model.creditState !== "reserved") return
  const balance =
    model.fundingBalanceId &&
    (await ctx.db.get("creditBalances", model.fundingBalanceId))
  if (
    !balance ||
    balance.userId !== model.billingUserId ||
    balance.pricingVersionId !== model.pricingVersionId ||
    !model.quotedCredits
  )
    throw new ConvexError("Invalid reservation.")
  await post(ctx, balance, {
    modelId: model._id,
    kind: success ? "charge" : "release",
    idempotencyKey: `settle:${model._id}`,
    availableDelta: success ? 0 : model.quotedCredits,
    reservedDelta: -model.quotedCredits,
  })
  await ctx.db.patch("models", model._id, {
    creditState: success ? "charged" : "released",
  })
}
