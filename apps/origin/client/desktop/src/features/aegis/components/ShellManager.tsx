/**
 * Shell Manager Component
 *
 * Manages aegis-shell runs for sandboxing AI agents.
 * Shows active runs, allows starting new runs, and displays status.
 */

import { useState, useEffect, useCallback } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import {
  getShellInfo,
  listShellRuns,
  startShellRun,
  stopShellRun,
  type ShellInfo,
  type ShellRunStatus,
  type ShellRunConfig,
} from "@/services/aegisService";
import "./ShellManager.css";

interface ShellManagerProps {
  /** Callback when a run starts */
  onRunStarted?: (runId: string) => void;
  /** Callback when a run stops */
  onRunStopped?: (runId: string, exitCode: number | null) => void;
}

export function ShellManager({ onRunStarted, onRunStopped }: ShellManagerProps) {
  const [shellInfo, setShellInfo] = useState<ShellInfo | null>(null);
  const [runs, setRuns] = useState<ShellRunStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showNewRun, setShowNewRun] = useState(false);

  // New run form state
  const [newCommand, setNewCommand] = useState("claude-code");
  const [newWorkdir, setNewWorkdir] = useState("");
  const [newMode, setNewMode] = useState<"wasm" | "local">("wasm");
  const [newProxyLevel, setNewProxyLevel] = useState<"dns-only" | "logging-only">("dns-only");
  const [starting, setStarting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [info, runList] = await Promise.all([
        getShellInfo(),
        listShellRuns(),
      ]);
      setShellInfo(info);
      setRuns(runList);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load shell info");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    // Poll for updates
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, [loadData]);

  const handleStartRun = async () => {
    if (!newCommand.trim()) return;

    setStarting(true);
    setError(null);

    try {
      const config: ShellRunConfig = {
        command: newCommand,
        workdir: newWorkdir || undefined,
        mode: newMode,
        proxyLevel: newProxyLevel,
      };

      const runId = await startShellRun(config);
      onRunStarted?.(runId);
      setShowNewRun(false);
      setNewCommand("claude-code");
      setNewWorkdir("");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start run");
    } finally {
      setStarting(false);
    }
  };

  const handleStopRun = async (runId: string) => {
    try {
      const exitCode = await stopShellRun(runId);
      onRunStopped?.(runId, exitCode);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to stop run");
    }
  };

  if (loading) {
    return (
      <div className="aegis-shell-manager">
        <div className="aegis-shell-loading">Loading shell info...</div>
      </div>
    );
  }

  const isAvailable = shellInfo?.available ?? false;

  return (
    <div className="aegis-shell-manager">
      <div className="aegis-shell-header">
        <div className="aegis-shell-title">
          <div className="aegis-shell-icon">
            <SigilIcon name="prompt" size={16} />
          </div>
          <h3>Agent Sandbox</h3>
          <span className={`aegis-shell-status ${isAvailable ? "available" : "unavailable"}`}>
            {isAvailable ? "Ready" : "Not Available"}
          </span>
        </div>
        {isAvailable && (
          <button
            className="aegis-shell-new-btn"
            onClick={() => setShowNewRun(!showNewRun)}
          >
            {showNewRun ? "Cancel" : "+ New Run"}
          </button>
        )}
      </div>

      {!isAvailable && (
        <div className="aegis-shell-unavailable">
          <p>aegis-shell binary not found.</p>
          <p className="aegis-shell-hint">
            Build it with: <code>cargo build --release -p aegis-shell</code>
          </p>
        </div>
      )}

      {error && (
        <div className="aegis-shell-error">
          {error}
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {showNewRun && isAvailable && (
        <div className="aegis-shell-new-run">
          <div className="aegis-shell-form-group">
            <label>Command</label>
            <input
              type="text"
              value={newCommand}
              onChange={(e) => setNewCommand(e.target.value)}
              placeholder="claude-code"
              className="aegis-shell-input"
            />
          </div>

          <div className="aegis-shell-form-group">
            <label>Working Directory (optional)</label>
            <input
              type="text"
              value={newWorkdir}
              onChange={(e) => setNewWorkdir(e.target.value)}
              placeholder="/path/to/project"
              className="aegis-shell-input"
            />
          </div>

          <div className="aegis-shell-form-row">
            <div className="aegis-shell-form-group">
              <label>Execution Mode</label>
              <select
                value={newMode}
                onChange={(e) => setNewMode(e.target.value as "wasm" | "local")}
                className="aegis-shell-select"
              >
                <option value="wasm">Wasm Sandbox</option>
                <option value="local">Local (Guards Only)</option>
                {shellInfo?.microvmAvailable && (
                  <option value="microvm">MicroVM (High Security)</option>
                )}
              </select>
            </div>

            <div className="aegis-shell-form-group">
              <label>Network Filtering</label>
              <select
                value={newProxyLevel}
                onChange={(e) => setNewProxyLevel(e.target.value as "dns-only" | "logging-only")}
                className="aegis-shell-select"
              >
                <option value="dns-only">DNS Only</option>
                <option value="full-proxy">Full Proxy</option>
                <option value="logging-only">Logging Only</option>
              </select>
            </div>
          </div>

          <div className="aegis-shell-form-actions">
            <button
              onClick={handleStartRun}
              disabled={starting || !newCommand.trim()}
              className="aegis-shell-start-btn"
            >
              {starting ? "Starting..." : "Start Sandboxed Run"}
            </button>
          </div>
        </div>
      )}

      <div className="aegis-shell-runs">
        <h4>Active Runs ({runs.length})</h4>
        {runs.length === 0 ? (
          <div className="aegis-shell-empty">
            No active runs. Start one to sandbox an AI agent.
          </div>
        ) : (
          <div className="aegis-shell-run-list">
            {runs.map((run) => (
              <div key={run.runId} className="aegis-shell-run-item">
                <div className="aegis-shell-run-info">
                  <span className="aegis-shell-run-command">{run.command}</span>
                  <span className="aegis-shell-run-mode">{run.mode}</span>
                  <span className={`aegis-shell-run-status ${run.running ? "running" : "stopped"}`}>
                    {run.running ? "Running" : `Exited (${run.exitCode})`}
                  </span>
                </div>
                <div className="aegis-shell-run-stats">
                  <span title="Events">{run.eventCount} events</span>
                  {run.violationCount > 0 && (
                    <span className="aegis-shell-violations" title="Violations">
                      {run.violationCount} violations
                    </span>
                  )}
                </div>
                <div className="aegis-shell-run-actions">
                  {run.running && (
                    <button
                      onClick={() => handleStopRun(run.runId)}
                      className="aegis-shell-stop-btn"
                    >
                      Stop
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {shellInfo && (
        <div className="aegis-shell-info">
          <span>Version: {shellInfo.version || "unknown"}</span>
          <span>Modes: {shellInfo.supportedModes.join(", ")}</span>
        </div>
      )}
    </div>
  );
}

export default ShellManager;
