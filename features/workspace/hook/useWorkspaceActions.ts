"use client"

import { useMutation } from "convex/react"

import { api } from "@/convex/_generated/api"

export function useWorkspaceActions() {
  const rename = useMutation(api.workspace.rename)
  const remove = useMutation(api.workspace.remove)

  return { rename, remove }
}
