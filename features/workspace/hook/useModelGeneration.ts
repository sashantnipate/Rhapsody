"use client"

import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { ConvexError } from "convex/values"
import { useRef, useState } from "react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { generationSettingsError, type GenerationSettings } from "@/shared/generation"
import type { Quote } from "@/shared/trial"

type Submission = GenerationSettings & { workspaceId: Id<"workspaces">; requestId: string; expected: Quote }

export function useModelGeneration(workspaceId: Id<"workspaces">) {
  const { isAuthenticated } = useConvexAuth()
  const models = useQuery(api.models.recent, isAuthenticated ? { workspaceId } : "skip")
  const generate = useMutation(api.models.generate)
  const pending = useRef<Submission | null>(null)
  const submitting = useRef(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasPendingRequest, setHasPendingRequest] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(settings: GenerationSettings, randomize: boolean, expected: Quote | null) {
    if (submitting.current) return null
    if (!pending.current) {
      if (!expected) return null
      const seed = randomize ? crypto.getRandomValues(new Uint32Array(1))[0] % 2147483648 : settings.seed
      const nextSettings = { ...settings, seed }
      const validation = generationSettingsError(nextSettings)
      if (validation) {
        setError(validation)
        return null
      }
      pending.current = { ...nextSettings, workspaceId, expected, requestId: crypto.randomUUID() }
    }
    submitting.current = true
    setIsSubmitting(true)
    setError(null)
    try {
      const modelId = await generate(pending.current)
      pending.current = null
      setHasPendingRequest(false)
      return modelId
    } catch (cause) {
      if (cause instanceof ConvexError) {
        // A rejected mutation did not create a job. A transport error may have.
        pending.current = null
        setHasPendingRequest(false)
        setError(typeof cause.data === "string" ? cause.data : "Unable to start generation.")
      } else {
        setHasPendingRequest(true)
        setError("Submission could not be confirmed. Retry submission to check the same request without creating a duplicate.")
      }
      return null
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  return { models, submit, isSubmitting, hasPendingRequest, error }
}
