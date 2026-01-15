import { cn } from "@/lib/utils";
import type { FocusTag, LevelTag, ModeTag } from "@/types/co-conspirators";
import { Search } from "lucide-react";

interface CoConspiratorsFilterRailProps {
  mode: "featured" | "foryou" | "all" | "application";
  setMode: (mode: "featured" | "foryou" | "all" | "application") => void;
  selectedFocus: FocusTag[];
  setSelectedFocus: (tags: FocusTag[]) => void;
  selectedFormats: ModeTag[];
  setSelectedFormats: (tags: ModeTag[]) => void;
  selectedLevels: LevelTag[];
  setSelectedLevels: (tags: LevelTag[]) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

const FOCUS_TAGS: FocusTag[] = [
  "MCAT",
  "Med school",
  "Infra / SWE",
  "Deep Work",
  "ADHD",
  "Career",
  "Writing",
];

const FORMAT_TAGS: ModeTag[] = [
  "Mission author",
  "Group runs",
  "1:1 mentor",
  "Office hours", // Assuming this is valid based on user spec "Office hours" mapped to ModeTag
];

const LEVEL_TAGS: LevelTag[] = ["Student", "Early career", "Senior / lead"];

export function CoConspiratorsFilterRail({
  mode,
  setMode,
  selectedFocus,
  setSelectedFocus,
  selectedFormats,
  setSelectedFormats,
  selectedLevels,
  setSelectedLevels,
  searchQuery,
  setSearchQuery,
}: CoConspiratorsFilterRailProps) {
  const toggleTag = <T extends string>(
    tag: T,
    selected: T[],
    setSelected: (tags: T[]) => void
  ) => {
    if (selected.includes(tag)) {
      setSelected(selected.filter((t) => t !== tag));
    } else {
      setSelected([...selected, tag]);
    }
  };

  return (
    <div className="flex h-full w-[320px] flex-col gap-6 border-r border-cyan-neon/20 bg-[#05080f]/95 p-6 backdrop-blur-xl">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="font-display text-xl font-bold tracking-tight text-white">
          Co-Conspirators
        </h1>
        <p className="text-xs font-medium text-slate-400">
          Borrow a brain for what you’re working on.
        </p>
      </div>

      {/* Mode Toggle */}
      <div className="flex rounded-lg border border-white/10 bg-black/40 p-1">
        {(["featured", "foryou", "all"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              "flex-1 rounded-md py-1.5 text-xs font-medium uppercase tracking-wider transition-all",
              mode === m
                ? "bg-cyan-neon/20 text-cyan-neon shadow-[0_0_10px_rgba(34,211,238,0.2)]"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            {m === "foryou" ? "For You" : m}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by name, tag, or call sign…"
          className="w-full rounded-lg border border-white/10 bg-black/40 py-2 pl-9 pr-4 text-xs text-white placeholder-slate-600 focus:border-cyan-neon/50 focus:outline-none focus:ring-1 focus:ring-cyan-neon/50"
        />
      </div>

      {/* Filters */}
      <div className="flex-1 space-y-6 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/10">
        {/* Focus Section */}
        <div className="space-y-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Focus
          </h3>
          <div className="flex flex-wrap gap-2">
            {FOCUS_TAGS.map((tag) => (
              <button
                key={tag}
                onClick={() => toggleTag(tag, selectedFocus, setSelectedFocus)}
                className={cn(
                  "rounded-full px-3 py-1 text-[10px] font-medium transition-all border",
                  selectedFocus.includes(tag)
                    ? "border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.15)]"
                    : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20 hover:text-slate-200"
                )}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Formats Section */}
        <div className="space-y-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Formats
          </h3>
          <div className="flex flex-wrap gap-2">
            {FORMAT_TAGS.map((tag) => (
              <button
                key={tag}
                onClick={() =>
                  toggleTag(tag, selectedFormats, setSelectedFormats)
                }
                className={cn(
                  "rounded-full px-3 py-1 text-[10px] font-medium transition-all border",
                  selectedFormats.includes(tag)
                    ? "border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.15)]"
                    : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20 hover:text-slate-200"
                )}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Level Section */}
        <div className="space-y-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Level
          </h3>
          <div className="flex flex-wrap gap-2">
            {LEVEL_TAGS.map((tag) => (
              <button
                key={tag}
                onClick={() =>
                  toggleTag(tag, selectedLevels, setSelectedLevels)
                }
                className={cn(
                  "rounded-full px-3 py-1 text-[10px] font-medium transition-all border",
                  selectedLevels.includes(tag)
                    ? "border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.15)]"
                    : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20 hover:text-slate-200"
                )}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="mt-auto border-t border-white/10 pt-4">
        <button
          onClick={() => setMode("application")}
          className="group flex w-full items-center justify-between rounded-lg border border-dashed border-cyan-neon/30 bg-cyan-neon/5 p-3 transition-all hover:border-cyan-neon/60 hover:bg-cyan-neon/10"
        >
          <div className="flex flex-col items-start">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-cyan-neon">
              Join the Conspiracy
            </span>
            <span className="text-[10px] text-slate-400 group-hover:text-slate-300">
              Apply to become a co-conspirator
            </span>
          </div>
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-neon/10 text-cyan-neon transition-transform group-hover:translate-x-1">
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </div>
        </button>
      </div>
    </div>
  );
}

