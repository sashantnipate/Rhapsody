"use client"

import { useUser } from "@clerk/nextjs"
import { useConvexAuth, useMutation } from "convex/react"
import { useEffect, useState } from "react"

import { api } from "@/convex/_generated/api"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export function UserData() {
  const { isAuthenticated } = useConvexAuth()
  const { user } = useUser()
  const syncCurrent = useMutation(api.users.syncCurrent)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const userId = user?.id
  const updatedAt = user?.updatedAt?.getTime()

  useEffect(() => {
    if (!isAuthenticated || !userId) return
    let active = true
    void syncCurrent({}).then(
      () => {
        if (active) setError(false)
      },
      () => {
        if (active) setError(true)
      }
    )
    return () => {
      active = false
    }
  }, [isAuthenticated, userId, updatedAt, syncCurrent, attempt])

  if (!error) return null
  return (
    <Alert variant="destructive">
      <AlertDescription>
        Unable to sync your profile.
        <Button
          variant="outline"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  )
}
