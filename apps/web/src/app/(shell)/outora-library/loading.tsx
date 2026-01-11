export default function OutoraLibraryLoading() {
  return (
    <div className="min-h-screen w-full pl-[60px] py-8 px-6">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header skeleton */}
        <div className="space-y-2">
          <div className="h-8 w-48 rounded bg-teal-500/10 animate-pulse" />
          <div className="h-4 w-80 rounded bg-white/5 animate-pulse" />
        </div>

        {/* Content grid skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-teal-500/10 bg-teal-500/5 p-6 space-y-4"
            >
              <div className="h-6 w-32 rounded bg-teal-500/10 animate-pulse" />
              <div className="h-4 w-full rounded bg-white/5 animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

