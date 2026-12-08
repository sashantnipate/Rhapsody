"use client"

import { useState, type FormEvent } from "react"

import { AuthShowcase } from "@/components/auth/auth-showcase"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export default function SignInPage() {
  const [message, setMessage] = useState("")

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage("Sign-in is not available yet.")
  }

  return (
    <main className="grid h-dvh grid-rows-[minmax(0,1fr)] md:grid-cols-2">
      <AuthShowcase />
      <div className="flex min-h-0 overflow-y-auto px-6 py-8 sm:px-10">
        <section
          aria-labelledby="sign-in-heading"
          className="m-auto flex w-full max-w-[400px] shrink-0 flex-col gap-7"
        >
          <header className="flex flex-col gap-3">
            <h1
              id="sign-in-heading"
              className="text-3xl font-normal tracking-tight"
            >
              Welcome to Rhapsody
            </h1>
            <p className="text-sm text-muted-foreground">
              Log in or create your account.
            </p>
          </header>

          <Button
            type="button"
            variant="outline"
            className="h-12 w-full gap-3 text-base font-medium"
            onClick={() => setMessage("Google sign-in is not available yet.")}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              aria-hidden="true"
              data-icon="inline-start"
            >
              <path
                fill="#4285F4"
                d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.81-1.76-5.6-4.12H3.06v2.59A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.4 13.92a6 6 0 0 1 0-3.84V7.49H3.06a10 10 0 0 0 0 9.02l3.34-2.59Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.96c1.47 0 2.79.51 3.82 1.51l2.86-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.49l3.34 2.59A5.99 5.99 0 0 1 12 5.96Z"
              />
            </svg>
            Continue with Google
          </Button>

          <FieldSeparator>OR</FieldSeparator>

          <form onSubmit={handleSubmit}>
            <FieldGroup className="gap-5">
              <Field className="gap-2">
                <FieldLabel htmlFor="email">Email address</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="Email address"
                  className="h-12 border-border bg-background px-3.5 text-base md:text-base"
                  required
                />
              </Field>
              <Field className="gap-2">
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Password"
                  className="h-12 border-border bg-background px-3.5 text-base md:text-base"
                  required
                />
              </Field>
              <Field>
                <Button
                  type="submit"
                  className="h-12 w-full text-base font-medium"
                >
                  Continue
                </Button>
              </Field>
            </FieldGroup>
          </form>

          {message && (
            <Alert role="status">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}
          <p className="text-center text-xs leading-6 text-muted-foreground">
            By continuing, you agree to our{" "}
            <span className="text-foreground">Terms of Service</span> and{" "}
            <span className="text-foreground">Privacy Policy</span>.
          </p>
        </section>
      </div>
    </main>
  )
}
