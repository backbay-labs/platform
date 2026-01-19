export default function ShellLoading() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        {/* Pulsing logo */}
        <div className="h-8 w-8 rounded-full border border-cyan-neon/30 bg-cyan-neon/15 shadow-[0_0_20px_rgba(34,211,238,0.4)] animate-pulse" />
        
        {/* Loading text */}
        <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-cyan-neon/50 animate-pulse">
          Loading...
        </div>
      </div>
    </div>
  );
}

