export default function DocumentLoading() {
  return (
    <div className="min-h-screen bg-neutral-100/70 flex flex-col">
      <div className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-neutral-200" />
            <div className="h-6 w-52 rounded-md bg-neutral-200" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-7 w-20 rounded-full bg-neutral-100" />
            <div className="h-8 w-20 rounded-lg bg-neutral-200" />
          </div>
        </div>
        <div className="border-t border-neutral-100 px-4 py-2.5">
          <div className="mx-auto h-7 max-w-6xl rounded-md bg-neutral-100 animate-pulse" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="min-h-[70vh] rounded-2xl border border-neutral-200 bg-white p-10 space-y-4 animate-pulse">
          <div className="h-8 w-2/3 rounded-md bg-neutral-200" />
          <div className="h-4 w-full rounded-md bg-neutral-100" />
          <div className="h-4 w-5/6 rounded-md bg-neutral-100" />
          <div className="h-4 w-4/6 rounded-md bg-neutral-100" />
        </div>
      </div>
    </div>
  );
}
