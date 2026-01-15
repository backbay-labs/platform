export default function MissionLoading() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#03060b] text-white">
      {/* Background gradient skeleton */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.08),transparent_35%),radial-gradient(circle_at_70%_60%,rgba(244,63,94,0.08),transparent_40%)] opacity-60" />
      
      {/* Center content skeleton */}
      <div className="relative z-10 flex min-h-screen flex-col items-center justify-center py-10 px-6">
        <div className="flex flex-col items-center gap-6 max-w-4xl w-full">
          {/* Phase indicator skeleton */}
          <div className="h-4 w-20 rounded bg-cyan-neon/10 animate-pulse" />
          
          {/* Runway skeleton */}
          <div className="w-full max-w-4xl h-3 rounded-full bg-white/5 animate-pulse" />
          
          {/* Phase mantra skeleton */}
          <div className="h-5 w-64 rounded bg-white/5 animate-pulse" />
          
          {/* Progress text skeleton */}
          <div className="h-4 w-32 rounded bg-white/5 animate-pulse" />
        </div>
      </div>

      {/* Footer skeleton */}
      <div className="fixed bottom-10 left-1/2 -translate-x-1/2 w-full max-w-4xl px-6">
        <div className="rounded-3xl border border-white/10 bg-black/40 p-4 space-y-4">
          {/* Chat input skeleton */}
          <div className="h-14 w-full rounded-2xl bg-white/5 animate-pulse" />
          
          {/* Action buttons skeleton */}
          <div className="flex items-center gap-3">
            <div className="h-10 w-28 rounded-full bg-cyan-neon/10 animate-pulse" />
            <div className="h-10 w-24 rounded-full bg-white/5 animate-pulse" />
            <div className="h-10 w-20 rounded-full bg-white/5 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}

