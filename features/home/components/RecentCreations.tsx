"use client"

import { ArrowRight, Images, LoaderCircle } from "lucide-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { useRecentCreations } from "@/features/home/hook/useRecentCreations"
import {
  WorkspaceCard,
  WorkspaceCardSkeleton,
} from "@/features/workspace/components/WorkspaceCard"

export default function RecentCreations() {
  const titleId = useId()
  const {
    results,
    status,
    loadMore,
    pageSize,
    isAuthenticated,
    isAuthLoading,
  } = useRecentCreations()
  const loadingMore = status === "LoadingMore"
  const busy = isAuthLoading || status === "LoadingFirstPage" || loadingMore

  if (!isAuthLoading && !isAuthenticated) return null

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-semibold">
          Recent creations
        </h2>
        {(status === "CanLoadMore" || loadingMore) && (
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
        )}
      </header>
      {!busy && results.length === 0 ? (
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
          aria-busy={busy}
          className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4"
        >
          {results.map((workspace) => (
            <WorkspaceCard key={workspace._id} workspace={workspace} />
          ))}
          {busy &&
            Array.from({ length: pageSize }, (_, index) => (
              <WorkspaceCardSkeleton key={index} />
            ))}
        </div>
      )}
      {busy && (
        <span role="status" className="sr-only">
          Loading creations
        </span>
      )}
    </section>
  )
}
