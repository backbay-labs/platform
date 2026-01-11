"use client";

import type { CapsuleKind, CapsuleTabState, ShelfMode, ShelfState } from "@/components/dock/types";
import { cn } from "@/lib/utils";
import { PixelatedCanvas } from "@oos/ui";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  MessageSquare,
  Pause,
  Play,
  SkipForward,
  User,
  X
} from "lucide-react";
import React, { useState } from "react";

// ============================================================================
// PREMIUM GLASS DESIGN TOKENS (matching DockSystem)
// ============================================================================

const glass = {
  container: cn(
    "backdrop-blur-3xl bg-[#040810]/94",
    "border border-cyan-neon/12",
    "shadow-[0_-6px_32px_rgba(2,4,8,0.6),inset_0_1px_0_rgba(255,255,255,0.02)]"
  ),
  hover: cn(
    "hover:border-cyan-neon/25",
    "hover:shadow-[0_4px_20px_rgba(34,211,238,0.06)]",
    "transition-all duration-180 ease-out"
  ),
  active: cn(
    "border-cyan-neon/35",
    "shadow-[0_6px_24px_rgba(34,211,238,0.1)]"
  ),
} as const;

const timing = {
  fast: { duration: 0.15, ease: "easeOut" as const },
  normal: { duration: 0.2, ease: "easeOut" as const },
  spring: { type: "spring" as const, damping: 24, stiffness: 300 },
} as const;

const buttonGlow = cn(
  "transition-all duration-180 ease-out",
  "hover:bg-cyan-neon/8 hover:text-cyan-neon",
  "hover:shadow-[0_0_10px_rgba(34,211,238,0.1)]",
  "active:scale-95"
);

// ============================================================================
// TYPES
// ============================================================================

export type SessionKind = "mission" | "comms" | "broadcast" | "leak" | "generic";

export interface SessionItem {
  id: string;
  kind: SessionKind;
  title: string;
  scopeLabel?: string;
  originRoute: string;
  icon: React.ReactNode;
  progress?: number;
  unreadCount?: number;
  isPrimary?: boolean;
  isPinned?: boolean;
  status?: "idle" | "active" | "paused" | "error" | "completed";
  actIndex?: number;
}

export interface SessionRailSignals {
  notificationCount: number;
  unreadMessagesCount: number;
}

export interface SessionRailUser {
  name: string;
  avatarUrl?: string;
}

export interface SessionRailProps {
  sessions: SessionItem[];
  signals: SessionRailSignals;
  user: SessionRailUser;
  capsuleTabs?: CapsuleTabState[];
  sidebarOpen?: boolean;
  shelfState?: ShelfState;
  onMissionPlayPause?: (id: string) => void;
  onMissionSkip?: (id: string) => void;
  onOpenCommandPalette?: () => void;
  onOpenNewMenu?: () => void;
  onHomeClick?: () => void;
  onOpenSession?: (id: string) => void;
  onCloseSession?: (id: string) => void;
  onOpenNotifications?: () => void;
  onOpenMessages?: () => void;
  onOpenProfile?: () => void;
  onCloseShelf?: () => void;
  onRestoreCapsule?: (capsuleId: string) => void;
  onCloseCapsule?: (capsuleId: string) => void;
  onHoverChange?: (isHovered: boolean) => void;
  className?: string;
}

// ============================================================================
// HOVER GLOW HELPER
// ============================================================================

interface HoverGlowProps {
  isHovered: boolean;
  intensity?: "subtle" | "medium";
  className?: string;
}

function HoverGlow({ isHovered, intensity = "subtle", className }: HoverGlowProps) {
  const opacityMax = intensity === "subtle" ? 0.35 : 0.5;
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
        "bg-gradient-radial from-cyan-neon/6 via-cyan-neon/2 to-transparent",
        "blur-3xl",
        className
      )}
    />
  );
}


// ============================================================================
// YOU CHIP
// ============================================================================

function YouChip({
  user,
  hasActiveMission,
  onClick,
}: {
  user: SessionRailUser;
  hasActiveMission: boolean;
  onClick?: () => void;
}) {
  const [hovered, setHovered] = React.useState(false);

  // Map state → pixel params
  const baseCellSize = hasActiveMission ? 3 : 4;
  const cellSize = hovered ? baseCellSize - 0.5 : baseCellSize;
  const dropoutStrength = hovered
    ? hasActiveMission
      ? 0.06
      : 0.08
    : hasActiveMission
      ? 0.1
      : 0.16;

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group relative h-9 w-9 overflow-hidden rounded-xl",
        "border border-cyan-neon/20 bg-black/70",
        "transition-all duration-180",
        "hover:border-cyan-neon/40 hover:shadow-[0_0_14px_rgba(34,211,238,0.18)]",
        "active:scale-95"
      )}
    >
      {/* Pixel avatar */}
      <PixelatedCanvas
        src={user.avatarUrl ?? "/images/cyber-avatar.jpg"}
        width={96}
        height={96}
        cellSize={cellSize}
        dotScale={0.9}
        backgroundColor="#020617"
        dropoutStrength={dropoutStrength}
        interactive
        distortionStrength={hasActiveMission ? 0.14 : 0.08}
        distortionRadius={120}
        distortionMode="repel"
        followSpeed={0.25}
        jitterStrength={hasActiveMission ? 3 : 2}
        jitterSpeed={1}
        sampleAverage
        className="h-full w-full"
      />

      {/* Glass ring + glow */}
      <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-cyan-neon/25" />
      <div
        className={cn(
          "pointer-events-none absolute inset-0 rounded-xl blur-xl",
          "bg-gradient-radial from-cyan-neon/18 via-transparent to-transparent",
          "transition-opacity duration-200",
          hovered || hasActiveMission ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Presence dot */}
      <div
        className={cn(
          "pointer-events-none absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full",
          hasActiveMission ? "bg-emerald-400" : "bg-slate-400",
          "shadow-[0_0_8px_rgba(16,185,129,0.6)]"
        )}
      />

      {/* Initial as subtle overlay fallback / identity hint */}
      {!user.avatarUrl && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-semibold tracking-wide text-cyan-neon/80 mix-blend-screen">
          {user.name?.[0]?.toUpperCase() ?? "?"}
        </span>
      )}
    </button>
  );
}


// ============================================================================
// ICON BUTTON
// ============================================================================

const IconButton = ({
  icon,
  onClick,
  tooltip,
  badge,
  isActive,
  className,
}: {
  icon: React.ReactNode;
  onClick?: () => void;
  tooltip?: string;
  badge?: number;
  isActive?: boolean;
  className?: string;
}) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      title={tooltip}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "relative flex h-9 w-9 items-center justify-center rounded-xl",
        "border border-transparent text-slate-400",
        isActive
          ? "border-cyan-neon/25 bg-cyan-neon/8 text-cyan-neon shadow-[0_0_10px_rgba(34,211,238,0.12)]"
          : buttonGlow,
        className
      )}
    >
      <HoverGlow isHovered={isHovered && !isActive} intensity="subtle" />
      {icon}
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cyan-neon px-1 text-[8px] font-bold text-black shadow-[0_0_6px_rgba(34,211,238,0.4)]">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </button>
  );
};

// ============================================================================
// PRIMARY MISSION PILL
// ============================================================================

const PrimaryMissionPill = ({
  session,
  onOpen,
  onPlayPause,
  onSkip,
  onHoverChange,
}: {
  session: SessionItem;
  onOpen?: (id: string) => void;
  onPlayPause?: (id: string) => void;
  onSkip?: (id: string) => void;
  onHoverChange?: (isHovered: boolean) => void;
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const isPaused = session.status === "paused";
  
  const rawIndex = session.actIndex ?? Math.floor((session.progress ?? 0) * 4);
  const activeDot = Math.max(0, Math.min(3, rawIndex));

  const handleHover = (hovered: boolean) => {
    setIsHovered(hovered);
    onHoverChange?.(hovered);
  };

  return (
    <motion.div
      onMouseEnter={() => handleHover(true)}
      onMouseLeave={() => handleHover(false)}
      className={cn(
        "group relative flex h-11 items-center overflow-hidden rounded-2xl",
        "backdrop-blur-3xl bg-[#040810]/94",
        "border border-cyan-neon/12",
        "shadow-[0_4px_20px_rgba(2,4,8,0.5)]",
        isHovered && "border-cyan-neon/30 shadow-[0_4px_24px_rgba(34,211,238,0.08)]"
      )}
    >
      <HoverGlow isHovered={isHovered} intensity="medium" />

      {/* Play/Pause Control */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPlayPause?.(session.id);
        }}
        aria-label={isPaused ? "Resume mission" : "Pause mission"}
        className={cn(
          "flex h-full w-11 items-center justify-center",
          "border-r border-white/[0.04] bg-white/[0.02]",
          "text-cyan-neon",
          buttonGlow
        )}
      >
        {isPaused ? (
          <Play className="h-4 w-4 fill-current ml-0.5" />
        ) : (
          <Pause className="h-4 w-4 fill-current" />
        )}
      </button>

      {/* Main Body */}
      <button
        type="button"
        onClick={() => onOpen?.(session.id)}
        className={cn(
          "flex h-full items-center gap-3.5 px-4",
          "transition-colors duration-180 hover:bg-white/[0.02]"
        )}
      >
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] font-mono tracking-[0.12em] text-cyan-neon/70">
            ACT 0{activeDot + 1}
          </span>
          <div className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={cn(
                  "h-1.5 w-1.5 rounded-full transition-all duration-300",
                  i === activeDot
                    ? "bg-cyan-neon shadow-[0_0_6px_rgba(34,211,238,0.5)]"
                    : "bg-white/10"
                )}
              />
            ))}
          </div>
        </div>
        <div className="h-4 w-px bg-white/8" />
        <span className="truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-100 max-w-[120px] md:max-w-[180px]">
          {session.title}
        </span>
      </button>

      {/* Optional Skip (hover only) */}
      {onSkip && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip(session.id);
          }}
          aria-label="Skip mission"
          className={cn(
            "flex h-full w-9 items-center justify-center",
            "border-l border-white/[0.04] text-slate-400",
            "opacity-0 group-hover:opacity-100",
            buttonGlow
          )}
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      )}
    </motion.div>
  );
};

// ============================================================================
// GHOST MISSION PILL
// ============================================================================

const GhostMissionPill = ({ onClick }: { onClick?: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      "group flex h-10 items-center gap-2.5 rounded-2xl px-5 py-1",
      "border border-dashed border-cyan-neon/25",
      "bg-transparent text-xs text-slate-300",
      "transition-all duration-180",
      "hover:border-cyan-neon/40 hover:bg-cyan-neon/5 hover:text-cyan-neon"
    )}
  >
    <div className="h-2 w-2 rounded-full border border-current opacity-60 transition-all group-hover:bg-current group-hover:opacity-100" />
    <span className="font-medium tracking-wide">No mission. Spin one up.</span>
  </button>
);

// ============================================================================
// SESSION PILL
// ============================================================================

const SessionPill = ({
  session,
  onOpen,
  onClose,
}: {
  session: SessionItem;
  onOpen?: (id: string) => void;
  onClose?: (id: string) => void;
}) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group relative flex items-center"
    >
      <button
        type="button"
        onClick={() => onOpen?.(session.id)}
        className={cn(
          "relative flex h-9 items-center gap-2 rounded-xl pl-2.5 pr-3",
          "backdrop-blur-3xl bg-[#040810]/94",
          "border border-cyan-neon/12",
          isHovered && "border-cyan-neon/25 pr-9",
          "text-[10px] uppercase tracking-wider text-slate-300",
          "transition-all duration-180"
        )}
      >
        <span className="text-cyan-neon/75">{session.icon}</span>
        <span className="opacity-50 hidden sm:inline-block font-mono text-[9px]">
          {session.scopeLabel}
        </span>
        <span className="font-semibold truncate max-w-[5rem]">{session.title}</span>
        
        {session.unreadCount ? (
          <span className="ml-1 flex h-1.5 w-1.5 rounded-full bg-cyan-neon shadow-[0_0_5px_rgba(34,211,238,0.5)]" />
        ) : null}
      </button>
      
      {onClose && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose(session.id);
          }}
          aria-label="Close session"
          className={cn(
            "absolute right-1.5 h-6 w-6 items-center justify-center rounded-lg",
            "text-slate-400 hidden group-hover:flex",
            buttonGlow
          )}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </motion.div>
  );
};

// ============================================================================
// CAPSULE TAB (mini window thumbnail for minimized dock capsules)
// ============================================================================

const capsuleKindStyles = {
  signal: {
    iconBg: "bg-amber-500/12",
    iconColor: "text-amber-400",
    barFrom: "from-amber-400/15",
    barTo: "to-cyan-400/10",
    borderActive: "border-amber-400/35",
    glowColor: "rgba(251,191,36,0.1)",
    badgeBg: "bg-amber-400",
    badgeBorder: "border-amber-300/40",
  },
  thread: {
    iconBg: "bg-fuchsia-500/12",
    iconColor: "text-fuchsia-400",
    barFrom: "from-fuchsia-400/15",
    barTo: "to-cyan-400/10",
    borderActive: "border-fuchsia-400/35",
    glowColor: "rgba(217,70,239,0.1)",
    badgeBg: "bg-fuchsia-400",
    badgeBorder: "border-fuchsia-300/40",
  },
  profile: {
    iconBg: "bg-sky-500/12",
    iconColor: "text-sky-400",
    barFrom: "from-sky-400/15",
    barTo: "to-cyan-400/10",
    borderActive: "border-sky-400/35",
    glowColor: "rgba(56,189,248,0.1)",
    badgeBg: "bg-sky-400",
    badgeBorder: "border-sky-300/40",
  },
} as const;

interface CapsuleTabProps {
  tab: CapsuleTabState;
  isActive?: boolean;
  onRestore: (id: string) => void;
  onClose: (id: string) => void;
}

function CapsuleTab({ tab, isActive = false, onRestore, onClose }: CapsuleTabProps) {
  const [isHovered, setIsHovered] = useState(false);
  const styles = capsuleKindStyles[tab.kind];

  const getIcon = (kind: CapsuleKind) => {
    switch (kind) {
      case "signal":
        return <Bell className="h-2.5 w-2.5" />;
      case "thread":
        return <MessageSquare className="h-2.5 w-2.5" />;
      case "profile":
        return <User className="h-2.5 w-2.5" />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 6 }}
      animate={{ 
        opacity: 1, 
        scale: 1, 
        y: isHovered ? -2 : 0,
      }}
      exit={{ opacity: 0, scale: 0.92, y: 6 }}
      transition={{ 
        ...timing.spring,
        y: timing.fast
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group relative"
    >
      {/* Hover glow underneath */}
      <motion.div
        initial={false}
        animate={{
          opacity: isHovered ? 0.6 : isActive ? 0.3 : 0,
          scale: isHovered ? 1.1 : 1,
        }}
        transition={timing.normal}
        className="pointer-events-none absolute -inset-1 -z-10 rounded-xl blur-2xl"
        style={{ background: `radial-gradient(ellipse at center, ${styles.glowColor}, transparent 70%)` }}
      />

      {/* Active indicator */}
      {isActive && (
        <motion.div
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-1 w-4 rounded-full bg-gradient-to-r from-cyan-400/50 via-cyan-400 to-cyan-400/50 shadow-[0_0_5px_rgba(34,211,238,0.4)]"
        />
      )}

      <div
        role="button"
        tabIndex={0}
        onClick={() => onRestore(tab.capsuleId)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onRestore(tab.capsuleId);
          }
        }}
        title={tab.title}
        aria-label={`Restore ${tab.title}`}
        className={cn(
          "relative flex h-[2.125rem] items-center overflow-hidden rounded-xl",
          "backdrop-blur-3xl bg-[#050a12]/90",
          "border transition-all duration-180",
          "cursor-pointer select-none",
          "outline-none focus-visible:ring-2 focus-visible:ring-cyan-neon/30 focus-visible:ring-offset-0",
          isActive
            ? cn("border-cyan-neon/30", styles.borderActive, "shadow-[0_2px_10px_rgba(0,0,0,0.25)]")
            : isHovered
              ? "border-white/15 shadow-[0_4px_14px_rgba(0,0,0,0.35)]"
              : "border-white/6 shadow-[0_2px_6px_rgba(0,0,0,0.15)]"
        )}
      >
        {/* Window title bar strip */}
        <motion.div
          initial={false}
          animate={{
            opacity: isHovered ? 1 : isActive ? 0.85 : 0.6,
          }}
          transition={timing.fast}
          className={cn(
            "absolute inset-x-0 top-0 h-[4px]",
            "bg-gradient-to-r",
            styles.barFrom,
            styles.barTo
          )}
        >
          {/* Animated shimmer on hover */}
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: isHovered ? "200%" : "-100%" }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent"
          />
        </motion.div>

        {/* Icon area */}
        <div className={cn(
          "flex h-full items-center justify-center px-2 pl-2.5",
          "border-r border-white/[0.04]"
        )}>
          <div className={cn(
            "flex h-5 w-5 items-center justify-center rounded-md",
            styles.iconBg,
            styles.iconColor,
            "transition-colors duration-180"
          )}>
            {getIcon(tab.kind)}
          </div>
        </div>

        {/* Title */}
        <div className="flex items-center gap-2 px-2 pr-2.5 min-w-0">
          <span className={cn(
            "font-mono text-[10px] tracking-wide truncate",
            "max-w-[4.5rem]",
            isHovered || isActive ? "text-slate-200" : "text-slate-400"
          )}>
            {tab.title}
          </span>
        </div>

        {/* Badge */}
        {tab.badgeCount ? (
          <div className="absolute -top-0.5 right-1.5">
            <span className={cn(
              "flex h-[14px] min-w-[14px] items-center justify-center rounded-full px-1",
              styles.badgeBg,
              "border",
              styles.badgeBorder,
              "text-[8px] font-bold text-black",
              "shadow-[0_1px_3px_rgba(0,0,0,0.25)]"
            )}>
              {tab.badgeCount > 9 ? "9+" : tab.badgeCount}
            </span>
          </div>
        ) : null}

        {/* Close button on hover */}
        <motion.div
          initial={{ opacity: 0, width: 0 }}
          animate={{ 
            opacity: isHovered ? 1 : 0,
            width: isHovered ? "auto" : 0
          }}
          transition={timing.fast}
          className="overflow-hidden"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose(tab.capsuleId);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label="Close capsule"
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-md mr-1.5",
              "text-slate-500 hover:text-white hover:bg-white/8",
              "transition-all duration-150"
            )}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </motion.div>
      </div>
    </motion.div>
  );
}

// ============================================================================
// SESSION RAIL
// ============================================================================

export function SessionRail({
  sessions,
  signals,
  user,
  capsuleTabs = [],
  sidebarOpen,
  shelfState,
  onMissionPlayPause,
  onMissionSkip,
  onOpenNewMenu,
  onOpenSession,
  onCloseSession,
  onOpenNotifications,
  onOpenMessages,
  onOpenProfile,
  onCloseShelf,
  onRestoreCapsule,
  onCloseCapsule,
  onHoverChange,
  className,
}: SessionRailProps) {
  const primary = sessions.find((s) => s.isPrimary) ?? sessions.find((s) => s.kind === "mission");
  const secondary = sessions.filter((s) => s.id !== primary?.id);
  const hasActiveMission = Boolean(primary);
  const sidebarInsetPx = sidebarOpen === undefined ? 0 : sidebarOpen ? 280 : 56;
  const shelfIsOpen = Boolean(shelfState?.isOpen && shelfState.mode);
  const shelfMode = shelfState?.mode ?? null;

  const toggleShelfMode = (mode: ShelfMode) => {
    if (shelfIsOpen && shelfMode === mode) {
      onCloseShelf?.();
      return;
    }
    if (mode === "signals") onOpenNotifications?.();
    if (mode === "comms") onOpenMessages?.();
    if (mode === "profile") onOpenProfile?.();
  };

  return (
    <nav
      aria-label="Focus Dock"
      data-testid="session-rail"
      style={{ left: sidebarInsetPx }}
      className={cn(
        "fixed bottom-0 right-0 z-20 pointer-events-none",
        "transition-[left] duration-200 ease-out",
        "pb-[env(safe-area-inset-bottom)]",
        className
      )}
    >
      {/* Docking seam: visually ties HUD to sidebar edge when expanded */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            data-testid="session-rail-seam"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={timing.normal}
            className={cn(
              "pointer-events-none absolute bottom-0 left-0",
              "h-[4.75rem] w-12"
            )}
          >
            <div className="absolute bottom-0 left-0 h-[4.25rem] w-px bg-gradient-to-t from-cyan-neon/40 via-cyan-neon/15 to-transparent shadow-[0_0_10px_rgba(34,211,238,0.25)]" />
            <div className="absolute bottom-0 left-0 h-[4.25rem] w-10 bg-gradient-to-r from-cyan-neon/10 via-cyan-neon/0 to-transparent blur-2xl" />
            <motion.div
              initial={false}
              animate={{ opacity: [0.15, 0.35, 0.15] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
              className="absolute bottom-2 left-0 h-12 w-12 rounded-full bg-gradient-radial from-cyan-neon/10 via-transparent to-transparent blur-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-center: Mission Dock */}
      <div
        data-testid="mission-dock"
        className="pointer-events-auto absolute bottom-2 left-0 right-0 flex justify-center px-2 md:px-3"
      >
        <div
          className={cn(
            "relative flex h-[4.25rem] items-center gap-3 px-3 md:px-4",
            "rounded-2xl",
            "w-full max-w-[52rem]",
            glass.container,
            glass.hover
          )}
          role="group"
          aria-label="Mission dock"
        >
          <div className="pointer-events-none absolute inset-x-0 -top-10 h-14 bg-gradient-to-t from-cyan-neon/[0.02] to-transparent blur-2xl" />

          <div className="flex flex-1 items-center justify-center gap-2.5 overflow-x-auto no-scrollbar px-2">
            <div className="flex min-w-max items-center gap-2.5">
              {primary ? (
                <PrimaryMissionPill
                  session={primary}
                  onOpen={onOpenSession}
                  onPlayPause={onMissionPlayPause}
                  onSkip={onMissionSkip}
                  onHoverChange={onHoverChange}
                />
              ) : (
                <GhostMissionPill onClick={onOpenNewMenu} />
              )}

              <div className="flex items-center gap-2">
                <AnimatePresence>
                  {secondary.map((session) => (
                    <motion.div
                      key={session.id}
                      initial={{ opacity: 0, scale: 0.9, width: 0 }}
                      animate={{ opacity: 1, scale: 1, width: "auto" }}
                      exit={{ opacity: 0, scale: 0.9, width: 0 }}
                      transition={timing.spring}
                    >
                      <SessionPill
                        session={session}
                        onOpen={onOpenSession}
                        onClose={onCloseSession}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {capsuleTabs.length > 0 && (secondary.length > 0 || primary) && (
                <div className="ml-1 flex items-center gap-2">
                  <div className="h-7 w-px bg-gradient-to-b from-transparent via-white/12 to-transparent" />
                  <span className="hidden text-[8px] font-mono uppercase tracking-[0.12em] text-slate-500/50 md:block">
                    Windows
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <AnimatePresence mode="popLayout">
                  {capsuleTabs.map((tab) => (
                    <CapsuleTab
                      key={tab.id}
                      tab={tab}
                      onRestore={onRestoreCapsule || (() => {})}
                      onClose={onCloseCapsule || (() => {})}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-right: Status Pod */}
      <div
        data-testid="status-pod"
        className="pointer-events-auto absolute bottom-2 right-2 md:right-3"
      >
        <motion.div
          layout
          transition={timing.spring}
          className={cn(
            "relative flex h-[4.25rem] items-center gap-2 px-2.5 md:px-3",
            "rounded-2xl",
            glass.container,
            glass.hover,
            shelfIsOpen && glass.active
          )}
          role="group"
          aria-label="Status pod"
        >
          <AnimatePresence initial={false}>
            {shelfIsOpen && shelfMode && (
              <motion.div
                key="shelf-indicator"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                transition={timing.fast}
                className="hidden items-center gap-2 pr-1 md:flex"
              >
                <span className="text-[9px] font-mono uppercase tracking-[0.14em] text-slate-300/80">
                  {shelfMode === "signals" && "Signals"}
                  {shelfMode === "comms" && "Comms"}
                  {shelfMode === "profile" && "Profile"}
                </span>
                {onCloseShelf && (
                  <button
                    type="button"
                    onClick={onCloseShelf}
                    aria-label="Close shelf"
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-lg",
                      "text-slate-400 border border-transparent",
                      buttonGlow
                    )}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <div className="h-5 w-px bg-white/8 mx-0.5" />
              </motion.div>
            )}
          </AnimatePresence>

          <IconButton
            icon={<Bell className="h-4 w-4" />}
            onClick={() => toggleShelfMode("signals")}
            badge={signals.notificationCount}
            tooltip="Notifications"
            isActive={shelfIsOpen && shelfMode === "signals"}
          />
          <IconButton
            icon={<MessageSquare className="h-4 w-4" />}
            onClick={() => toggleShelfMode("comms")}
            badge={signals.unreadMessagesCount}
            tooltip="Messages"
            isActive={shelfIsOpen && shelfMode === "comms"}
          />
          <div className="mx-0.5 hidden h-5 w-px bg-white/8 sm:block" />

          <YouChip
            user={user}
            hasActiveMission={hasActiveMission}
            onClick={() => toggleShelfMode("profile")}
          />
        </motion.div>
      </div>
    </nav>
  );
}
