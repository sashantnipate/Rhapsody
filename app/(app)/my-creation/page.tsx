import RecentCreations from "@/features/home/components/RecentCreations"

export default function MyCreationPage() {
  return (
    <main className="flex flex-col gap-8 p-3 sm:p-6">
      <RecentCreations title="My Creation" searchable />
    </main>
  )
}
