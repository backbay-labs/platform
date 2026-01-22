/**
 * Aegis View
 *
 * Main view for Aegis security features:
 * - Permission management
 * - Agent sandbox (aegis-shell) with 3D shield visualization
 * - Transparency log
 *
 * Forge-inspired layout:
 * - Toolbar with centered tabs
 * - Left filter sidebar
 * - 3D Shield Arena (sandbox tab)
 * - Status bar at bottom
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import { PermissionDialog } from "./components/PermissionDialog";
import { ShellManager } from "./components/ShellManager";
import { TransparencyLog } from "./components/TransparencyLog";
import { SandboxArena } from "./components/SandboxArena";
import { RunDetailsPanel } from "./components/RunDetailsPanel";
import {
  getPermissionStatus,
  getAegisStatus,
  listShellRuns,
  initShell,
  type PermissionStatus,
  type PermissionLevel,
  type AegisStatus,
  type ShellRunStatus,
} from "@/services/aegisService";
import "./AegisView.css";

type AegisTab = "sandbox" | "transparency";

interface FilterState {
  showRunning: boolean;
  showStopped: boolean;
  modeWasm: boolean;
  modeLocal: boolean;
}

export function AegisView() {
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus | null>(null);
  const [aegisStatus, setAegisStatus] = useState<AegisStatus | null>(null);
  const [runs, setRuns] = useState<ShellRunStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [requestedLevel, setRequestedLevel] = useState<PermissionLevel>("network");
  const [activeTab, setActiveTab] = useState<AegisTab>("sandbox");
  const [filters, setFilters] = useState<FilterState>({
    showRunning: true,
    showStopped: true,
    modeWasm: true,
    modeLocal: true,
  });
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [hoveredRunId, setHoveredRunId] = useState<string | null>(null);
  const [showNewRunForm, setShowNewRunForm] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const [permStatus, aegStatus, runList] = await Promise.all([
        getPermissionStatus(),
        getAegisStatus(),
        listShellRuns(),
      ]);
      setPermissionStatus(permStatus);
      setAegisStatus(aegStatus);
      setRuns(runList);

      // Initialize shell manager
      await initShell();

      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load Aegis status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 10000);
    return () => clearInterval(interval);
  }, [loadStatus]);

  const handleRequestPermission = (level: PermissionLevel) => {
    setRequestedLevel(level);
    setShowPermissionDialog(true);
  };

  const handlePermissionGranted = async (status: PermissionStatus) => {
    setPermissionStatus(status);
    // Reinitialize shell with new permissions
    await initShell();
  };

  const activeFiltersCount = [
    !filters.showRunning,
    !filters.showStopped,
    !filters.modeWasm,
    !filters.modeLocal,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setFilters({
      showRunning: true,
      showStopped: true,
      modeWasm: true,
      modeLocal: true,
    });
  };

  // Filter runs based on current filter state
  const filteredRuns = useMemo(() => {
    return runs.filter((run) => {
      // Status filter
      if (run.running && !filters.showRunning) return false;
      if (!run.running && !filters.showStopped) return false;
      // Mode filter
      if (run.mode === "wasm" && !filters.modeWasm) return false;
      if (run.mode === "local" && !filters.modeLocal) return false;
      return true;
    });
  }, [runs, filters]);

  // Active run for details panel (hover preview or locked selection)
  const activeRun = useMemo(() => {
    if (hoveredRunId) {
      return filteredRuns.find((r) => r.runId === hoveredRunId);
    }
    return filteredRuns.find((r) => r.runId === selectedRunId);
  }, [filteredRuns, hoveredRunId, selectedRunId]);

  // Count stats for status bar
  const runningRuns = runs.filter(r => r.running).length;
  const totalEvents = runs.reduce((sum, r) => sum + r.eventCount, 0);
  const totalViolations = runs.reduce((sum, r) => sum + r.violationCount, 0);
  const checkpointCount = aegisStatus?.localCheckpointCount ?? 0;

  if (loading) {
    return (
      <div className="aegis-view">
        <div className="aegis-view__loading">
          <div className="aegis-view__spinner" />
          <span>Initializing Aegis...</span>
        </div>
      </div>
    );
  }

  const currentLevel = permissionStatus?.currentLevel ?? "basic";
  const flags = permissionStatus?.flags;

  return (
    <div className="aegis-view">
      {/* Toolbar */}
      <div className="aegis-toolbar">
        {/* Centered tabs */}
        <div className="aegis-view-tabs">
          <button
            className={`aegis-view-tab ${activeTab === "sandbox" ? "active" : ""}`}
            onClick={() => setActiveTab("sandbox")}
          >
            <span className="aegis-view-tab-icon">
              <SigilIcon name="prompt" size={14} />
            </span>
            <span className="aegis-view-tab-label">Sandbox</span>
          </button>
          <button
            className={`aegis-view-tab ${activeTab === "transparency" ? "active" : ""}`}
            onClick={() => setActiveTab("transparency")}
          >
            <span className="aegis-view-tab-icon">
              <SigilIcon name="flow" size={14} />
            </span>
            <span className="aegis-view-tab-label">Transparency Log</span>
          </button>
        </div>

        {/* Right actions */}
        <div className="aegis-toolbar-right">
          <button
            className="aegis-new-btn"
            onClick={() => setShowNewRunForm(true)}
          >
            <span>+ New Run</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="aegis-view__error">
          {error}
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {/* Main content area */}
      <div className="aegis-main">
        {/* Filter sidebar */}
        <div className="aegis-filters">
          <div className="aegis-filters-panel">
            <div className="aegis-filters-header">
              <h3>
                Filters
                {activeFiltersCount > 0 && (
                  <span className="filter-count">{activeFiltersCount}</span>
                )}
              </h3>
              {activeFiltersCount > 0 && (
                <button className="aegis-filters-clear" onClick={clearFilters}>
                  Clear
                </button>
              )}
            </div>

            <div className="aegis-filters-content">
              {/* Status filter section */}
              <div className="aegis-filter-section">
                <h4 className="aegis-filter-title">Status</h4>
                <label className="aegis-filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.showRunning}
                    onChange={(e) => setFilters(f => ({ ...f, showRunning: e.target.checked }))}
                  />
                  <span className="aegis-filter-label">Running</span>
                  <span className="aegis-filter-count">{runningRuns}</span>
                </label>
                <label className="aegis-filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.showStopped}
                    onChange={(e) => setFilters(f => ({ ...f, showStopped: e.target.checked }))}
                  />
                  <span className="aegis-filter-label">Stopped</span>
                  <span className="aegis-filter-count">{runs.length - runningRuns}</span>
                </label>
              </div>

              {/* Mode filter section */}
              <div className="aegis-filter-section">
                <h4 className="aegis-filter-title">Mode</h4>
                <label className="aegis-filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.modeWasm}
                    onChange={(e) => setFilters(f => ({ ...f, modeWasm: e.target.checked }))}
                  />
                  <span className="aegis-filter-label">Wasm Sandbox</span>
                </label>
                <label className="aegis-filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.modeLocal}
                    onChange={(e) => setFilters(f => ({ ...f, modeLocal: e.target.checked }))}
                  />
                  <span className="aegis-filter-label">Local</span>
                </label>
              </div>

              {/* Permission Level */}
              <div className="aegis-filter-section">
                <h4 className="aegis-filter-title">Security Level</h4>
                <div className="aegis-permission-card">
                  <div className="aegis-permission-card__header">
                    <div className="aegis-permission-card__title">
                      <div className="aegis-permission-card__icon">
                        <SigilIcon name="shield" size={14} />
                      </div>
                      <h2>Level</h2>
                    </div>
                    <span className={`aegis-level-badge ${currentLevel}`}>
                      {currentLevel.charAt(0).toUpperCase() + currentLevel.slice(1)}
                    </span>
                  </div>

                  <div className="aegis-permission-flags">
                    <div className={`aegis-flag ${flags?.wasmSandbox ? "enabled" : ""}`}>
                      <span className="aegis-flag__icon">{flags?.wasmSandbox ? "✓" : "○"}</span>
                      Wasm
                    </div>
                    <div className={`aegis-flag ${flags?.policyGuards ? "enabled" : ""}`}>
                      <span className="aegis-flag__icon">{flags?.policyGuards ? "✓" : "○"}</span>
                      Guards
                    </div>
                    <div className={`aegis-flag ${flags?.receipts ? "enabled" : ""}`}>
                      <span className="aegis-flag__icon">{flags?.receipts ? "✓" : "○"}</span>
                      Receipts
                    </div>
                  </div>

                  {permissionStatus?.upgradeAvailable && (
                    <div className="aegis-permission-upgrade">
                      <p>Unlock more security features</p>
                      <div className="aegis-upgrade-buttons">
                        {currentLevel === "basic" && (
                          <button
                            onClick={() => handleRequestPermission("network")}
                            className="aegis-upgrade-btn network"
                          >
                            <SigilIcon name="cosmograph" size={12} />
                            Network
                          </button>
                        )}
                        {(currentLevel === "basic" || currentLevel === "network") && (
                          <button
                            onClick={() => handleRequestPermission("full")}
                            className="aegis-upgrade-btn full"
                          >
                            <SigilIcon name="shield" size={12} />
                            Full
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Canvas - main content */}
        <div className="aegis-canvas">
          {activeTab === "sandbox" && (
            <section className="aegis-section aegis-section--sandbox">
              {/* 3D Shield Arena (~40% height) */}
              <div className="aegis-arena-container">
                <SandboxArena
                  runs={filteredRuns}
                  selectedRunId={selectedRunId}
                  hoveredRunId={hoveredRunId}
                  onRunSelect={setSelectedRunId}
                  onRunHover={setHoveredRunId}
                  onNewRun={() => setShowNewRunForm(true)}
                />
              </div>

              {/* Details Panel (~50% height) */}
              <div className="aegis-details-container">
                {activeRun ? (
                  <RunDetailsPanel
                    run={activeRun}
                    permissionFlags={permissionStatus?.flags}
                    isPreview={hoveredRunId !== null && selectedRunId !== hoveredRunId}
                  />
                ) : (
                  <div className="aegis-details-empty">
                    <p>
                      {filteredRuns.length > 0
                        ? "Select a shield to view run details"
                        : "No sandbox runs yet. Start one to monitor AI agents."}
                    </p>
                  </div>
                )}
              </div>

              {/* New Run Form Modal */}
              {showNewRunForm && (
                <div className="aegis-modal-overlay" onClick={() => setShowNewRunForm(false)}>
                  <div className="aegis-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="aegis-modal-header">
                      <h3>New Sandbox Run</h3>
                      <button
                        className="aegis-modal-close"
                        onClick={() => setShowNewRunForm(false)}
                      >
                        ×
                      </button>
                    </div>
                    <div className="aegis-modal-content">
                      <ShellManager
                        onRunStarted={(runId) => {
                          console.log("Run started:", runId);
                          setShowNewRunForm(false);
                          setSelectedRunId(runId);
                          loadStatus();
                        }}
                        onRunStopped={(runId, exitCode) => {
                          console.log("Run stopped:", runId, exitCode);
                          loadStatus();
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === "transparency" && (
            <section className="aegis-section">
              <TransparencyLog
                onLogStarted={(logId) => console.log("Log started:", logId)}
                onLogStopped={() => console.log("Log stopped")}
              />
            </section>
          )}
        </div>
      </div>

      {/* Status Bar */}
      <div className="aegis-status">
        <div className="aegis-status-content">
          <div className="aegis-status-item">
            <span className={`aegis-status-indicator ${runningRuns > 0 ? "running" : ""}`} />
            <span>{runningRuns} active runs</span>
          </div>
          <div className="aegis-status-item">
            <span className="aegis-status-icon">
              <SigilIcon name="flow" size={10} />
            </span>
            <span>{totalEvents} events</span>
          </div>
          {totalViolations > 0 && (
            <div className="aegis-status-item">
              <span className="aegis-status-indicator breach" />
              <span>{totalViolations} violations</span>
            </div>
          )}
          <div className="aegis-status-item">
            <span className={`aegis-status-indicator ${aegisStatus?.localRunning ? "secure" : ""}`} />
            <span>{checkpointCount} checkpoints</span>
          </div>
          <div className="aegis-status-item">
            <span className={`aegis-status-indicator ${currentLevel === "full" ? "secure" : currentLevel === "network" ? "active" : ""}`} />
            <span>Level: {currentLevel}</span>
          </div>
        </div>
      </div>

      {/* Permission Dialog */}
      {showPermissionDialog && (
        <PermissionDialog
          level={requestedLevel}
          onGranted={handlePermissionGranted}
          onDeclined={() => setShowPermissionDialog(false)}
          onClose={() => setShowPermissionDialog(false)}
        />
      )}
    </div>
  );
}

export default AegisView;
