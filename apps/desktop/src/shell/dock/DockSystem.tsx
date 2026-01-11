/**
 * DockSystem - Main container for the dock/capsule system
 *
 * Renders:
 * - Floating capsules (output, events, artifacts, inspector, terminal)
 * - Session rail at the bottom
 * - Shelf panel when opened
 */

import React, { useCallback, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDock } from "./DockContext";
import { Capsule } from "./Capsule";
import { SessionRail } from "./SessionRail";
import type { DockCapsuleState, CapsuleViewMode, ShelfMode } from "./types";

// =============================================================================
// Design Tokens
// =============================================================================

const timing = {
  fast: { duration: 0.15, ease: "easeOut" as const },
  normal: { duration: 0.2, ease: "easeOut" as const },
  spring: { type: "spring" as const, damping: 25, stiffness: 300 },
};

// =============================================================================
// Shelf Panel
// =============================================================================

interface ShelfPanelProps {
  mode: ShelfMode;
  onClose: () => void;
  children?: ReactNode;
}

function ShelfPanel({ mode, onClose, children }: ShelfPanelProps) {
  const titles: Record<ShelfMode, string> = {
    events: "Kernel Events",
    output: "Job Output",
    artifacts: "Artifacts",
  };

  return (
    <motion.div
      className="dock-shelf-panel"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={timing.spring}
    >
      <div className="dock-shelf-header">
        <h3 className="dock-shelf-title">{titles[mode]}</h3>
        <button
          type="button"
          className="dock-shelf-close"
          onClick={onClose}
          title="Close"
        >
          <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
            <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
          </svg>
        </button>
      </div>
      <div className="dock-shelf-content">
        {children || (
          <div className="dock-shelf-empty">
            <span className="dock-shelf-empty-icon">📋</span>
            <span>No {mode} to display</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// =============================================================================
// Capsule Content Renderers
// =============================================================================

interface CapsuleContentProps {
  capsule: DockCapsuleState;
}

function OutputContent({ capsule }: CapsuleContentProps) {
  const output = capsule.sourceData as string | undefined;
  return (
    <div className="capsule-content-output">
      <pre className="capsule-output-log">
        {output || "No output yet..."}
      </pre>
    </div>
  );
}

function EventsContent({ capsule }: CapsuleContentProps) {
  const events = capsule.sourceData as Array<{ type: string; message: string; timestamp: string }> | undefined;
  return (
    <div className="capsule-content-events">
      {events?.length ? (
        <ul className="capsule-events-list">
          {events.map((event, i) => (
            <li key={i} className="capsule-event-item">
              <span className="capsule-event-type">{event.type}</span>
              <span className="capsule-event-message">{event.message}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="capsule-empty">No events</div>
      )}
    </div>
  );
}

function ArtifactContent({ capsule }: CapsuleContentProps) {
  return (
    <div className="capsule-content-artifact">
      <div className="capsule-artifact-preview">
        <span className="capsule-artifact-icon">📄</span>
        <span className="capsule-artifact-path">{capsule.sourceId || "Unknown artifact"}</span>
      </div>
    </div>
  );
}

function InspectorContent({ capsule }: CapsuleContentProps) {
  const data = capsule.sourceData as Record<string, unknown> | undefined;
  return (
    <div className="capsule-content-inspector">
      <pre className="capsule-inspector-json">
        {data ? JSON.stringify(data, null, 2) : "No data"}
      </pre>
    </div>
  );
}

function TerminalContent({ capsule }: CapsuleContentProps) {
  return (
    <div className="capsule-content-terminal">
      <div className="capsule-terminal-placeholder">
        Terminal: {capsule.sourceId || capsule.id}
      </div>
    </div>
  );
}

function getCapsuleContent(capsule: DockCapsuleState): ReactNode {
  switch (capsule.kind) {
    case "output":
      return <OutputContent capsule={capsule} />;
    case "events":
      return <EventsContent capsule={capsule} />;
    case "artifact":
      return <ArtifactContent capsule={capsule} />;
    case "inspector":
      return <InspectorContent capsule={capsule} />;
    case "terminal":
      return <TerminalContent capsule={capsule} />;
    default:
      return null;
  }
}

// =============================================================================
// Capsule Stack Layout
// =============================================================================

interface CapsuleStackProps {
  capsules: DockCapsuleState[];
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleViewMode: (id: string, mode: CapsuleViewMode) => void;
}

function CapsuleStack({
  capsules,
  onClose,
  onMinimize,
  onToggleViewMode,
}: CapsuleStackProps) {
  return (
    <div className="dock-capsule-stack">
      <AnimatePresence>
        {capsules.map((capsule, index) => (
          <motion.div
            key={capsule.id}
            className="dock-capsule-wrapper"
            style={{
              zIndex: 100 + index,
              // Stack capsules with slight offset
              transform: `translateX(${index * 8}px)`,
            }}
            layout
          >
            <Capsule
              capsule={capsule}
              onClose={onClose}
              onMinimize={onMinimize}
              onToggleViewMode={onToggleViewMode}
            >
              {getCapsuleContent(capsule)}
            </Capsule>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// =============================================================================
// DockSystem Component
// =============================================================================

interface DockSystemProps {
  /** Custom shelf content renderer */
  renderShelfContent?: (mode: ShelfMode) => ReactNode;
  /** Events count for session rail badge */
  eventsCount?: number;
  /** Callback when a session is opened */
  onOpenSession?: (id: string) => void;
  /** Callback when a session is closed */
  onCloseSession?: (id: string) => void;
  /** Additional class name */
  className?: string;
}

export function DockSystem({
  renderShelfContent,
  eventsCount = 0,
  onOpenSession,
  onCloseSession,
  className,
}: DockSystemProps) {
  const {
    visibleCapsules,
    shelf,
    closeCapsule,
    minimizeCapsule,
    setViewMode,
    closeShelf,
  } = useDock();

  const handleToggleViewMode = useCallback(
    (id: string, mode: CapsuleViewMode) => {
      setViewMode(id, mode);
    },
    [setViewMode]
  );

  return (
    <div className={`dock-system ${className ?? ""}`}>
      {/* Floating capsules area */}
      <div className="dock-capsules-area">
        <CapsuleStack
          capsules={visibleCapsules}
          onClose={closeCapsule}
          onMinimize={minimizeCapsule}
          onToggleViewMode={handleToggleViewMode}
        />
      </div>

      {/* Shelf panel (slides up from bottom) */}
      <AnimatePresence>
        {shelf.isOpen && shelf.mode && (
          <ShelfPanel mode={shelf.mode} onClose={closeShelf}>
            {renderShelfContent?.(shelf.mode)}
          </ShelfPanel>
        )}
      </AnimatePresence>

      {/* Session rail (always visible at bottom) */}
      <SessionRail
        eventsCount={eventsCount}
        onOpenSession={onOpenSession}
        onCloseSession={onCloseSession}
      />
    </div>
  );
}

// =============================================================================
// Export index
// =============================================================================

export { DockProvider, useDock, useCapsule, useCapsulesByKind } from "./DockContext";
export { Capsule, CapsuleTab } from "./Capsule";
export { SessionRail } from "./SessionRail";
export type * from "./types";

export default DockSystem;
