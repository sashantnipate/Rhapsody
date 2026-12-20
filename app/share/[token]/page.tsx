import { fetchAction } from "convex/nextjs"
import { ArrowUpRight } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { api } from "@/convex/_generated/api"
import SharedModelViewer from "@/features/workspace/components/SharedModelViewer"

export const metadata: Metadata = {
  title: "Shared model | Rhapsody",
  description: "View a shared 3D model on Rhapsody.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function SharedModelPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const model = await fetchAction(api.modelShares.resolve, { token })
  if (!model) notFound()
  const sharePath = `/share/${encodeURIComponent(token)}`

  return (
    <main className="flex h-dvh min-h-0 flex-col bg-muted/20">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-3">
        <h1 className="text-sm font-medium">Shared 3D model</h1>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
        >
          Built with Rhapsody
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </a>
      </header>
      <SharedModelViewer url={`${sharePath}/model`} thumbnailUrl={`${sharePath}/image`} />
    </main>
  )
}
