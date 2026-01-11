/**
 * ProjectContext - Global state management for project selection
 *
 * Provides:
 * - Project list with hydration from localStorage
 * - Active project selection with persistence
 * - Project CRUD operations
 * - Server roots synchronization
 * - Runs refresh on project change
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import type { ProjectInfo, RunInfo, ServerInfo } from "@/types";
import { STORAGE_KEYS } from "@/utils";
import {
  detectProject as detectProjectService,
  setServerRoots as setServerRootsService,
  listRuns as listRunsService,
  getServerInfo as getServerInfoService,
} from "@/services";

// =============================================================================
// Storage Helpers
// =============================================================================

function readStoredProjectRoots(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "root" in item) {
          const root = (item as { root?: unknown }).root;
          if (typeof root === "string") return root;
        }
        return null;
      })
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  } catch {
    return [];
  }
}

function readStoredActiveProjectRoot(): string | null {
  if (typeof localStorage === "undefined") return null;
  const root = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROJECT);
  return root && root.trim().length > 0 ? root : null;
}

// =============================================================================
// Context Types
// =============================================================================

interface ProjectContextValue {
  // State
  projects: ProjectInfo[];
  activeProject: ProjectInfo | null;
  activeProjectRoot: string | null;
  projectsHydrated: boolean;
  serverInfo: ServerInfo | null;
  runs: RunInfo[];
  error: string | null;

  // Actions
  setActiveProject: (root: string | null) => Promise<void>;
  addProject: (path: string) => Promise<void>;
  removeProject: (root: string) => void;
  refreshRuns: () => Promise<void>;
  clearError: () => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface ProjectProviderProps {
  children: ReactNode;
}

export function ProjectProvider({ children }: ProjectProviderProps) {
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [projectsHydrated, setProjectsHydrated] = useState(false);
  const [activeProjectRoot, setActiveProjectRoot] = useState<string | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [runs, setRuns] = useState<RunInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Derived state
  const activeProject = useMemo(
    () => projects.find((p) => p.root === activeProjectRoot) ?? null,
    [projects, activeProjectRoot]
  );

  // Fetch server info on mount
  useEffect(() => {
    (async () => {
      try {
        const info = await getServerInfoService();
        setServerInfo(info);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, []);

  // Hydrate projects from localStorage on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const savedRoots = readStoredProjectRoots();
      const savedActive = readStoredActiveProjectRoot();

      if (savedRoots.length === 0) {
        if (!cancelled) setProjectsHydrated(true);
        return;
      }

      try {
        const infos = await Promise.all(
          savedRoots.map(async (root) => {
            try {
              return await detectProjectService(root);
            } catch {
              return null;
            }
          })
        );

        if (cancelled) return;

        const validInfos = infos.filter((info): info is ProjectInfo => Boolean(info));
        if (validInfos.length > 0) {
          setProjects(validInfos);
          const nextActive =
            validInfos.find((p) => p.root === savedActive)?.root ?? validInfos[0].root;
          const nextInfo = validInfos.find((p) => p.root === nextActive) ?? null;
          await setActiveProjectWithInfo(nextActive, nextInfo);
        }
      } finally {
        if (!cancelled) setProjectsHydrated(true);
      }
    }

    hydrate();

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist projects to localStorage
  useEffect(() => {
    if (!projectsHydrated) return;
    if (typeof localStorage === "undefined") return;
    const roots = Array.from(new Set(projects.map((p) => p.root)));
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(roots));
  }, [projects, projectsHydrated]);

  // Persist active project to localStorage
  useEffect(() => {
    if (!projectsHydrated) return;
    if (typeof localStorage === "undefined") return;
    if (activeProjectRoot) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PROJECT, activeProjectRoot);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROJECT);
    }
  }, [activeProjectRoot, projectsHydrated]);

  // Internal helper to set active project with side effects
  async function setActiveProjectWithInfo(root: string, info: ProjectInfo | null) {
    setActiveProjectRoot(root);
    try {
      await setServerRootsService({ viewerDir: info?.viewer_dir ?? null, projectRoot: root });
      const runsList = await listRunsService({ projectRoot: root });
      setRuns(runsList);
    } catch (e) {
      setError(String(e));
    }
  }

  // Public API
  const setActiveProject = useCallback(
    async (root: string | null) => {
      if (!root) {
        setActiveProjectRoot(null);
        setRuns([]);
        return;
      }
      const info = projects.find((p) => p.root === root) ?? null;
      await setActiveProjectWithInfo(root, info);
    },
    [projects]
  );

  const addProject = useCallback(async (path: string) => {
    const trimmedPath = path.trim();
    if (!trimmedPath) {
      setError("Project path is required.");
      return;
    }

    try {
      const info = await detectProjectService(trimmedPath);
      setProjects((prev) => {
        const exists = prev.some((p) => p.root === info.root);
        return exists ? prev : [...prev, info];
      });
      await setActiveProjectWithInfo(info.root, info);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const removeProject = useCallback(
    (root: string) => {
      setProjects((prev) => prev.filter((p) => p.root !== root));
      if (activeProjectRoot === root) {
        setActiveProjectRoot(null);
        setRuns([]);
      }
    },
    [activeProjectRoot]
  );

  const refreshRuns = useCallback(async () => {
    if (!activeProjectRoot) return;
    try {
      const runsList = await listRunsService({ projectRoot: activeProjectRoot });
      setRuns(runsList);
    } catch (e) {
      setError(String(e));
    }
  }, [activeProjectRoot]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value: ProjectContextValue = {
    projects,
    activeProject,
    activeProjectRoot,
    projectsHydrated,
    serverInfo,
    runs,
    error,
    setActiveProject,
    addProject,
    removeProject,
    refreshRuns,
    clearError,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useProject(): ProjectContextValue {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error("useProject must be used within a ProjectProvider");
  }
  return context;
}

/**
 * Selector hook for optimized re-renders
 */
export function useProjectSelector<T>(selector: (ctx: ProjectContextValue) => T): T {
  const context = useProject();
  return selector(context);
}

/**
 * Convenience hook for just the active project
 */
export function useActiveProject(): ProjectInfo | null {
  return useProject().activeProject;
}

/**
 * Convenience hook for server info
 */
export function useServerInfo(): ServerInfo | null {
  return useProject().serverInfo;
}
