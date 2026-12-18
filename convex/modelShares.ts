import { ConvexError, v } from "convex/values"

import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server"
import { verifyAuth, verifyWorkspace } from "./verifyAuth"

const expiration = v.union(v.literal("15-minutes"), v.literal("never"))
const shareLink = v.object({
  token: v.string(),
  expiresAt: v.union(v.number(), v.null()),
})
const sharedModel = v.union(
  v.object({ modelId: v.id("models"), workspaceId: v.id("workspaces") }),
  v.null()
)

async function getOwnedModelShare(ctx: QueryCtx, modelId: Id<"models">) {
  const userId = await verifyAuth(ctx)
  const model = await ctx.db.get("models", modelId)
  if (!model || model.status !== "completed") {
    throw new ConvexError("Only completed models can be shared.")
  }
  await verifyWorkspace(ctx, userId, model.workspaceId)

  return ctx.db
    .query("modelShares")
    .withIndex("by_modelId", (q) => q.eq("modelId", modelId))
    .unique()
}

export const get = query({
  args: { modelId: v.id("models") },
  returns: v.union(shareLink, v.null()),
  handler: async (ctx, { modelId }) => {
    const share = await getOwnedModelShare(ctx, modelId)
    if (!share || share.revokedAt !== undefined) return null
    return { token: share.token, expiresAt: share.expiresAt ?? null }
  },
})

export const create = action({
  args: { modelId: v.id("models"), expiration },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    return ctx.runMutation(internal.modelShares.store, {
      ...args,
      token: crypto.randomUUID(),
    })
  },
})

export const store = internalMutation({
  args: { modelId: v.id("models"), token: v.string(), expiration },
  returns: v.null(),
  handler: async (ctx, { modelId, token, expiration }) => {
    const share = await getOwnedModelShare(ctx, modelId)
    const now = Date.now()
    if (
      share &&
      share.revokedAt === undefined &&
      (share.expiresAt === undefined || share.expiresAt > now)
    ) {
      return null
    }

    if (share) await ctx.db.delete("modelShares", share._id)
    const expiresAt =
      expiration === "15-minutes" ? now + 15 * 60 * 1000 : undefined
    const shareId = await ctx.db.insert("modelShares", {
      modelId,
      token,
      expiresAt,
    })
    if (expiresAt !== undefined) {
      await ctx.scheduler.runAt(expiresAt, internal.modelShares.expire, {
        shareId,
      })
    }
    return null
  },
})

export const revoke = mutation({
  args: { modelId: v.id("models"), token: v.string() },
  returns: v.null(),
  handler: async (ctx, { modelId, token }) => {
    const share = await getOwnedModelShare(ctx, modelId)
    if (share?.token === token && share.revokedAt === undefined) {
      await ctx.db.patch("modelShares", share._id, { revokedAt: Date.now() })
    }
    return null
  },
})

export const expire = internalMutation({
  args: { shareId: v.id("modelShares") },
  returns: v.null(),
  handler: async (ctx, { shareId }) => {
    const share = await ctx.db.get("modelShares", shareId)
    if (share?.expiresAt !== undefined && share.expiresAt <= Date.now()) {
      await ctx.db.delete("modelShares", shareId)
    }
    return null
  },
})

export const resolve = action({
  args: { token: v.string() },
  returns: sharedModel,
  handler: async (ctx, { token }): Promise<typeof sharedModel.type> => {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token))
      return null
    return ctx.runQuery(internal.modelShares.findActiveModel, {
      token,
      now: Date.now(),
    })
  },
})

export const findActiveModel = internalQuery({
  args: { token: v.string(), now: v.number() },
  returns: sharedModel,
  handler: async (ctx, { token, now }) => {
    const share = await ctx.db
      .query("modelShares")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique()
    if (
      !share ||
      share.revokedAt !== undefined ||
      (share.expiresAt !== undefined && share.expiresAt <= now)
    ) {
      return null
    }

    const model = await ctx.db.get("models", share.modelId)
    if (!model || model.status !== "completed") return null
    if (!(await ctx.db.get("workspaces", model.workspaceId))) return null
    return { modelId: model._id, workspaceId: model.workspaceId }
  },
})
