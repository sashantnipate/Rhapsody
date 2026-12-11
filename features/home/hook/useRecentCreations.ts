"use client"

import { useConvexAuth, usePaginatedQuery } from "convex/react"

import { api } from "@/convex/_generated/api"

const pageSize = 4

export function useRecentCreations() {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth()
  const query = usePaginatedQuery(
    api.workspace.list,
    isAuthenticated ? {} : "skip",
    { initialNumItems: pageSize }
  )

  return { ...query, pageSize, isAuthenticated, isAuthLoading }
}
