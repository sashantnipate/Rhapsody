"use client"

import { useAuth } from "@clerk/nextjs"
import { useConvexAuth, useQuery } from "convex/react"
import { useState } from "react"

import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

export function useGetWorkspace(workspaceId: Id<"workspaces">) {
  const { isAuthenticated } = useConvexAuth()

  return useQuery(api.workspace.get, isAuthenticated ? { workspaceId } : "skip")
}

export function useWorkspace() {
  const { getToken, sessionClaims } = useAuth()
  const [isCreating, setIsCreating] = useState(false)

  async function create(image: File): Promise<Id<"workspaces">> {
    setIsCreating(true)

    try {
      const siteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL
      if (!siteUrl) throw new Error("Convex HTTP endpoint is not configured.")

      // Attach the JWT for backend verification; no frontend authorization check.
      const token = await getToken(
        sessionClaims?.aud === "convex" ? {} : { template: "convex" }
      )
      const form = new FormData()
      form.append("file", image)

      const response = await fetch(new URL("/workspaces", siteUrl), {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      })
      if (!response.ok)
        throw new Error("Unable to create workspace. Please try again.")

      const result: unknown = await response.json()
      if (
        !result ||
        typeof result !== "object" ||
        !("workspaceId" in result) ||
        typeof result.workspaceId !== "string" ||
        !result.workspaceId
      ) {
        throw new Error("Unable to create workspace. Please try again.")
      }

      return result.workspaceId as Id<"workspaces">
    } finally {
      setIsCreating(false)
    }
  }

  return { create, isCreating }
}
