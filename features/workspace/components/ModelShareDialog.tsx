"use client"

import { useId, useState } from "react"
import { useAction, useMutation, useQuery } from "convex/react"
import { Copy, Share2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

export default function ModelShareDialog({
  modelId,
}: {
  modelId?: Id<"models">
}) {
  const [open, setOpen] = useState(false)
  const [expiration, setExpiration] = useState<"15-minutes" | "never">(
    "15-minutes"
  )
  const [pending, setPending] = useState(false)
  const linkId = useId()
  const expirationId = useId()
  const share = useQuery(
    api.modelShares.get,
    open && modelId ? { modelId } : "skip"
  )
  const createShare = useAction(api.modelShares.create)
  const revokeShare = useMutation(api.modelShares.revoke)
  const link = share
    ? new URL(`/share/${share.token}`, window.location.origin).href
    : ""

  async function createLink() {
    if (!modelId) return
    setPending(true)
    try {
      await createShare({ modelId, expiration })
    } catch {
      toast.error("Could not create the share link.")
    } finally {
      setPending(false)
    }
  }

  async function revokeLink(token: string) {
    if (!modelId) return
    setPending(true)
    try {
      await revokeShare({ modelId, token })
      toast.success("Link revoked.")
    } catch {
      toast.error("Could not revoke the share link.")
    } finally {
      setPending(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      toast.success("Link copied.")
    } catch {
      toast.error("Could not copy the link. Select and copy it from the field.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger disabled={!modelId} render={<Button variant="outline" />}>
        <Share2 data-icon="inline-start" /> Share
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share model</DialogTitle>
          <DialogDescription>
              Anyone with the link can view this model and its input image.
          </DialogDescription>
        </DialogHeader>
        {share === undefined ? (
          <p role="status" className="text-muted-foreground">
            Loading share link…
          </p>
        ) : share ? (
          <>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={linkId}>Public link</FieldLabel>
                <Input
                  id={linkId}
                  value={link}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                />
                <FieldDescription>
                  {share.expiresAt === null
                    ? "Never expires"
                    : `Expires at ${new Date(share.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
                </FieldDescription>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => revokeLink(share.token)}
              >
                Revoke link
              </Button>
              <Button disabled={pending} onClick={copyLink}>
                <Copy data-icon="inline-start" /> Copy link
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <FieldGroup>
              <Field>
                <FieldTitle id={expirationId}>Link expires after</FieldTitle>
                <ToggleGroup
                  aria-labelledby={expirationId}
                  value={[expiration]}
                  variant="outline"
                  disabled={pending}
                  onValueChange={([value]) => {
                    if (value === "15-minutes" || value === "never")
                      setExpiration(value)
                  }}
                >
                  <ToggleGroupItem value="15-minutes">
                    15 minutes
                  </ToggleGroupItem>
                  <ToggleGroupItem value="never">Never</ToggleGroupItem>
                </ToggleGroup>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button disabled={pending} onClick={createLink}>
                {pending ? "Creating link…" : "Create link"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
