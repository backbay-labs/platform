export default function CommsLoading() {
  return (
    <div className="flex h-screen w-full overflow-hidden text-white pl-[60px]">
      {/* Left Rail Skeleton */}
      <div className="w-[220px] flex-shrink-0 border-r border-white/5 bg-black/20 p-4">
        <div className="space-y-4">
          <div className="h-6 w-24 rounded bg-white/5 animate-pulse" />
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-white/5 animate-pulse" />
              <div className="h-4 w-20 rounded bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>
      </div>

      {/* Center Map Skeleton */}
      <div className="flex-1 flex items-center justify-center">
        <div className="w-[400px] h-[400px] rounded-full border border-white/10 bg-white/5 animate-pulse" />
      </div>

      {/* Right Detail Panel Skeleton */}
      <div className="w-[320px] flex-shrink-0 border-l border-white/5 bg-black/20 p-4">
        <div className="space-y-4">
          <div className="h-8 w-full rounded bg-white/5 animate-pulse" />
          <div className="h-32 w-full rounded-lg bg-white/5 animate-pulse" />
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-12 w-full rounded bg-white/5 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

