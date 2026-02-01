/**
 * RunsView - Refactored run command deck
 *
 * Uses modular components and hooks for maintainability.
 * Implements artifact caching for performance.
 */
import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Panel } from "@/components/layout/Panel";
import { PanelHeader } from "@/components/layout/PanelHeader";
import { Button } from "@/components/ui";
import { useProject } from "@/context/ProjectContext";
import { getRunDetails, startJob } from "@/services";
import type { RunDetails } from "@/types";

import {
  RunSidebar,
  RunHero,
  ArtifactList,
  ArtifactPreview,
  RunOutput,
  NewRunModal,
  TrustPanel,
} from "./components";

import { useJobEvents, useArtifacts, useArtifactCache } from "./hooks";

/**
 * RunsView - Main runs feature view
 */
export function RunsView() {
  const { activeProject, runs, serverInfo, refreshRuns } = useProject();
  const [searchParams] = useSearchParams();
  const queryRunId = searchParams.get("runId");
  const queryTrust = searchParams.get("trust");
  const queryArtifact = searchParams.get("artifact");

  // Run selection
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [runDetails, setRunDetails] = useState<RunDetails | null>(null);

  // Job events (output, exit codes)
  const { exitCodes, getOutput, initJob } = useJobEvents();

  // Artifacts
  const {
    artifacts,
    activeArtifact,
    activeArtifactRelPath,
    loadArtifacts,
    selectArtifact,
    clearArtifacts,
  } = useArtifacts();

  // Artifact content cache
  const artifactCache = useArtifactCache();
  const [artifactText, setArtifactText] = useState<string | null>(null);
  const [isLoadingArtifact, setIsLoadingArtifact] = useState(false);

  // New run modal
  const [isNewRunOpen, setIsNewRunOpen] = useState(false);

  // Error state
  const [error, setError] = useState<string | null>(null);

  // Trust panel visibility
  const [showTrustPanel, setShowTrustPanel] = useState(queryTrust === "1");
  const autoSelectArtifactRef = useRef<string | null>(null);

  // Derived state
  const activeRun = useMemo(
    () => runs.find((r) => r.id === activeRunId) ?? null,
    [runs, activeRunId]
  );

  const activeArtifactUrl = useMemo(() => {
    if (!activeArtifact || !serverInfo) return null;
    return `${serverInfo.base_url}${activeArtifact.url}`;
  }, [activeArtifact, serverInfo]);

  const activeRunOutput = activeRunId ? getOutput(activeRunId) : "";

  const gateHealth = useMemo(() => {
    if (!runDetails) return null;
    const passed = runDetails.gatesPassed ?? 0;
    const failed = runDetails.gatesFailed ?? 0;
    const total = passed + failed;
    if (failed > 0) {
      return {
        tone: "warn" as const,
        label: "Blocking failures",
        detail: `${failed} failed · ${passed} passed`,
      };
    }
    if (total > 0) {
      return {
        tone: "ok" as const,
        label: "Healthy",
        detail: `${passed} passed`,
      };
    }
    return {
      tone: "pending" as const,
      label: "Pending",
      detail: "No gate results yet",
    };
  }, [runDetails]);

  // Select run and load artifacts
  const handleSelectRun = useCallback(
    async (runId: string) => {
      setActiveRunId(runId);
      selectArtifact(null);
      setArtifactText(null);

      if (activeProject) {
        try {
          await loadArtifacts(activeProject.root, runId);
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    },
    [activeProject, loadArtifacts, selectArtifact]
  );

  useEffect(() => {
    if (queryTrust === "1") {
      setShowTrustPanel(true);
    }
  }, [queryTrust]);

  useEffect(() => {
    let cancelled = false;
    if (!activeProject || !activeRunId) {
      setRunDetails(null);
      return;
    }

    getRunDetails({ projectRoot: activeProject.root, runId: activeRunId })
      .then((details) => {
        if (!cancelled) {
          setRunDetails(details);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRunDetails(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeProject, activeRunId]);

  useEffect(() => {
    if (!queryRunId || !activeProject) return;
    if (activeRunId === queryRunId) return;
    const exists = runs.some((run) => run.id === queryRunId);
    if (!exists) return;
    void handleSelectRun(queryRunId);
  }, [queryRunId, activeProject, activeRunId, runs, handleSelectRun]);

  // Select artifact and load content (with caching)
  const handleSelectArtifact = useCallback(
    async (relPath: string) => {
      selectArtifact(relPath);
      setArtifactText(null);

      const artifact = artifacts.find((a) => a.relPath === relPath);
      if (!artifact || !serverInfo) return;

      // Only load text-based artifacts
      if (artifact.kind !== "json" && artifact.kind !== "text" && artifact.kind !== "html") {
        return;
      }

      const url = `${serverInfo.base_url}${artifact.url}`;
      setIsLoadingArtifact(true);

      try {
        const content = await artifactCache.fetchArtifact(url, artifact.kind);
        setArtifactText(content);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setIsLoadingArtifact(false);
      }
    },
    [artifacts, serverInfo, selectArtifact, artifactCache]
  );

  useEffect(() => {
    if (!queryArtifact || !activeRunId) return;
    if (queryRunId && activeRunId !== queryRunId) return;
    const key = `${activeRunId}:${queryArtifact}`;
    if (autoSelectArtifactRef.current === key) return;
    const artifact = artifacts.find((a) => a.relPath === queryArtifact);
    if (!artifact) return;
    autoSelectArtifactRef.current = key;
    void handleSelectArtifact(artifact.relPath);
  }, [queryArtifact, queryRunId, activeRunId, artifacts, handleSelectArtifact]);

  // Start new run
  const handleNewRun = useCallback(
    async (command: string, label: string) => {
      if (!activeProject) {
        throw new Error("No active project");
      }

      const job = await startJob({
        projectRoot: activeProject.root,
        command,
        label: label || null,
      });

      // Initialize job tracking
      initJob(job.runId);

      // Refresh and select
      await refreshRuns();
      await handleSelectRun(job.runId);
    },
    [activeProject, initJob, refreshRuns, handleSelectRun]
  );

  // Clear artifacts when project changes
  useEffect(() => {
    clearArtifacts();
    setActiveRunId(null);
  }, [activeProject?.root, clearArtifacts]);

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
                onClick={() => setIsNewRunOpen(true)}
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

        <NewRunModal
          isOpen={isNewRunOpen}
          onClose={() => setIsNewRunOpen(false)}
          onSubmit={handleNewRun}
        />

        <div className="runs-body">
          <RunSidebar
            runs={runs}
            activeRunId={activeRunId}
            projectRoot={activeProject?.root ?? null}
            exitCodes={exitCodes}
            onSelectRun={handleSelectRun}
          />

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
                <RunHero
                  run={activeRun}
                  artifactCount={artifacts.length}
                  exitCode={exitCodes[activeRun.id]}
                  serverInfo={serverInfo}
                  gateHealth={gateHealth}
                />

                {/* Trust verification toggle */}
                <div className="run-trust-toggle">
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={() => setShowTrustPanel((v) => !v)}
                  >
                    {showTrustPanel ? "Hide Trust" : "Show Trust"}
                  </Button>
                </div>

                {/* Trust verification panel */}
                {showTrustPanel && serverInfo && (
                  <TrustPanel runId={activeRun.id} baseUrl={serverInfo.base_url} />
                )}

                <div className="run-grid">
                  <ArtifactList
                    artifacts={artifacts}
                    activeArtifactRelPath={activeArtifactRelPath}
                    onSelectArtifact={handleSelectArtifact}
                  />

                  <div className="run-preview-stack">
                    <ArtifactPreview
                      artifact={activeArtifact}
                      artifactUrl={activeArtifactUrl}
                      artifactText={artifactText}
                      isLoading={isLoadingArtifact}
                    />

                    <RunOutput output={activeRunOutput} />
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

// Re-export for backwards compatibility
export { RunsView as RunsView2 };
