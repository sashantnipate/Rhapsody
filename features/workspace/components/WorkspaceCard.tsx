import { ImageOff, LoaderCircle } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import type { Doc } from "@/convex/_generated/dataModel"
import { WorkspaceActions } from "@/features/workspace/components/WorkspaceActions"
import { getWorkspaceImageUrl, isWorkspaceImageReady } from "@/shared/workspace"

const statusLabels: Record<Doc<"workspaces">["status"], string> = {
  draft: "Draft",
  removing_background: "Removing background",
  image_ready: "Ready to generate",
  failed: "Image processing failed",
}

const maxThumbnailRetries = 2

export function WorkspaceCard({ workspace }: { workspace: Doc<"workspaces"> }) {
  const [imageFailed, setImageFailed] = useState(false)
  const [imageAttempt, setImageAttempt] = useState(0)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const imageReady = isWorkspaceImageReady(workspace)
  const processing = workspace.status === "removing_background"
  const retrying = imageFailed && imageAttempt < maxThumbnailRetries
  const imageUrl = getWorkspaceImageUrl(workspace._id, "thumbnail")
  const imageSrc = imageAttempt ? `${imageUrl}&retry=${imageAttempt}` : imageUrl
  const showImage = imageReady && !imageFailed
  const imageLoading = showImage && loadedSrc !== imageSrc
  const showLoader = imageLoading || processing || retrying

  useEffect(() => {
    if (!imageReady || !imageFailed || imageAttempt >= maxThumbnailRetries)
      return

    const timeout = window.setTimeout(
      () => {
        setImageAttempt(imageAttempt + 1)
        setImageFailed(false)
      },
      1000 * 2 ** imageAttempt
    )

    return () => window.clearTimeout(timeout)
  }, [imageReady, imageFailed, imageAttempt])

  return (
    <div className="relative min-w-0">
      <Link
        href={`/workspace/${workspace._id}`}
        className="group block min-w-0 rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Card size="sm" className="gap-3 pt-0 pb-3">
          <CardContent className="px-0">
            <div
              aria-busy={showLoader}
              className="relative flex aspect-square items-center justify-center overflow-hidden bg-muted"
            >
              {showImage && (
                <Image
                  key={imageSrc}
                  src={imageSrc}
                  alt=""
                  fill
                  unoptimized
                  sizes="(min-width: 1024px) 25vw, (min-width: 400px) 50vw, 100vw"
                  data-loading={imageLoading}
                  className="object-contain p-4 transition-transform group-hover:scale-105 data-[loading=true]:opacity-0 motion-reduce:transition-none"
                  onLoad={(event) => {
                    if (event.currentTarget.naturalWidth > 0)
                      setLoadedSrc(imageSrc)
                  }}
                  onError={() => setImageFailed(true)}
                />
              )}
              {showLoader ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-8 animate-spin text-muted-foreground motion-reduce:animate-none"
                />
              ) : !showImage ? (
                <ImageOff
                  aria-hidden="true"
                  className="size-8 text-muted-foreground"
                />
              ) : null}
            </div>
          </CardContent>
          <CardHeader className="min-w-0 gap-1 pr-20 pl-3">
            <CardTitle className="truncate" title={workspace.name}>
              {workspace.name}
            </CardTitle>
            <CardDescription>
              {retrying
                ? "Retrying thumbnail"
                : imageFailed
                  ? "Thumbnail unavailable"
                  : statusLabels[workspace.status]}
            </CardDescription>
          </CardHeader>
        </Card>
      </Link>
      <WorkspaceActions workspace={workspace} />
    </div>
  )
}

export function WorkspaceCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-3">
      <Skeleton className="aspect-square w-full motion-reduce:animate-none" />
      <Skeleton className="h-4 w-3/4 motion-reduce:animate-none" />
      <Skeleton className="h-3 w-1/2 motion-reduce:animate-none" />
    </div>
  )
}
