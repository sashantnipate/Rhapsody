"use client"

import { ConvexError } from "convex/values"
import { Pencil, Trash2 } from "lucide-react"
import { type FormEvent, useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { Doc } from "@/convex/_generated/dataModel"
import { useWorkspaceActions } from "@/features/workspace/hook/useWorkspaceActions"

export function WorkspaceActions({
  workspace,
}: {
  workspace: Doc<"workspaces">
}) {
  const { rename, remove } = useWorkspaceActions()
  const [operation, setOperation] = useState<"rename" | "delete">("rename")
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(workspace.name)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const renameButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const nameId = useId()
  const deleting = operation === "delete"
  const trimmedName = name.trim()
  const submitLabel = deleting ? "Delete workspace" : "Save name"
  const pendingLabel = deleting ? "Deleting…" : "Saving…"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!deleting && (!trimmedName || trimmedName === workspace.name)) return

    setPending(true)
    setError("")
    try {
      if (deleting) {
        await remove({ workspaceId: workspace._id })
      } else {
        await rename({ workspaceId: workspace._id, name: trimmedName })
      }
      setOpen(false)
    } catch (error) {
      setError(
        error instanceof ConvexError && typeof error.data === "string"
          ? error.data
          : deleting
            ? "Could not delete the workspace. Try again."
            : "Could not rename the workspace. Try again."
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="absolute right-3 bottom-3 flex gap-1">
      <Button
        ref={renameButton}
        variant="ghost"
        size="icon-sm"
        aria-label={`Rename ${workspace.name}`}
        onClick={() => {
          setName(workspace.name)
          setError("")
          setOperation("rename")
          setOpen(true)
        }}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        ref={deleteButton}
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${workspace.name}`}
        onClick={() => {
          setError("")
          setOperation("delete")
          setOpen(true)
        }}
      >
        <Trash2 aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!pending) setOpen(nextOpen)
        }}
      >
        <DialogContent
          showCloseButton={false}
          initialFocus={deleting ? cancelButton : nameInput}
          finalFocus={deleting ? deleteButton : renameButton}
        >
          <DialogHeader>
            <DialogTitle>
              {deleting ? "Delete workspace?" : "Rename workspace"}
            </DialogTitle>
            {deleting && (
              <DialogDescription className="break-words">
                This permanently deletes “{workspace.name}”, its image, and all
                generated models.
              </DialogDescription>
            )}
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {!deleting && (
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor={nameId}>Workspace name</FieldLabel>
                  <Input
                    ref={nameInput}
                    id={nameId}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    maxLength={100}
                    disabled={pending}
                  />
                </Field>
              </FieldGroup>
            )}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                ref={cancelButton}
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={deleting ? "destructive" : "default"}
                disabled={
                  pending ||
                  (!deleting &&
                    (!trimmedName || trimmedName === workspace.name))
                }
              >
                {pending ? pendingLabel : submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
