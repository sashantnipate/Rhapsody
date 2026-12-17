import { fetchAction } from "convex/nextjs"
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

  return (
    <main className="flex h-dvh min-h-0 flex-col bg-muted/20">
      <header className="border-b bg-background px-5 py-4">
        <h1 className="text-sm font-medium">Shared 3D model</h1>
      </header>
      <SharedModelViewer url={`/share/${encodeURIComponent(token)}/model`} />
    </main>
  )
}
