"use client";

import { cn } from "@/lib/utils";
import { useUiPreferencesStore } from "@/state/uiPreferencesStore";
import { PixelatedCanvas } from "@oos/ui";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Bell,
  ChevronRight,
  Maximize2,
  MessageSquare,
  Minimize2,
  Send,
  Settings,
  User,
  X
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type {
  CapsuleViewMode,
  CommsThreadSummary,
  DockCapsuleState,
  NotificationItem,
  ShelfState,
  SignalDetail,
  ThreadDetail,
  ThreadMessage
} from "./types";

// ============================================================================
// PREMIUM GLASS DESIGN TOKENS
// ============================================================================
// A unified design system for the HUD. All dock/shelf/capsule components
// should use these tokens for visual consistency.

// Base container glass - deep space background with premium blur
const glass = {
  // Container base: dark, near-black with slight cyan tint
  container: cn(
    "backdrop-blur-3xl bg-[#040810]/94",
    "border border-cyan-neon/12",
    "shadow-[0_8px_32px_rgba(2,4,8,0.6),inset_0_1px_0_rgba(255,255,255,0.02)]"
  ),
  // Header style: subtle gradient, not a flat stripe
  header: cn(
    "bg-gradient-to-r from-white/[0.025] via-white/[0.015] to-transparent",
    "border-b border-white/[0.04]"
  ),
  // Card/item style: very subtle surface
  card: cn(
    "bg-white/[0.015] border border-white/[0.04]",
    "shadow-[0_2px_8px_rgba(0,0,0,0.15)]"
  ),
  // Hover state: gentle border accent and glow
  hover: cn(
    "hover:border-cyan-neon/25",
    "hover:shadow-[0_4px_20px_rgba(34,211,238,0.06)]",
    "transition-all duration-180 ease-out"
  ),
  // Active/focused state
  active: cn(
    "border-cyan-neon/35",
    "shadow-[0_6px_28px_rgba(34,211,238,0.1)]"
  ),
} as const;

// Consistent animation timing
const timing = {
  fast: { duration: 0.15, ease: "easeOut" as const },
  normal: { duration: 0.2, ease: "easeOut" as const },
  spring: { type: "spring" as const, damping: 25, stiffness: 280 },
} as const;

// Button glow style - unified across all interactive elements
const buttonGlow = cn(
  "transition-all duration-180 ease-out",
  "hover:bg-cyan-neon/8 hover:text-cyan-neon",
  "hover:shadow-[0_0_10px_rgba(34,211,238,0.1)]",
  "active:scale-95"
);

// Standardized spacing
const spacing = {
  headerPadding: "px-4 py-3",
  cardPadding: "p-3",
  cardGap: "gap-2.5",
  iconSize: "h-6 w-6",
  iconSizeSm: "h-3.5 w-3.5",
  borderRadius: "rounded-xl",
  borderRadiusLg: "rounded-2xl",
} as const;

// ============================================================================
// SUBTLE HOVER GLOW HELPER
// ============================================================================
// Soft radial glow behind elements on hover - never reads as a hard shape

interface HoverGlowProps {
  isHovered: boolean;
  intensity?: "subtle" | "medium";
  color?: "cyan" | "purple";
  className?: string;
}

function HoverGlow({ 
  isHovered, 
  intensity = "subtle", 
  color = "cyan",
  className 
}: HoverGlowProps) {
  const opacityMax = intensity === "subtle" ? 0.35 : 0.5;
  const glowColor = color === "cyan" 
    ? "from-cyan-neon/6 via-cyan-neon/2" 
    : "from-fuchsia-500/6 via-fuchsia-500/2";

  return (
    <motion.div
      initial={false}
      animate={{
        opacity: isHovered ? opacityMax : 0,
        scale: isHovered ? 1.05 : 0.95,
      }}
      transition={timing.normal}
      className={cn(
        "pointer-events-none absolute inset-0 -z-10",
        `bg-gradient-radial ${glowColor} to-transparent`,
        "blur-3xl",
        className
      )}
    />
  );
}

// ============================================================================
// AMBIENT GLOW (soft atmospheric highlight, not a visible circle)
// ============================================================================

interface AmbientGlowProps {
  position: "top-right" | "bottom-left" | "header";
  color?: "cyan" | "purple";
}

function AmbientGlow({ position, color = "cyan" }: AmbientGlowProps) {
  const colorClass = color === "cyan" ? "bg-cyan-neon/3" : "bg-fuchsia-500/3";
  
  const positionStyles = {
    "top-right": "-right-24 -top-24 h-48 w-48",
    "bottom-left": "-left-16 -bottom-16 h-32 w-32",
    "header": "inset-x-0 -top-8 h-20",
  };

  if (position === "header") {
    return (
      <div 
        className={cn(
          "pointer-events-none absolute",
          positionStyles[position],
          "bg-gradient-to-b from-cyan-neon/[0.02] to-transparent",
          "blur-2xl"
        )} 
      />
    );
  }

  return (
    <div 
      className={cn(
        "pointer-events-none absolute rounded-full",
        positionStyles[position],
        colorClass,
        "blur-[80px] opacity-60"
      )} 
    />
  );
}

// ============================================================================
// FOCUS SHELF
// ============================================================================

interface FocusShelfProps {
  state: ShelfState;
  notifications: NotificationItem[];
  threads: CommsThreadSummary[];
  user: { name: string; avatarUrl?: string };
  onClose: () => void;
  onPopToCapsule: (capsule: DockCapsuleState) => void;
  onOpenRoute?: (route: string) => void;
  onHoverChange?: (isHovered: boolean) => void;
  className?: string;
}

export function FocusShelf({
  state,
  notifications,
  threads,
  user,
  onClose,
  onPopToCapsule,
  onHoverChange,
  className,
}: FocusShelfProps) {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [isHeaderHovered, setIsHeaderHovered] = useState(false);
  const {
    focusMode,
    doNotDisturb,
    setFocusMode,
    setDoNotDisturb,
  } = useUiPreferencesStore((prefs) => ({
    focusMode: prefs.focusMode,
    doNotDisturb: prefs.doNotDisturb,
    setFocusMode: prefs.setFocusMode,
    setDoNotDisturb: prefs.setDoNotDisturb,
  }));

  const handlePopSignal = useCallback(
    (item: NotificationItem) => {
      onPopToCapsule({
        id: `signal-${item.id}`,
        kind: "signal",
        title: item.title,
        badgeCount: item.unread ? 1 : 0,
        anchor: "right",
        sourceId: item.id,
        viewMode: "expanded",
        isMinimized: false,
        isPinned: true,
      });
    },
    [onPopToCapsule]
  );

  const handlePopThread = useCallback(
    (thread: CommsThreadSummary) => {
      onPopToCapsule({
        id: `thread-${thread.id}`,
        kind: "thread",
        title: thread.title,
        badgeCount: thread.unreadCount,
        anchor: "right",
        sourceId: thread.id,
        viewMode: "expanded",
        isMinimized: false,
        isPinned: true,
      });
    },
    [onPopToCapsule]
  );

  const shelfWidth = 320;

  return (
    <AnimatePresence>
      {state.isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.98 }}
          transition={timing.spring}
          style={{ width: shelfWidth }}
          className={cn(
            "fixed bottom-[var(--hud-bottom-inset)] right-2 z-40 md:right-3",
            "origin-bottom-right pointer-events-none",
            className
          )}
        >
          {/* Right conduit seam: Status Pod -> Shelf (video-game HUD "energy conduit") */}
          <div
            data-testid="focus-shelf-conduit"
            className={cn(
              "pointer-events-none absolute -bottom-16 right-4 md:right-6",
              "h-28 w-20"
            )}
          >
            {/* Core beam */}
            <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-cyan-neon/0 via-cyan-neon/35 to-cyan-neon/0 shadow-[0_0_12px_rgba(34,211,238,0.22)]" />
            {/* Diffused glow */}
            <div className="absolute inset-y-0 left-1/2 w-10 -translate-x-1/2 bg-gradient-to-b from-cyan-neon/0 via-cyan-neon/10 to-cyan-neon/0 blur-2xl" />
            {/* Pulsing energy packet */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: [0.1, 0.35, 0.1], y: [-8, 34, 70] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
              className="absolute left-1/2 top-1 h-10 w-10 -translate-x-1/2 rounded-full bg-gradient-radial from-cyan-neon/20 via-cyan-neon/5 to-transparent blur-2xl"
            />
            {/* Subtle flicker at the dock point */}
            <motion.div
              initial={{ opacity: 0.2 }}
              animate={{ opacity: [0.16, 0.3, 0.18] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -top-2 right-1 h-6 w-14 rotate-12 bg-gradient-to-r from-cyan-neon/0 via-cyan-neon/14 to-cyan-neon/0 blur-xl"
            />
          </div>

          <div
            onMouseEnter={() => onHoverChange?.(true)}
            onMouseLeave={() => onHoverChange?.(false)}
            className={cn(
              "pointer-events-auto relative flex h-full flex-col overflow-hidden",
              "rounded-2xl",
              glass.container,
              "h-[calc(100vh-10rem)] max-h-[42rem]"
            )}
          >
            {/* Subtle ambient highlights - soft feathered, not circles */}
            <AmbientGlow position="top-right" color="cyan" />
            <AmbientGlow position="bottom-left" color="purple" />

            <div className="relative flex h-full flex-col">
              {/* Header */}
              <div
                onMouseEnter={() => setIsHeaderHovered(true)}
                onMouseLeave={() => setIsHeaderHovered(false)}
                className={cn(
                  "relative flex items-center justify-between",
                  spacing.headerPadding,
                  glass.header
                )}
              >
                <HoverGlow isHovered={isHeaderHovered} intensity="subtle" />
                <div className="flex items-center gap-2.5">
                  <div
                    className={cn(
                      spacing.iconSize,
                      "flex items-center justify-center rounded-lg bg-cyan-neon/8 border border-cyan-neon/10"
                    )}
                  >
                    {state.mode === "signals" && (
                      <Bell className={spacing.iconSizeSm + " text-cyan-neon"} />
                    )}
                    {state.mode === "comms" && (
                      <MessageSquare className={spacing.iconSizeSm + " text-cyan-neon"} />
                    )}
                    {state.mode === "profile" && (
                      <User className={spacing.iconSizeSm + " text-cyan-neon"} />
                    )}
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-200">
                    {state.mode === "signals" && "Signals"}
                    {state.mode === "comms" && "Comms"}
                    {state.mode === "profile" && "Profile"}
                  </span>
                  {state.mode === "signals" &&
                    notifications.filter((n) => n.unread).length > 0 && (
                      <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cyan-neon px-1.5 text-[9px] font-bold text-black shadow-[0_0_6px_rgba(34,211,238,0.35)]">
                        {notifications.filter((n) => n.unread).length}
                      </span>
                    )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg md:hidden",
                    "text-slate-400 border border-transparent",
                    buttonGlow
                  )}
                  aria-label="Close shelf"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Content Body */}
              <div
                className={cn("flex-1 overflow-y-auto", spacing.cardPadding, "custom-scrollbar")}
              >
                <AnimatePresence mode="wait">
                {/* SIGNALS LIST */}
                {state.mode === "signals" && (
                  <motion.div
                    key="signals"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={timing.normal}
                    className={cn("space-y-2.5")}
                  >
                    {notifications.map((item) => (
                      <motion.div
                        key={item.id}
                        onMouseEnter={() => setHoveredItem(item.id)}
                        onMouseLeave={() => setHoveredItem(null)}
                        className={cn(
                          "group relative flex flex-col gap-1.5",
                          spacing.borderRadius,
                          spacing.cardPadding,
                          glass.card,
                          glass.hover
                        )}
                      >
                        <HoverGlow isHovered={hoveredItem === item.id} intensity="subtle" />
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className={cn(
                                "h-2 w-2 rounded-full",
                                item.kind === "system" && "bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.4)]",
                                item.kind === "mission" && "bg-cyan-neon shadow-[0_0_5px_rgba(34,211,238,0.4)]",
                                item.kind === "social" && "bg-fuchsia-400 shadow-[0_0_5px_rgba(217,70,239,0.4)]"
                              )}
                            />
                            <span className="text-xs font-semibold text-slate-200">{item.title}</span>
                            {item.unread && (
                              <span className="h-1.5 w-1.5 rounded-full bg-cyan-neon animate-pulse" />
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">{item.createdAt}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-400 line-clamp-2">
                          {item.preview}
                        </p>
                        
                        <div className="mt-1.5 flex items-center justify-end opacity-0 group-hover:opacity-100 transition-opacity duration-180">
                          <button
                            onClick={() => handlePopSignal(item)}
                            className={cn(
                              "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5",
                              "bg-cyan-neon/8 text-[10px] font-semibold text-cyan-neon",
                              "border border-cyan-neon/15",
                              buttonGlow
                            )}
                          >
                            <ArrowUpRight className="h-3 w-3" />
                            Pop Out
                          </button>
                        </div>
                      </motion.div>
                    ))}
                    {notifications.length === 0 && (
                      <div className="py-12 text-center">
                        <Bell className="mx-auto h-8 w-8 text-slate-600 mb-3" />
                        <p className="text-xs text-slate-500 italic">No new signals.</p>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* COMMS LIST */}
                {state.mode === "comms" && (
                  <motion.div
                    key="comms"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={timing.normal}
                    className="space-y-2.5"
                  >
                    {threads.map((thread) => (
                      <motion.div
                        key={thread.id}
                        onMouseEnter={() => setHoveredItem(thread.id)}
                        onMouseLeave={() => setHoveredItem(null)}
                        onClick={() => handlePopThread(thread)}
                        className={cn(
                          "group relative flex items-center justify-between gap-3",
                          spacing.borderRadius,
                          spacing.cardPadding,
                          glass.card,
                          glass.hover,
                          "cursor-pointer"
                        )}
                      >
                        <HoverGlow isHovered={hoveredItem === thread.id} intensity="subtle" color="purple" />
                        <div className="relative flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-200 truncate">
                              {thread.title}
                            </span>
                            {thread.unreadCount > 0 && (
                              <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[9px] font-bold text-white shadow-[0_0_5px_rgba(217,70,239,0.35)]">
                                {thread.unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {thread.lastMessagePreview}
                          </p>
                          <span className="text-[9px] font-mono text-slate-500 mt-1 block">
                            {thread.participantsLabel}
                          </span>
                        </div>
                        <div
                          className={cn(
                            "flex h-7 w-7 items-center justify-center rounded-lg",
                            "text-slate-500 opacity-0 group-hover:opacity-100",
                            buttonGlow
                          )}
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </div>
                      </motion.div>
                    ))}
                    {threads.length === 0 && (
                      <div className="py-12 text-center">
                        <MessageSquare className="mx-auto h-8 w-8 text-slate-600 mb-3" />
                        <p className="text-xs text-slate-500 italic">No conversations yet.</p>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* PROFILE VIEW */}
                {state.mode === "profile" && (
                  <motion.div
                    key="profile"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={timing.normal}
                    className="flex flex-col h-full"
                  >
                    {/* Large Avatar Section */}
                    <div className="relative flex-1 min-h-[200px] -mx-3 -mt-3 mb-4 overflow-hidden rounded-b-2xl border-b border-cyan-neon/20 bg-[#020408]">
                      <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-cyan-900/20 via-[#020408]/80 to-[#020408]" />
                      
                      <PixelatedCanvas
                        src={user.avatarUrl ?? "/images/cyber-avatar.jpg"}
                        width={320}
                        height={320}
                        cellSize={2}
                        dotScale={0.8}
                        backgroundColor="#000000"
                        grayscale
                        dropoutStrength={0.4}
                        interactive
                        distortionStrength={0.1}
                        distortionRadius={90}
                        distortionMode="swirl"
                        followSpeed={0.15}
                        jitterStrength={4}
                        jitterSpeed={0.5}
                        tintColor="#38bdf8"
                        sampleAverage
                        className="h-full w-full object-cover opacity-90 mix-blend-screen"
                      />

                      {/* Overlay Info */}
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-[#040810] via-[#040810]/80 to-transparent pt-12 pb-3 px-4 flex items-end justify-between">
                        <div>
                          <h3 className="text-lg font-bold text-white tracking-tight">{user.name}</h3>
                          <p className="text-xs text-cyan-neon/80 font-mono">@operator</p>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-full border border-cyan-neon/20 bg-cyan-neon/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-neon shadow-[0_0_10px_rgba(34,211,238,0.15)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-cyan-neon animate-pulse shadow-[0_0_4px_rgba(34,211,238,0.8)]" />
                          Online
                        </div>
                      </div>
                    </div>

                    {/* Controls Section */}
                    <div className="space-y-3 px-1 pb-1">
                      <div className="space-y-1.5">
                        <h4 className="text-[9px] font-mono uppercase tracking-[0.15em] text-slate-500 px-1 mb-1">
                          System Override
                        </h4>
                        <button
                          type="button"
                          onClick={() => setFocusMode(!focusMode)}
                          className={cn(
                            "flex w-full items-center justify-between",
                            spacing.borderRadius,
                            spacing.cardPadding,
                            glass.card,
                            focusMode ? glass.active : glass.hover,
                            "text-xs text-slate-300"
                          )}
                          aria-pressed={focusMode}
                        >
                          <span>Focus Mode</span>
                          <span
                            className={cn(
                              "font-mono font-semibold",
                              focusMode
                                ? "text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.25)]"
                                : "text-slate-500"
                            )}
                          >
                            {focusMode ? "ON" : "OFF"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDoNotDisturb(!doNotDisturb)}
                          className={cn(
                            "flex w-full items-center justify-between",
                            spacing.borderRadius,
                            spacing.cardPadding,
                            glass.card,
                            doNotDisturb ? glass.active : glass.hover,
                            "text-xs text-slate-300"
                          )}
                          aria-pressed={doNotDisturb}
                        >
                          <span>Do Not Disturb</span>
                          <span
                            className={cn(
                              "font-mono font-semibold",
                              doNotDisturb
                                ? "text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.25)]"
                                : "text-slate-500"
                            )}
                          >
                            {doNotDisturb ? "ON" : "OFF"}
                          </span>
                        </button>
                      </div>

                      <button
                        className={cn(
                          "flex w-full items-center justify-center gap-2 py-3 mt-2",
                          spacing.borderRadius,
                          "border border-white/8 bg-white/[0.02]",
                          "text-xs font-medium text-slate-300",
                          glass.hover
                        )}
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Open Full Settings
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Optional lock notch detail (md+): rendered outside the shelf glass so it can protrude */}
          <motion.div
            data-testid="focus-shelf-notch"
            aria-hidden="true"
            initial={{ opacity: 0, y: -2, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -2, scale: 0.98 }}
            transition={timing.normal}
            className={cn(
              "pointer-events-none absolute -bottom-6 right-3 hidden md:block",
              // keep it above the background, but below floating windows (z-45)
              "z-0 h-10 w-28"
            )}
          >
            {/* Tab body */}
            <div
              className={cn(
                "absolute inset-x-0 top-0 h-6 rounded-b-[22px]",
                "bg-[#040810]/96",
                "border border-cyan-neon/18",
                "shadow-[0_18px_50px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.03)]"
              )}
            />
            {/* Inner socket line */}
            <div className="absolute inset-x-3 top-1.5 h-px bg-gradient-to-r from-transparent via-cyan-neon/55 to-transparent shadow-[0_0_16px_rgba(34,211,238,0.25)]" />
            {/* Ambient bloom */}
            <div className="absolute inset-x-0 -top-4 h-12 bg-gradient-to-t from-cyan-neon/[0.09] to-transparent blur-2xl" />
            {/* “Lock pin” */}
            <motion.div
              initial={false}
              animate={{ opacity: [0.3, 0.55, 0.3] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              className="absolute left-1/2 top-3 h-2 w-2 -translate-x-1/2 rounded-full bg-cyan-neon/55 shadow-[0_0_10px_rgba(34,211,238,0.25)]"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ============================================================================
// DOCK CAPSULE (FLOATING WINDOW)
// ============================================================================

interface DockCapsuleProps {
  capsule: DockCapsuleState;
  threadDetail?: ThreadDetail;
  signalDetail?: SignalDetail;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleViewMode: (id: string, mode: CapsuleViewMode) => void;
  onOpenFullView: (id: string) => void;
  onHoverChange?: (isHovered: boolean) => void;
}

function DockCapsule({
  capsule,
  threadDetail,
  signalDetail,
  onClose,
  onMinimize,
  onToggleViewMode,
  onOpenFullView,
  onHoverChange,
}: DockCapsuleProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [inputValue, setInputValue] = useState("");

  const isCompact = capsule.viewMode === "compact";
  const isExpanded = capsule.viewMode === "expanded";

  const handleHover = (hovered: boolean) => {
    setIsHovered(hovered);
    onHoverChange?.(hovered);
  };

  // Mock messages for thread capsule
  const messages: ThreadMessage[] = threadDetail?.messages || [
    { id: "1", senderId: "u1", senderName: "Alex", content: "Hey, did you see the new deploy?", timestamp: "2:34 PM", isOwn: false },
    { id: "2", senderId: "u2", senderName: "You", content: "Yeah! Looks solid. Running tests now.", timestamp: "2:36 PM", isOwn: true },
    { id: "3", senderId: "u1", senderName: "Alex", content: "Let me know if anything breaks 🚀", timestamp: "2:37 PM", isOwn: false },
  ];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 12 }}
      transition={timing.spring}
      onMouseEnter={() => handleHover(true)}
      onMouseLeave={() => handleHover(false)}
      className={cn(
        "flex flex-col overflow-hidden",
        spacing.borderRadiusLg,
        glass.container,
        isHovered && glass.active,
        "w-[17rem] transition-all duration-180 ease-out",
        isCompact ? "h-[3.25rem]" : "h-[22rem]"
      )}
    >
      <HoverGlow isHovered={isHovered} intensity="subtle" className="-z-10" />

      {/* Capsule Header */}
      <div
        className={cn(
          "flex items-center justify-between",
          spacing.headerPadding,
          "px-3 py-2.5",
          glass.header,
          "cursor-pointer"
        )}
        onClick={() => onToggleViewMode(capsule.id, isCompact ? "expanded" : "compact")}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className={cn(
            spacing.iconSize,
            "flex items-center justify-center rounded-lg bg-cyan-neon/8 border border-cyan-neon/10"
          )}>
            {capsule.kind === "signal" && <Bell className="h-3 w-3 text-cyan-neon" />}
            {capsule.kind === "thread" && <MessageSquare className="h-3 w-3 text-cyan-neon" />}
            {capsule.kind === "profile" && <User className="h-3 w-3 text-cyan-neon" />}
          </div>
          <span className="truncate text-xs font-semibold text-slate-200">{capsule.title}</span>
          {capsule.badgeCount ? (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cyan-neon px-1 text-[8px] font-bold text-black shadow-[0_0_5px_rgba(34,211,238,0.35)]">
              {capsule.badgeCount}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMinimize(capsule.id);
            }}
            title="Minimize to dock"
            className={cn("rounded-lg p-1.5 text-slate-400", buttonGlow)}
          >
            <Minimize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenFullView(capsule.id);
            }}
            title="Open full view"
            className={cn("rounded-lg p-1.5 text-slate-400", buttonGlow)}
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose(capsule.id);
            }}
            title="Close"
            className={cn("rounded-lg p-1.5 text-slate-400", buttonGlow)}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Capsule Body */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={timing.fast}
            className="flex-1 flex flex-col overflow-hidden"
          >
            {/* THREAD CONTENT */}
            {capsule.kind === "thread" && (
              <div className="flex flex-1 flex-col">
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex flex-col gap-0.5",
                        msg.isOwn ? "items-end" : "items-start"
                      )}
                    >
                      {!msg.isOwn && (
                        <span className="text-[9px] font-mono text-slate-500 px-2">
                          {msg.senderName}
                        </span>
                      )}
                      <div
                        className={cn(
                          "max-w-[85%] rounded-xl px-3 py-2 text-[11px] leading-relaxed",
                          msg.isOwn
                            ? "bg-cyan-neon/12 text-cyan-neon/90 border border-cyan-neon/15"
                            : "bg-white/[0.03] text-slate-300 border border-white/5"
                        )}
                      >
                        {msg.content}
                      </div>
                      <span className="text-[8px] font-mono text-slate-500 px-2">
                        {msg.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
                {/* Input */}
                <div className="border-t border-white/[0.04] p-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder="Send a message..."
                      className={cn(
                        "flex-1 rounded-lg bg-white/[0.03] px-3 py-2",
                        "text-[11px] text-slate-200 placeholder:text-slate-500",
                        "border border-white/5 focus:border-cyan-neon/25 focus:outline-none",
                        "transition-colors duration-180"
                      )}
                    />
                    <button
                      title="Send message"
                      aria-label="Send message"
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg",
                        "bg-cyan-neon/8 text-cyan-neon border border-cyan-neon/15",
                        buttonGlow
                      )}
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SIGNAL CONTENT */}
            {capsule.kind === "signal" && (
              <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h4 className="text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500">
                      Summary
                    </h4>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      {signalDetail?.summary || "This notification contains important updates about your mission progress and system status."}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500">
                      Next Actions
                    </h4>
                    <ul className="space-y-1.5">
                      {(signalDetail?.nextActions || ["Review the changes", "Confirm completion"]).map((action, i) => (
                        <li
                          key={i}
                          className={cn(
                            "flex items-center gap-2 rounded-lg px-2.5 py-2",
                            glass.card,
                            "text-[11px] text-slate-400"
                          )}
                        >
                          <div className="h-1 w-1 rounded-full bg-cyan-neon" />
                          {action}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* PROFILE CONTENT */}
            {capsule.kind === "profile" && (
              <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                <div className="flex flex-col items-center gap-3 pt-2">
                  <div className="h-14 w-14 rounded-full border border-cyan-neon/25 bg-cyan-neon/8 flex items-center justify-center">
                    <User className="h-7 w-7 text-cyan-neon" />
                  </div>
                  <div className="text-center">
                    <h3 className="text-sm font-semibold text-white">Profile Preview</h3>
                    <p className="text-[10px] text-slate-400">Quick profile view</p>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ============================================================================
// FULL VIEW TERMINAL (MAXIMIZED CAPSULE)
// ============================================================================

interface FullViewTerminalProps {
  capsule: DockCapsuleState;
  threadDetail?: ThreadDetail;
  signalDetail?: SignalDetail;
  onClose: () => void;
  onMinimize: () => void;
}

export function FullViewTerminal({
  capsule,
  threadDetail,
  signalDetail,
  onClose,
  onMinimize,
}: FullViewTerminalProps) {
  const [inputValue, setInputValue] = useState("");
  const [isHovered, setIsHovered] = useState(false);

  // Mock messages
  const messages: ThreadMessage[] = threadDetail?.messages || [
    { id: "1", senderId: "u1", senderName: "Alex", content: "Hey, did you see the new deploy?", timestamp: "2:34 PM", isOwn: false },
    { id: "2", senderId: "u2", senderName: "You", content: "Yeah! Looks solid. Running tests now.", timestamp: "2:36 PM", isOwn: true },
    { id: "3", senderId: "u1", senderName: "Alex", content: "Let me know if anything breaks 🚀", timestamp: "2:37 PM", isOwn: false },
    { id: "4", senderId: "u2", senderName: "You", content: "Will do! The performance looks way better.", timestamp: "2:38 PM", isOwn: true },
    { id: "5", senderId: "u1", senderName: "Alex", content: "That's what we were hoping for. Nice work on the optimization.", timestamp: "2:40 PM", isOwn: false },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, x: 16 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.96, x: 16 }}
      transition={timing.spring}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "fixed bottom-20 right-4 z-50 flex flex-col overflow-hidden",
        spacing.borderRadiusLg,
        glass.container,
        glass.active,
        "w-[28rem] h-[32rem]"
      )}
    >
      {/* Subtle ambient glow - softer and more diffuse */}
      <AmbientGlow position="top-right" color="cyan" />
      <AmbientGlow position="bottom-left" color="purple" />
      <HoverGlow isHovered={isHovered} intensity="medium" className="-z-10" />

      {/* Header */}
      <div
        className={cn(
          "relative flex items-center justify-between",
          spacing.headerPadding
        )}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-neon/8 border border-cyan-neon/15">
            {capsule.kind === "signal" && <Bell className="h-4 w-4 text-cyan-neon" />}
            {capsule.kind === "thread" && <MessageSquare className="h-4 w-4 text-cyan-neon" />}
            {capsule.kind === "profile" && <User className="h-4 w-4 text-cyan-neon" />}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">{capsule.title}</h2>
            <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
              {capsule.kind === "thread" && "Conversation"}
              {capsule.kind === "signal" && "Notification"}
              {capsule.kind === "profile" && "Profile"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMinimize}
            title="Back to compact"
            className={cn("rounded-lg p-2 text-slate-400", buttonGlow)}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className={cn("rounded-lg p-2 text-slate-400", buttonGlow)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Divider below header */}
      <div className="h-px bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      {/* Body */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* THREAD FULL VIEW */}
        {capsule.kind === "thread" && (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1",
                    msg.isOwn ? "items-end" : "items-start"
                  )}
                >
                  {!msg.isOwn && (
                    <span className="text-[10px] font-medium text-slate-400 px-3">
                      {msg.senderName}
                    </span>
                  )}
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed",
                      msg.isOwn
                        ? "bg-cyan-neon/12 text-cyan-neon/90 border border-cyan-neon/15"
                        : "bg-white/[0.03] text-slate-200 border border-white/5"
                    )}
                  >
                    {msg.content}
                  </div>
                  <span className="text-[9px] font-mono text-slate-500 px-3">
                    {msg.timestamp}
                  </span>
                </div>
              ))}
            </div>
            {/* Input */}
            <div className="border-t border-white/[0.04] p-3">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Type a message..."
                  className={cn(
                    "flex-1 rounded-xl bg-white/[0.03] px-4 py-3",
                    "text-xs text-slate-200 placeholder:text-slate-500",
                    "border border-white/5 focus:border-cyan-neon/25 focus:outline-none",
                    "transition-colors duration-180"
                  )}
                />
                <button
                  title="Send message"
                  aria-label="Send message"
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-xl",
                    "bg-cyan-neon/12 text-cyan-neon border border-cyan-neon/20",
                    buttonGlow
                  )}
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}

        {/* SIGNAL FULL VIEW */}
        {capsule.kind === "signal" && (
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <div className="space-y-5">
              <div className="space-y-2">
                <h4 className="text-[11px] font-mono uppercase tracking-[0.12em] text-cyan-neon/60">
                  Summary
                </h4>
                <p className="text-sm leading-relaxed text-slate-200">
                  {signalDetail?.summary || "This notification contains important updates about your mission progress and system status. Review the details below for actionable next steps."}
                </p>
              </div>
              <div className="h-px bg-gradient-to-r from-transparent via-white/8 to-transparent" />
              <div className="space-y-3">
                <h4 className="text-[11px] font-mono uppercase tracking-[0.12em] text-cyan-neon/60">
                  Next Actions
                </h4>
                <ul className="space-y-2">
                  {(signalDetail?.nextActions || [
                    "Review the changes in the latest deployment",
                    "Confirm completion of the current task",
                    "Update your mission status",
                  ]).map((action, i) => (
                    <li
                      key={i}
                      className={cn(
                        "flex items-start gap-3 px-4 py-3",
                        spacing.borderRadius,
                        glass.card,
                        glass.hover,
                        "text-xs text-slate-300"
                      )}
                    >
                      <div className="mt-1 h-1.5 w-1.5 rounded-full bg-cyan-neon flex-shrink-0" />
                      {action}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* PROFILE FULL VIEW */}
        {capsule.kind === "profile" && (
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <div className="flex flex-col items-center gap-4 pt-4">
              <div className="h-20 w-20 rounded-full border border-cyan-neon/25 bg-cyan-neon/8 flex items-center justify-center shadow-[0_0_28px_rgba(34,211,238,0.15)]">
                <User className="h-10 w-10 text-cyan-neon" />
              </div>
              <div className="text-center">
                <h3 className="text-base font-semibold text-white">Full Profile View</h3>
                <p className="text-[11px] text-slate-400 font-mono">Expanded profile settings</p>
              </div>
              <div className="w-full mt-4 space-y-2">
                <button
                  className={cn(
                    "flex w-full items-center justify-center gap-2 py-3",
                    spacing.borderRadius,
                    "border border-white/8 bg-white/[0.02]",
                    "text-xs font-medium text-slate-300",
                    glass.hover
                  )}
                >
                  <Settings className="h-4 w-4" />
                  Open Full Settings
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ============================================================================
// DOCK CAPSULES CONTAINER
// ============================================================================

interface DockCapsulesProps {
  capsules: DockCapsuleState[];
  shelfState: ShelfState;
  shelfWidth?: number;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleViewMode: (id: string, mode: CapsuleViewMode) => void;
  onOpenFullView: (id: string) => void;
  onHoverChange?: (isHovered: boolean) => void;
  className?: string;
}

export function DockCapsules({
  capsules,
  shelfState,
  shelfWidth = 320,
  onClose,
  onMinimize,
  onToggleViewMode,
  onOpenFullView,
  onHoverChange,
  className,
}: DockCapsulesProps) {
  // Filter to only show non-minimized capsules
  const visibleCapsules = useMemo(
    () => capsules.filter((c) => !c.isMinimized && c.viewMode !== "fullView"),
    [capsules]
  );

  // Calculate base offset based on shelf state
  const baseRightOffset = useMemo(() => {
    if (shelfState.isOpen) {
      return shelfWidth + 16;
    }
    return 16;
  }, [shelfState.isOpen, shelfWidth]);

  return (
    <motion.div
      layout
      animate={{ right: baseRightOffset }}
      transition={timing.spring}
      className={cn(
        "fixed bottom-[calc(var(--hud-bottom-inset)+1.25rem)] z-45 flex items-end gap-3 pointer-events-none",
        // Prevent the container from collapsing to 0 width while the last capsule exits (glitchy shift).
        "min-w-[17rem]",
        className
      )}
      style={{ right: baseRightOffset }}
    >
      <AnimatePresence mode="popLayout">
        {visibleCapsules.map((capsule) => (
          <motion.div
            key={capsule.id}
            layout
            className="pointer-events-auto"
          >
            <DockCapsule
              capsule={capsule}
              onClose={onClose}
              onMinimize={onMinimize}
              onToggleViewMode={onToggleViewMode}
              onOpenFullView={onOpenFullView}
              onHoverChange={onHoverChange}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}

// ============================================================================
// FULL VIEW CONTAINER (for fullView mode capsules)
// ============================================================================

interface FullViewContainerProps {
  capsules: DockCapsuleState[];
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
}

export function FullViewContainer({
  capsules,
  onClose,
  onMinimize,
}: FullViewContainerProps) {
  const fullViewCapsule = useMemo(
    () => capsules.find((c) => c.viewMode === "fullView" && !c.isMinimized),
    [capsules]
  );

  return (
    <AnimatePresence>
      {fullViewCapsule && (
        <FullViewTerminal
          capsule={fullViewCapsule}
          onClose={() => onClose(fullViewCapsule.id)}
          onMinimize={() => onMinimize(fullViewCapsule.id)}
        />
      )}
    </AnimatePresence>
  );
}
