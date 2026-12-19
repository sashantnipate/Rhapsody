import { NoSuchKey } from "@aws-sdk/client-s3"
import { fetchAction } from "convex/nextjs"

import { api } from "@/convex/_generated/api"
import { createImageThumbnail } from "@/lib/imageThumbnail"
import { getR2Object } from "@/lib/r2"
import { getWorkspaceImageKey } from "@/shared/workspace"

export const runtime = "nodejs"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  }
  try {
    // Resolve each request so an expired or revoked link loses image access too.
    const model = await fetchAction(api.modelShares.resolve, { token })
    if (!model) return new Response(null, { status: 404, headers })
    const image = await getR2Object(getWorkspaceImageKey(model.workspaceId), request.signal)
    if (!image.Body) return new Response(null, { status: 404, headers })
    const thumbnail = await createImageThumbnail(await image.Body.transformToByteArray())
    return new Response(new Uint8Array(thumbnail), {
      headers: { ...headers, "Content-Type": "image/webp" },
    })
  } catch (error) {
    return new Response(null, { status: error instanceof NoSuchKey ? 404 : 502, headers })
  }
}
