"use client"

import { ArrowRight, LoaderCircle, Upload } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useEffect, useId, useState, type ChangeEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
// import { Switch } from "@/components/ui/switch"
import { useWorkspace } from "@/features/workspace/hook/useWorkspace"
import { backgroundCredits } from "@/shared/trial"

const maxImageSize = 10 * 1024 * 1024

export default function CreateDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const id = useId()
  const router = useRouter()
  const { create, isCreating } = useWorkspace()
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState("")
  // const [removeBackground, setRemoveBackground] = useState(true)
  const [error, setError] = useState("")
  const [createError, setCreateError] = useState("")

  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    setError("")
    setCreateError("")
    setImage(null)
    setPreview("")

    if (!file) return

    if (!file.type.startsWith("image/") || file.size === 0) {
      setError("Choose a valid image file.")
      event.target.value = ""
      return
    }

    if (file.size > maxImageSize) {
      setError("Your image must be 10 MB or smaller.")
      event.target.value = ""
      return
    }

    setImage(file)
    setPreview(URL.createObjectURL(file))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isCreating) return
        if (!nextOpen) {
          setImage(null)
          setPreview("")
          setError("")
          setCreateError("")
          // setRemoveBackground(true)
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader className="pr-8">
          <DialogTitle>New creation</DialogTitle>
          <DialogDescription>
            Background removal costs {backgroundCredits} credits per attempt, even if it fails.
            Model generation costs extra.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-6"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!image || error || isCreating) return

            setCreateError("")
            try {
              const workspaceId = await create(image)
              setImage(null)
              setPreview("")
              setError("")
              onOpenChange(false)
              router.push(`/workspace/${workspaceId}`)
            } catch (cause) {
              setCreateError(cause instanceof Error ? cause.message : "Unable to create workspace. Please try again.")
            }
          }}
        >
          <FieldGroup>
            <Field data-invalid={!!error} data-disabled={isCreating}>
              <FieldLabel htmlFor={`${id}-image`}>Image</FieldLabel>
              <Input
                className="peer sr-only"
                id={`${id}-image`}
                type="file"
                accept="image/*"
                disabled={isCreating}
                onChange={selectImage}
                aria-invalid={!!error}
                aria-describedby={`${id}-image-help${error ? ` ${id}-image-error` : ""}`}
              />
              <label
                htmlFor={`${id}-image`}
                className="relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border-2 border-dotted border-border bg-muted/30 text-muted-foreground transition-colors peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/30 peer-aria-invalid:border-destructive hover:bg-muted/60"
              >
                {preview ? (
                  <>
                    <Image
                      src={preview}
                      alt={image?.name ?? "Selected image"}
                      fill
                      unoptimized
                      sizes="(max-width: 448px) calc(100vw - 5rem), 400px"
                      className="object-contain p-3"
                    />
                    <span className="sr-only">Choose a different image</span>
                  </>
                ) : (
                  <>
                    <Upload className="size-10" aria-hidden="true" />
                    <span>Click to select an image</span>
                  </>
                )}
              </label>
              <FieldDescription id={`${id}-image-help`}>
                {image
                  ? "Click the preview to choose a different image."
                  : "Select one image, up to 10 MB."}
              </FieldDescription>
              {error && (
                <FieldError id={`${id}-image-error`}>{error}</FieldError>
              )}
            </Field>
            {/* <Field orientation="horizontal">
              <FieldLabel htmlFor={`${id}-background`}>
                Remove background (recommended)
              </FieldLabel>
              <Switch
                id={`${id}-background`}
                nativeButton
                render={<button type="button" />}
                checked={removeBackground}
                onCheckedChange={setRemoveBackground}
              />
            </Field> */}
          </FieldGroup>
          {createError && <FieldError>{createError}</FieldError>}
          <DialogFooter>
            <Button
              type="submit"
              size="lg"
              disabled={!image || !!error || isCreating}
            >
              {isCreating ? "Creating…" : `Start creation · ${backgroundCredits} credits`}
              {isCreating ? (
                <LoaderCircle
                  data-icon="inline-end"
                  aria-hidden="true"
                  className="animate-spin"
                />
              ) : (
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
