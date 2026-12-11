"use client"

import { ArrowRight, Images, ImageOff, LoaderCircle } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import type { Doc } from "@/convex/_generated/dataModel"
import { useRecentCreations } from "@/features/home/hook/useRecentCreations"
import { getWorkspaceImageUrl, isWorkspaceImageReady } from "@/shared/workspace"

const statusLabels: Record<Doc<"workspaces">["status"], string> = {
  draft: "Draft",
  removing_background: "Removing background",
  image_ready: "Ready to generate",
  failed: "Image processing failed",
}

const maxThumbnailRetries = 2

function CreationCard({ workspace }: { workspace: Doc<"workspaces"> }) {
  const [imageFailed, setImageFailed] = useState(false)
  const [imageAttempt, setImageAttempt] = useState(0)
  const imageReady = isWorkspaceImageReady(workspace)
  const processing = workspace.status === "removing_background"
  const retrying = imageFailed && imageAttempt < maxThumbnailRetries
  const imageUrl = getWorkspaceImageUrl(workspace._id, "thumbnail")
  const imageSrc = imageAttempt ? `${imageUrl}&retry=${imageAttempt}` : imageUrl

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
    <Link
      href={`/workspace/${workspace._id}`}
      className="group block min-w-0 rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card size="sm" className="gap-3 pt-0 pb-3">
        <CardContent className="px-0">
          <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-muted">
            {imageReady && !imageFailed ? (
              <Image
                key={imageSrc}
                src={imageSrc}
                alt=""
                fill
                unoptimized
                sizes="(min-width: 1024px) 25vw, (min-width: 400px) 50vw, 100vw"
                className="object-contain p-4 transition-transform group-hover:scale-105 motion-reduce:transition-none"
                onError={() => setImageFailed(true)}
              />
            ) : processing || retrying ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-8 animate-spin text-muted-foreground motion-reduce:animate-none"
              />
            ) : (
              <ImageOff
                aria-hidden="true"
                className="size-8 text-muted-foreground"
              />
            )}
          </div>
        </CardContent>
        <CardHeader className="min-w-0 gap-1 px-3">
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
  )
}

function CreationSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-3">
      <Skeleton className="aspect-square w-full motion-reduce:animate-none" />
      <Skeleton className="h-4 w-3/4 motion-reduce:animate-none" />
      <Skeleton className="h-3 w-1/2 motion-reduce:animate-none" />
    </div>
  )
}

export default function RecentCreations() {
  const {
    results,
    status,
    loadMore,
    pageSize,
    isAuthenticated,
    isAuthLoading,
  } = useRecentCreations()
  const loading = isAuthLoading || status === "LoadingFirstPage"
  const loadingMore = status === "LoadingMore"

  if (!isAuthLoading && !isAuthenticated) return null

  return (
    <section
      aria-labelledby="recent-creations-title"
      className="flex flex-col gap-4"
    >
      <header className="flex items-center justify-between gap-4">
        <h2 id="recent-creations-title" className="text-lg font-semibold">
          Recent creations
        </h2>
        {status === "CanLoadMore" || loadingMore ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={loadingMore}
            onClick={() => loadMore(pageSize)}
            className="enabled:cursor-pointer"
          >
            {loadingMore ? "Loading" : "View more"}
            {loadingMore ? (
              <LoaderCircle
                data-icon="inline-end"
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            ) : (
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            )}
          </Button>
        ) : null}
      </header>
      {!loading && results.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Images aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No creations yet</EmptyTitle>
            <EmptyDescription>
              Upload an image with Start creating to begin your first creation.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          aria-busy={loading || loadingMore}
          className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4"
        >
          {results.map((workspace) => (
            <CreationCard key={workspace._id} workspace={workspace} />
          ))}
          {loading || loadingMore
            ? Array.from({ length: pageSize }, (_, index) => (
                <CreationSkeleton key={`loading-${index}`} />
              ))
            : null}
          {loading || loadingMore ? (
            <span role="status" className="sr-only">
              Loading creations
            </span>
          ) : null}
        </div>
      )}
    </section>
  )
}
