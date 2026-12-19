import { useConvexAuth, usePaginatedQuery } from "convex/react"
import { useEffect, useRef, useState } from "react"

import { api } from "@/convex/_generated/api"

const pageSize = 8

export function useMyCreations() {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth()
  const { results, status, loadMore } = usePaginatedQuery(
    api.workspace.list,
    isAuthenticated ? {} : "skip",
    { initialNumItems: pageSize }
  )
  const [search, setSearch] = useState("")
  const loadMoreRef = useRef<HTMLDivElement>(null)
  const searchTerm = search.trim().toLowerCase()
  const workspaces = searchTerm
    ? results.filter((workspace) =>
        workspace.name.toLowerCase().includes(searchTerm)
      )
    : results

  useEffect(() => {
    const sentinel = loadMoreRef.current
    if (status !== "CanLoadMore" || !sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          loadMore(pageSize)
        }
      },
      { rootMargin: "0px 0px 200px 0px" }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [status, loadMore])

  return {
    workspaces,
    search,
    setSearch,
    isSearching: searchTerm.length > 0,
    showCreations: isAuthLoading || isAuthenticated,
    isLoading: isAuthLoading || status === "LoadingFirstPage",
    isLoadingMore: status === "LoadingMore",
    canLoadMore: status === "CanLoadMore",
    isExhausted: status === "Exhausted",
    loadMoreRef,
    pageSize,
  }
}
