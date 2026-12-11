import { httpRouter } from "convex/server"
import { ConvexError } from "convex/values"

import { httpAction } from "./_generated/server"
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

    try {
      const workspaceId = await createWorkspace(ctx, image)
      return json({ workspaceId }, 201)
    } catch (error) {
      console.error("Workspace creation failed", error)
      return json(
        { error: "Unable to create workspace. Please try again." },
        error instanceof ConvexError ? 403 : 500
      )
    }
  }),
})

export default http
