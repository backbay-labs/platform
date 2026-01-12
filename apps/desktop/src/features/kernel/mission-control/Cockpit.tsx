/**
 * Cockpit - Swarm Control Surface
 *
 * Redesigned command center for kernel operations:
 * - Primary controls: Run/Watch/Stop + Parallelism gauge
 * - Secondary controls in expandable panel: Quality, Focus, Route, Toggles
 * - Live status indicators
 *
 * Keyboard shortcuts:
 * - Space: Toggle run/stop
 * - W: Toggle watch mode
 * - S: Toggle speculate
 * - 1-5: Set parallelism level
 * - Esc: Close options panel
 */

import React, { useCallback, useEffect, useState, useRef } from "react";
import type { CockpitState, CockpitActions, Parallelism } from "./types";
import {
  PlayIcon,
  StopIcon,
  WatchIcon,
  WatchActiveIcon,
  OptionsIcon,
  ChevronDownIcon,
  SpeculateIcon,
  RetryIcon,
  AggressiveIcon,
  FilterIcon,
  RouteIcon,
  QualityIcon,
} from "./CockpitIcons";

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

  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);

  // Close options on outside click
  useEffect(() => {
    if (!optionsOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target as Node)) {
        setOptionsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [optionsOpen]);

  const handleParallelismClick = useCallback(
    (level: Parallelism) => {
      if (!disabled) actions.setParallelism(level);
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
        case "Escape":
          setOptionsOpen(false);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disabled, isRunning, runMode, actions]);

  // Count active toggles for badge
  const activeToggles = [speculateEnabled, autoRetry, aggressiveMode].filter(Boolean).length;
  const hasFilters = focusFilter !== null || toolchainOverride !== null;

  return (
    <div className={`cockpit-v2 ${className}`} data-disabled={disabled} data-running={isRunning}>
      {/* Primary Controls Group */}
      <div className="cockpit-v2-primary">
        {/* Run/Stop Button */}
        {isRunning && runMode !== "watch" ? (
          <button
            className="cockpit-v2-btn cockpit-v2-btn--stop"
            onClick={actions.stop}
            disabled={disabled}
            title="Stop (Space)"
          >
            <StopIcon size={18} />
            <span className="cockpit-v2-btn-label">Stop</span>
          </button>
        ) : (
          <button
            className={`cockpit-v2-btn cockpit-v2-btn--run ${isRunning && runMode === "once" ? "active" : ""}`}
            onClick={actions.runOnce}
            disabled={disabled || isRunning}
            title="Run once (Space)"
          >
            <PlayIcon size={18} />
            <span className="cockpit-v2-btn-label">Run</span>
          </button>
        )}

        {/* Watch Button */}
        <button
          className={`cockpit-v2-btn cockpit-v2-btn--watch ${runMode === "watch" ? "active" : ""}`}
          onClick={runMode === "watch" ? actions.stop : actions.runWatch}
          disabled={disabled}
          title={runMode === "watch" ? "Stop watching (W)" : "Watch mode (W)"}
        >
          {runMode === "watch" ? (
            <WatchActiveIcon size={18} className="cockpit-v2-icon-pulse" />
          ) : (
            <WatchIcon size={18} />
          )}
          <span className="cockpit-v2-btn-label">
            {runMode === "watch" ? "Watching" : "Watch"}
          </span>
        </button>
      </div>

      {/* Parallelism Gauge */}
      <div className="cockpit-v2-gauge">
        <span className="cockpit-v2-gauge-label">Parallel</span>
        <div className="cockpit-v2-gauge-track">
          {([1, 2, 3, 4, 5] as Parallelism[]).map((level) => (
            <button
              key={level}
              className={`cockpit-v2-gauge-segment ${parallelism >= level ? "active" : ""}`}
              onClick={() => handleParallelismClick(level)}
              disabled={disabled}
              title={`${level} concurrent workcell${level > 1 ? "s" : ""} (${level})`}
              aria-label={`Set parallelism to ${level}`}
            >
              <span className="cockpit-v2-gauge-segment-inner" />
            </button>
          ))}
        </div>
        <span className="cockpit-v2-gauge-value">{parallelism}x</span>
      </div>

      {/* Divider */}
      <div className="cockpit-v2-divider" />

      {/* Options Panel */}
      <div className="cockpit-v2-options" ref={optionsRef}>
        <button
          className={`cockpit-v2-options-trigger ${optionsOpen ? "open" : ""} ${activeToggles > 0 || hasFilters ? "has-active" : ""}`}
          onClick={() => setOptionsOpen(!optionsOpen)}
          disabled={disabled}
          title="Options"
        >
          <OptionsIcon size={16} />
          {(activeToggles > 0 || hasFilters) && (
            <span className="cockpit-v2-options-badge">
              {activeToggles + (hasFilters ? 1 : 0)}
            </span>
          )}
          <ChevronDownIcon size={14} className={`cockpit-v2-chevron ${optionsOpen ? "open" : ""}`} />
        </button>

        {optionsOpen && (
          <div className="cockpit-v2-options-panel">
            {/* Quality Slider */}
            <div className="cockpit-v2-option-row">
              <div className="cockpit-v2-option-header">
                <QualityIcon size={14} />
                <span className="cockpit-v2-option-label">Quality</span>
              </div>
              <div className="cockpit-v2-quality-control">
                <span className="cockpit-v2-quality-label">Fast</span>
                <input
                  type="range"
                  className="cockpit-v2-quality-slider"
                  min="0"
                  max="1"
                  step="0.1"
                  value={qualityBias}
                  onChange={(e) => actions.setQualityBias(parseFloat(e.target.value))}
                  disabled={disabled}
                />
                <span className="cockpit-v2-quality-label">Deep</span>
              </div>
            </div>

            {/* Focus Filter */}
            <div className="cockpit-v2-option-row">
              <div className="cockpit-v2-option-header">
                <FilterIcon size={14} />
                <span className="cockpit-v2-option-label">Focus</span>
              </div>
              <div className="cockpit-v2-select-wrap">
                <select
                  className="cockpit-v2-select"
                  value={focusFilter ?? "all"}
                  onChange={(e) => actions.setFocusFilter(e.target.value === "all" ? null : e.target.value)}
                  disabled={disabled}
                >
                  <option value="all">All Issues</option>
                  <option value="ready">Ready</option>
                  <option value="running">Running</option>
                  <option value="attention">Attention</option>
                </select>
              </div>
            </div>

            {/* Toolchain Route */}
            <div className="cockpit-v2-option-row">
              <div className="cockpit-v2-option-header">
                <RouteIcon size={14} />
                <span className="cockpit-v2-option-label">Route</span>
              </div>
              <div className="cockpit-v2-select-wrap">
                <select
                  className="cockpit-v2-select"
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
            </div>

            {/* Divider */}
            <div className="cockpit-v2-panel-divider" />

            {/* Mode Toggles */}
            <div className="cockpit-v2-toggles">
              <button
                className={`cockpit-v2-toggle ${speculateEnabled ? "active" : ""}`}
                onClick={actions.toggleSpeculate}
                disabled={disabled}
                title="Speculate: Run multiple toolchains in parallel"
              >
                <SpeculateIcon size={14} />
                <span>Speculate</span>
              </button>

              <button
                className={`cockpit-v2-toggle ${autoRetry ? "active" : ""}`}
                onClick={actions.toggleAutoRetry}
                disabled={disabled}
                title="Auto-retry: Retry failed issues"
              >
                <RetryIcon size={14} />
                <span>Retry</span>
              </button>

              <button
                className={`cockpit-v2-toggle ${aggressiveMode ? "active" : ""}`}
                onClick={actions.toggleAggressiveMode}
                disabled={disabled}
                title="Aggressive: Skip verification, push faster"
              >
                <AggressiveIcon size={14} />
                <span>Fast</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Status Indicators (inline) */}
      {showStats && (
        <div className="cockpit-v2-status">
          <div className="cockpit-v2-status-item" data-status="ready" title="Ready issues">
            <span className="cockpit-v2-status-value">{showStats.ready}</span>
            <span className="cockpit-v2-status-dot" />
          </div>
          {showStats.running > 0 && (
            <div className="cockpit-v2-status-item" data-status="running" title="Running issues">
              <span className="cockpit-v2-status-value">{showStats.running}</span>
              <span className="cockpit-v2-status-dot" />
            </div>
          )}
          {showStats.failed > 0 && (
            <div className="cockpit-v2-status-item" data-status="failed" title="Failed issues">
              <span className="cockpit-v2-status-value">{showStats.failed}</span>
              <span className="cockpit-v2-status-dot" />
            </div>
          )}
          <div className="cockpit-v2-status-item" data-status="done" title="Completed issues">
            <span className="cockpit-v2-status-value">{showStats.done}</span>
            <span className="cockpit-v2-status-dot" />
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
    <div className="cockpit-v2-compact" data-disabled={disabled}>
      <button
        className={`cockpit-v2-btn-compact ${isRunning ? "active" : ""}`}
        onClick={isRunning ? actions.stop : actions.runOnce}
        disabled={disabled}
        title={isRunning ? "Stop" : "Run"}
      >
        {isRunning ? <StopIcon size={16} /> : <PlayIcon size={16} />}
      </button>

      <button
        className={`cockpit-v2-btn-compact ${runMode === "watch" ? "active" : ""}`}
        onClick={runMode === "watch" ? actions.stop : actions.runWatch}
        disabled={disabled}
        title={runMode === "watch" ? "Stop watching" : "Watch"}
      >
        {runMode === "watch" ? <WatchActiveIcon size={16} /> : <WatchIcon size={16} />}
      </button>

      <span className="cockpit-v2-compact-stat">{parallelism}x</span>
    </div>
  );
}

export default Cockpit;
