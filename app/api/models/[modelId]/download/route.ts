import { NoSuchKey } from "@aws-sdk/client-s3"
import { auth } from "@clerk/nextjs/server"
import { fetchQuery } from "convex/nextjs"
import { ConvexError } from "convex/values"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { getR2Object } from "@/lib/r2"
import { getWorkspaceModelKey } from "@/shared/workspace"

export const runtime = "nodejs"

export async function GET(request: Request, { params }: { params: Promise<{ modelId: string }> }) {
  const { userId, getToken, sessionClaims } = await auth()
  if (!userId) return Response.json({ error: "Sign in to download this model." }, { status: 401 })
  const { modelId } = await params
  if (!/^[0-9a-hjkmnp-tv-z]{31,37}$/.test(modelId))
    return Response.json({ error: "Model not found." }, { status: 404 })
  try {
    const token = await getToken(sessionClaims?.aud === "convex" ? {} : { template: "convex" })
    if (!token) return Response.json({ error: "Sign in to download this model." }, { status: 401 })
    const model = await fetchQuery(api.models.get, { modelId: modelId as Id<"models"> }, { token })
    if (model.status !== "completed") return Response.json({ error: "Model is not ready." }, { status: 404 })
    const object = await getR2Object(getWorkspaceModelKey(model.workspaceId, model._id), request.signal)
    if (!object.Body) return Response.json({ error: "Model not found." }, { status: 404 })
    const headers = new Headers({ "Content-Type": "model/gltf-binary", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" })
    if (object.ContentLength !== undefined) headers.set("Content-Length", String(object.ContentLength))
    if (new URL(request.url).searchParams.get("attachment") === "1")
      headers.set("Content-Disposition", `attachment; filename="rhapsody-${model._id}.glb"`)
    return new Response(object.Body.transformToWebStream(), { headers })
  } catch (error) {
    if (error instanceof ConvexError || error instanceof NoSuchKey)
      return Response.json({ error: "Model not found or unavailable." }, { status: 404 })
    console.error("Model download failed", error)
    return Response.json({ error: "Unable to download model." }, { status: 502 })
  }
}
