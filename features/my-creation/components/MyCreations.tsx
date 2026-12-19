"use client"

import { Images, LoaderCircle, Search } from "lucide-react"
import { useId } from "react"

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
import { useMyCreations } from "@/features/my-creation/hook/useMyCreations"
import {
  WorkspaceCard,
  WorkspaceCardSkeleton,
} from "@/features/workspace/components/WorkspaceCard"

export default function MyCreations() {
  const titleId = useId()
  const {
    workspaces,
    search,
    setSearch,
    isSearching,
    showCreations,
    isLoading,
    isLoadingMore,
    canLoadMore,
    isExhausted,
    loadMoreRef,
    pageSize,
  } = useMyCreations()

  if (!showCreations) return null

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id={titleId} className="text-lg font-semibold">
          My Creation
        </h1>
        <InputGroup className="w-full sm:w-72">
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
      </header>
      {isExhausted && workspaces.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Images aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {isSearching ? "No matching creations" : "No creations yet"}
            </EmptyTitle>
            <EmptyDescription>
              {isSearching
                ? "Try a different workspace name."
                : "Upload an image with Start creating to begin your first creation."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          aria-busy={isLoading || isLoadingMore}
          className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4"
        >
          {workspaces.map((workspace) => (
            <WorkspaceCard key={workspace._id} workspace={workspace} />
          ))}
          {isLoading &&
            Array.from({ length: pageSize }, (_, index) => (
              <WorkspaceCardSkeleton key={index} />
            ))}
        </div>
      )}
      {canLoadMore && (
        <div ref={loadMoreRef} aria-hidden="true" className="h-px" />
      )}
      {isLoading && (
        <span role="status" className="sr-only">
          Loading creations
        </span>
      )}
      {isLoadingMore && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          {isSearching ? "Searching creations" : "Loading more creations"}
        </div>
      )}
    </section>
  )
}
