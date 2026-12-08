export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-neutral-50 flex">
      <aside className="hidden w-64 shrink-0 border-r border-neutral-200 bg-white p-4 lg:block">
        <div className="space-y-6 animate-pulse">
          <div className="h-8 w-36 rounded-lg bg-neutral-200" />
          <div className="space-y-2">
            <div className="h-10 w-full rounded-lg bg-neutral-200" />
            <div className="h-10 w-full rounded-lg bg-neutral-100" />
          </div>
          <div className="space-y-2 pt-2">
            <div className="h-9 w-full rounded-lg bg-neutral-100" />
            <div className="h-9 w-full rounded-lg bg-neutral-100" />
            <div className="h-9 w-full rounded-lg bg-neutral-100" />
          </div>
        </div>
      </aside>
      <div className="flex-1">
        <div className="h-16 border-b border-neutral-200 bg-white px-6 flex items-center gap-3">
          <div className="h-10 flex-1 rounded-lg bg-neutral-100 animate-pulse" />
          <div className="h-10 w-36 rounded-lg bg-neutral-100 animate-pulse" />
        </div>
        <div className="mx-auto max-w-6xl px-6 py-8 space-y-6 animate-pulse">
          <div className="h-7 w-44 rounded-lg bg-neutral-200" />
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-4">
            <div className="h-12 rounded-xl bg-neutral-100" />
            <div className="h-12 rounded-xl bg-neutral-100" />
            <div className="h-12 rounded-xl bg-neutral-100" />
          </div>
        </div>
      </div>
    </div>
  );
}
