import { cn } from "@/lib/utils";
import { Shield } from "lucide-react";

interface ShieldPlaqueProps {
  isShielded: boolean;
  onClick: () => void;
}

export function ShieldPlaque({ isShielded, onClick }: ShieldPlaqueProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "group relative flex items-center gap-3 rounded-full border px-4 py-1.5 transition-all",
        isShielded
          ? "border-cyan-neon/40 bg-cyan-neon/10 shadow-[0_0_15px_rgba(34,211,238,0.2)]"
          : "border-slate-700 bg-slate-900/50 hover:border-cyan-neon/30"
      )}
    >
      <Shield
        className={cn(
          "h-3.5 w-3.5 transition-colors",
          isShielded ? "text-cyan-neon fill-cyan-neon/20" : "text-slate-400 group-hover:text-cyan-neon/70"
        )}
      />
      <span
        className={cn(
          "text-[10px] font-mono uppercase tracking-[0.15em] transition-colors",
          isShielded ? "text-cyan-neon" : "text-slate-400 group-hover:text-cyan-neon/70"
        )}
      >
        Cognitive Drift Shield: {isShielded ? "Active" : "Standby"}
      </span>
    </button>
  );
}
