// CANON Project State Management Hook
// Integrates with useCanonSync for hybrid local+API persistence

import { useState, useCallback, useEffect } from 'react';
import type {
  CanonProject,
  Document,
  Entity,
  Link,
  AgentRun,
  CanonView,
  CanonMode,
} from './types';
import { useCanonSync, type SyncState } from './hooks/useCanonSync';
import { sampleProjects, sampleRuns } from './stubData';

export interface CanonProjectState {
  // Project
  projects: CanonProject[];
  selectedProjectId: string | null;
  currentProject: CanonProject | null;
  isLoading: boolean;

  // Document
  selectedDocumentId: string | null;
  currentDocument: Document | null;
  documentContent: string;
  isDirty: boolean;

  // Graph
  selectedEntityId: string | null;
  selectedLinkId: string | null;
  graphZoom: number;

  // View
  view: CanonView;
  mode: CanonMode;

  // Agent runs
  runs: AgentRun[];
  activeRunId: string | null;

  // UI
  showAgentPanel: boolean;
  showEntityPanel: boolean;

  // Sync state
  syncState: SyncState;
}

export interface CanonProjectActions {
  // Project
  loadProjects: () => void;
  selectProject: (projectId: string) => void;
  createProject: (name: string) => void;

  // Document
  selectDocument: (documentId: string | null) => void;
  updateDocumentContent: (documentId: string, content: string) => void;
  saveDocument: () => void;
  createDocument: (name: string, type: Document['type']) => void;
  deleteDocument: (documentId: string) => void;

  // Graph
  selectEntity: (entityId: string | null) => void;
  selectLink: (linkId: string | null) => void;
  addEntity: (entity: Omit<Entity, 'id'>) => void;
  updateEntity: (entityId: string, updates: Partial<Entity>) => void;
  deleteEntity: (entityId: string) => void;
  addLink: (link: Omit<Link, 'id'>) => void;
  deleteLink: (linkId: string) => void;
  setGraphZoom: (zoom: number) => void;

  // View
  setView: (view: CanonView) => void;
  setMode: (mode: CanonMode) => void;

  // Agent
  startRun: (agentId: string, prompt: string) => void;
  cancelRun: (runId: string) => void;

  // UI
  toggleAgentPanel: () => void;
  toggleEntityPanel: () => void;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useCanonProject(): [CanonProjectState, CanonProjectActions] {
  // Sync layer
  const { syncState, loadProjects: loadFromSync, saveProject, createProject: createViaSync, deleteProject: deleteViaSync } = useCanonSync();

  const [projects, setProjects] = useState<CanonProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [documentContent, setDocumentContent] = useState('');
  const [isDirty, setIsDirty] = useState(false);

  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [graphZoom, setGraphZoom] = useState(1);

  const [view, setView] = useState<CanonView>('split');
  const [mode, setMode] = useState<CanonMode>('write');

  const [runs, setRuns] = useState<AgentRun[]>(sampleRuns);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const [showAgentPanel, setShowAgentPanel] = useState(false);
  const [showEntityPanel, setShowEntityPanel] = useState(false);

  // Derived state
  const currentProject = projects.find((p) => p.id === selectedProjectId) ?? null;
  const currentDocument = currentProject?.documents.find((d) => d.id === selectedDocumentId) ?? null;

  // Load projects on mount
  useEffect(() => {
    loadProjects();
  }, []);

  // Sync document content when selection changes
  useEffect(() => {
    if (currentDocument) {
      setDocumentContent(currentDocument.content);
      setIsDirty(false);
    } else {
      setDocumentContent('');
      setIsDirty(false);
    }
  }, [currentDocument?.id]);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    try {
      const loadedProjects = await loadFromSync();

      if (loadedProjects.length > 0) {
        setProjects(loadedProjects);
        if (!selectedProjectId && loadedProjects.length > 0) {
          setSelectedProjectId(loadedProjects[0].id);
        }
      } else {
        // Use sample data as fallback
        setProjects(sampleProjects);
        if (sampleProjects.length > 0) {
          setSelectedProjectId(sampleProjects[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to load Canon projects:', e);
      setProjects(sampleProjects);
      if (sampleProjects.length > 0) {
        setSelectedProjectId(sampleProjects[0].id);
      }
    } finally {
      setIsLoading(false);
    }
  }, [loadFromSync, selectedProjectId]);

  const selectProject = useCallback((projectId: string) => {
    setSelectedProjectId(projectId);
    setSelectedDocumentId(null);
    setSelectedEntityId(null);
    setSelectedLinkId(null);
  }, []);

  const createProject = useCallback(async (name: string) => {
    try {
      const newProject = await createViaSync(name);
      setProjects(prev => [...prev, newProject]);
      setSelectedProjectId(newProject.id);
    } catch (e) {
      console.error('Failed to create project:', e);
    }
  }, [createViaSync]);

  const selectDocument = useCallback((documentId: string | null) => {
    if (isDirty && selectedDocumentId) {
      // Auto-save before switching
      saveDocument();
    }
    setSelectedDocumentId(documentId);
    setSelectedEntityId(null);
  }, [isDirty, selectedDocumentId]);

  const updateDocumentContent = useCallback((documentId: string, content: string) => {
    if (!currentProject) return;

    // Update local state
    setDocumentContent(content);
    setIsDirty(true);

    // Update project documents
    const updatedProject: CanonProject = {
      ...currentProject,
      documents: currentProject.documents.map((d) => {
        if (d.id !== documentId) return d;
        return {
          ...d,
          content,
          version: d.version + 1,
          updated_at: new Date().toISOString(),
          word_count: content.split(/\s+/).filter(Boolean).length,
        };
      }),
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    // Trigger sync (debounced)
    saveProject(updatedProject);
  }, [currentProject, saveProject]);

  const saveDocument = useCallback(() => {
    if (!currentProject || !selectedDocumentId) return;

    const updatedProject: CanonProject = {
      ...currentProject,
      documents: currentProject.documents.map((d) => {
        if (d.id !== selectedDocumentId) return d;
        return {
          ...d,
          content: documentContent,
          version: d.version + 1,
          updated_at: new Date().toISOString(),
          word_count: documentContent.split(/\s+/).filter(Boolean).length,
        };
      }),
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));
    setIsDirty(false);

    // Trigger sync (debounced)
    saveProject(updatedProject);
  }, [currentProject, selectedDocumentId, documentContent, saveProject]);

  const createDocument = useCallback((name: string, type: Document['type']) => {
    if (!currentProject) return;

    const newDocument: Document = {
      id: generateId('doc'),
      name,
      type,
      content: '',
      version: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      word_count: 0,
    };

    const updatedProject: CanonProject = {
      ...currentProject,
      documents: [...currentProject.documents, newDocument],
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));
    setSelectedDocumentId(newDocument.id);

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, saveProject]);

  const deleteDocument = useCallback((documentId: string) => {
    if (!currentProject) return;

    const updatedProject: CanonProject = {
      ...currentProject,
      documents: currentProject.documents.filter((d) => d.id !== documentId),
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    if (selectedDocumentId === documentId) {
      setSelectedDocumentId(null);
    }

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, selectedDocumentId, saveProject]);

  const selectEntity = useCallback((entityId: string | null) => {
    setSelectedEntityId(entityId);
    setSelectedLinkId(null);
    if (entityId) {
      setShowEntityPanel(true);
    }
  }, []);

  const selectLink = useCallback((linkId: string | null) => {
    setSelectedLinkId(linkId);
    setSelectedEntityId(null);
  }, []);

  const addEntity = useCallback((entity: Omit<Entity, 'id'>) => {
    if (!currentProject) return;

    const newEntity: Entity = {
      ...entity,
      id: generateId('ent'),
    };

    const updatedProject: CanonProject = {
      ...currentProject,
      canon_graph: {
        ...currentProject.canon_graph,
        entities: [...currentProject.canon_graph.entities, newEntity],
      },
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));
    setSelectedEntityId(newEntity.id);

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, saveProject]);

  const updateEntity = useCallback((entityId: string, updates: Partial<Entity>) => {
    if (!currentProject) return;

    const updatedProject: CanonProject = {
      ...currentProject,
      canon_graph: {
        ...currentProject.canon_graph,
        entities: currentProject.canon_graph.entities.map((e) =>
          e.id === entityId ? { ...e, ...updates } : e
        ),
      },
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, saveProject]);

  const deleteEntity = useCallback((entityId: string) => {
    if (!currentProject) return;

    const updatedProject: CanonProject = {
      ...currentProject,
      canon_graph: {
        entities: currentProject.canon_graph.entities.filter((e) => e.id !== entityId),
        links: currentProject.canon_graph.links.filter(
          (l) => l.source_id !== entityId && l.target_id !== entityId
        ),
      },
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    if (selectedEntityId === entityId) {
      setSelectedEntityId(null);
    }

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, selectedEntityId, saveProject]);

  const addLink = useCallback((link: Omit<Link, 'id'>) => {
    if (!currentProject) return;

    const newLink: Link = {
      ...link,
      id: generateId('link'),
    };

    const updatedProject: CanonProject = {
      ...currentProject,
      canon_graph: {
        ...currentProject.canon_graph,
        links: [...currentProject.canon_graph.links, newLink],
      },
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, saveProject]);

  const deleteLink = useCallback((linkId: string) => {
    if (!currentProject) return;

    const updatedProject: CanonProject = {
      ...currentProject,
      canon_graph: {
        ...currentProject.canon_graph,
        links: currentProject.canon_graph.links.filter((l) => l.id !== linkId),
      },
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    if (selectedLinkId === linkId) {
      setSelectedLinkId(null);
    }

    // Trigger sync
    saveProject(updatedProject);
  }, [currentProject, selectedLinkId, saveProject]);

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

    // Simulate completion after a delay
    setTimeout(() => {
      setRuns((prev) =>
        prev.map((r) =>
          r.id === newRun.id
            ? {
                ...r,
                status: 'completed',
                completed_at: new Date().toISOString(),
                output_preview: 'Generated content based on your prompt...',
                cost_usd: 0.35,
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

  const toggleAgentPanel = useCallback(() => {
    setShowAgentPanel((prev) => !prev);
  }, []);

  const toggleEntityPanel = useCallback(() => {
    setShowEntityPanel((prev) => !prev);
  }, []);

  const state: CanonProjectState = {
    projects,
    selectedProjectId,
    currentProject,
    isLoading,
    selectedDocumentId,
    currentDocument,
    documentContent,
    isDirty,
    selectedEntityId,
    selectedLinkId,
    graphZoom,
    view,
    mode,
    runs,
    activeRunId,
    showAgentPanel,
    showEntityPanel,
    syncState,
  };

  const actions: CanonProjectActions = {
    loadProjects,
    selectProject,
    createProject,
    selectDocument,
    updateDocumentContent,
    saveDocument,
    createDocument,
    deleteDocument,
    selectEntity,
    selectLink,
    addEntity,
    updateEntity,
    deleteEntity,
    addLink,
    deleteLink,
    setGraphZoom,
    setView,
    setMode,
    startRun,
    cancelRun,
    toggleAgentPanel,
    toggleEntityPanel,
  };

  return [state, actions];
}
