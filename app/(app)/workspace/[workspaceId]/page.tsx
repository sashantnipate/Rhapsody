import { notFound } from "next/navigation"

import type { Id } from "@/convex/_generated/dataModel"
import WorkspaceSidebar from "@/features/workspace/components/WorkspaceSidebar"

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params

  // Reject malformed IDs before mounting the sidebar and starting its query.
  // Convex still validates the table, document existence, and ownership.
  if (!/^[0-9a-hjkmnp-tv-z]{31,37}$/.test(workspaceId)) {
    notFound()
  }

  return (
    <main className="flex h-[calc(100dvh-3.5rem)] min-h-0 min-w-0 flex-none flex-col overflow-hidden md:h-dvh md:flex-row">
      <WorkspaceSidebar
        key={workspaceId}
        workspaceId={workspaceId as Id<"workspaces">}
      />
      <section
        aria-label="3D preview"
        className="hidden min-w-0 flex-1 bg-muted/20 md:block"
      />
    </main>
  )
}
