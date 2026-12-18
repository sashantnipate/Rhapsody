export default function SharedModelNotFound() {
  return (
    <main className="grid min-h-dvh place-content-center gap-2 px-6 text-center">
      <h1 className="text-xl font-medium">Share link unavailable</h1>
      <p className="text-sm text-muted-foreground">
        This link may have expired or been revoked.
      </p>
    </main>
  )
}
