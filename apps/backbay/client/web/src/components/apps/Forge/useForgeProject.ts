// FORGE Project State Management Hook

import { useState, useCallback, useEffect } from 'react';
import type {
  ForgeProject,
  ForgeView,
  DesignTokens,
  ComponentDef,
  SpecSheet,
  CodeModule,
  AgentRun,
} from './types';
import { sampleProjects, sampleRuns } from './stubData';
import { collaborationApi, type CommentThread, type PresenceEntry } from '../../../lib/api/collaboration';
import { useAuthStore } from '../../../state/authStore';
import { isNetworkError } from '../../../lib/api/client';

const STORAGE_KEY = 'backbay:forge';

export interface ForgeProjectState {
  // Project
  projects: ForgeProject[];
  selectedProjectId: string | null;
  currentProject: ForgeProject | null;
  isLoading: boolean;

  // View
  view: ForgeView;

  // Selection
  selectedTokenCategory: keyof DesignTokens | null;
  selectedComponentId: string | null;
  selectedSpecId: string | null;
  selectedModuleId: string | null;

  // Agent runs
  runs: AgentRun[];
  activeRunId: string | null;

  // Collaboration
  comments: CommentThread[];
  presence: PresenceEntry[];
  isCommentsLoading: boolean;
  isPresenceLoading: boolean;

  // UI
  showAgentPanel: boolean;
  showCodePreview: boolean;
  showCollaborationPanel: boolean;
}

export interface ForgeProjectActions {
  // Project
  loadProjects: () => void;
  selectProject: (projectId: string) => void;
  createProject: (name: string) => void;

  // View
  setView: (view: ForgeView) => void;

  // Tokens
  selectTokenCategory: (category: keyof DesignTokens | null) => void;
  updateToken: (category: keyof DesignTokens, key: string, value: unknown) => void;
  addToken: (category: keyof DesignTokens, key: string, value: unknown) => void;
  deleteToken: (category: keyof DesignTokens, key: string) => void;

  // Components
  selectComponent: (componentId: string | null) => void;
  addComponent: (component: Omit<ComponentDef, 'id'>) => void;
  updateComponent: (componentId: string, updates: Partial<ComponentDef>) => void;
  deleteComponent: (componentId: string) => void;

  // Specs
  selectSpec: (specId: string | null) => void;
  addSpec: (spec: Omit<SpecSheet, 'id' | 'created_at' | 'updated_at'>) => void;
  updateSpec: (specId: string, updates: Partial<SpecSheet>) => void;
  deleteSpec: (specId: string) => void;

  // Modules
  selectModule: (moduleId: string | null) => void;
  addModule: (module: Omit<CodeModule, 'id' | 'created_at'>) => void;
  deleteModule: (moduleId: string) => void;

  // Agent
  startRun: (agentId: string, prompt: string) => void;
  cancelRun: (runId: string) => void;
  acceptGeneratedCode: (runId: string) => void;

  // Collaboration
  refreshComments: () => void;
  createComment: (body: string) => void;
  addCommentReply: (commentId: string, body: string) => void;
  toggleCommentResolved: (commentId: string, resolved: boolean) => void;

  // UI
  toggleAgentPanel: () => void;
  toggleCodePreview: () => void;
  toggleCollaborationPanel: () => void;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function upsertPresenceEntry(entries: PresenceEntry[], entry: PresenceEntry): PresenceEntry[] {
  const index = entries.findIndex((item) => item.user_id === entry.user_id);
  if (index === -1) {
    return [...entries, entry];
  }
  const next = [...entries];
  next[index] = entry;
  return next;
}

export function useForgeProject(): [ForgeProjectState, ForgeProjectActions] {
  const { user, identity } = useAuthStore();
  const [projects, setProjects] = useState<ForgeProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [view, setView] = useState<ForgeView>('tokens');

  const [selectedTokenCategory, setSelectedTokenCategory] = useState<keyof DesignTokens | null>('colors');
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(null);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);

  const [runs, setRuns] = useState<AgentRun[]>(sampleRuns);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const [comments, setComments] = useState<CommentThread[]>([]);
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [isPresenceLoading, setIsPresenceLoading] = useState(false);

  const [showAgentPanel, setShowAgentPanel] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [showCollaborationPanel, setShowCollaborationPanel] = useState(false);

  // Derived state
  const currentProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  // Load projects on mount
  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = useCallback(() => {
    setIsLoading(true);
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setProjects(parsed.projects ?? sampleProjects);
        if (parsed.selectedProjectId) {
          setSelectedProjectId(parsed.selectedProjectId);
        }
      } else {
        setProjects(sampleProjects);
        if (sampleProjects.length > 0) {
          setSelectedProjectId(sampleProjects[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to load Forge projects:', e);
      setProjects(sampleProjects);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const saveToStorage = useCallback((newProjects: ForgeProject[], newSelectedId: string | null) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        projects: newProjects,
        selectedProjectId: newSelectedId,
      }));
    } catch (e) {
      console.error('Failed to save Forge projects:', e);
    }
  }, []);

  const selectProject = useCallback((projectId: string) => {
    setSelectedProjectId(projectId);
    setSelectedComponentId(null);
    setSelectedSpecId(null);
    setSelectedModuleId(null);
    saveToStorage(projects, projectId);
  }, [projects, saveToStorage]);

  const createProject = useCallback((name: string) => {
    const newProject: ForgeProject = {
      id: generateId('proj'),
      workspace_id: 'ws-demo-001',
      name,
      world_id: generateId('world'),
      world_version: '0.1.0',
      design_system: {
        tokens: {
          colors: {},
          typography: {},
          spacing: {},
          radii: {},
          shadows: {},
        },
        components: [],
      },
      specs: [],
      modules: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const newProjects = [...projects, newProject];
    setProjects(newProjects);
    setSelectedProjectId(newProject.id);
    saveToStorage(newProjects, newProject.id);
  }, [projects, saveToStorage]);

  const refreshComments = useCallback(async () => {
    if (!selectedProjectId) return;
    setIsCommentsLoading(true);
    try {
      const list = await collaborationApi.listComments(selectedProjectId);
      setComments(list);
    } catch (error) {
      if (!isNetworkError(error)) {
        console.error('Failed to load comments:', error);
      }
    } finally {
      setIsCommentsLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setComments([]);
      return;
    }
    let isActive = true;
    setIsCommentsLoading(true);
    collaborationApi
      .listComments(selectedProjectId)
      .then((list) => {
        if (isActive) setComments(list);
      })
      .catch((error) => {
        if (!isNetworkError(error)) {
          console.error('Failed to load comments:', error);
        }
        if (isActive) setComments([]);
      })
      .finally(() => {
        if (isActive) setIsCommentsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setPresence([]);
      return;
    }
    let isActive = true;
    const projectId = selectedProjectId;
    const displayName = user?.displayName ?? identity?.userId ?? undefined;

    setIsPresenceLoading(true);

    const markOnline = async () => {
      try {
        await collaborationApi.updatePresence(projectId, {
          status: 'online',
          display_name: displayName,
        });
      } catch (error) {
        if (!isNetworkError(error)) {
          console.error('Failed to update presence:', error);
        }
      }
    };

    markOnline();

    const source = collaborationApi.subscribeToPresence(projectId, (event) => {
      if (!isActive) return;
      if (event.type === 'snapshot') {
        setPresence(event.presence);
        setIsPresenceLoading(false);
      } else if (event.type === 'update') {
        setPresence((prev) => upsertPresenceEntry(prev, event.entry));
      }
    });

    source.onerror = () => {
      if (!isActive) return;
      setIsPresenceLoading(false);
    };

    return () => {
      isActive = false;
      source.close();
      void collaborationApi.updatePresence(projectId, {
        status: 'offline',
        display_name: displayName,
      });
    };
  }, [identity?.userId, selectedProjectId, user?.displayName]);

  // Token actions
  const selectTokenCategory = useCallback((category: keyof DesignTokens | null) => {
    setSelectedTokenCategory(category);
  }, []);

  const updateToken = useCallback((category: keyof DesignTokens, key: string, value: unknown) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        design_system: {
          ...p.design_system,
          tokens: {
            ...p.design_system.tokens,
            [category]: {
              ...p.design_system.tokens[category],
              [key]: value,
            },
          },
        },
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  const addToken = useCallback((category: keyof DesignTokens, key: string, value: unknown) => {
    updateToken(category, key, value);
  }, [updateToken]);

  const deleteToken = useCallback((category: keyof DesignTokens, key: string) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      const newTokens = { ...p.design_system.tokens[category] };
      delete (newTokens as Record<string, unknown>)[key];
      return {
        ...p,
        design_system: {
          ...p.design_system,
          tokens: {
            ...p.design_system.tokens,
            [category]: newTokens,
          },
        },
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  // Component actions
  const selectComponent = useCallback((componentId: string | null) => {
    setSelectedComponentId(componentId);
  }, []);

  const addComponent = useCallback((component: Omit<ComponentDef, 'id'>) => {
    if (!currentProject) return;

    const newComponent: ComponentDef = {
      ...component,
      id: generateId('comp'),
    };

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        design_system: {
          ...p.design_system,
          components: [...p.design_system.components, newComponent],
        },
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    setSelectedComponentId(newComponent.id);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  const updateComponent = useCallback((componentId: string, updates: Partial<ComponentDef>) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        design_system: {
          ...p.design_system,
          components: p.design_system.components.map((c) =>
            c.id === componentId ? { ...c, ...updates } : c
          ),
        },
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  const deleteComponent = useCallback((componentId: string) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        design_system: {
          ...p.design_system,
          components: p.design_system.components.filter((c) => c.id !== componentId),
        },
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    if (selectedComponentId === componentId) {
      setSelectedComponentId(null);
    }
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedComponentId, selectedProjectId, saveToStorage]);

  // Spec actions
  const selectSpec = useCallback((specId: string | null) => {
    setSelectedSpecId(specId);
  }, []);

  const addSpec = useCallback((spec: Omit<SpecSheet, 'id' | 'created_at' | 'updated_at'>) => {
    if (!currentProject) return;

    const now = new Date().toISOString();
    const newSpec: SpecSheet = {
      ...spec,
      id: generateId('spec'),
      created_at: now,
      updated_at: now,
    };

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        specs: [...p.specs, newSpec],
        updated_at: now,
      };
    });

    setProjects(newProjects);
    setSelectedSpecId(newSpec.id);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  const updateSpec = useCallback((specId: string, updates: Partial<SpecSheet>) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        specs: p.specs.map((s) =>
          s.id === specId ? { ...s, ...updates, updated_at: new Date().toISOString() } : s
        ),
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  const deleteSpec = useCallback((specId: string) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        specs: p.specs.filter((s) => s.id !== specId),
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    if (selectedSpecId === specId) {
      setSelectedSpecId(null);
    }
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedSpecId, selectedProjectId, saveToStorage]);

  // Module actions
  const selectModule = useCallback((moduleId: string | null) => {
    setSelectedModuleId(moduleId);
    if (moduleId) {
      setShowCodePreview(true);
    }
  }, []);

  const addModule = useCallback((module: Omit<CodeModule, 'id' | 'created_at'>) => {
    if (!currentProject) return;

    const newModule: CodeModule = {
      ...module,
      id: generateId('mod'),
      created_at: new Date().toISOString(),
    };

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        modules: [...p.modules, newModule],
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    setSelectedModuleId(newModule.id);
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedProjectId, saveToStorage]);

  const deleteModule = useCallback((moduleId: string) => {
    if (!currentProject) return;

    const newProjects = projects.map((p) => {
      if (p.id !== currentProject.id) return p;
      return {
        ...p,
        modules: p.modules.filter((m) => m.id !== moduleId),
        updated_at: new Date().toISOString(),
      };
    });

    setProjects(newProjects);
    if (selectedModuleId === moduleId) {
      setSelectedModuleId(null);
    }
    saveToStorage(newProjects, selectedProjectId);
  }, [currentProject, projects, selectedModuleId, selectedProjectId, saveToStorage]);

  // Agent actions
  const startRun = useCallback((agentId: string, prompt: string) => {
    const newRun: AgentRun = {
      id: generateId('run'),
      agent_id: agentId,
      agent_name: agentId.replace(/-v\d+$/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      status: 'running',
      prompt,
      toolchain: agentId.replace(/-v\d+$/, ''),
      started_at: new Date().toISOString(),
      completed_at: null,
      output_preview: null,
      cost_usd: 0,
    };

    setRuns((prev) => [newRun, ...prev]);
    setActiveRunId(newRun.id);

    // Simulate completion
    setTimeout(() => {
      const isScaffold = agentId.includes('scaffold');
      setRuns((prev) =>
        prev.map((r) =>
          r.id === newRun.id
            ? {
                ...r,
                status: 'completed',
                completed_at: new Date().toISOString(),
                output_preview: isScaffold
                  ? 'Generated component code ready for review...'
                  : 'Task completed successfully.',
                cost_usd: 0.35,
                generated_code: isScaffold ? `// Generated code for: ${prompt}\n\nexport function Component() {\n  return <div>Generated</div>;\n}` : undefined,
                target_file: isScaffold ? 'src/components/Generated.tsx' : undefined,
              }
            : r
        )
      );
      setActiveRunId(null);
    }, 3000 + Math.random() * 2000);
  }, []);

  const cancelRun = useCallback((runId: string) => {
    setRuns((prev) =>
      prev.map((r) =>
        r.id === runId
          ? { ...r, status: 'cancelled', completed_at: new Date().toISOString() }
          : r
      )
    );
    if (activeRunId === runId) {
      setActiveRunId(null);
    }
  }, [activeRunId]);

  const acceptGeneratedCode = useCallback((runId: string) => {
    const run = runs.find((r) => r.id === runId);
    if (!run || !run.generated_code || !currentProject) return;

    // Add as a new module
    addModule({
      name: run.target_file ?? 'Generated.tsx',
      type: 'component',
      language: 'typescript',
      artifact_id: null,
      spec_id: null,
      tests_artifact_id: null,
      status: 'generated',
      preview: run.generated_code,
    });
  }, [runs, currentProject, addModule]);

  // UI actions
  const toggleAgentPanel = useCallback(() => {
    setShowAgentPanel((prev) => !prev);
  }, []);

  const toggleCodePreview = useCallback(() => {
    setShowCodePreview((prev) => !prev);
  }, []);

  const toggleCollaborationPanel = useCallback(() => {
    setShowCollaborationPanel((prev) => !prev);
  }, []);

  const createComment = useCallback(async (body: string) => {
    if (!selectedProjectId) return;
    try {
      const created = await collaborationApi.createComment(selectedProjectId, { body });
      setComments((prev) => [created, ...prev]);
    } catch (error) {
      if (!isNetworkError(error)) {
        console.error('Failed to create comment:', error);
      }
    }
  }, [selectedProjectId]);

  const addCommentReply = useCallback(async (commentId: string, body: string) => {
    try {
      const updated = await collaborationApi.addReply(commentId, { body });
      setComments((prev) =>
        prev.map((comment) => (comment.id === commentId ? updated : comment))
      );
    } catch (error) {
      if (!isNetworkError(error)) {
        console.error('Failed to add comment reply:', error);
      }
    }
  }, []);

  const toggleCommentResolved = useCallback(async (commentId: string, resolved: boolean) => {
    try {
      const updated = await collaborationApi.updateComment(commentId, { resolved });
      setComments((prev) =>
        prev.map((comment) => (comment.id === commentId ? updated : comment))
      );
    } catch (error) {
      if (!isNetworkError(error)) {
        console.error('Failed to update comment:', error);
      }
    }
  }, []);

  const state: ForgeProjectState = {
    projects,
    selectedProjectId,
    currentProject,
    isLoading,
    view,
    selectedTokenCategory,
    selectedComponentId,
    selectedSpecId,
    selectedModuleId,
    runs,
    activeRunId,
    comments,
    presence,
    isCommentsLoading,
    isPresenceLoading,
    showAgentPanel,
    showCodePreview,
    showCollaborationPanel,
  };

  const actions: ForgeProjectActions = {
    loadProjects,
    selectProject,
    createProject,
    setView,
    selectTokenCategory,
    updateToken,
    addToken,
    deleteToken,
    selectComponent,
    addComponent,
    updateComponent,
    deleteComponent,
    selectSpec,
    addSpec,
    updateSpec,
    deleteSpec,
    selectModule,
    addModule,
    deleteModule,
    startRun,
    cancelRun,
    acceptGeneratedCode,
    refreshComments,
    createComment,
    addCommentReply,
    toggleCommentResolved,
    toggleAgentPanel,
    toggleCodePreview,
    toggleCollaborationPanel,
  };

  return [state, actions];
}
