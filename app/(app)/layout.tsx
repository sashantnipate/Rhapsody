import { Show } from "@clerk/nextjs"

import AppHeader from "@/features/layout/Component/AppHeader"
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
      <div className="flex min-w-0 flex-1 flex-col">
        <Show when="signed-in">
          <AppHeader />
        </Show>
        {children}
      </div>
    </div>
  )
}
