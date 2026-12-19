import { httpRouter } from "convex/server"
import { ConvexError } from "convex/values"
import { backgroundCredits } from "../shared/trial"

import { httpAction } from "./_generated/server"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import {
  GENERATION_FAILED_MESSAGE,
  MAX_CALLBACK_BYTES,
  isExpectedModelOutput,
  isTrellisCallbackAuthorized,
  isTrellisEvent,
} from "./trellisHelpers"
import { createWorkspace } from "./workspace"

const http = httpRouter()
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
}

function json(body: object, status: number) {
  return Response.json(body, { status, headers: corsHeaders })
}

http.route({
  path: "/workspaces",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, { status: 204, headers: corsHeaders })
  }),
})

http.route({
  path: "/workspaces",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return json({ error: "Choose a valid image file." }, 400)
    }

    const image = form.get("file")
    if (
      !(image instanceof Blob) ||
      image.size === 0 ||
      !image.type.startsWith("image/")
    ) {
      return json({ error: "Choose a valid image file." }, 400)
    }
    if (image.size > 10 * 1024 * 1024) {
      return json({ error: "Your image must be 10 MB or smaller." }, 413)
    }

    const requestId = form.get("requestId")
    if (typeof requestId !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(requestId) ||
        form.get("backgroundCredits") !== String(backgroundCredits)) {
      return json({ error: "Refresh and confirm the background removal cost before uploading." }, 400)
    }

    try {
      const workspaceId = await createWorkspace(ctx, image, requestId)
      return json({ workspaceId }, 201)
    } catch (error) {
      console.error("Workspace creation failed", error)
      return json(
        { error: error instanceof ConvexError && typeof error.data === "string"
          ? error.data : "Unable to create workspace. Please try again." },
        error instanceof ConvexError ? 403 : 500
      )
    }
  }),
})

http.route({
  path: "/trellis/events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // This is a server-to-server callback, authenticated separately from Clerk.
    if (!isTrellisCallbackAuthorized(request)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check both declared and actual bytes; Content-Length may be missing.
    if (Number(request.headers.get("Content-Length") ?? 0) > MAX_CALLBACK_BYTES) {
      return new Response(null, { status: 413 })
    }

    let body: unknown

    try {
      const bytes = await request.arrayBuffer()

      if (bytes.byteLength > MAX_CALLBACK_BYTES) {
        return new Response(null, { status: 413 })
      }

      body = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 })
    }

    if (!isTrellisEvent(body)) {
      return Response.json({ error: "Invalid event" }, { status: 400 })
    }

    // The called Convex function's v.id("models") validator checks the actual ID.
    const modelId = body.modelId as Id<"models">

    try {
      if (body.event === "claim") {
        const accepted = await ctx.runMutation(internal.models.claim, {
          modelId,
          callId: body.callId,
        })

        return Response.json({ accepted })
      }

      if (body.event === "completed") {
        const model = await ctx.runQuery(internal.models.getJob, { modelId })

        if (!model || !isExpectedModelOutput(model, body.objectKey)) {
          return Response.json({ error: "Invalid output" }, { status: 400 })
        }
      }

      // finish checks the worker's call ID and rejects stale/duplicate events.
      const accepted = await ctx.runMutation(internal.models.finish, {
        modelId,
        callId: body.callId,
        status: body.event,
        errorMessage: body.event === "failed" ? GENERATION_FAILED_MESSAGE : undefined,
      })

      return Response.json({ accepted })
    } catch (error) {
      console.error("Invalid TRELLIS event", error)
      return Response.json({ error: "Event could not be applied" }, { status: 400 })
    }
  }),
})

export default http
