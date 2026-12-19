import { SignIn, SignUp } from "@clerk/nextjs"
import { LoaderCircle } from "lucide-react"
import { Suspense } from "react"

import { AuthShowcase } from "@/components/auth/auth-showcase"

function AuthSpinner() {
  return (
    <div role="status" className="flex justify-center py-12">
      <LoaderCircle aria-hidden="true" className="size-6 animate-spin text-muted-foreground motion-reduce:animate-none" />
      <span className="sr-only">Loading authentication</span>
    </div>
  )
}

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  return (
    <main className="grid h-dvh grid-rows-[minmax(0,1fr)] md:grid-cols-2">
      <AuthShowcase />
      <div className="flex min-h-0 overflow-y-auto px-6 py-8 sm:px-10">
        <section
          aria-labelledby="auth-heading"
          className="m-auto flex w-full max-w-[400px] shrink-0 flex-col gap-7"
        >

          <Suspense fallback={<AuthSpinner />}>
            {mode === "sign-in" ? (
              <SignIn
                fallback={<AuthSpinner />}
                routing="path"
                path="/sign-in"
                signUpUrl="/sign-up"
                fallbackRedirectUrl="/home"
                signUpFallbackRedirectUrl="/home"
              />
            ) : (
              <SignUp
                fallback={<AuthSpinner />}
                routing="path"
                path="/sign-up"
                signInUrl="/sign-in"
                fallbackRedirectUrl="/home"
                signInFallbackRedirectUrl="/home"
              />
            )}
          </Suspense>
        </section>
      </div>
    </main>
  )
}
