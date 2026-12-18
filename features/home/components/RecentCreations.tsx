"use client"

import {
  ArrowRight,
  Images,
  ImageOff,
  LoaderCircle,
  Search,
} from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useId, useState } from "react"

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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import type { Doc } from "@/convex/_generated/dataModel"
import { WorkspaceActions } from "@/features/home/components/WorkspaceActions"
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

function CreationSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-3">
      <Skeleton className="aspect-square w-full motion-reduce:animate-none" />
      <Skeleton className="h-4 w-3/4 motion-reduce:animate-none" />
      <Skeleton className="h-3 w-1/2 motion-reduce:animate-none" />
    </div>
  )
}

export default function RecentCreations({
  title = "Recent creations",
  searchable = false,
}: {
  title?: string
  searchable?: boolean
}) {
  const titleId = useId()
  const [search, setSearch] = useState("")
  const searchTerm = search.trim().toLowerCase()
  const searching = searchable && searchTerm.length > 0
  const Heading = searchable ? "h1" : "h2"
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
  const canLoadMore = status === "CanLoadMore"
  const busy = loading || loadingMore || (searching && canLoadMore)
  const visibleWorkspaces = searching
    ? results.filter((workspace) =>
        workspace.name.toLowerCase().includes(searchTerm)
      )
    : results

  useEffect(() => {
    if (searching && canLoadMore) {
      // Search older workspaces in batches through the existing subscription.
      loadMore(32)
    }
  }, [searching, canLoadMore, loadMore])

  if (!isAuthLoading && !isAuthenticated) return null

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Heading id={titleId} className="text-lg font-semibold">
          {title}
        </Heading>
        {searchable && (
          <InputGroup className="order-last w-full sm:order-none sm:ml-auto sm:w-72">
            <InputGroupAddon>
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search creations by name"
              placeholder="Search creations"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </InputGroup>
        )}
        {!searching && (canLoadMore || loadingMore) ? (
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
      {!busy && visibleWorkspaces.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Images aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {searching ? "No matching creations" : "No creations yet"}
            </EmptyTitle>
            <EmptyDescription>
              {searching
                ? "Try a different workspace name."
                : "Upload an image with Start creating to begin your first creation."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          aria-busy={busy}
          className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4"
        >
          {visibleWorkspaces.map((workspace) => (
            <CreationCard key={workspace._id} workspace={workspace} />
          ))}
          {busy
            ? Array.from({ length: pageSize }, (_, index) => (
                <CreationSkeleton key={`loading-${index}`} />
              ))
            : null}
        </div>
      )}
      {busy && (
        <span role="status" className="sr-only">
          {searching ? "Searching creations" : "Loading creations"}
        </span>
      )}
    </section>
  )
}
