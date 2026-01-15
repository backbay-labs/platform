import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import type { Person, Pod } from "./types";

interface ConduitPodCardProps {
  pod: Pod;
  members: Person[];
  isSelected: boolean;
  isDimmed: boolean;
  onClick: () => void;
}

export function ConduitPodCard({
  pod,
  members,
  isSelected,
  isDimmed,
  onClick,
}: ConduitPodCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{
        opacity: isDimmed ? 0.3 : 1,
        scale: 1,
        borderColor: isSelected
          ? "rgba(34, 211, 238, 0.8)"
          : "rgba(34, 211, 238, 0.15)",
        boxShadow: isSelected
          ? "0 0 20px rgba(34, 211, 238, 0.25)"
          : "0 4px 12px rgba(0, 0, 0, 0.2)",
      }}
      whileHover={{
        scale: isDimmed ? 1 : 1.02,
        borderColor: isDimmed
          ? "rgba(34, 211, 238, 0.15)"
          : "rgba(34, 211, 238, 0.5)",
      }}
      onClick={onClick}
      className={cn(
        "relative flex h-40 w-full cursor-pointer flex-col justify-between rounded-xl border bg-[#0C1117]/80 p-5 backdrop-blur-md transition-colors",
        isDimmed && "cursor-not-allowed grayscale"
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <span
            className={cn(
              "mb-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider",
              pod.type === "mission" && "bg-cyan-neon/10 text-cyan-neon",
              pod.type === "syndicate" && "bg-purple-500/10 text-purple-400",
              pod.type === "quiet" && "bg-slate-700/30 text-slate-400"
            )}
          >
            {pod.type}
          </span>
          <h3 className="font-display text-lg font-semibold text-white">
            {pod.name}
          </h3>
        </div>
        {/* Activity Indicator */}
        <div className="flex gap-0.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={cn(
                "h-1 w-3 rounded-full",
                i <= Math.ceil(pod.activityLevel * 3)
                  ? "bg-cyan-neon shadow-[0_0_5px_rgba(34,211,238,0.5)]"
                  : "bg-slate-800"
              )}
            />
          ))}
        </div>
      </div>

      {/* Footer / Members */}
      <div className="flex items-center justify-between">
        <div className="flex -space-x-2">
          {members.slice(0, 4).map((member) => (
            <div
              key={member.id}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0C1117] bg-slate-800 text-[10px] font-bold text-slate-300"
              title={member.name}
            >
              {member.name.slice(0, 2).toUpperCase()}
            </div>
          ))}
          {members.length > 4 && (
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#0C1117] bg-slate-800 text-[10px] text-slate-400">
              +{members.length - 4}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
