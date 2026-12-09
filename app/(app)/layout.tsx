import { Show } from "@clerk/nextjs"

import Sidebar from "@/features/layout/Component/Sidebar"

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-dvh">
      <Show when="signed-in">
        <Sidebar />
      </Show>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
