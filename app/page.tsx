import { UserButton } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { Suspense } from "react"

import { UserData } from "@/components/auth/user-data"
import { Button } from "@/components/ui/button"

export default function Page() {
  return (
    <Suspense>
      <AuthenticatedHome />
    </Suspense>
  )
}

async function AuthenticatedHome() {
  await auth.protect()
  return (
    <div className="flex min-h-svh flex-col gap-8 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <span className="font-medium">Rhapsody</span>
        <UserButton />
      </header>
      <main className="flex max-w-md min-w-0 flex-col gap-4 text-sm leading-loose">
        <UserData />
        <div>
          <h1 className="font-medium">Project ready!</h1>
          <p>You may now add components and start building.</p>
          <p>We&apos;ve already added the button component for you.</p>
          <Button className="mt-2">Button</Button>
        </div>
        <div className="font-mono text-xs text-muted-foreground">
          (Press <kbd>d</kbd> to toggle dark mode)
        </div>
      </main>
    </div>
  )
}
