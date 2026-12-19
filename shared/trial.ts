import type { Doc, Id } from "../convex/_generated/dataModel"

export const backgroundCredits = 2

export const presets = [
  { name: "Draft", resolution: 512, textureSize: 1024 },
  { name: "Standard", resolution: 1024, textureSize: 2048 },
  { name: "High Quality", resolution: 1536, textureSize: 4096 },
] as const

export type Quote = {
  fundingBalanceId: Id<"creditBalances">
  pricingVersionId: Id<"generationPricingVersions">
  quotedCredits: number
}
type Version = Doc<"generationPricingVersions">
type Wallet = {
  active: Version
  balances: { balance: Doc<"creditBalances">; pricing: Version }[]
}

export function availableTotal(wallet: Wallet) {
  return wallet.balances.reduce(
    (total, { balance }) => total + BigInt(balance.availableCredits),
    BigInt(0)
  ).toLocaleString()
}

// Spend small remainders first, then prefer newer credits. Avoid making a
// usable balance fall below its cheapest model when another one can pay.
export function backgroundFunding(wallet: Wallet) {
  const options = wallet.balances
    .filter(({ balance }) => balance.availableCredits >= backgroundCredits)
    .map(({ balance, pricing }) => {
      const minimum = Math.min(
        ...Object.values(pricing.pricesByResolution).flatMap(row => Object.values(row))
      )
      const available = balance.availableCredits
      const priority = available < minimum ? 0 : available - backgroundCredits >= minimum ? 1 : 2
      return { balance, version: pricing.version, priority }
    })
  return options.sort((a, b) => a.priority - b.priority || b.version - a.version)[0]?.balance
}

export function price(
  pricing: Version,
  resolution: number,
  textureSize: number
) {
  const rows = pricing.pricesByResolution
  const row = rows[`r${resolution}` as keyof typeof rows]
  return row[`t${textureSize}` as keyof typeof row]
}

export function quote(wallet: Wallet, resolution: number, textureSize: number) {
  const options = wallet.balances
    .map(({ balance, pricing }) => {
      const charge = price(pricing, resolution, textureSize)
      return {
        balance,
        pricing,
        charge,
        shortfall: Math.max(0, charge - balance.availableCredits),
      }
    })
    .sort(
      (a, b) =>
        a.shortfall - b.shortfall ||
        a.charge - b.charge ||
        a.pricing.version - b.pricing.version
    )
  const best = options[0]
  const charge = best?.charge ?? price(wallet.active, resolution, textureSize)
  const accepted: Quote | null =
    best && !best.shortfall
      ? {
          fundingBalanceId: best.balance._id,
          pricingVersionId: best.pricing._id,
          quotedCredits: charge,
        }
      : null
  return {
    accepted,
    charge,
    shortfall: best?.shortfall ?? charge,
    original: !!accepted && accepted.pricingVersionId !== wallet.active._id,
  }
}
