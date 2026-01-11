/**
 * Cockpit - Swarm Control Surface
 *
 * The "joystick" for steering kernel operations:
 * - Run/Pause/Stop controls
 * - Parallelism throttle (1-5x concurrent workcells)
 * - Quality vs Speed dial
 * - Focus filters (Ready/Running/Failed)
 * - Toolchain routing override
 * - Mode toggles (Speculate, Auto-retry, Aggressive)
 *
 * Keyboard shortcuts:
 * - Space: Toggle run/stop
 * - W: Toggle watch mode
 * - S: Toggle speculate
 * - 1-5: Set parallelism level
 */

import React, { useCallback, useEffect } from "react";
import type { CockpitState, CockpitActions, Parallelism } from "./types";

interface CockpitProps {
  state: CockpitState;
  actions: CockpitActions;
  disabled?: boolean;
  showStats?: {
    ready: number;
    running: number;
    failed: number;
    done: number;
  };
  className?: string;
}

export function Cockpit({
  state,
  actions,
  disabled = false,
  showStats,
  className = "",
}: CockpitProps) {
  const {
    runMode,
    isRunning,
    parallelism,
    qualityBias,
    focusFilter,
    toolchainOverride,
    speculateEnabled,
    autoRetry,
    aggressiveMode,
  } = state;

  const handleParallelismClick = useCallback(
    (level: Parallelism) => {
      if (!disabled) actions.setParallelism(level);
    },
    [actions, disabled]
  );

  const handleQualityChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!disabled) actions.setQualityBias(parseFloat(e.target.value));
    },
    [actions, disabled]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger in input fields
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      switch (e.key) {
        case " ": // Space: toggle run/stop
          e.preventDefault();
          if (isRunning) {
            actions.stop();
          } else {
            actions.runOnce();
          }
          break;
        case "w":
        case "W": // W: toggle watch mode
          e.preventDefault();
          if (runMode === "watch") {
            actions.stop();
          } else {
            actions.runWatch();
          }
          break;
        case "s":
        case "S": // S: toggle speculate
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            actions.toggleSpeculate();
          }
          break;
        case "1":
        case "2":
        case "3":
        case "4":
        case "5": // 1-5: parallelism
          if (!e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            actions.setParallelism(parseInt(e.key) as Parallelism);
          }
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disabled, isRunning, runMode, actions]);

  return (
    <div className={`cockpit ${className}`} data-disabled={disabled}>
      {/* Primary Controls */}
      <div className="cockpit-section cockpit-primary">
        <button
          className={`cockpit-btn cockpit-btn-run ${runMode === "once" && isRunning ? "active" : ""}`}
          onClick={actions.runOnce}
          disabled={disabled || isRunning}
          title="Run once - process ready issues"
        >
          <span className="cockpit-btn-icon">▶</span>
          <span className="cockpit-btn-label">RUN</span>
        </button>

        <button
          className={`cockpit-btn cockpit-btn-watch ${runMode === "watch" ? "active" : ""}`}
          onClick={runMode === "watch" ? actions.stop : actions.runWatch}
          disabled={disabled}
          title={runMode === "watch" ? "Stop watching" : "Watch - continuous processing"}
        >
          <span className="cockpit-btn-icon">{runMode === "watch" ? "◉" : "👁"}</span>
          <span className="cockpit-btn-label">{runMode === "watch" ? "WATCHING" : "WATCH"}</span>
        </button>

        <button
          className="cockpit-btn cockpit-btn-stop"
          onClick={actions.stop}
          disabled={disabled || !isRunning}
          title="Stop all processing"
        >
          <span className="cockpit-btn-icon">⏹</span>
          <span className="cockpit-btn-label">STOP</span>
        </button>
      </div>

      {/* Parallelism Throttle */}
      <div className="cockpit-section cockpit-parallelism">
        <label className="cockpit-label">PARALLEL</label>
        <div className="cockpit-parallelism-dots">
          {([1, 2, 3, 4, 5] as Parallelism[]).map((level) => (
            <button
              key={level}
              className={`cockpit-dot ${parallelism >= level ? "active" : ""}`}
              onClick={() => handleParallelismClick(level)}
              disabled={disabled}
              title={`${level} concurrent workcell${level > 1 ? "s" : ""}`}
            />
          ))}
        </div>
        <span className="cockpit-value">{parallelism}x</span>
      </div>

      {/* Quality vs Speed Dial */}
      <div className="cockpit-section cockpit-quality">
        <label className="cockpit-label">QUALITY</label>
        <div className="cockpit-slider-container">
          <span className="cockpit-slider-label">Speed</span>
          <input
            type="range"
            className="cockpit-slider"
            min="0"
            max="1"
            step="0.1"
            value={qualityBias}
            onChange={handleQualityChange}
            disabled={disabled}
          />
          <span className="cockpit-slider-label">Thorough</span>
        </div>
      </div>

      {/* Focus Filter */}
      <div className="cockpit-section cockpit-focus">
        <label className="cockpit-label">FOCUS</label>
        <select
          className="cockpit-select"
          value={focusFilter ?? "all"}
          onChange={(e) => actions.setFocusFilter(e.target.value === "all" ? null : e.target.value)}
          disabled={disabled}
        >
          <option value="all">All Issues</option>
          <option value="ready">Ready Only</option>
          <option value="running">Running Only</option>
          <option value="failed">Failed Only</option>
        </select>
      </div>

      {/* Toolchain Override */}
      <div className="cockpit-section cockpit-toolchain">
        <label className="cockpit-label">ROUTE</label>
        <select
          className="cockpit-select"
          value={toolchainOverride ?? "auto"}
          onChange={(e) =>
            actions.setToolchainOverride(e.target.value === "auto" ? null : e.target.value)
          }
          disabled={disabled}
        >
          <option value="auto">Auto</option>
          <option value="claude">Claude</option>
          <option value="codex">Codex</option>
          <option value="opencode">OpenCode</option>
          <option value="crush">Crush</option>
        </select>
      </div>

      {/* Mode Toggles */}
      <div className="cockpit-section cockpit-toggles">
        <button
          className={`cockpit-toggle ${speculateEnabled ? "active" : ""}`}
          onClick={actions.toggleSpeculate}
          disabled={disabled}
          title="Speculate: Run multiple toolchains in parallel, pick best result"
        >
          <span className="cockpit-toggle-indicator" />
          <span className="cockpit-toggle-label">Speculate</span>
        </button>

        <button
          className={`cockpit-toggle ${autoRetry ? "active" : ""}`}
          onClick={actions.toggleAutoRetry}
          disabled={disabled}
          title="Auto-retry: Automatically retry failed issues"
        >
          <span className="cockpit-toggle-indicator" />
          <span className="cockpit-toggle-label">Auto-retry</span>
        </button>

        <button
          className={`cockpit-toggle ${aggressiveMode ? "active" : ""}`}
          onClick={actions.toggleAggressiveMode}
          disabled={disabled}
          title="Aggressive: Skip verification, push faster"
        >
          <span className="cockpit-toggle-indicator" />
          <span className="cockpit-toggle-label">Aggressive</span>
        </button>
      </div>

      {/* Status Indicators (optional) */}
      {showStats && (
        <div className="cockpit-section cockpit-status">
          <div className="cockpit-status-item ready" title="Ready issues">
            <span className="cockpit-status-value">{showStats.ready}</span>
            <span className="cockpit-status-label">Ready</span>
          </div>
          <div className="cockpit-status-item running" title="Running issues">
            <span className="cockpit-status-value">{showStats.running}</span>
            <span className="cockpit-status-label">Running</span>
          </div>
          {showStats.failed > 0 && (
            <div className="cockpit-status-item failed" title="Failed issues">
              <span className="cockpit-status-value">{showStats.failed}</span>
              <span className="cockpit-status-label">Failed</span>
            </div>
          )}
          <div className="cockpit-status-item done" title="Completed issues">
            <span className="cockpit-status-value">{showStats.done}</span>
            <span className="cockpit-status-label">Done</span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Compact cockpit for smaller viewports
 */
export function CockpitCompact({
  state,
  actions,
  disabled = false,
}: Omit<CockpitProps, "className">) {
  const { runMode, isRunning, parallelism } = state;

  return (
    <div className="cockpit-compact" data-disabled={disabled}>
      <button
        className={`cockpit-btn-sm ${isRunning ? "active" : ""}`}
        onClick={isRunning ? actions.stop : actions.runOnce}
        disabled={disabled}
      >
        {isRunning ? "⏹" : "▶"}
      </button>

      <button
        className={`cockpit-btn-sm ${runMode === "watch" ? "active" : ""}`}
        onClick={runMode === "watch" ? actions.stop : actions.runWatch}
        disabled={disabled}
      >
        {runMode === "watch" ? "◉" : "👁"}
      </button>

      <span className="cockpit-compact-stat">{parallelism}x</span>
    </div>
  );
}

export default Cockpit;
