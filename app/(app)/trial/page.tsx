"use client"

import { useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import { useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { api } from "@/convex/_generated/api"
import {
  TrialControls,
  TrialUnavailable,
  useTrialStatus,
} from "@/features/trial/TrialControls"
import {
  defaultGenerationSettings,
  generationSettingsError,
  type GenerationSettings,
} from "@/shared/generation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { CreditHistory } from "@/features/trial/CreditHistory"
import { availableTotal, backgroundCredits, price, quote } from "@/shared/trial"

function Trial() {
  const { account, unavailable } = useTrialStatus()
  const redeem = useMutation(api.promoCodes.redeem)
  const params = useSearchParams()
  const [settings, setSettings] = useState(() => {
    const pair = {
      ...defaultGenerationSettings,
      resolution: Number(
        params.get("resolution")
      ) as GenerationSettings["resolution"],
      textureSize: Number(params.get("texture")),
    }
    return generationSettingsError(pair) ? defaultGenerationSettings : pair
  })
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)
  if (unavailable) return <TrialUnavailable />
  if (!account) return <p>Loading balances…</p>
  const { resolution, textureSize } = settings
  const rate = quote(account, resolution, textureSize)
  const versions = new Map(
    account.balances.map(({ balance, pricing }) => [
      balance._id,
      pricing.version,
    ])
  )
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="grid min-w-0 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Available credits</h2>
            </CardTitle>
            <p className="text-4xl font-semibold tabular-nums">
              {availableTotal(account)}
            </p>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Separator />
            <form
              className="grid gap-2"
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                const code = String(new FormData(form).get("code") ?? "")
                setSaving(true)
                setMessage("")
                try {
                  const credits = await redeem({ code })
                  setMessage(`Added ${credits} credits.`)
                  form.reset()
                } catch (error) {
                  setMessage(
                    error instanceof ConvexError &&
                      typeof error.data === "string"
                      ? error.data
                      : "Unable to redeem. Try again."
                  )
                } finally {
                  setSaving(false)
                }
              }}
            >
              <Field className="gap-2">
                <FieldLabel htmlFor="promo-code">Promo code</FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="promo-code"
                    name="code"
                    placeholder="Enter a code"
                    required
                    autoComplete="off"
                    readOnly={saving}
                  />
                  <Button type="submit" disabled={saving}>
                    {saving ? "Redeeming…" : "Redeem"}
                  </Button>
                </div>
                <FieldDescription>
                  New credits use version {account.active.version} pricing.
                </FieldDescription>
              </Field>
              {message && <p role="status">{message}</p>}
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Generation cost</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5">
            <TrialControls settings={settings} onChange={setSettings} />
            <div aria-live="polite" className="grid gap-2">
              <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
                <span>Per model</span>
                <strong className="text-lg font-semibold tabular-nums">
                  {rate.charge} credits
                </strong>
              </div>
              {rate.original && <p>Uses your original rate.</p>}
              <p className="text-xs text-muted-foreground">
                Each new workspace costs {backgroundCredits} credits for background removal,
                including failed attempts. Generating again in the same workspace
                only costs the model price.
              </p>
              {rate.shortfall > 0 && (
                <p className="text-muted-foreground">
                  You’re at least {rate.shortfall} credits short. One balance
                  must cover the full cost.
                </p>
              )}
            </div>
            <Separator />
            <section className="grid gap-3">
              <h3 className="font-medium">Balances by pricing version</h3>
              {!account.balances.length && <p>No credits issued yet.</p>}
              {account.balances.map(({ balance, pricing }) => (
                <div
                  key={balance._id}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="break-words">
                      v{pricing.version} · {pricing.label}
                      {rate.accepted?.fundingBalanceId === balance._id &&
                        " · Selected"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {balance.availableCredits.toLocaleString()} available ·{" "}
                      {balance.reservedCredits.toLocaleString()} reserved
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums">
                    {price(pricing, resolution, textureSize)} / model
                  </span>
                </div>
              ))}
              {!account.balances.some(
                ({ pricing }) => pricing._id === account.active._id
              ) && (
                <p className="text-xs text-muted-foreground">
                  New credits cover this selection at{" "}
                  {price(account.active, resolution, textureSize)} credits per
                  model.
                </p>
              )}
            </section>
          </CardContent>
        </Card>
      </div>
      <CreditHistory key={account.clerkId} versions={versions} />
    </div>
  )
}

export default function TrialPage() {
  return (
    <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Trial credits</h1>
      <Suspense fallback={<p>Loading trial…</p>}>
        <Trial />
      </Suspense>
    </main>
  )
}
