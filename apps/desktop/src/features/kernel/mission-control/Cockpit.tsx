/**
 * Cockpit - Swarm Control Surface
 *
 * The "joystick" for steering kernel operations:
 * - Run/Pause/Stop controls
 * - Parallelism throttle
 * - Quality vs Speed dial
 * - Focus filters
 * - Mode toggles
 */

import React, { useCallback } from "react";
import type { CockpitState, CockpitActions, Parallelism } from "./types";

interface CockpitProps {
  state: CockpitState;
  actions: CockpitActions;
  disabled?: boolean;
  className?: string;
}

export function Cockpit({ state, actions, disabled = false, className = "" }: CockpitProps) {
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
