/**
 * RunsView2 - Run command deck
 *
 * Uses ProjectContext for project and runs list.
 * Manages artifact selection and loading locally.
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import { listen } from "@tauri-apps/api/event";
import { Panel } from "@/components/layout/Panel";
import { PanelHeader } from "@/components/layout/PanelHeader";
import { Badge, Button } from "@/components/ui";
import { useProject } from "@/context/ProjectContext";
import { getArtifacts as getArtifactsService, startJob } from "@/services";
import { stripAnsi } from "@/utils";
import type { ArtifactInfo } from "@/types";

function formatTimestamp(ms: number | null | undefined): string {
  if (ms == null) return "—";
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return "—";
  }
}

type RunStatus = "ready" | "running" | "success" | "failed";

type RunStatusInfo = {
  label: string;
  status: RunStatus;
};

function getRunStatus(exitCode: number | null | undefined): RunStatusInfo {
  if (exitCode === null) return { label: "Running", status: "running" };
  if (exitCode === 0) return { label: "Success", status: "success" };
  if (typeof exitCode === "number") return { label: `Exit ${exitCode}`, status: "failed" };
  return { label: "Idle", status: "ready" };
}

/**
 * Runs feature - manage Cyntra runs and artifacts
 */
export function RunsView2() {
  const { activeProject, runs, serverInfo, refreshRuns } = useProject();

  // Run selection state
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  // Artifact state
  const [artifacts, setArtifacts] = useState<ArtifactInfo[]>([]);
  const [activeArtifactRelPath, setActiveArtifactRelPath] = useState<string | null>(null);
  const [artifactText, setArtifactText] = useState<string | null>(null);

  // Job output tracking
  const [jobExitCodes, setJobExitCodes] = useState<Record<string, number | null | undefined>>({});
  const [jobOutputs, setJobOutputs] = useState<Record<string, string>>({});

  // New run modal state
  const [isNewRunOpen, setIsNewRunOpen] = useState(false);
  const [newRunCommand, setNewRunCommand] = useState("");
  const [newRunLabel, setNewRunLabel] = useState("");

  // Error state
  const [error, setError] = useState<string | null>(null);

  // Derived state
  const activeRun = useMemo(
    () => runs.find((r) => r.id === activeRunId) ?? null,
    [runs, activeRunId]
  );

  const activeArtifact = useMemo(
    () => artifacts.find((a) => a.relPath === activeArtifactRelPath) ?? null,
    [artifacts, activeArtifactRelPath]
  );

  const activeArtifactUrl = useMemo(() => {
    if (!activeArtifact || !serverInfo) return null;
    return `${serverInfo.base_url}${activeArtifact.url}`;
  }, [activeArtifact, serverInfo]);

  // Subscribe to job events
  useEffect(() => {
    const unlistenOutput = listen<{ run_id: string; data: string }>("job:output", (event) => {
      const { run_id, data } = event.payload;
      if (run_id === activeRunId) {
        setJobOutputs((prev) => ({
          ...prev,
          [run_id]: (prev[run_id] ?? "") + data,
        }));
      }
    });

    const unlistenExit = listen<{ run_id: string; exit_code: number | null }>(
      "job:exit",
      (event) => {
        const { run_id, exit_code } = event.payload;
        setJobExitCodes((prev) => ({
          ...prev,
          [run_id]: exit_code,
        }));
      }
    );

    return () => {
      unlistenOutput.then((fn) => fn());
      unlistenExit.then((fn) => fn());
    };
  }, [activeRunId]);

  // Load artifacts when run is selected
  const loadArtifacts = useCallback(
    async (runId: string) => {
      if (!activeProject) return [];

      try {
        const list = await getArtifactsService({
          projectRoot: activeProject.root,
          runId,
        });
        setArtifacts(list);
        return list;
      } catch (e) {
        setError(String(e));
        return [];
      }
    },
    [activeProject]
  );

  const selectRun = useCallback(
    async (runId: string) => {
      setActiveRunId(runId);
      setActiveArtifactRelPath(null);
      setArtifactText(null);
      await loadArtifacts(runId);
    },
    [loadArtifacts]
  );

  const selectArtifact = useCallback(
    async (relPath: string) => {
      setActiveArtifactRelPath(relPath);
      setArtifactText(null);

      const artifact = artifacts.find((a) => a.relPath === relPath);
      if (!artifact || !serverInfo) return;

      if (artifact.kind !== "json" && artifact.kind !== "text" && artifact.kind !== "html") return;

      try {
        const url = `${serverInfo.base_url}${artifact.url}`;
        const res = await fetch(url, { cache: "no-store" });
        const text = await res.text();
        const cleanedText = stripAnsi(text);

        if (artifact.kind === "json") {
          try {
            setArtifactText(JSON.stringify(JSON.parse(text), null, 2));
            return;
          } catch {
            // fall through
          }
        }
        setArtifactText(cleanedText);
      } catch (e) {
        setError(String(e));
      }
    },
    [artifacts, serverInfo]
  );

  const handleNewRun = useCallback(async () => {
    if (!activeProject) return;
    if (!newRunCommand.trim()) {
      setError("Command is required.");
      return;
    }

    try {
      const job = await startJob({
        projectRoot: activeProject.root,
        command: newRunCommand.trim(),
        label: newRunLabel.trim() || null,
      });

      // Mark as running
      setJobExitCodes((prev) => ({ ...prev, [job.runId]: null }));
      setJobOutputs((prev) => ({ ...prev, [job.runId]: "" }));

      setIsNewRunOpen(false);
      setNewRunCommand("");
      setNewRunLabel("");

      // Refresh runs list and select the new run
      await refreshRuns();
      await selectRun(job.runId);
    } catch (e) {
      setError(String(e));
    }
  }, [activeProject, newRunCommand, newRunLabel, refreshRuns, selectRun]);

  const runDirHint = activeProject ? `${activeProject.root}/.cyntra/runs` : "—";
  const activeRunExitCode = activeRun ? jobExitCodes[activeRun.id] : undefined;
  const activeRunStatus = getRunStatus(activeRunExitCode);
  const activeRunUpdated = activeRun ? formatTimestamp(activeRun.modifiedMs) : "—";

  return (
    <div className="runs-view">
      <Panel className="runs-panel">
        <PanelHeader
          title="Runs"
          subtitle={
            activeProject
              ? `Project: ${activeProject.root}`
              : "Select a project to inspect runs."
          }
          actions={
            <div className="row">
              <Button
                variant="primary"
                onClick={() => {
                  setNewRunCommand("ls -la");
                  setNewRunLabel("");
                  setIsNewRunOpen(true);
                }}
                disabled={!activeProject}
              >
                New Run
              </Button>
              <Button onClick={() => refreshRuns()} disabled={!activeProject}>
                Refresh
              </Button>
            </div>
          }
        />

        {error && (
          <div className="runs-alert" role="alert">
            <div className="runs-alert-text">{error}</div>
            <Button variant="ghost" size="small" onClick={() => setError(null)}>
              Dismiss
            </Button>
          </div>
        )}

        {isNewRunOpen && (
          <div className="runs-new-run">
            <div className="runs-new-run-title">Start a new run</div>
            <div className="runs-new-run-fields">
              <div>
                <div className="runs-label">Command</div>
                <input
                  className="runs-input"
                  type="text"
                  value={newRunCommand}
                  onChange={(e) => setNewRunCommand(e.target.value)}
                  placeholder="ls -la"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleNewRun();
                    if (e.key === "Escape") setIsNewRunOpen(false);
                  }}
                />
              </div>
              <div>
                <div className="runs-label">Label (optional)</div>
                <input
                  className="runs-input"
                  type="text"
                  value={newRunLabel}
                  onChange={(e) => setNewRunLabel(e.target.value)}
                  placeholder="my-run"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleNewRun();
                    if (e.key === "Escape") setIsNewRunOpen(false);
                  }}
                />
              </div>
            </div>
            <div className="runs-new-run-actions">
              <Button variant="primary" onClick={handleNewRun}>
                Start
              </Button>
              <Button variant="ghost" onClick={() => setIsNewRunOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        <div className="runs-body">
          <aside className="runs-sidebar">
            <div>
              <div className="runs-kicker">Runbook</div>
              <div className="runs-sidebar-title">Run History</div>
              <div className="runs-sidebar-meta">
                {activeProject ? activeProject.root : "No project selected"}
              </div>
            </div>

            <div className="runs-list">
              {!activeProject && (
                <div className="runs-list-empty">Select a project first.</div>
              )}
              {activeProject && runs.length === 0 && (
                <div className="runs-list-empty">
                  No runs yet. Output is expected under <code>.cyntra/runs/</code>.
                </div>
              )}
              {runs.map((run) => {
                const status = getRunStatus(jobExitCodes[run.id]);
                return (
                  <button
                    key={run.id}
                    type="button"
                    className="runs-list-item"
                    data-active={run.id === activeRunId}
                    onClick={() => selectRun(run.id)}
                  >
                    <div className="runs-item-title">{run.id}</div>
                    <div className="runs-item-meta">{status.label}</div>
                    <div className="runs-item-meta">{formatTimestamp(run.modifiedMs)}</div>
                    <Badge status={status.status}>{status.label}</Badge>
                  </button>
                );
              })}
            </div>

            <div className="runs-sidebar-footer">
              <div className="runs-footer-title">Run Directory</div>
              <div className="runs-footer-value">{runDirHint}</div>
            </div>
          </aside>

          <section className="runs-main">
            {!activeProject && (
              <div className="runs-empty">
                <div className="runs-empty-title">Select a project to continue</div>
                <div className="runs-empty-text">
                  Choose a repo root to unlock run history, artifacts, and live output.
                </div>
              </div>
            )}

            {activeProject && !activeRun && (
              <div className="runs-empty">
                <div className="runs-empty-title">Pick a run to inspect</div>
                <div className="runs-empty-text">
                  Select a run on the left to see artifacts, logs, and runtime output.
                </div>
              </div>
            )}

            {activeProject && activeRun && (
              <div className="runs-detail-stack">
                <div className="run-hero">
                  <div className="run-hero-top">
                    <div>
                      <div className="run-hero-kicker">Active run</div>
                      <div className="run-hero-title">{activeRun.id}</div>
                      <div className="run-hero-path">{activeRun.dir}</div>
                    </div>
                    <div className="run-hero-actions">
                      <Badge status={activeRunStatus.status}>{activeRunStatus.label}</Badge>
                      {serverInfo && (
                        <a
                          className="run-link"
                          href={`${serverInfo.base_url}/artifacts/${activeRun.id}/terminal.log`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open Log
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="run-hero-metrics">
                    <div className="run-metric">
                      <div className="run-metric-label">Artifacts</div>
                      <div className="run-metric-value">{artifacts.length}</div>
                    </div>
                    <div className="run-metric">
                      <div className="run-metric-label">Last updated</div>
                      <div className="run-metric-value">{activeRunUpdated}</div>
                    </div>
                    <div className="run-metric">
                      <div className="run-metric-label">Exit status</div>
                      <div className="run-metric-value">{activeRunStatus.label}</div>
                    </div>
                  </div>
                </div>

                <div className="run-grid">
                  <div className="run-panel">
                    <div className="run-panel-header">
                      <div className="run-panel-title">Artifacts</div>
                      <Badge status={artifacts.length > 0 ? "success" : "ready"}>
                        {artifacts.length}
                      </Badge>
                    </div>

                    <div className="run-artifact-list">
                      {artifacts.length === 0 && (
                        <div className="runs-list-empty">No artifacts found.</div>
                      )}
                      {artifacts.map((artifact) => (
                        <button
                          key={artifact.relPath}
                          type="button"
                          className="run-artifact-item"
                          data-active={artifact.relPath === activeArtifactRelPath}
                          onClick={() => selectArtifact(artifact.relPath)}
                        >
                          <div className="run-artifact-title">{artifact.relPath}</div>
                          <div className="run-artifact-meta">
                            {artifact.kind} · {artifact.sizeBytes.toLocaleString()} bytes
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="run-preview-stack">
                    <div className="run-panel">
                      <div className="run-panel-header">
                        <div className="run-panel-title">Preview</div>
                        {activeArtifact && <div className="run-panel-subtitle">{activeArtifact.kind}</div>}
                      </div>

                      {!activeArtifact && (
                        <div className="runs-empty-text">Select an artifact to preview.</div>
                      )}

                      {activeArtifact && (
                        <div className="run-preview">
                          <div className="run-preview-title">{activeArtifact.relPath}</div>
                          <div className="run-preview-meta">
                            {activeArtifact.kind} · {activeArtifact.sizeBytes.toLocaleString()} bytes
                          </div>

                          {activeArtifact.kind === "image" && activeArtifactUrl && (
                            <img
                              src={activeArtifactUrl}
                              alt={activeArtifact.relPath}
                              className="run-preview-image"
                            />
                          )}

                          {(activeArtifact.kind === "json" ||
                            activeArtifact.kind === "text" ||
                            activeArtifact.kind === "html") && (
                            <pre className="run-preformatted">
                              {artifactText ?? "Loading..."}
                            </pre>
                          )}

                          {activeArtifactUrl && (
                            <a
                              className="run-link"
                              href={activeArtifactUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Open Artifact
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {jobOutputs[activeRun.id] && (
                      <div className="run-panel">
                        <div className="run-panel-header">
                          <div className="run-panel-title">Live output</div>
                        </div>
                        <div className="run-output">
                          <div className="run-output-title">Streaming console</div>
                          <pre className="run-preformatted">{jobOutputs[activeRun.id]}</pre>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </Panel>
    </div>
  );
}
