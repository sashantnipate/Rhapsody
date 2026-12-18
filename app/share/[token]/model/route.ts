import { NoSuchKey } from "@aws-sdk/client-s3"
import { fetchAction } from "convex/nextjs"

import { api } from "@/convex/_generated/api"
import { getR2Object } from "@/lib/r2"
import { getWorkspaceModelKey } from "@/shared/workspace"

export const runtime = "nodejs"

function unavailable() {
  return Response.json(
    { error: "Share link unavailable." },
    { status: 404, headers: { "Cache-Control": "private, no-store" } }
  )
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  try {
    const model = await fetchAction(api.modelShares.resolve, { token })
    if (!model) return unavailable()

    const key = getWorkspaceModelKey(model.workspaceId, model.modelId)
    const object = await getR2Object(key, request.signal)
    if (!object.Body) return unavailable()

    const headers = new Headers({
      "Content-Type": "model/gltf-binary",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    })
    if (object.ContentLength !== undefined) {
      headers.set("Content-Length", String(object.ContentLength))
    }
    return new Response(object.Body.transformToWebStream(), { headers })
  } catch (error) {
    if (error instanceof NoSuchKey) return unavailable()
    console.error("Shared model stream failed", error)
    return Response.json(
      { error: "Unable to load shared model." },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    )
  }
}
