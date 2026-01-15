import React from "react";
import type { KernelSnapshot, ServerInfo } from "@/types";
import { SyncStatusIndicator } from "./SyncStatusIndicator";
import { ThemeSwitcher } from "@/theme";

interface CommandBarProps {
  /** Current active agent/toolchain */
  activeAgent?: string | null;
  /** Current generation number */
  generation?: number | null;
  /** Server connection info */
  serverInfo?: ServerInfo | null;
  /** Kernel state */
  kernelState?: "idle" | "running" | "processing" | "error";
  /** Kernel snapshot for status info */
  kernelSnapshot?: KernelSnapshot | null;
  /** Callback when command palette should open */
  onOpenCommandPalette?: () => void;
  /** Callback for sync button click */
  onSyncClick?: () => void;
  /** Callback for sync settings click */
  onSyncSettingsClick?: () => void;
}

export function CommandBar({
  activeAgent,
  generation,
  serverInfo,
  kernelState = "idle",
  kernelSnapshot,
  onOpenCommandPalette,
  onSyncClick,
  onSyncSettingsClick,
}: CommandBarProps) {
  // Kernel status glyph based on state
  const getKernelGlyph = () => {
    switch (kernelState) {
      case "running":
        return { icon: "\u25C9", className: "glyph-running text-active" }; // ◉
      case "processing":
        return { icon: "\u25C8", className: "glyph-processing text-active" }; // ◈
      case "error":
        return { icon: "\u26A0", className: "glyph-error text-error" }; // ⚠
      default:
        return { icon: "\u25CB", className: "glyph-idle text-tertiary" }; // ○
    }
  };

  const glyph = getKernelGlyph();

  const workcellCount = kernelSnapshot?.workcells?.length ?? 0;
  // Active workcells are those without a terminal proofStatus (passed/failed)
  const activeWorkcells =
    kernelSnapshot?.workcells?.filter(
      (w) => w.proofStatus && !["passed", "failed"].includes(w.proofStatus)
    )?.length ?? 0;
  const issueCount = kernelSnapshot?.issues?.length ?? 0;
  const readyIssueCount = kernelSnapshot?.issues?.filter((issue) => issue.ready)?.length ?? 0;
  const isConnected = Boolean(serverInfo?.base_url);

  const kernelHealthTone =
    kernelState === "error"
      ? "error"
      : kernelState === "processing"
        ? "warn"
        : kernelState === "running"
          ? "ok"
          : "idle";

  return (
    <header className="command-bar">
      <div className="command-bar-left">
        {/* Logo */}
        <div className="command-bar-logo">
          <div className="command-bar-logo-glyph">◈</div>
          <span>CYNTRA</span>
        </div>
      </div>

      {/* Search / Command Palette Trigger */}
      <button className="command-bar-search" onClick={onOpenCommandPalette} type="button">
        <span>⌘K</span>
        <span>Search & Command...</span>
        <kbd>⌘K</kbd>
      </button>

      <div className="command-bar-right">
        <div className="command-bar-health">
          <div className={`health-pill ${isConnected ? "ok" : "error"}`}>
            <span className="health-dot" />
            <span>{isConnected ? "Server online" : "Server offline"}</span>
          </div>
          <div className={`health-pill ${kernelHealthTone}`}>
            <span className="health-dot" />
            <span>Kernel {kernelState}</span>
          </div>
          {issueCount > 0 && (
            <div className="health-pill">
              <span>Issues</span>
              <span className="font-mono">
                {readyIssueCount}/{issueCount}
              </span>
            </div>
          )}
          {workcellCount > 0 && (
            <div className="health-pill">
              <span>Workcells</span>
              <span className="font-mono">
                {activeWorkcells}/{workcellCount}
              </span>
            </div>
          )}
        </div>

        {/* Active agent indicator */}
        {activeAgent && (
          <div className="command-bar-indicator">
            <span
              className={`agent-indicator-dot ${activeAgent}`}
              style={{ width: 8, height: 8 }}
            />
            <span>{activeAgent}</span>
          </div>
        )}

        {/* Generation counter */}
        {generation !== null && generation !== undefined && (
          <div className="command-bar-indicator font-mono">gen:{generation}</div>
        )}

        {/* Cloud sync status */}
        <SyncStatusIndicator
          onSyncClick={onSyncClick}
          onSettingsClick={onSyncSettingsClick}
        />

        <div className="command-bar-theme">
          <ThemeSwitcher />
        </div>

        {/* Kernel status glyph */}
        <div className={`kernel-glyph ${glyph.className}`} title={`Kernel: ${kernelState}`}>
          {glyph.icon}
        </div>
      </div>
    </header>
  );
}

export default CommandBar;
