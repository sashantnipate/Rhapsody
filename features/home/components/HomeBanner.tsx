"use client"

import { ArrowRight, BoxDashed, Download, ImagePlus } from "lucide-react"
import { useState, type CSSProperties } from "react"

import { Button } from "@/components/ui/button"
import CreateDialog from "@/features/workspace/components/CreateDialog"

const creationSteps = [
  {
    label: "Upload image",
    description: "Pick your starting image",
    icon: ImagePlus,
  },
  {
    label: "Generate 3D",
    description: "Turn your idea into a model",
    icon: BoxDashed,
  },
  {
    label: "Download",
    description: "Your asset, ready to use",
    icon: Download,
  },
] as const

export default function HomeBanner() {
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <>
      <section
        aria-labelledby="home-banner-title"
        className="grid min-h-50 items-center gap-8 rounded-xl bg-primary/50 px-6 py-6 text-foreground sm:grid-cols-[minmax(0,1fr)_auto] sm:px-7 xl:grid-cols-[auto_minmax(0,1fr)_auto]"
      >
        <div className="flex flex-col items-start gap-3">
          <h1
            id="home-banner-title"
            className="text-2xl leading-tight font-semibold sm:text-[28px]"
          >
            Give your ideas
            <br />a new dimension.
          </h1>
          <p className="text-sm">Transform any image into a 3D asset.</p>
          <Button
            type="button"
            size="lg"
            onClick={() => setCreateOpen(true)}
            className="mt-2 h-10 min-w-40 cursor-pointer rounded-md"
            style={
              {
                "--primary": "var(--foreground)",
                "--primary-foreground": "var(--background)",
              } as CSSProperties
            }
          >
            Start creating
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        </div>
        <ol
          aria-label="From image to 3D in three steps"
          className="grid grid-cols-3 gap-4 sm:col-span-2 sm:row-start-2 xl:col-span-1 xl:col-start-2 xl:row-start-1"
        >
          {creationSteps.map(({ label, description, icon: Icon }, index) => (
            <li
              key={label}
              className="relative flex min-w-0 flex-col items-center gap-3 text-center"
            >
              <div className="flex size-16 items-center justify-center rounded-2xl border border-foreground/10 bg-background/60">
                <Icon aria-hidden="true" strokeWidth={1.5} className="size-8" />
              </div>
              {index < creationSteps.length - 1 && (
                <ArrowRight
                  aria-hidden="true"
                  className="absolute top-6 -right-4 size-4 text-foreground/40"
                />
              )}
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-foreground/60">
                  0{index + 1}
                </span>
                <p className="text-sm font-semibold">{label}</p>
                <p className="hidden text-xs leading-relaxed text-foreground/70 sm:block">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <div
          aria-hidden="true"
          className="justify-self-center sm:col-start-2 sm:row-start-1 xl:col-start-3"
        >
          <div className="animate-spin [animation-duration:20s] motion-reduce:animate-none">
            <BoxDashed
              strokeWidth={1}
              className="size-37 shrink-0 text-foreground/70"
            />
          </div>
        </div>
      </section>
      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  )
}
