/**
 * ProjectsView2 - Project command deck
 *
 * Curated project list + active project details and env controls.
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import { Panel } from "@/components/layout/Panel";
import { PanelHeader } from "@/components/layout/PanelHeader";
import { Badge, Button } from "@/components/ui";
import { AddProjectModal } from "@/components/modals";
import { useProject } from "@/context/ProjectContext";
import { useTerminal } from "@/context/TerminalContext";
import {
  getGlobalEnv as getGlobalEnvService,
  setGlobalEnv as setGlobalEnvService,
  clearGlobalEnv as clearGlobalEnvService,
} from "@/services";
import { startJob } from "@/services";

function getProjectName(root: string): string {
  const parts = root.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? root;
}

function formatTimestamp(ms: number | null | undefined): string {
  if (ms == null) return "—";
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return "—";
  }
}

type IntegrationStatus = "success" | "blocked";

type IntegrationRow = {
  label: string;
  value: string | null;
  status: IntegrationStatus;
};

/**
 * Projects feature - manage project roots and configurations
 */
export function ProjectsView2() {
  const {
    projects,
    activeProject,
    activeProjectRoot,
    projectsHydrated,
    serverInfo,
    runs,
    error: projectError,
    clearError,
    addProject,
    setActiveProject,
  } = useProject();
  const { createSession } = useTerminal();

  // Global env state (local to this view)
  const [globalEnvText, setGlobalEnvText] = useState("");
  const [globalEnvLoaded, setGlobalEnvLoaded] = useState(false);
  const [globalEnvSaving, setGlobalEnvSaving] = useState(false);

  // Add project modal state
  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const [newProjectPath, setNewProjectPath] = useState("");

  // Error state
  const [error, setError] = useState<string | null>(null);

  const mergedError = error ?? projectError;

  // Load global env on mount
  useEffect(() => {
    let cancelled = false;

    async function loadGlobalEnv() {
      try {
        const envText = await getGlobalEnvService();
        if (!cancelled) {
          setGlobalEnvText(envText ?? "");
          setGlobalEnvLoaded(true);
        }
      } catch {
        // Ignore errors loading global env - not critical
        if (!cancelled) {
          setGlobalEnvLoaded(true);
        }
      }
    }

    loadGlobalEnv();

    return () => {
      cancelled = true;
    };
  }, []);

  const saveGlobalEnv = useCallback(async () => {
    setGlobalEnvSaving(true);
    try {
      await setGlobalEnvService(globalEnvText);
      setGlobalEnvLoaded(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setGlobalEnvSaving(false);
    }
  }, [globalEnvText]);

  const clearGlobalEnv = useCallback(async () => {
    setGlobalEnvSaving(true);
    try {
      await clearGlobalEnvService();
      setGlobalEnvText("");
    } catch (e) {
      setError(String(e));
    } finally {
      setGlobalEnvSaving(false);
    }
  }, []);

  const handleAddProject = useCallback(async () => {
    if (!newProjectPath.trim()) {
      setError("Project path is required.");
      return;
    }
    try {
      await addProject(newProjectPath.trim());
      setIsAddProjectOpen(false);
      setNewProjectPath("");
    } catch (e) {
      setError(String(e));
    }
  }, [newProjectPath, addProject]);

  const handleOpenAddProject = useCallback(() => {
    setError(null);
    setNewProjectPath("");
    setIsAddProjectOpen(true);
  }, []);

  const handleDismissError = useCallback(() => {
    setError(null);
    clearError();
  }, [clearError]);

  const createTerminal = useCallback(async () => {
    if (!activeProject) return;
    await createSession(activeProject.root);
  }, [activeProject, createSession]);

  const bootstrapCyntraKernel = useCallback(async () => {
    if (!activeProject) {
      setError("Select a project first.");
      return;
    }
    if (!activeProject.cyntra_kernel_dir) {
      setError("This project does not contain `kernel/`.");
      return;
    }

    const command = [
      "set -e",
      "mkdir -p .cyntra",
      "[ -x .cyntra/venv/bin/python ] || python3 -m venv .cyntra/venv",
      "source .cyntra/venv/bin/activate",
      "python -m pip install -U pip",
      'python -m pip install -e "kernel[dev]"',
    ].join(" && ");

    try {
      await startJob({
        projectRoot: activeProject.root,
        command,
        label: "bootstrap_cyntra_kernel",
      });
    } catch (e) {
      setError(String(e));
    }
  }, [activeProject]);

  const lastRunLabel = useMemo(() => {
    if (runs.length === 0) return "—";
    const latest = runs.reduce((current, run) => {
      if (!run.modifiedMs) return current;
      if (!current?.modifiedMs) return run;
      return run.modifiedMs > current.modifiedMs ? run : current;
    }, runs[0]);
    return formatTimestamp(latest?.modifiedMs ?? null);
  }, [runs]);

  const integrations = useMemo<IntegrationRow[]>(() => {
    if (!activeProject) return [];
    return [
      {
        label: "Root",
        value: activeProject.root,
        status: "success",
      },
      {
        label: "Viewer",
        value: activeProject.viewer_dir,
        status: activeProject.viewer_dir ? "success" : "blocked",
      },
      {
        label: "Kernel",
        value: activeProject.cyntra_kernel_dir,
        status: activeProject.cyntra_kernel_dir ? "success" : "blocked",
      },
      {
        label: "Immersa",
        value: activeProject.immersa_data_dir,
        status: activeProject.immersa_data_dir ? "success" : "blocked",
      },
    ];
  }, [activeProject]);

  const envStatus = globalEnvSaving ? "saving" : globalEnvLoaded ? "ready" : "loading";
  const envStatusText = globalEnvSaving
    ? "Saving to keychain..."
    : globalEnvLoaded
      ? "Loaded from keychain."
      : "Loading from keychain...";

  return (
    <div className="projects-view">
      <Panel className="projects-panel">
        <PanelHeader
          title="Projects"
          subtitle="Manage project roots, kernel environment, and quick actions."
          actions={
            <Button variant="primary" onClick={handleOpenAddProject}>
              Add Project
            </Button>
          }
        />

        {mergedError && (
          <div className="projects-alert" role="alert">
            <div className="projects-alert-text">{mergedError}</div>
            <Button variant="ghost" size="small" onClick={handleDismissError}>
              Dismiss
            </Button>
          </div>
        )}

        <div className="projects-body">
          <aside className="projects-sidebar">
            <div>
              <div className="projects-kicker">Workspace</div>
              <div className="projects-sidebar-title">Project Roots</div>
              <div className="projects-sidebar-meta">
                {projects.length} connected
              </div>
            </div>

            <div className="projects-list">
              {!projectsHydrated && (
                <div className="projects-list-empty">Loading projects...</div>
              )}
              {projectsHydrated && projects.length === 0 && (
                <div className="projects-list-empty">
                  Add a repo root to unlock builds and playtests.
                </div>
              )}
              {projects.map((project) => {
                const isActive = project.root === activeProjectRoot;
                const projectName = getProjectName(project.root);
                return (
                  <button
                    key={project.root}
                    type="button"
                    className="projects-list-item"
                    data-active={isActive}
                    onClick={() => setActiveProject(project.root)}
                  >
                    <div className="projects-item-title">{projectName}</div>
                    <div className="projects-item-path" title={project.root}>
                      {project.root}
                    </div>
                    <div className="projects-item-badges">
                      <Badge status={project.viewer_dir ? "success" : "blocked"}>
                        {project.viewer_dir ? "Viewer ready" : "Viewer missing"}
                      </Badge>
                      <Badge status={project.cyntra_kernel_dir ? "success" : "blocked"}>
                        {project.cyntra_kernel_dir ? "Kernel ready" : "Kernel missing"}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="projects-sidebar-footer">
              <div className="projects-footer-title">Kernel Endpoint</div>
              <div className="projects-footer-value">
                {serverInfo?.base_url ?? "Not connected"}
              </div>
            </div>
          </aside>

          <section className="projects-main">
            {!activeProject && (
              <div className="projects-empty">
                <div className="projects-empty-title">Select a project to continue</div>
                <div className="projects-empty-text">
                  Choose a repo root to unlock terminal sessions, runs, and playtesting.
                </div>
                <Button variant="primary" onClick={handleOpenAddProject}>
                  Add Project
                </Button>
              </div>
            )}

            {activeProject && (
              <div className="projects-detail-stack">
                <div className="project-hero">
                  <div className="project-hero-top">
                    <div>
                      <div className="project-hero-kicker">Active Project</div>
                      <div className="project-hero-title">
                        {getProjectName(activeProject.root)}
                      </div>
                      <div className="project-hero-path">{activeProject.root}</div>
                    </div>
                    <div className="project-hero-actions">
                      <Button variant="primary" onClick={createTerminal}>
                        New Terminal
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={bootstrapCyntraKernel}
                        disabled={!activeProject.cyntra_kernel_dir}
                        title="Creates .cyntra/venv and installs kernel deps"
                      >
                        Bootstrap Cyntra
                      </Button>
                    </div>
                  </div>

                  <div className="project-hero-badges">
                    {integrations.slice(1).map((row) => (
                      <Badge key={row.label} status={row.status}>
                        {row.label} {row.status === "success" ? "ready" : "missing"}
                      </Badge>
                    ))}
                  </div>

                  <div className="project-hero-metrics">
                    <div className="project-metric">
                      <div className="project-metric-label">Runs tracked</div>
                      <div className="project-metric-value">{runs.length}</div>
                    </div>
                    <div className="project-metric">
                      <div className="project-metric-label">Last run</div>
                      <div className="project-metric-value">{lastRunLabel}</div>
                    </div>
                    <div className="project-metric">
                      <div className="project-metric-label">Immersa</div>
                      <div className="project-metric-value">
                        {activeProject.immersa_data_dir ? "Connected" : "—"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="project-panels">
                  <div className="project-panel">
                    <div className="project-panel-header">
                      <div>
                        <div className="project-panel-title">Global Env</div>
                        <div className="project-panel-subtitle">
                          Merged into <code>.cyntra/.env</code> per project.
                        </div>
                      </div>
                      <div className="project-panel-actions">
                        <Button variant="ghost" onClick={clearGlobalEnv} disabled={globalEnvSaving}>
                          Clear
                        </Button>
                        <Button
                          variant="primary"
                          onClick={saveGlobalEnv}
                          disabled={globalEnvSaving}
                        >
                          Save
                        </Button>
                      </div>
                    </div>

                    <textarea
                      className="projects-textarea"
                      placeholder="KEY=value"
                      value={globalEnvText}
                      onChange={(e) => setGlobalEnvText(e.target.value)}
                    />

                    <div className="project-panel-footer" data-state={envStatus}>
                      {envStatusText}
                    </div>
                  </div>

                  <div className="project-panel">
                    <div className="project-panel-header">
                      <div>
                        <div className="project-panel-title">Integration Map</div>
                        <div className="project-panel-subtitle">
                          Paths used by the desktop app and kernel tooling.
                        </div>
                      </div>
                    </div>

                    <div className="project-paths">
                      {integrations.map((row) => (
                        <div key={row.label} className="project-path-row">
                          <div className="project-path-label">{row.label}</div>
                          <div className="project-path-value">
                            {row.value ?? "Not configured"}
                          </div>
                          <Badge status={row.status}>
                            {row.status === "success" ? "ready" : "missing"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="project-hint">
                  Tip: run <code>fab-gate</code>, <code>fab-render</code>, <code>fab-godot</code>, or{" "}
                  <code>cyntra</code> in a terminal session.
                </div>
              </div>
            )}
          </section>
        </div>
      </Panel>

      <AddProjectModal
        isOpen={isAddProjectOpen}
        newProjectPath={newProjectPath}
        setNewProjectPath={setNewProjectPath}
        onClose={() => setIsAddProjectOpen(false)}
        onConfirm={handleAddProject}
      />
    </div>
  );
}
