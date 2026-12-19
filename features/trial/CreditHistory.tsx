"use client"

import { usePaginatedQuery } from "convex/react"
import { Box, Gift, History, ImageMinus, LockKeyhole, Ticket, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

const events = {
  welcome: { title: "Welcome credits", icon: Gift },
  promo: { title: "Promo code redeemed", icon: Ticket },
  background: { title: "Background removal attempt", icon: ImageMinus },
  reserve: { title: "Generation reserved", icon: LockKeyhole },
  charge: { title: "Model completed", icon: Box },
  release: { title: "Reservation released", icon: Undo2 },
}
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
})
const pageSize = 8

export function CreditHistory({
  versions,
}: {
  versions: Map<Id<"creditBalances">, number>
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.credits.history,
    {},
    { initialNumItems: pageSize }
  )
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2 className="flex items-center gap-2">
            <History className="size-4" aria-hidden="true" />
            Transaction history
          </h2>
        </CardTitle>
        <CardDescription>
          Reserved credits are charged only when a model is ready.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {status === "LoadingFirstPage" ? (
          <p role="status">Loading transactions…</p>
        ) : results.length === 0 ? (
          <p className="text-muted-foreground">No credit transactions yet.</p>
        ) : (
          <ol className="divide-y">
            {results.map((entry) => {
              const { title, icon: Icon } = events[entry.kind]
              const version = versions.get(entry.balanceId)
              const net = entry.availableDelta + entry.reservedDelta
              const amount =
                net === 0
                  ? `${Math.abs(entry.reservedDelta).toLocaleString()} ${entry.kind === "reserve" ? "held" : "returned"}`
                  : `${net > 0 ? "+" : ""}${net.toLocaleString()}`
              return (
                <li
                  key={entry._id}
                  className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="grid min-w-0 flex-1 gap-1">
                    <span className="font-medium">{title}</span>
                    <span className="text-xs text-muted-foreground">
                      <time
                        dateTime={new Date(entry._creationTime).toISOString()}
                      >
                        {date.format(entry._creationTime)}
                      </time>
                      {version && ` · v${version}`}
                    </span>
                  </div>
                  <span className="text-right font-medium tabular-nums">
                    {amount}
                    <span className="sr-only"> credits</span>
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <CardFooter>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={status === "LoadingMore"}
            onClick={() => loadMore(pageSize)}
          >
            {status === "LoadingMore" ? "Loading…" : "Show older transactions"}
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}
