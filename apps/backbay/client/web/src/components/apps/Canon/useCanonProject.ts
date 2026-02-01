// CANON Project State Management Hook
// Integrates with useCanonSync for hybrid local+API persistence

import { useState, useCallback, useEffect, useRef } from 'react';
import type {
  CanonProject,
  Document,
  DocumentRevision,
  Entity,
  Link,
  AgentRun,
  CanonView,
  CanonMode,
  OutlineItem,
  WriterTemplate,
  CanonAgentProfile,
} from './types';
import { useCanonSync, type SyncState, type ConflictResolution } from './hooks/useCanonSync';
import { canonAgents, sampleProjects, sampleRuns } from './stubData';
import { formatOutlineToDraft } from './utils/outline';
import { agentsApi } from '../../../lib/api/agents';
import { runsApi, type RunEventPayload } from '../../../lib/api/runs';
import { collaborationApi, type CommentAnchor, type CommentThread, type PresenceEntry } from '../../../lib/api/collaboration';
import { useAuthStore } from '../../../state/authStore';
import { isNetworkError } from '../../../lib/api/client';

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
  agents: CanonAgentProfile[];

  // Collaboration
  comments: CommentThread[];
  presence: PresenceEntry[];
  isCommentsLoading: boolean;
  isPresenceLoading: boolean;
  commentAnchor: CommentAnchor | null;
  commentAnchorDocumentId: string | null;

  // UI
  showAgentPanel: boolean;
  showEntityPanel: boolean;
  showWriterPanel: boolean;
  showCollaborationPanel: boolean;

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
  createDocumentFromTemplate: (template: WriterTemplate) => void;
  applyTemplateToDocument: (documentId: string, template: WriterTemplate, mode?: 'replace' | 'append') => void;
  deleteDocument: (documentId: string) => void;
  updateOutline: (documentId: string, outline: OutlineItem[]) => void;
  addOutlineItem: (documentId: string) => void;
  updateOutlineItem: (documentId: string, outlineItemId: string, updates: Partial<OutlineItem>) => void;
  deleteOutlineItem: (documentId: string, outlineItemId: string) => void;
  expandOutlineToDraft: (documentId: string, mode?: 'replace' | 'append') => void;
  restoreRevision: (documentId: string, revisionId: string) => void;

  // Graph
  selectEntity: (entityId: string | null) => void;
  selectLink: (linkId: string | null) => void;
  addEntity: (entity: Omit<Entity, 'id'>) => void;
  updateEntity: (entityId: string, updates: Partial<Entity>) => void;
  deleteEntity: (entityId: string) => void;
  addLink: (link: Omit<Link, 'id'>) => void;
  updateLink: (linkId: string, updates: Partial<Link>) => void;
  deleteLink: (linkId: string) => void;
  setGraphZoom: (zoom: number) => void;

  // View
  setView: (view: CanonView) => void;
  setMode: (mode: CanonMode) => void;

  // Agent
  startRun: (agentId: string, prompt: string) => void;
  cancelRun: (runId: string) => void;
  applyRunResult: (runId: string, mode?: 'replace' | 'append') => void;

  // Collaboration
  refreshComments: () => void;
  createComment: (body: string, anchor?: CommentAnchor | null) => void;
  addCommentReply: (commentId: string, body: string) => void;
  toggleCommentResolved: (commentId: string, resolved: boolean) => void;
  setCommentAnchor: (anchor: CommentAnchor | null) => void;

  // UI
  toggleAgentPanel: () => void;
  toggleEntityPanel: () => void;
  toggleWriterPanel: () => void;
  toggleCollaborationPanel: () => void;

  // Sync
  resolveConflict: (resolution: ConflictResolution) => Promise<void>;
  dismissConflict: () => void;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const CONTENT_SAVE_DEBOUNCE_MS = 1000;
const MAX_REVISIONS = 25;

function countWords(content: string): number {
  return content.split(/\s+/).filter(Boolean).length;
}

function appendRevision(
  document: Document,
  content: string,
  version: number,
  createdAt: string
): DocumentRevision[] {
  const revisions = document.revisions ? [...document.revisions] : [];
  revisions.push({
    id: generateId('rev'),
    document_id: document.id,
    version,
    content,
    word_count: countWords(content),
    created_at: createdAt,
  });
  return revisions.slice(-MAX_REVISIONS);
}

function updateDocumentInProject(
  project: CanonProject,
  documentId: string,
  content: string,
  options: { bumpVersion: boolean; touchUpdatedAt: boolean; recordRevision?: boolean }
): CanonProject {
  const now = new Date().toISOString();
  let didUpdate = false;

  const documents = project.documents.map((doc) => {
    if (doc.id !== documentId) return doc;
    didUpdate = true;
    const nextVersion = options.bumpVersion ? doc.version + 1 : doc.version;
    const revisions = options.recordRevision
      ? appendRevision(doc, content, nextVersion, now)
      : doc.revisions;
    return {
      ...doc,
      content,
      version: nextVersion,
      updated_at: options.touchUpdatedAt ? now : doc.updated_at,
      word_count: countWords(content),
      revisions,
    };
  });

  if (!didUpdate) return project;

  return {
    ...project,
    documents,
    updated_at: options.touchUpdatedAt ? now : project.updated_at,
  };
}

function normalizeOutline(outline: OutlineItem[]): OutlineItem[] {
  return outline
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((item, index) => ({ ...item, order: index + 1 }));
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

function updateOutlineInProject(
  project: CanonProject,
  documentId: string,
  outline: OutlineItem[]
): CanonProject {
  let didUpdate = false;
  const now = new Date().toISOString();

  const documents = project.documents.map((doc) => {
    if (doc.id !== documentId) return doc;
    didUpdate = true;
    return {
      ...doc,
      outline,
      updated_at: now,
    };
  });

  if (!didUpdate) return project;

  return {
    ...project,
    documents,
    updated_at: now,
  };
}

export function useCanonProject(): [CanonProjectState, CanonProjectActions] {
  const { user, identity } = useAuthStore();
  // Sync layer
  const {
    syncState,
    loadProjects: loadFromSync,
    saveProject,
    saveProjectImmediate,
    createProject: createViaSync,
    deleteProject: deleteViaSync,
    resolveConflict: resolveSyncConflict,
    dismissConflict: dismissSyncConflict,
  } = useCanonSync();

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
  const [agents, setAgents] = useState<CanonAgentProfile[]>(canonAgents);

  const [comments, setComments] = useState<CommentThread[]>([]);
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [isPresenceLoading, setIsPresenceLoading] = useState(false);
  const [commentAnchor, setCommentAnchorState] = useState<CommentAnchor | null>(null);
  const [commentAnchorDocumentId, setCommentAnchorDocumentId] = useState<string | null>(null);

  const [showAgentPanel, setShowAgentPanel] = useState(false);
  const [showEntityPanel, setShowEntityPanel] = useState(false);
  const [showWriterPanel, setShowWriterPanel] = useState(false);
  const [showCollaborationPanel, setShowCollaborationPanel] = useState(false);

  const lastDocumentIdRef = useRef<string | null>(null);
  const contentSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingContentRef = useRef<{ projectId: string; documentId: string; content: string } | null>(null);
  const currentProjectRef = useRef<CanonProject | null>(null);
  const projectsRef = useRef<CanonProject[]>([]);
  const selectedProjectIdRef = useRef<string | null>(null);
  const selectedDocumentIdRef = useRef<string | null>(null);
  const runTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const runsRef = useRef<AgentRun[]>([]);
  const runStreamsRef = useRef<Record<string, EventSource>>({});
  const agentsRef = useRef<CanonAgentProfile[]>([]);
  const runPollersRef = useRef<Record<string, ReturnType<typeof setInterval>>>({});
  const runOutputRequestsRef = useRef<Record<string, boolean>>({});

  // Derived state
  const currentProject = projects.find((p) => p.id === selectedProjectId) ?? null;
  const currentDocument = currentProject?.documents.find((d) => d.id === selectedDocumentId) ?? null;

  useEffect(() => {
    currentProjectRef.current = currentProject;
  }, [currentProject]);

  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  useEffect(() => {
    runsRef.current = runs;
  }, [runs]);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);

  useEffect(() => {
    selectedProjectIdRef.current = selectedProjectId;
  }, [selectedProjectId]);

  useEffect(() => {
    selectedDocumentIdRef.current = selectedDocumentId;
  }, [selectedDocumentId]);

  useEffect(() => {
    if (!syncState.lastSyncedProject) return;
    setProjects((prev) =>
      prev.map((project) =>
        project.id === syncState.lastSyncedProject!.id
          ? {
              ...project,
              revision_id: syncState.lastSyncedProject!.revision_id,
              updated_at: syncState.lastSyncedProject!.updated_at,
            }
          : project
      )
    );
  }, [syncState.lastSyncedProject?.revision_id, syncState.lastSyncedProject?.updated_at]);

  // Load projects on mount
  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    let isActive = true;
    const loadAgents = async () => {
      try {
        const list = await agentsApi.listAgents({ domain: 'canon' });
        if (!isActive) return;
        setAgents(list.length > 0 ? list : canonAgents);
      } catch (error) {
        if (!isNetworkError(error)) {
          console.error('Failed to load agents:', error);
        }
        if (isActive) {
          setAgents(canonAgents);
        }
      }
    };
    loadAgents();
    return () => {
      isActive = false;
    };
  }, []);

  const buildRunPreview = useCallback((run: AgentRun) => {
    const project = currentProjectRef.current;
    const document = project?.documents.find((entry) => entry.id === selectedDocumentIdRef.current);
    const title = document?.name ?? 'Agent Draft';
    return `# ${title}\n\nPrompt: ${run.prompt}\n\n[Agent output will appear here once available.]`;
  }, []);

  const loadRunOutputPreview = useCallback(async (run: AgentRun) => {
    if (run.status !== 'completed' || run.output_preview) return;
    if (runOutputRequestsRef.current[run.id]) return;
    runOutputRequestsRef.current[run.id] = true;

    try {
      const output = await runsApi.getRunOutput(run.id);
      const preview = output.preview?.trim();
      if (preview) {
        setRuns((prev) =>
          prev.map((entry) => (entry.id === run.id ? { ...entry, output_preview: preview } : entry))
        );
        return;
      }
      } catch (error) {
        if (!isNetworkError(error)) {
          console.error('Failed to load run output preview:', error);
        }
      }

    setRuns((prev) =>
      prev.map((entry) =>
        entry.id === run.id ? { ...entry, output_preview: buildRunPreview(entry) } : entry
      )
    );
  }, [buildRunPreview]);

  useEffect(() => {
    if (!selectedProjectId) return;
    let isActive = true;
    const loadRuns = async () => {
      try {
        const list = await runsApi.listRuns(selectedProjectId);
        if (isActive) {
          setRuns(list);
          list
            .filter((run) => run.status === 'completed' && !run.output_preview)
            .forEach((run) => {
              void loadRunOutputPreview(run);
            });
        }
      } catch (error) {
        if (!isNetworkError(error)) {
          console.error('Failed to load runs:', error);
        }
        if (isActive && runsRef.current.length === 0) {
          setRuns(sampleRuns);
        }
      }
    };
    loadRuns();
    return () => {
      isActive = false;
    };
  }, [loadRunOutputPreview, selectedProjectId]);

  const refreshComments = useCallback(async () => {
    if (!selectedProjectId) return;
    setIsCommentsLoading(true);
    try {
      const list = await collaborationApi.listComments(selectedProjectId, {
        document_id: selectedDocumentId ?? undefined,
      });
      setComments(list);
    } catch (error) {
      if (!isNetworkError(error)) {
        console.error('Failed to load comments:', error);
      }
    } finally {
      setIsCommentsLoading(false);
    }
  }, [selectedDocumentId, selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setComments([]);
      return;
    }
    let isActive = true;
    setIsCommentsLoading(true);
    collaborationApi
      .listComments(selectedProjectId, { document_id: selectedDocumentId ?? undefined })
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
  }, [selectedDocumentId, selectedProjectId]);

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

  useEffect(() => {
    return () => {
      if (contentSaveTimerRef.current) {
        clearTimeout(contentSaveTimerRef.current);
      }
      Object.values(runTimeoutsRef.current).forEach((timeoutId) => clearTimeout(timeoutId));
      runTimeoutsRef.current = {};
      Object.values(runPollersRef.current).forEach((intervalId) => clearInterval(intervalId));
      runPollersRef.current = {};
      Object.values(runStreamsRef.current).forEach((stream) => stream.close());
      runStreamsRef.current = {};
      runOutputRequestsRef.current = {};
    };
  }, []);

  // Sync document content when selection changes or external updates arrive
  useEffect(() => {
    if (currentDocument) {
      const isNewDocument = lastDocumentIdRef.current !== currentDocument.id;
      if (isNewDocument) {
        setDocumentContent(currentDocument.content);
        setIsDirty(false);
        lastDocumentIdRef.current = currentDocument.id;
        return;
      }

      if (!isDirty && documentContent !== currentDocument.content) {
        setDocumentContent(currentDocument.content);
      }
      return;
    }

    setDocumentContent('');
    setIsDirty(false);
    lastDocumentIdRef.current = null;
  }, [currentDocument?.id, currentDocument?.content, documentContent, isDirty]);

  useEffect(() => {
    if (commentAnchorDocumentId && selectedDocumentId !== commentAnchorDocumentId) {
      setCommentAnchorState(null);
      setCommentAnchorDocumentId(null);
    }
  }, [commentAnchorDocumentId, selectedDocumentId]);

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

  const flushPendingContent = useCallback((options?: { immediate?: boolean }) => {
    const pending = pendingContentRef.current;
    if (!pending) {
      pendingContentRef.current = null;
      return;
    }

    const project = projectsRef.current.find((entry) => entry.id === pending.projectId);
    if (!project) {
      pendingContentRef.current = null;
      return;
    }

    const updatedProject = updateDocumentInProject(
      project,
      pending.documentId,
      pending.content,
      { bumpVersion: true, touchUpdatedAt: true, recordRevision: true }
    );

    setProjects((prev) => prev.map((p) => (p.id === project.id ? updatedProject : p)));
    if (pending.projectId === selectedProjectIdRef.current) {
      setIsDirty(false);
    }

    pendingContentRef.current = null;
    if (contentSaveTimerRef.current) {
      clearTimeout(contentSaveTimerRef.current);
      contentSaveTimerRef.current = null;
    }

    if (options?.immediate) {
      void saveProjectImmediate(updatedProject, 'content').catch((error) => {
        console.error('Failed to save document immediately:', error);
      });
      return;
    }
    saveProject(updatedProject, 'content');
  }, [saveProject, saveProjectImmediate]);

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

  const saveDocument = useCallback(() => {
    if (!currentProjectRef.current || !selectedDocumentId) return;

    pendingContentRef.current = {
      projectId: currentProjectRef.current.id,
      documentId: selectedDocumentId,
      content: documentContent,
    };
    flushPendingContent({ immediate: true });
  }, [selectedDocumentId, documentContent, flushPendingContent]);

  const selectDocument = useCallback((documentId: string | null) => {
    if (isDirty && selectedDocumentId) {
      // Auto-save before switching
      saveDocument();
    }
    setSelectedDocumentId(documentId);
    setSelectedEntityId(null);
  }, [isDirty, selectedDocumentId, saveDocument]);

  const updateDocumentContent = useCallback((documentId: string, content: string) => {
    if (!currentProject) return;

    // Update local state
    setDocumentContent(content);
    setIsDirty(true);

    const updatedProject = updateDocumentInProject(
      currentProject,
      documentId,
      content,
      { bumpVersion: false, touchUpdatedAt: false }
    );

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    saveProject(updatedProject, 'content');

    pendingContentRef.current = { projectId: currentProject.id, documentId, content };
    if (contentSaveTimerRef.current) {
      clearTimeout(contentSaveTimerRef.current);
    }
    contentSaveTimerRef.current = setTimeout(() => {
      flushPendingContent();
    }, CONTENT_SAVE_DEBOUNCE_MS);
  }, [currentProject, flushPendingContent, saveProject]);

  const createDocument = useCallback((name: string, type: Document['type']) => {
    if (!currentProject) return;

    const now = new Date().toISOString();
    const newDocument: Document = {
      id: generateId('doc'),
      name,
      type,
      content: '',
      version: 1,
      created_at: now,
      updated_at: now,
      word_count: 0,
      outline: [],
      revisions: [],
    };

    const updatedProject: CanonProject = {
      ...currentProject,
      documents: [...currentProject.documents, newDocument],
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));
    setSelectedDocumentId(newDocument.id);

    // Trigger sync
    saveProject(updatedProject, 'metadata');
  }, [currentProject, saveProject]);

  const createDocumentFromTemplate = useCallback((template: WriterTemplate) => {
    if (!currentProject) return;

    const now = new Date().toISOString();
    const content = template.content ?? '';
    const documentId = generateId('doc');
    const revisions: DocumentRevision[] = [
      {
        id: generateId('rev'),
        document_id: documentId,
        version: 1,
        content,
        word_count: countWords(content),
        created_at: now,
      },
    ];

    const newDocument: Document = {
      id: documentId,
      name: template.name,
      type: template.document_type,
      content,
      version: 1,
      created_at: now,
      updated_at: now,
      word_count: countWords(content),
      outline: template.outline ?? [],
      revisions,
    };

    const updatedProject: CanonProject = {
      ...currentProject,
      output_format: template.output_format,
      documents: [...currentProject.documents, newDocument],
      updated_at: now,
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));
    setSelectedDocumentId(newDocument.id);
    setDocumentContent(content);
    setIsDirty(false);

    saveProject(updatedProject, 'full');
  }, [currentProject, saveProject]);

  const applyTemplateToDocument = useCallback(
    (documentId: string, template: WriterTemplate, mode: 'replace' | 'append' = 'replace') => {
      if (!currentProjectRef.current) return;
      const project = currentProjectRef.current;
      const doc = project.documents.find((entry) => entry.id === documentId);
      if (!doc) return;

      const nextContent = mode === 'append'
        ? `${doc.content}\n\n${template.content}`
        : template.content;
      let updatedProject = updateDocumentInProject(project, documentId, nextContent, {
        bumpVersion: true,
        touchUpdatedAt: true,
        recordRevision: true,
      });
      if (template.outline) {
        updatedProject = updateOutlineInProject(updatedProject, documentId, template.outline);
      }

      setProjects((prev) => prev.map((p) => (p.id === project.id ? updatedProject : p)));
      if (documentId === selectedDocumentIdRef.current) {
        setDocumentContent(nextContent);
        setIsDirty(false);
      }

      saveProject(updatedProject, 'full');
    },
    [saveProject]
  );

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
    saveProject(updatedProject, 'metadata');
  }, [currentProject, selectedDocumentId, saveProject]);

  const updateOutline = useCallback((documentId: string, outline: OutlineItem[]) => {
    if (!currentProject) return;
    const normalized = normalizeOutline(outline);
    const updatedProject = updateOutlineInProject(currentProject, documentId, normalized);

    setProjects((prev) => prev.map((p) => (p.id === currentProject.id ? updatedProject : p)));
    saveProject(updatedProject, 'metadata');
  }, [currentProject, saveProject]);

  const addOutlineItem = useCallback((documentId: string) => {
    if (!currentProject) return;
    const doc = currentProject.documents.find((entry) => entry.id === documentId);
    if (!doc) return;
    const outline = doc.outline ?? [];
    const nextOrder = outline.length + 1;
    const nextItem: OutlineItem = {
      id: generateId('outline'),
      title: `Section ${nextOrder}`,
      summary: '',
      order: nextOrder,
    };
    updateOutline(documentId, [...outline, nextItem]);
  }, [currentProject, updateOutline]);

  const updateOutlineItem = useCallback(
    (documentId: string, outlineItemId: string, updates: Partial<OutlineItem>) => {
      if (!currentProject) return;
      const doc = currentProject.documents.find((entry) => entry.id === documentId);
      if (!doc || !doc.outline) return;
      const outline = doc.outline.map((item) =>
        item.id === outlineItemId ? { ...item, ...updates } : item
      );
      updateOutline(documentId, outline);
    },
    [currentProject, updateOutline]
  );

  const deleteOutlineItem = useCallback(
    (documentId: string, outlineItemId: string) => {
      if (!currentProject) return;
      const doc = currentProject.documents.find((entry) => entry.id === documentId);
      if (!doc || !doc.outline) return;
      const outline = doc.outline.filter((item) => item.id !== outlineItemId);
      updateOutline(documentId, outline);
    },
    [currentProject, updateOutline]
  );

  const expandOutlineToDraft = useCallback(
    (documentId: string, mode: 'replace' | 'append' = 'append') => {
      const project = currentProjectRef.current;
      if (!project) return;
      const doc = project.documents.find((entry) => entry.id === documentId);
      if (!doc || !doc.outline || doc.outline.length === 0) return;

      const outlineText = formatOutlineToDraft(doc.outline);
      const nextContent = mode === 'replace' ? outlineText : `${doc.content}\n\n${outlineText}`;
      const updatedProject = updateDocumentInProject(project, documentId, nextContent, {
        bumpVersion: true,
        touchUpdatedAt: true,
        recordRevision: true,
      });

      setProjects((prev) => prev.map((p) => (p.id === project.id ? updatedProject : p)));
      if (documentId === selectedDocumentIdRef.current) {
        setDocumentContent(nextContent);
        setIsDirty(false);
      }
      saveProject(updatedProject, 'content');
    },
    [saveProject]
  );

  const restoreRevision = useCallback(
    (documentId: string, revisionId: string) => {
      const project = currentProjectRef.current;
      if (!project) return;
      const doc = project.documents.find((entry) => entry.id === documentId);
      if (!doc || !doc.revisions) return;
      const revision = doc.revisions.find((entry) => entry.id === revisionId);
      if (!revision) return;

      const updatedProject = updateDocumentInProject(project, documentId, revision.content, {
        bumpVersion: true,
        touchUpdatedAt: true,
        recordRevision: true,
      });

      setProjects((prev) => prev.map((p) => (p.id === project.id ? updatedProject : p)));
      if (documentId === selectedDocumentIdRef.current) {
        setDocumentContent(revision.content);
        setIsDirty(false);
      }
      saveProject(updatedProject, 'content');
    },
    [saveProject]
  );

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
    saveProject(updatedProject, 'metadata');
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
    saveProject(updatedProject, 'metadata');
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
    saveProject(updatedProject, 'metadata');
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
    saveProject(updatedProject, 'metadata');
  }, [currentProject, saveProject]);

  const updateLink = useCallback((linkId: string, updates: Partial<Link>) => {
    if (!currentProject) return;

    const updatedProject: CanonProject = {
      ...currentProject,
      canon_graph: {
        ...currentProject.canon_graph,
        links: currentProject.canon_graph.links.map((l) =>
          l.id === linkId ? { ...l, ...updates } : l
        ),
      },
      updated_at: new Date().toISOString(),
    };

    setProjects(prev => prev.map(p => p.id === currentProject.id ? updatedProject : p));

    // Trigger sync
    saveProject(updatedProject, 'metadata');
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
    saveProject(updatedProject, 'metadata');
  }, [currentProject, selectedLinkId, saveProject]);

  const resolveConflict = useCallback(async (resolution: ConflictResolution) => {
    try {
      const resolvedProject = await resolveSyncConflict(resolution);
      if (!resolvedProject) return;

      setProjects((prev) => {
        const index = prev.findIndex((p) => p.id === resolvedProject.id);
        if (index >= 0) {
          const next = [...prev];
          next[index] = resolvedProject;
          return next;
        }
        return [...prev, resolvedProject];
      });

      if (resolution === 'create_copy') {
        selectProject(resolvedProject.id);
      }

      setIsDirty(false);
      pendingContentRef.current = null;
      if (contentSaveTimerRef.current) {
        clearTimeout(contentSaveTimerRef.current);
        contentSaveTimerRef.current = null;
      }
    } catch (error) {
      console.error('Failed to resolve sync conflict:', error);
    }
  }, [resolveSyncConflict, selectProject]);

  const dismissConflict = useCallback(() => {
    dismissSyncConflict();
  }, [dismissSyncConflict]);

  const stopRunTracking = useCallback((runId: string) => {
    const timeoutId = runTimeoutsRef.current[runId];
    if (timeoutId) {
      clearTimeout(timeoutId);
      delete runTimeoutsRef.current[runId];
    }
    const pollerId = runPollersRef.current[runId];
    if (pollerId) {
      clearInterval(pollerId);
      delete runPollersRef.current[runId];
    }
    const stream = runStreamsRef.current[runId];
    if (stream) {
      stream.close();
      delete runStreamsRef.current[runId];
    }
  }, []);

  const upsertRun = useCallback((nextRun: AgentRun) => {
    setRuns((prev) => {
      const index = prev.findIndex((run) => run.id === nextRun.id);
      if (index === -1) {
        return [nextRun, ...prev];
      }
      const existing = prev[index];
      const merged = {
        ...existing,
        ...nextRun,
        output_preview: nextRun.output_preview ?? existing.output_preview,
        latency_ms: nextRun.latency_ms ?? existing.latency_ms,
        token_count: nextRun.token_count ?? existing.token_count,
      };
      const next = [...prev];
      next[index] = merged;
      return next;
    });
  }, []);


  const handleRunEvent = useCallback(
    (runId: string, event: RunEventPayload) => {
      if (event.type === 'completed' && event.run) {
        const completed = runsApi.toAgentRun(event.run);
        upsertRun(completed);
        void loadRunOutputPreview(completed);
        stopRunTracking(runId);
        if (activeRunId === runId) {
          setActiveRunId(null);
        }
        return;
      }

      if (event.type === 'status') {
        setRuns((prev) =>
          prev.map((run) =>
            run.id === runId
              ? { ...run, status: event.status, completed_at: run.completed_at ?? null }
              : run
          )
        );
        return;
      }

      if (event.type === 'failed' || event.type === 'cancelled') {
        setRuns((prev) =>
          prev.map((run) =>
            run.id === runId
              ? { ...run, status: event.type, completed_at: new Date().toISOString() }
              : run
          )
        );
        stopRunTracking(runId);
        if (activeRunId === runId) {
          setActiveRunId(null);
        }
      }
    },
    [activeRunId, loadRunOutputPreview, stopRunTracking, upsertRun]
  );

  const subscribeToRunEvents = useCallback((runId: string) => {
    if (runStreamsRef.current[runId]) return;
    const stream = runsApi.subscribeToRunEvents(runId, (event) => handleRunEvent(runId, event));
    runStreamsRef.current[runId] = stream;
  }, [handleRunEvent]);

  const startRunPolling = useCallback((runId: string) => {
    if (runPollersRef.current[runId]) return;
    const intervalId = setInterval(async () => {
      try {
        const updated = await runsApi.getRun(runId);
        upsertRun(updated);
        if (updated.status === 'completed' && !updated.output_preview) {
          void loadRunOutputPreview(updated);
        }
        if (updated.status !== 'queued' && updated.status !== 'running') {
          stopRunTracking(runId);
          if (activeRunId === runId) {
            setActiveRunId(null);
          }
        }
      } catch (error) {
        console.error('Failed to poll run:', error);
      }
    }, 4000);
    runPollersRef.current[runId] = intervalId;
  }, [activeRunId, loadRunOutputPreview, stopRunTracking, upsertRun]);

  const startRun = useCallback(async (agentId: string, prompt: string) => {
    const project = currentProjectRef.current;
    if (!project) return;

    const agent = agentsRef.current.find((entry) => entry.id === agentId);
    const toolchain = agent?.toolchain ?? agentId.replace(/-v\d+$/, '');
    const parameters = {
      document_id: selectedDocumentIdRef.current,
      document_name: project.documents.find((entry) => entry.id === selectedDocumentIdRef.current)?.name,
    };

    try {
      const run = await runsApi.createRun(project.id, {
        agent_id: agentId,
        toolchain,
        prompt,
        parameters,
        cost_estimate_usd: agent?.price_usd,
      });
      setRuns((prev) => [run, ...prev]);
      setActiveRunId(run.id);
      subscribeToRunEvents(run.id);
      startRunPolling(run.id);
    } catch (error) {
      console.error('Failed to start run, falling back to local simulation:', error);
      const now = new Date().toISOString();
      const newRun: AgentRun = {
        id: generateId('run'),
        agent_id: agentId,
        agent_name: agent?.name ?? agentId,
        status: 'running',
        prompt,
        toolchain,
        started_at: now,
        completed_at: null,
        output_preview: null,
        cost_usd: agent?.price_usd ?? 0,
      };
      setRuns((prev) => [newRun, ...prev]);
      setActiveRunId(newRun.id);

      const timeoutId = setTimeout(() => {
        const completedAt = new Date().toISOString();
        const completedRun: AgentRun = {
          ...newRun,
          status: 'completed',
          completed_at: completedAt,
          latency_ms: new Date(completedAt).getTime() - new Date(now).getTime(),
          output_preview: buildRunPreview(newRun),
        };
        upsertRun(completedRun);
        setActiveRunId(null);
        delete runTimeoutsRef.current[newRun.id];
      }, 3000 + Math.random() * 2000);
      runTimeoutsRef.current[newRun.id] = timeoutId;
    }
  }, [buildRunPreview, startRunPolling, subscribeToRunEvents, upsertRun]);

  const cancelRun = useCallback(async (runId: string) => {
    stopRunTracking(runId);
    try {
      await runsApi.cancelRun(runId);
    } catch (error) {
      console.error('Failed to cancel run:', error);
    }
    setRuns((prev) =>
      prev.map((run) =>
        run.id === runId
          ? { ...run, status: 'cancelled', completed_at: new Date().toISOString() }
          : run
      )
    );
    if (activeRunId === runId) {
      setActiveRunId(null);
    }
  }, [activeRunId, stopRunTracking]);

  const applyRunResult = useCallback((runId: string, mode: 'replace' | 'append' = 'append') => {
    const run = runsRef.current.find((entry) => entry.id === runId);
    if (!run) return;
    const project = currentProjectRef.current;
    const documentId = selectedDocumentIdRef.current;
    if (!project || !documentId) return;
    const doc = project.documents.find((entry) => entry.id === documentId);
    if (!doc) return;

    const output = run.output_preview ?? buildRunPreview(run);
    if (!output) return;
    const nextContent = mode === 'replace'
      ? output
      : `${doc.content}\n\n${output}`;
    const updatedProject = updateDocumentInProject(project, documentId, nextContent, {
      bumpVersion: true,
      touchUpdatedAt: true,
      recordRevision: true,
    });

    setProjects((prev) => prev.map((p) => (p.id === project.id ? updatedProject : p)));
    setDocumentContent(nextContent);
    setIsDirty(false);
    saveProject(updatedProject, 'content');
  }, [saveProject]);

  const toggleAgentPanel = useCallback(() => {
    setShowAgentPanel((prev) => !prev);
  }, []);

  const toggleEntityPanel = useCallback(() => {
    setShowEntityPanel((prev) => !prev);
  }, []);

  const toggleWriterPanel = useCallback(() => {
    setShowWriterPanel((prev) => !prev);
  }, []);

  const toggleCollaborationPanel = useCallback(() => {
    setShowCollaborationPanel((prev) => !prev);
  }, []);

  const setCommentAnchor = useCallback((anchor: CommentAnchor | null) => {
    if (!anchor) {
      setCommentAnchorState(null);
      setCommentAnchorDocumentId(null);
      return;
    }
    const documentId = selectedDocumentIdRef.current;
    if (!documentId) return;
    setCommentAnchorState(anchor);
    setCommentAnchorDocumentId(documentId);
  }, []);

  const createComment = useCallback(async (body: string, anchor?: CommentAnchor | null) => {
    const projectId = selectedProjectIdRef.current;
    const documentId = selectedDocumentIdRef.current;
    if (!projectId) return;
    try {
      const created = await collaborationApi.createComment(projectId, {
        body,
        document_id: documentId ?? undefined,
        anchor: anchor && documentId ? anchor : undefined,
      });
      setComments((prev) => [created, ...prev]);
      if (anchor) {
        setCommentAnchorState(null);
        setCommentAnchorDocumentId(null);
      }
    } catch (error) {
      if (!isNetworkError(error)) {
        console.error('Failed to create comment:', error);
      }
    }
  }, []);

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
    agents,
    comments,
    presence,
    isCommentsLoading,
    isPresenceLoading,
    commentAnchor,
    commentAnchorDocumentId,
    showAgentPanel,
    showEntityPanel,
    showWriterPanel,
    showCollaborationPanel,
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
    createDocumentFromTemplate,
    applyTemplateToDocument,
    deleteDocument,
    updateOutline,
    addOutlineItem,
    updateOutlineItem,
    deleteOutlineItem,
    expandOutlineToDraft,
    restoreRevision,
    selectEntity,
    selectLink,
    addEntity,
    updateEntity,
    deleteEntity,
    addLink,
    updateLink,
    deleteLink,
    setGraphZoom,
    setView,
    setMode,
    startRun,
    cancelRun,
    applyRunResult,
    refreshComments,
    createComment,
    addCommentReply,
    toggleCommentResolved,
    setCommentAnchor,
    toggleAgentPanel,
    toggleEntityPanel,
    toggleWriterPanel,
    toggleCollaborationPanel,
    resolveConflict,
    dismissConflict,
  };

  return [state, actions];
}
