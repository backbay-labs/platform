/**
 * SessionRail - Bottom activity bar
 *
 * Shows active sessions (runs, builds, terminals) and minimized capsules.
 * Provides quick access to notifications and shelf panels.
 */

import React, { useState, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDock } from "./DockContext";
import { CapsuleTab } from "./Capsule";
import type { SessionItem, ShelfMode } from "./types";

// =============================================================================
// Design Tokens
// =============================================================================

const timing = {
  fast: { duration: 0.15, ease: "easeOut" as const },
  normal: { duration: 0.2, ease: "easeOut" as const },
  spring: { type: "spring" as const, damping: 24, stiffness: 300 },
};

// =============================================================================
// Icons
// =============================================================================

function ActivityIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M6 2a.5.5 0 0 1 .47.33L10 12.036l1.53-4.208A.5.5 0 0 1 12 7.5h3.5a.5.5 0 0 1 0 1h-3.15l-1.88 5.17a.5.5 0 0 1-.94 0L6 3.964 4.47 8.171A.5.5 0 0 1 4 8.5H.5a.5.5 0 0 1 0-1h3.15l1.88-5.17A.5.5 0 0 1 6 2z" />
    </svg>
  );
}

function TerminalIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M6 9a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1h-3A.5.5 0 0 1 6 9zM3.854 4.146a.5.5 0 1 0-.708.708L4.793 6.5 3.146 8.146a.5.5 0 1 0 .708.708l2-2a.5.5 0 0 0 0-.708l-2-2z" />
      <path d="M2 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2H2z" />
    </svg>
  );
}

function BuildIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M1 0L0 1l2.2 3.081a1 1 0 0 0 .815.419h.07a1 1 0 0 1 .708.293l2.675 2.675-2.617 2.654A3.003 3.003 0 0 0 0 13a3 3 0 1 0 5.878-.851l2.654-2.617.968.968-.305.914a1 1 0 0 0 .242 1.023l3.27 3.27a.997.997 0 0 0 1.414 0l1.586-1.586a.997.997 0 0 0 0-1.414l-3.27-3.27a1 1 0 0 0-1.023-.242L10.5 9.5l-.96-.96 2.68-2.643A3.005 3.005 0 0 0 16 3c0-.269-.035-.53-.102-.777l-2.14 2.141L12 4l-.364-1.757L13.777.102a3 3 0 0 0-3.675 3.68L7.462 6.46 4.793 3.793a1 1 0 0 1-.293-.707v-.071a1 1 0 0 0-.419-.814L1 0z" />
    </svg>
  );
}

function EventsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M14 1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h12zM2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2H2z" />
      <path d="M3 4a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 4zm0 4a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 8zm0 4a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5z" />
    </svg>
  );
}

function ArtifactsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h3A1.5 1.5 0 0 1 7 2.5v3A1.5 1.5 0 0 1 5.5 7h-3A1.5 1.5 0 0 1 1 5.5v-3zM2.5 2a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3zm6.5.5A1.5 1.5 0 0 1 10.5 1h3A1.5 1.5 0 0 1 15 2.5v3A1.5 1.5 0 0 1 13.5 7h-3A1.5 1.5 0 0 1 9 5.5v-3zm1.5-.5a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3zM1 10.5A1.5 1.5 0 0 1 2.5 9h3A1.5 1.5 0 0 1 7 10.5v3A1.5 1.5 0 0 1 5.5 15h-3A1.5 1.5 0 0 1 1 13.5v-3zm1.5-.5a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3zm6.5.5A1.5 1.5 0 0 1 10.5 9h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 13.5v-3zm1.5-.5a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3z" />
    </svg>
  );
}

function OutputIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M5 3a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-1 0v-9A.5.5 0 0 1 5 3zm5.5.5a.5.5 0 0 0-1 0v9a.5.5 0 0 0 1 0v-9z" />
      <path d="M0 4.5A1.5 1.5 0 0 1 1.5 3h13A1.5 1.5 0 0 1 16 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 0 11.5v-7zM1.5 4a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h13a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.5-.5h-13z" />
    </svg>
  );
}

// =============================================================================
// Session Pill Component
// =============================================================================

interface SessionPillProps {
  session: SessionItem;
  onOpen?: (id: string) => void;
  onClose?: (id: string) => void;
}

function SessionPill({ session, onOpen, onClose }: SessionPillProps) {
  const [isHovered, setIsHovered] = useState(false);

  const statusClass = useMemo(() => {
    switch (session.status) {
      case "running":
        return "status-running";
      case "success":
        return "status-success";
      case "error":
        return "status-error";
      default:
        return "status-idle";
    }
  }, [session.status]);

  const Icon = useMemo(() => {
    switch (session.kind) {
      case "run":
        return ActivityIcon;
      case "terminal":
        return TerminalIcon;
      case "build":
        return BuildIcon;
    }
  }, [session.kind]);

  return (
    <motion.div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`session-pill ${statusClass} ${isHovered ? "hovered" : ""}`}
    >
      <button
        type="button"
        className="session-pill-main"
        onClick={() => onOpen?.(session.id)}
      >
        <span className="session-pill-status" />
        <Icon className="session-pill-icon" />
        <span className="session-pill-title">{session.title}</span>

        {session.progress !== undefined && session.status === "running" && (
          <div className="session-pill-progress">
            <div
              className="session-pill-progress-bar"
              style={{ width: `${session.progress * 100}%` }}
            />
          </div>
        )}
      </button>

      {/* Close button on hover */}
      <AnimatePresence>
        {isHovered && onClose && (
          <motion.button
            type="button"
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: "auto" }}
            exit={{ opacity: 0, width: 0 }}
            transition={timing.fast}
            className="session-pill-close"
            onClick={(e) => {
              e.stopPropagation();
              onClose(session.id);
            }}
            title="Close"
          >
            <svg viewBox="0 0 16 16" fill="currentColor" width="10" height="10">
              <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
            </svg>
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// =============================================================================
// Shelf Button Component
// =============================================================================

interface ShelfButtonProps {
  icon: React.ReactNode;
  label: string;
  mode: ShelfMode;
  badgeCount?: number;
  isActive?: boolean;
  onClick?: () => void;
}

function ShelfButton({ icon, label, mode: _mode, badgeCount, isActive, onClick }: ShelfButtonProps) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <button
      type="button"
      className={`shelf-button ${isActive ? "active" : ""}`}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      title={label}
      aria-pressed={isActive}
    >
      <motion.div
        className="shelf-button-glow"
        initial={false}
        animate={{
          opacity: isHovered && !isActive ? 0.4 : 0,
          scale: isHovered ? 1.05 : 0.95,
        }}
        transition={timing.normal}
      />

      {icon}

      {badgeCount ? (
        <span className="shelf-button-badge">
          {badgeCount > 9 ? "9+" : badgeCount}
        </span>
      ) : null}
    </button>
  );
}

// =============================================================================
// Session Rail Component
// =============================================================================

interface SessionRailProps {
  onOpenSession?: (id: string) => void;
  onCloseSession?: (id: string) => void;
  eventsCount?: number;
  className?: string;
}

export function SessionRail({
  onOpenSession,
  onCloseSession,
  eventsCount = 0,
  className,
}: SessionRailProps) {
  const {
    sessions,
    minimizedCapsules,
    shelf,
    restoreCapsule,
    closeCapsule,
    toggleShelf,
    closeShelf,
  } = useDock();

  const handleRestoreCapsule = useCallback(
    (id: string) => {
      restoreCapsule(id);
    },
    [restoreCapsule]
  );

  const handleCloseCapsule = useCallback(
    (id: string) => {
      closeCapsule(id);
    },
    [closeCapsule]
  );

  const hasSessions = sessions.length > 0;
  const hasCapsules = minimizedCapsules.length > 0;

  return (
    <nav
      className={`session-rail ${className ?? ""}`}
      aria-label="Session Rail"
    >
      {/* Main dock area */}
      <div className="session-rail-dock">
        {/* Sessions */}
        <div className="session-rail-sessions">
          <AnimatePresence>
            {sessions.map((session) => (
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

          {!hasSessions && (
            <span className="session-rail-empty">No active sessions</span>
          )}
        </div>

        {/* Divider between sessions and capsules */}
        {hasSessions && hasCapsules && (
          <div className="session-rail-divider">
            <div className="session-rail-divider-line" />
            <span className="session-rail-divider-label">Windows</span>
          </div>
        )}

        {/* Minimized capsules */}
        <div className="session-rail-capsules">
          <AnimatePresence mode="popLayout">
            {minimizedCapsules.map((capsule) => (
              <CapsuleTab
                key={capsule.id}
                capsule={capsule}
                onRestore={handleRestoreCapsule}
                onClose={handleCloseCapsule}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* Status pod (right side) */}
      <div className={`session-rail-status-pod ${shelf.isOpen ? "shelf-open" : ""}`}>
        {/* Shelf mode indicator when open */}
        <AnimatePresence>
          {shelf.isOpen && shelf.mode && (
            <motion.div
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={timing.fast}
              className="shelf-indicator"
            >
              <span className="shelf-indicator-label">
                {shelf.mode === "events" && "Events"}
                {shelf.mode === "output" && "Output"}
                {shelf.mode === "artifacts" && "Artifacts"}
              </span>
              <button
                type="button"
                className="shelf-indicator-close"
                onClick={closeShelf}
                title="Close shelf"
              >
                <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
                  <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
                </svg>
              </button>
              <div className="shelf-indicator-divider" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Shelf buttons */}
        <ShelfButton
          icon={<EventsIcon />}
          label="Events"
          mode="events"
          badgeCount={eventsCount}
          isActive={shelf.isOpen && shelf.mode === "events"}
          onClick={() => toggleShelf("events")}
        />

        <ShelfButton
          icon={<OutputIcon />}
          label="Output"
          mode="output"
          isActive={shelf.isOpen && shelf.mode === "output"}
          onClick={() => toggleShelf("output")}
        />

        <ShelfButton
          icon={<ArtifactsIcon />}
          label="Artifacts"
          mode="artifacts"
          isActive={shelf.isOpen && shelf.mode === "artifacts"}
          onClick={() => toggleShelf("artifacts")}
        />
      </div>
    </nav>
  );
}

export default SessionRail;
