/**
 * KernelContext - Global state management for Cyntra kernel operations
 *
 * Provides:
 * - Kernel snapshot (issues, workcells, events)
 * - Issue selection and filtering
 * - Job lifecycle (run, watch, stop)
 * - Event streaming
 * - Issue CRUD operations
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { listen } from "@tauri-apps/api/event";
import type {
  KernelSnapshot,
  KernelEvent,
  BeadsIssue,
  BeadsIssuePatch,
  ActiveJobInfo,
} from "@/types";
import { stripAnsi, stripEscalationTags } from "@/utils";
import { toast, toastSuccess, toastError } from "@/state/toastStore";
import {
  kernelSnapshot as kernelSnapshotService,
  createIssue as createIssueService,
  updateIssue as updateIssueService,
  beadsInit as beadsInitService,
  startJob as startJobService,
  killJob as killJobService,
  listActiveJobs as listActiveJobsService,
} from "@/services";
import { useInterval, useKernelEventStream, useEventStreamCallback, useKernelToasts, useCyntraSync } from "@/hooks";
import { useActiveProject } from "./ProjectContext";
import type { IssueDelta, SyncConflict, CloudProjectDto, ConflictResolution } from "@/types";
import { useCockpits } from "@/shell/cockpits";
import type {
  CockpitKernelResourceNode,
  CockpitWorkcellPoolResourceNode,
  CockpitModelResourceNode,
  CockpitKnowledgeBaseResourceNode,
  CockpitSkillNetworkResourceNode,
} from "@/shell/cockpits/types";
import { useIntegrations } from "@/features/integrations/context";

// =============================================================================
// Context Types
// =============================================================================

interface IssueCreateParams {
  title: string;
  description?: string | null;
  tags?: string[] | null;
  dkPriority?: string | null;
  dkRisk?: string | null;
  dkSize?: string | null;
  dkToolHint?: string | null;
}

interface KernelContextValue {
  // State
  snapshot: KernelSnapshot | null;
  selectedIssueId: string | null;
  selectedIssue: BeadsIssue | null;
  events: KernelEvent[];
  activeJobs: ActiveJobInfo[];
  kernelState: "idle" | "running";
  currentJobId: string | null;
  currentRunId: string | null;
  error: string | null;

  // Job outputs (for runs view integration)
  jobOutputs: Record<string, string>;
  jobExitCodes: Record<string, number | null>;

  // Filters
  filter: string;
  onlyReady: boolean;
  onlyActiveIssues: boolean;
  eventsForSelectedIssue: boolean;

  // Derived data
  issues: BeadsIssue[];
  workcells: KernelSnapshot["workcells"];
  filteredIssues: BeadsIssue[];
  visibleEvents: KernelEvent[];
  selectedIssueWorkcells: KernelSnapshot["workcells"];
  counts: { byStatus: Record<string, number>; total: number; ready: number };

  // Actions
  selectIssue: (id: string | null) => void;
  setFilter: (filter: string) => void;
  setOnlyReady: (value: boolean) => void;
  setOnlyActiveIssues: (value: boolean) => void;
  setEventsForSelectedIssue: (value: boolean) => void;

  // Kernel operations
  refresh: () => Promise<void>;
  initBeads: () => Promise<void>;
  runOnce: () => Promise<void>;
  runWatch: () => Promise<void>;
  stop: () => Promise<void>;
  runIssueOnce: (issueId: string) => Promise<{ runId: string } | null>;

  // Issue operations
  createIssue: (params: IssueCreateParams) => Promise<BeadsIssue | null>;
  updateIssue: (issueId: string, patch: BeadsIssuePatch) => Promise<void>;
  toggleIssueTag: (issue: BeadsIssue, tag: string) => Promise<void>;
  setIssueStatus: (issueId: string, status: string) => Promise<void>;
  setIssueToolHint: (issueId: string, tool: string | null) => Promise<void>;
  restartIssue: (issue: BeadsIssue) => Promise<void>;

  // Helpers
  clearError: () => void;

  // Cloud Sync
  sync: {
    isLinked: boolean;
    isSyncing: boolean;
    hasPendingChanges: boolean;
    pendingCount: number;
    conflicts: SyncConflict[];
    hasConflicts: boolean;
    lastSyncedAt: string | null;
    error: string | null;
    cloudProject: CloudProjectDto | null;
    syncEnabled: boolean;
    linkProject: (projectId: string) => Promise<void>;
    unlinkProject: () => void;
    push: () => Promise<boolean>;
    pull: () => Promise<boolean>;
    syncNow: () => Promise<boolean>;
    resolveConflict: (entityId: string, resolution: ConflictResolution) => Promise<void>;
    toggleSync: (enabled: boolean) => void;
  };
}

const KernelContext = createContext<KernelContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface KernelProviderProps {
  children: ReactNode;
}

export function KernelProvider({ children }: KernelProviderProps) {
  // Get project from context
  const activeProject = useActiveProject();
  const projectRoot = activeProject?.root ?? null;
  const cockpits = useCockpits();
  const integrations = useIntegrations();

  // Anthropic API key from integrations - for kernel toolchain auth
  const [anthropicApiKey, setAnthropicApiKey] = useState<string | null>(null);
  const getCredential = integrations.getCredential;
  useEffect(() => {
    let mounted = true;
    getCredential("anthropic", "apiKey").then((key) => {
      if (mounted && key) {
        setAnthropicApiKey(key);
      }
    });
    return () => { mounted = false; };
  }, [getCredential]);

  const dashboardCockpit = useMemo(() => cockpits.getEffectiveCockpit("dashboard"), [cockpits]);

  const activeKernelProfile = useMemo(() => {
    if (!dashboardCockpit) return null;
    const kernels = dashboardCockpit.resources.nodes.filter(
      (n): n is CockpitKernelResourceNode => n.kind === "kernel"
    );
    const activeId = dashboardCockpit.bindings.activeKernelId;
    return kernels.find((k) => k.id === activeId) ?? kernels[0] ?? null;
  }, [dashboardCockpit]);

  const activeWorkcellPool = useMemo(() => {
    if (!dashboardCockpit) return null;
    const pools = dashboardCockpit.resources.nodes.filter(
      (n): n is CockpitWorkcellPoolResourceNode => n.kind === "workcellPool"
    );
    const activeId = dashboardCockpit.bindings.activeWorkcellPoolId;
    return pools.find((p) => p.id === activeId) ?? pools[0] ?? null;
  }, [dashboardCockpit]);

  // Model resource - for default model/provider selection
  const activeModelProfile = useMemo(() => {
    if (!dashboardCockpit) return null;
    const models = dashboardCockpit.resources.nodes.filter(
      (n): n is CockpitModelResourceNode => n.kind === "model"
    );
    return models[0] ?? null; // First model (no binding selector yet)
  }, [dashboardCockpit]);

  // Knowledge base resource - for context injection
  const activeKnowledgeBase = useMemo(() => {
    if (!dashboardCockpit) return null;
    const kbs = dashboardCockpit.resources.nodes.filter(
      (n): n is CockpitKnowledgeBaseResourceNode => n.kind === "knowledgeBase"
    );
    const activeId = dashboardCockpit.bindings.defaultKnowledgeBaseId;
    return kbs.find((k) => k.id === activeId) ?? kbs[0] ?? null;
  }, [dashboardCockpit]);

  // Skill network resource - for PSN skills
  const activeSkillNetwork = useMemo(() => {
    if (!dashboardCockpit) return null;
    const skills = dashboardCockpit.resources.nodes.filter(
      (n): n is CockpitSkillNetworkResourceNode => n.kind === "skillNetwork"
    );
    const activeId = dashboardCockpit.bindings.defaultSkillNetworkId;
    return skills.find((s) => s.id === activeId) ?? skills[0] ?? null;
  }, [dashboardCockpit]);

  const kernelCommandBase = useMemo(() => {
    const cmd = activeKernelProfile?.config.command?.trim();
    return cmd && cmd.length > 0 ? cmd : "cyntra";
  }, [activeKernelProfile?.config.command]);

  const cockpitJobEnv = useMemo<Record<string, string> | undefined>(() => {
    if (!dashboardCockpit && !activeKernelProfile && !activeWorkcellPool) return undefined;

    const env: Record<string, string> = {};
    if (dashboardCockpit) {
      env.CYNTRA_COCKPIT_ID = dashboardCockpit.id;
      env.CYNTRA_COCKPIT_MODE = "dashboard";
      env.CYNTRA_COCKPIT_NODE_TYPE = dashboardCockpit.nodeType;
    }
    if (activeKernelProfile?.config.version) {
      env.CYNTRA_KERNEL_VERSION = activeKernelProfile.config.version;
    }
    if (activeKernelProfile?.config.env) {
      Object.assign(env, activeKernelProfile.config.env);
    }
    if (activeWorkcellPool?.config.root) {
      env.CYNTRA_WORKCELLS_DIR = activeWorkcellPool.config.root;
    }
    if (typeof activeWorkcellPool?.config.maxConcurrent === "number") {
      env.CYNTRA_MAX_CONCURRENT_WORKCELLS = String(activeWorkcellPool.config.maxConcurrent);
    }

    // Model resource - for LLM provider/model selection
    if (activeModelProfile?.config.provider) {
      env.CYNTRA_MODEL_PROVIDER = activeModelProfile.config.provider;
    }
    if (activeModelProfile?.config.model) {
      env.CYNTRA_MODEL_NAME = activeModelProfile.config.model;
    }
    if (activeModelProfile?.config.endpoint) {
      env.CYNTRA_MODEL_ENDPOINT = activeModelProfile.config.endpoint;
    }

    // Knowledge base resource - for context injection
    if (activeKnowledgeBase?.config.source) {
      env.CYNTRA_KB_SOURCE = activeKnowledgeBase.config.source;
    }

    // Skill network resource - for PSN skills
    if (activeSkillNetwork?.config.source) {
      env.CYNTRA_SKILLS_SOURCE = activeSkillNetwork.config.source;
    }

    // Anthropic API key from integrations - for Claude toolchain auth
    if (anthropicApiKey) {
      env.ANTHROPIC_API_KEY = anthropicApiKey;
    }

    return Object.keys(env).length > 0 ? env : undefined;
  }, [activeKernelProfile, activeWorkcellPool, dashboardCockpit, activeModelProfile, activeKnowledgeBase, activeSkillNetwork, anthropicApiKey]);

  // Avoid stale closure issues: allow refreshKernel() to always use the latest pool root.
  const workcellsRootRef = useRef<string | null>(null);
  useEffect(() => {
    workcellsRootRef.current = activeWorkcellPool?.config.root ?? null;
  }, [activeWorkcellPool?.config.root]);
  // Core state
  const [snapshot, setSnapshot] = useState<KernelSnapshot | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [streamedEvents, setStreamedEvents] = useState<KernelEvent[]>([]);
  const [activeJobs, setActiveJobs] = useState<ActiveJobInfo[]>([]);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [currentRunId, setCurrentRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Job tracking
  const [jobOutputs, setJobOutputs] = useState<Record<string, string>>({});
  const [jobExitCodes, setJobExitCodes] = useState<Record<string, number | null>>({});

  // Filters
  const [filter, setFilter] = useState("");
  const [onlyReady, setOnlyReady] = useState(false);
  const [onlyActiveIssues, setOnlyActiveIssues] = useState(false);
  const [eventsForSelectedIssue, setEventsForSelectedIssue] = useState(false);

  // Cloud sync
  const cyntraSync = useCyntraSync({
    autoSync: true,
    syncInterval: 30000,
  });

  // Derived state
  const issues = useMemo(() => snapshot?.issues ?? [], [snapshot]);
  const workcells = useMemo(() => snapshot?.workcells ?? [], [snapshot]);

  const selectedIssue = useMemo(() => {
    if (!selectedIssueId) return null;
    return issues.find((i) => i.id === selectedIssueId) ?? null;
  }, [issues, selectedIssueId]);

  // Merge polled events with streamed events
  const events = useMemo(() => {
    const polledEvents = snapshot?.events ?? [];
    if (streamedEvents.length === 0) return polledEvents;

    const all = [...polledEvents, ...streamedEvents];
    const seen = new Set<string>();
    const deduped = all.filter((e) => {
      const key = `${e.timestamp}-${e.type}-${e.issueId ?? ""}-${e.workcellId ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return deduped.sort((a, b) => {
      const ta = a.timestamp ?? "";
      const tb = b.timestamp ?? "";
      return ta.localeCompare(tb);
    });
  }, [snapshot, streamedEvents]);

  const visibleEvents = useMemo(() => {
    if (!eventsForSelectedIssue) return events;
    if (!selectedIssueId) return events;
    return events.filter((e) => e.issueId === selectedIssueId);
  }, [events, eventsForSelectedIssue, selectedIssueId]);

  const counts = useMemo(() => {
    const byStatus: Record<string, number> = {};
    let ready = 0;
    for (const issue of issues) {
      byStatus[issue.status] = (byStatus[issue.status] ?? 0) + 1;
      if (issue.ready) ready += 1;
    }
    return { byStatus, total: issues.length, ready };
  }, [issues]);

  const selectedIssueWorkcells = useMemo(() => {
    if (!selectedIssueId) return [];
    return workcells.filter((w) => w.issueId === selectedIssueId);
  }, [workcells, selectedIssueId]);

  const filteredIssues = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return issues
      .filter((i) => {
        if (!q) return true;
        return (
          i.id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          (i.tags ?? []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .filter((i) => (onlyReady ? i.ready : true))
      .filter((i) => {
        if (!onlyActiveIssues) return true;
        return workcells.some((w) => w.issueId === i.id);
      });
  }, [issues, workcells, filter, onlyReady, onlyActiveIssues]);

  const kernelState = useMemo(() => {
    if (!currentJobId) return "idle" as const;
    const isActive = activeJobs.some((j) => j.jobId === currentJobId);
    return isActive ? ("running" as const) : ("idle" as const);
  }, [currentJobId, activeJobs]);

  // Subscribe to job events
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    (async () => {
      const unlistenOutput = await listen<{ job_id: string; run_id: string; data: string }>(
        "job_output",
        (event) => {
          const { run_id, data } = event.payload;
          const cleaned = stripAnsi(data);
          setJobOutputs((prev) => ({ ...prev, [run_id]: (prev[run_id] ?? "") + cleaned }));
        }
      );
      unsubs.push(unlistenOutput);

      const unlistenExit = await listen<{
        job_id: string;
        run_id: string;
        exit_code: number | null;
        label?: string;
      }>("job_exit", async (event) => {
        const { run_id, exit_code, label } = event.payload;
        setJobExitCodes((prev) => ({ ...prev, [run_id]: exit_code }));

        // Show toast notification for job completion
        const jobName = label?.replace(/^cyntra_/, "").replace(/_/g, " ") ?? "Kernel job";
        if (exit_code === 0) {
          toastSuccess(`${jobName} completed`, "Job Complete");
        } else if (exit_code !== null) {
          toastError(`${jobName} failed (exit ${exit_code})`, "Job Failed");
        }

        // Refresh after job completes
        if (projectRoot) {
          await refreshKernel(projectRoot);
          await refreshActiveJobs();
        }
      });
      unsubs.push(unlistenExit);
    })();

    return () => {
      for (const u of unsubs) u();
    };
  }, [projectRoot]);

  // Refresh on project change
  useEffect(() => {
    if (!projectRoot) return;
    refreshKernel(projectRoot);
    refreshActiveJobs();
  }, [projectRoot]);

  // Polling when project is active
  useInterval(
    () => {
      if (!projectRoot) return;
      refreshKernel(projectRoot);
      refreshActiveJobs();
    },
    projectRoot ? 5000 : null
  );

  // Toast notifications for kernel events
  const handleKernelToasts = useKernelToasts({
    showWorkcellCreated: true,
    showStageChanges: false,
    showCriticResults: false,
    debounceMs: 1000,
  });

  // Real-time event streaming
  const handleStreamedEvents = useEventStreamCallback((newEvents: KernelEvent[]) => {
    // Show toast notifications for important events
    handleKernelToasts(newEvents);

    // Update streamed events state
    setStreamedEvents((prev) => {
      const all = [...prev, ...newEvents];
      const seen = new Set<string>();
      const deduped = all.filter((e) => {
        const key = `${e.timestamp}-${e.type}-${e.issueId ?? ""}-${e.workcellId ?? ""}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return deduped.slice(-500);
    });
  });

  const streamRoot = projectRoot;
  useKernelEventStream(streamRoot, handleStreamedEvents);

  // Clear streamed events on project change
  useEffect(() => {
    setStreamedEvents([]);
  }, [projectRoot]);

  // Internal helpers
  async function refreshKernel(root: string) {
    try {
      const snap = await kernelSnapshotService({
        projectRoot: root,
        limitEvents: 200,
        workcellsRoot: workcellsRootRef.current ?? undefined,
      });
      setSnapshot(snap);
      if (snap.issues.length > 0) {
        setSelectedIssueId((prev) => {
          if (prev && snap.issues.some((i) => i.id === prev)) return prev;
          return snap.issues[0].id;
        });
      }
    } catch (e) {
      setError(String(e));
    }
  }

  async function refreshActiveJobs() {
    try {
      const list = await listActiveJobsService();
      setActiveJobs(list);
    } catch (e) {
      setError(String(e));
    }
  }

  // Public API
  const selectIssue = useCallback((id: string | null) => {
    setSelectedIssueId(id);
  }, []);

  const refresh = useCallback(async () => {
    if (!projectRoot) return;
    await refreshKernel(projectRoot);
    await refreshActiveJobs();
  }, [projectRoot]);

  const initBeads = useCallback(async () => {
    if (!projectRoot) {
      setError("No project selected.");
      return;
    }
    try {
      await beadsInitService(projectRoot);
      await refreshKernel(projectRoot);
    } catch (e) {
      setError(String(e));
    }
  }, [projectRoot]);

  const runOnce = useCallback(async () => {
    if (!projectRoot) {
      setError("No project selected.");
      toastError("No project selected", "Cannot Run");
      return;
    }
    try {
      const job = await startJobService({
        projectRoot,
        command: `${kernelCommandBase} run --once`,
        label: "cyntra_once",
        env: cockpitJobEnv,
      });
      setCurrentJobId(job.jobId);
      setCurrentRunId(job.runId);
      setJobOutputs((prev) => ({ ...prev, [job.runId]: "" }));
      setJobExitCodes((prev) => ({ ...prev, [job.runId]: null }));
      toast("Kernel started (single pass)", "mission");
      await refreshActiveJobs();
      await refreshKernel(projectRoot);
    } catch (e) {
      setError(String(e));
      toastError(String(e), "Failed to Start");
    }
  }, [cockpitJobEnv, kernelCommandBase, projectRoot]);

  const runWatch = useCallback(async () => {
    if (!projectRoot) {
      setError("No project selected.");
      toastError("No project selected", "Cannot Run");
      return;
    }
    try {
      const job = await startJobService({
        projectRoot,
        command: `${kernelCommandBase} run --watch`,
        label: "cyntra_watch",
        env: cockpitJobEnv,
      });
      setCurrentJobId(job.jobId);
      setCurrentRunId(job.runId);
      setJobOutputs((prev) => ({ ...prev, [job.runId]: "" }));
      setJobExitCodes((prev) => ({ ...prev, [job.runId]: null }));
      toast("Kernel started (watch mode)", "mission");
      await refreshActiveJobs();
      await refreshKernel(projectRoot);
    } catch (e) {
      setError(String(e));
      toastError(String(e), "Failed to Start");
    }
  }, [cockpitJobEnv, kernelCommandBase, projectRoot]);

  const stop = useCallback(async () => {
    if (!currentJobId) return;
    try {
      await killJobService(currentJobId);
      toast("Kernel stopped", "info");
      await refreshActiveJobs();
    } catch (e) {
      setError(String(e));
      toastError(String(e), "Failed to Stop");
    }
  }, [currentJobId]);

  const runIssueOnce = useCallback(
    async (issueId: string): Promise<{ runId: string } | null> => {
      if (!projectRoot) {
        setError("No project selected.");
        toastError("No project selected", "Cannot Run");
        return null;
      }
      try {
        const job = await startJobService({
          projectRoot,
          command: `${kernelCommandBase} run --once --issue ${issueId}`,
          label: `cyntra_issue_${issueId}`,
          env: cockpitJobEnv,
        });
        setCurrentJobId(job.jobId);
        setCurrentRunId(job.runId);
        setJobOutputs((prev) => ({ ...prev, [job.runId]: "" }));
        setJobExitCodes((prev) => ({ ...prev, [job.runId]: null }));
        toast(`Running issue ${issueId.slice(0, 8)}...`, "mission");
        await refreshActiveJobs();
        await refreshKernel(projectRoot);
        return { runId: job.runId };
      } catch (e) {
        setError(String(e));
        toastError(String(e), "Failed to Run Issue");
        return null;
      }
    },
    [cockpitJobEnv, kernelCommandBase, projectRoot]
  );

  const createIssueAction = useCallback(
    async (params: IssueCreateParams): Promise<BeadsIssue | null> => {
      if (!projectRoot) {
        setError("No project selected.");
        toastError("No project selected", "Cannot Create Issue");
        return null;
      }
      const title = params.title.trim();
      if (!title) {
        setError("Title is required.");
        toastError("Title is required", "Invalid Issue");
        return null;
      }
      try {
        const created = await createIssueService({
          projectRoot,
          title,
          description: params.description?.trim() || null,
          tags: params.tags?.length ? params.tags : null,
          dkPriority: params.dkPriority || null,
          dkRisk: params.dkRisk || null,
          dkSize: params.dkSize || null,
          dkToolHint: params.dkToolHint?.trim() || null,
        });
        setSelectedIssueId(created.id);
        toastSuccess(`Created: ${title}`, "Issue Created");

        // Queue for cloud sync if enabled
        if (cyntraSync.syncEnabled) {
          const delta: IssueDelta = {
            id: created.id,
            action: "create",
            data: {
              title: created.title,
              status: created.status as IssueDelta["data"] extends { status?: infer S } ? S : never,
              description: created.description,
              tags: created.tags,
              dkPriority: created.dkPriority,
              dkRisk: created.dkRisk,
              dkSize: created.dkSize,
              dkToolHint: created.dkToolHint,
              ready: created.ready,
            },
            localUpdatedAt: new Date().toISOString(),
            localSyncVersion: 0,
          };
          cyntraSync.queueIssueDelta(delta);
        }

        await refreshKernel(projectRoot);
        return created;
      } catch (e) {
        setError(String(e));
        toastError(String(e), "Failed to Create Issue");
        return null;
      }
    },
    [projectRoot, cyntraSync]
  );

  const updateIssueAction = useCallback(
    async (issueId: string, patch: BeadsIssuePatch) => {
      if (!projectRoot) return;
      try {
        await updateIssueService({ projectRoot, issueId, ...patch });

        // Queue for cloud sync if enabled
        if (cyntraSync.syncEnabled) {
          const delta: IssueDelta = {
            id: issueId,
            action: "update",
            data: {
              title: patch.title,
              status: patch.status as IssueDelta["data"] extends { status?: infer S } ? S : never,
              description: patch.description,
              tags: patch.tags,
              dkPriority: patch.dkPriority,
              dkRisk: patch.dkRisk,
              dkSize: patch.dkSize,
              dkToolHint: patch.dkToolHint,
              dkSpeculate: patch.dkSpeculate ?? undefined,
              dkEstimatedTokens: patch.dkEstimatedTokens,
              dkAttempts: patch.dkAttempts ?? undefined,
              dkMaxAttempts: patch.dkMaxAttempts ?? undefined,
            },
            localUpdatedAt: new Date().toISOString(),
            localSyncVersion: 0,
          };
          cyntraSync.queueIssueDelta(delta);
        }

        await refreshKernel(projectRoot);
      } catch (e) {
        setError(String(e));
      }
    },
    [projectRoot, cyntraSync]
  );

  const toggleIssueTag = useCallback(
    async (issue: BeadsIssue, tag: string) => {
      const tags = new Set(issue.tags ?? []);
      if (tags.has(tag)) tags.delete(tag);
      else tags.add(tag);
      await updateIssueAction(issue.id, { tags: Array.from(tags).sort() });
    },
    [updateIssueAction]
  );

  const setIssueStatus = useCallback(
    async (issueId: string, status: string) => {
      await updateIssueAction(issueId, { status });
    },
    [updateIssueAction]
  );

  const setIssueToolHint = useCallback(
    async (issueId: string, tool: string | null) => {
      await updateIssueAction(issueId, { dkToolHint: tool });
    },
    [updateIssueAction]
  );

  const restartIssue = useCallback(
    async (issue: BeadsIssue) => {
      const nextTags = stripEscalationTags(issue.tags);
      await updateIssueAction(issue.id, {
        status: "ready",
        dkAttempts: 0,
        tags: nextTags,
      });
    },
    [updateIssueAction]
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value: KernelContextValue = {
    snapshot,
    selectedIssueId,
    selectedIssue,
    events,
    activeJobs,
    kernelState,
    currentJobId,
    currentRunId,
    error,
    jobOutputs,
    jobExitCodes,
    filter,
    onlyReady,
    onlyActiveIssues,
    eventsForSelectedIssue,
    issues,
    workcells,
    filteredIssues,
    visibleEvents,
    selectedIssueWorkcells,
    counts,
    selectIssue,
    setFilter,
    setOnlyReady,
    setOnlyActiveIssues,
    setEventsForSelectedIssue,
    refresh,
    initBeads,
    runOnce,
    runWatch,
    stop,
    runIssueOnce,
    createIssue: createIssueAction,
    updateIssue: updateIssueAction,
    toggleIssueTag,
    setIssueStatus,
    setIssueToolHint,
    restartIssue,
    clearError,
    sync: {
      isLinked: cyntraSync.isLinked,
      isSyncing: cyntraSync.isSyncing,
      hasPendingChanges: cyntraSync.hasPendingChanges,
      pendingCount: cyntraSync.pendingCount,
      conflicts: cyntraSync.conflicts,
      hasConflicts: cyntraSync.hasConflicts,
      lastSyncedAt: cyntraSync.lastSyncedAt,
      error: cyntraSync.error,
      cloudProject: cyntraSync.cloudProject,
      syncEnabled: cyntraSync.syncEnabled,
      linkProject: cyntraSync.linkProject,
      unlinkProject: cyntraSync.unlinkProject,
      push: cyntraSync.push,
      pull: cyntraSync.pull,
      syncNow: cyntraSync.sync,
      resolveConflict: cyntraSync.resolveConflict,
      toggleSync: cyntraSync.toggleSync,
    },
  };

  return <KernelContext.Provider value={value}>{children}</KernelContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useKernel(): KernelContextValue {
  const context = useContext(KernelContext);
  if (!context) {
    throw new Error("useKernel must be used within a KernelProvider");
  }
  return context;
}

/**
 * Selector hook for optimized re-renders
 */
export function useKernelSelector<T>(selector: (ctx: KernelContextValue) => T): T {
  const context = useKernel();
  return selector(context);
}

/**
 * Convenience hook for selected issue
 */
export function useSelectedIssue(): BeadsIssue | null {
  return useKernel().selectedIssue;
}

/**
 * Convenience hook for kernel state
 */
export function useKernelState(): "idle" | "running" {
  return useKernel().kernelState;
}
