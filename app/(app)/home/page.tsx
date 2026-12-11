import HomeBanner from "@/features/home/components/HomeBanner"
import RecentCreations from "@/features/home/components/RecentCreations"

export default function HomePage() {
  return (
    <main className="flex flex-col gap-8 p-3 sm:p-6">
      <HomeBanner />
      <RecentCreations />
    </main>
  )
}
