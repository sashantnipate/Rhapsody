"use node"

import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3"
import { v } from "convex/values"

import { getWorkspaceStoragePrefix } from "../shared/workspace"
import { internal } from "./_generated/api"
import { env, internalAction } from "./_generated/server"

const maxRetries = 5
const retryDelayMs = 60_000

export const remove = internalAction({
  args: {
    workspaceId: v.id("workspaces"),
    attempt: v.optional(v.number()),
    deletionId: v.optional(v.id("workspaceDeletions")),
  },
  returns: v.null(),
  handler: async (ctx, { workspaceId, attempt = 0, deletionId }): Promise<null> => {
    try {
      const accountId = env.R2_ACCOUNT_ID
      const accessKeyId = env.R2_ACCESS_KEY_ID
      const secretAccessKey = env.R2_SECRET_ACCESS_KEY
      const bucket = env.R2_BUCKET_NAME
      if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
        throw new Error(
          "Configure the R2 workspace storage environment variables."
        )
      }

      const client = new S3Client({
        region: "auto",
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
        forcePathStyle: true,
      })
      const prefix = getWorkspaceStoragePrefix(workspaceId)
      let continuationToken: string | undefined
      do {
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          }),
          { abortSignal: AbortSignal.timeout(30_000) }
        )
        const objects = (page.Contents ?? []).flatMap(({ Key }) =>
          Key?.startsWith(prefix) ? [{ Key }] : []
        )
        if (objects.length) {
          const result = await client.send(
            new DeleteObjectsCommand({
              Bucket: bucket,
              Delete: { Objects: objects, Quiet: true },
            }),
            { abortSignal: AbortSignal.timeout(30_000) }
          )
          if (result.Errors?.length) {
            throw new Error("R2 could not delete every workspace file.")
          }
        }
        continuationToken = page.NextContinuationToken
      } while (continuationToken)

      if (deletionId) {
        await ctx.runMutation(internal.workspace.finishDeletion, { deletionId })
      }
    } catch (error) {
      if (attempt >= maxRetries) throw error

      console.error(
        "Workspace file cleanup failed. Retrying.",
        workspaceId,
        error
      )
      await ctx.scheduler.runAfter(
        retryDelayMs * 2 ** attempt,
        internal.workspaceAssets.remove,
        { workspaceId, deletionId, attempt: attempt + 1 }
      )
    }
    return null
  },
})
