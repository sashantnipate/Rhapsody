import { NoSuchKey } from "@aws-sdk/client-s3"
import { auth } from "@clerk/nextjs/server"
import { fetchQuery } from "convex/nextjs"
import { ConvexError } from "convex/values"

import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { createImageThumbnail } from "@/lib/imageThumbnail"
import { getR2Object } from "@/lib/r2"
import { getWorkspaceImageKey, isWorkspaceImageReady } from "@/shared/workspace"

export const runtime = "nodejs"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> }
) {
  const { userId, getToken, sessionClaims } = await auth()
  if (!userId) {
    return Response.json({ error: "You must be signed in." }, { status: 401 })
  }

  try {
    const token = await getToken(
      sessionClaims?.aud === "convex" ? {} : { template: "convex" }
    )
    if (!token) {
      return Response.json({ error: "You must be signed in." }, { status: 401 })
    }

    const { workspaceId } = await params
    // The existing query enforces workspace ownership. Never accept an R2 key
    // from the browser or serve an object before this check succeeds.
    const workspace = await fetchQuery(
      api.workspace.get,
      { workspaceId: workspaceId as Id<"workspaces"> },
      { token }
    )
    if (!isWorkspaceImageReady(workspace)) {
      return Response.json(
        { error: "Image is not ready yet." },
        { status: 404 }
      )
    }

    const image = await getR2Object(
      getWorkspaceImageKey(workspace._id),
      request.signal
    )
    if (!image.Body) {
      return Response.json({ error: "Image not found." }, { status: 404 })
    }

    const thumbnail = new URL(request.url).searchParams.get("thumbnail") === "1"
    const body = thumbnail
      ? new Uint8Array(
          await createImageThumbnail(await image.Body.transformToByteArray())
        )
      : image.Body.transformToWebStream()

    return new Response(body, {
      headers: {
        "Content-Type": thumbnail
          ? "image/webp"
          : (image.ContentType ?? "image/png"),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    if (error instanceof ConvexError || error instanceof NoSuchKey) {
      return Response.json(
        { error: "Image not found or unavailable." },
        { status: 404 }
      )
    }
    console.error("Workspace image request failed", error)
    return Response.json({ error: "Unable to load image." }, { status: 502 })
  }
}
