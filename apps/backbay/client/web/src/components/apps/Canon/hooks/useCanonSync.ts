/**
 * Canon Sync Layer
 *
 * Hybrid local+API sync for Canon projects.
 * - Load: API first (if authenticated), fallback to localStorage
 * - Save: localStorage immediately, debounce API call
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuthStore } from '../../../../state/authStore';
import { ApiRequestError } from '../../../../lib/api/client';
import { canonApi, type CanonProject } from '../../../../lib/api/canon';
import type { CanonProject as LocalCanonProject, Document, CanonGraph } from '../types';

const STORAGE_KEY = 'backbay:canon';
const QUEUE_KEY = 'backbay:canon:queue';
const DEBOUNCE_MS = 2000;
const DEFAULT_WORKSPACE_ID = 'ws-demo-001';

export interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  pendingChanges: boolean;
  pendingContentChanges: boolean;
  pendingMetadataChanges: boolean;
  queuedChanges: number;
  conflict: SyncConflict | null;
  lastSyncedProject: LocalCanonProject | null;
}

export interface UseCanonSyncResult {
  // State
  syncState: SyncState;

  // Actions
  loadProjects: () => Promise<LocalCanonProject[]>;
  saveProject: (project: LocalCanonProject, mode?: SaveMode) => void;
  saveProjectImmediate: (project: LocalCanonProject, mode?: SaveMode) => Promise<void>;
  createProject: (name: string) => Promise<LocalCanonProject>;
  deleteProject: (projectId: string) => Promise<void>;
  resolveConflict: (resolution: ConflictResolution) => Promise<LocalCanonProject | null>;
  dismissConflict: () => void;
}

type SaveMode = 'content' | 'metadata' | 'full';

export type ConflictResolution = 'use_remote' | 'keep_local' | 'create_copy';

export interface SyncConflict {
  projectId: string;
  local: LocalCanonProject;
  remote: LocalCanonProject;
}

/**
 * Transform API project to local project format
 */
function apiToLocal(apiProject: CanonProject): LocalCanonProject {
  return {
    id: apiProject.id,
    workspace_id: apiProject.workspace_id,
    name: apiProject.name,
    world_id: apiProject.world_id,
    world_version: apiProject.world_version,
    revision_id: apiProject.revision_id,
    output_format: apiProject.output_format,
    canon_graph: apiProject.canon_graph,
    voice_profile: apiProject.voice_profile,
    documents: apiProject.documents,
    created_at: apiProject.created_at,
    updated_at: apiProject.updated_at,
  };
}

/**
 * Load projects from localStorage
 */
function loadFromStorage(): { projects: LocalCanonProject[]; selectedProjectId: string | null } {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        projects: parsed.projects ?? [],
        selectedProjectId: parsed.selectedProjectId ?? null,
      };
    }
  } catch (e) {
    console.error('[CanonSync] Failed to load from localStorage:', e);
  }
  return { projects: [], selectedProjectId: null };
}

/**
 * Save projects to localStorage
 */
function saveToStorage(projects: LocalCanonProject[], selectedProjectId: string | null): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      projects,
      selectedProjectId,
    }));
  } catch (e) {
    console.error('[CanonSync] Failed to save to localStorage:', e);
  }
}

function getStoredProject(projectId: string): LocalCanonProject | null {
  const localData = loadFromStorage();
  return localData.projects.find((project) => project.id === projectId) ?? null;
}

function getStoredRevision(projectId: string): string | null {
  return getStoredProject(projectId)?.revision_id ?? null;
}

interface PendingSave {
  project: LocalCanonProject;
  base_revision: string | null;
  queued_at: string;
}

function loadQueue(): PendingSave[] {
  try {
    const stored = localStorage.getItem(QUEUE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.error('[CanonSync] Failed to load queue from localStorage:', e);
  }
  return [];
}

function saveQueue(queue: PendingSave[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch (e) {
    console.error('[CanonSync] Failed to save queue to localStorage:', e);
  }
}

function enqueueSave(project: LocalCanonProject, baseRevision: string | null): number {
  const queue = loadQueue();
  const nextEntry: PendingSave = {
    project,
    base_revision: baseRevision,
    queued_at: new Date().toISOString(),
  };
  const existingIndex = queue.findIndex((entry) => entry.project.id === project.id);
  if (existingIndex >= 0) {
    queue[existingIndex] = nextEntry;
  } else {
    queue.push(nextEntry);
  }
  saveQueue(queue);
  return queue.length;
}

function removeQueuedProject(projectId: string): number {
  const queue = loadQueue().filter((entry) => entry.project.id !== projectId);
  saveQueue(queue);
  return queue.length;
}

export function useCanonSync(): UseCanonSyncResult {
  const { isAuthenticated, identity } = useAuthStore();

  const [syncState, setSyncState] = useState<SyncState>({
    isSyncing: false,
    lastSyncedAt: null,
    syncError: null,
    pendingChanges: false,
    pendingContentChanges: false,
    pendingMetadataChanges: false,
    queuedChanges: 0,
    conflict: null,
    lastSyncedProject: null,
  });

  // Debounce timer ref
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track pending saves
  const pendingSaveRef = useRef<LocalCanonProject | null>(null);
  const conflictRef = useRef<SyncConflict | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  /**
   * Load projects - API first if authenticated, fallback to localStorage
   */
  const loadProjects = useCallback(async (): Promise<LocalCanonProject[]> => {
    const localData = loadFromStorage();
    const queue = loadQueue();
    const queuedChanges = queue.length;
    setSyncState((prev) => ({
      ...prev,
      queuedChanges,
      pendingChanges: prev.pendingContentChanges || prev.pendingMetadataChanges || queuedChanges > 0,
    }));

    // If authenticated, try to fetch from API
    if (isAuthenticated && identity && !identity.isGuest) {
      setSyncState(prev => ({ ...prev, isSyncing: true, syncError: null }));

      try {
        const apiProjects = await canonApi.listProjects(DEFAULT_WORKSPACE_ID);
        const remoteProjects = apiProjects.map(apiToLocal);
        const queuedProjects = new Map(queue.map((entry) => [entry.project.id, entry.project]));
        const mergedProjects = remoteProjects.map((project) => queuedProjects.get(project.id) ?? project);
        const mergedIds = new Set(mergedProjects.map((project) => project.id));

        localData.projects.forEach((project) => {
          if (mergedIds.has(project.id)) return;
          mergedProjects.push(queuedProjects.get(project.id) ?? project);
          mergedIds.add(project.id);
        });

        // Cache merged projects to localStorage
        saveToStorage(mergedProjects, localData.selectedProjectId);

        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          lastSyncedAt: new Date().toISOString(),
        }));

        return mergedProjects;
      } catch (error) {
        console.error('[CanonSync] Failed to fetch from API, using localStorage:', error);
        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          syncError: error instanceof Error ? error.message : 'Failed to sync',
        }));

        // Fallback to localStorage
        return localData.projects;
      }
    }

    // Not authenticated - use localStorage only
    return localData.projects;
  }, [isAuthenticated, identity]);

  /**
   * Save project - localStorage immediately, debounce API call
   */
  const saveProject = useCallback((project: LocalCanonProject, mode: SaveMode = 'full') => {
    // Immediately save to localStorage
    const localData = loadFromStorage();
    const existingIndex = localData.projects.findIndex(p => p.id === project.id);
    const updatedProjects = [...localData.projects];
    const storedProject = existingIndex >= 0 ? localData.projects[existingIndex] : null;
    const nextProject = storedProject
      ? { ...project, revision_id: storedProject.revision_id }
      : project;

    if (existingIndex >= 0) {
      updatedProjects[existingIndex] = nextProject;
    } else {
      updatedProjects.push(nextProject);
    }

    saveToStorage(updatedProjects, project.id);

    // If not authenticated, we're done
    if (!isAuthenticated || !identity || identity.isGuest) {
      return;
    }

    // Mark pending changes
    setSyncState((prev) => {
      const pendingContentChanges = mode === 'content' || mode === 'full'
        ? true
        : prev.pendingContentChanges;
      const pendingMetadataChanges = mode === 'metadata' || mode === 'full'
        ? true
        : prev.pendingMetadataChanges;
      return {
        ...prev,
        pendingChanges: pendingContentChanges || pendingMetadataChanges || prev.queuedChanges > 0,
        pendingContentChanges,
        pendingMetadataChanges,
      };
    });
    pendingSaveRef.current = nextProject;

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new debounce timer
    debounceTimerRef.current = setTimeout(async () => {
      debounceTimerRef.current = null;
      const projectToSave = pendingSaveRef.current;
      if (!projectToSave) return;

      setSyncState(prev => ({ ...prev, isSyncing: true }));

      try {
        const storedRevision = getStoredRevision(projectToSave.id);
        const baseRevision = storedRevision ?? projectToSave.revision_id;
        // Update project via API - send full metadata including documents and graph
        const updatedProject = await canonApi.updateProjectFull(projectToSave.id, {
          name: projectToSave.name,
          output_format: projectToSave.output_format,
          voice_profile: projectToSave.voice_profile,
          canon_graph: projectToSave.canon_graph,
          documents: projectToSave.documents,
          base_revision: baseRevision,
        });

        const localProject = apiToLocal(updatedProject);
        applyLocalProject(localProject);

        const queuedChanges = removeQueuedProject(projectToSave.id);
        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          pendingChanges: queuedChanges > 0,
          pendingContentChanges: false,
          pendingMetadataChanges: false,
          queuedChanges,
          lastSyncedAt: new Date().toISOString(),
          syncError: null,
          conflict: null,
          lastSyncedProject: localProject,
        }));

        pendingSaveRef.current = null;
      } catch (error) {
        if (!navigator.onLine || error instanceof TypeError) {
          const storedRevision = getStoredRevision(projectToSave.id);
          const queuedCount = enqueueSave(projectToSave, storedRevision ?? projectToSave.revision_id);
          if (pendingSaveRef.current?.id === projectToSave.id) {
            pendingSaveRef.current = null;
          }
          setSyncState((prev) => ({
            ...prev,
            isSyncing: false,
            queuedChanges: queuedCount,
            syncError: 'Offline - changes queued',
          }));
          return;
        }

        if (error instanceof ApiRequestError && error.status === 409) {
          const conflictProject = getConflictProject(error);
          if (conflictProject) {
            const conflict = {
              projectId: projectToSave.id,
              local: projectToSave,
              remote: apiToLocal(conflictProject),
            };
            conflictRef.current = conflict;
            if (pendingSaveRef.current?.id === projectToSave.id) {
              pendingSaveRef.current = null;
            }
            setSyncState((prev) => ({
              ...prev,
              isSyncing: false,
              pendingChanges: false,
              pendingContentChanges: false,
              pendingMetadataChanges: false,
              conflict,
              syncError: 'Conflict detected',
            }));
            return;
          }
        }

        console.error('[CanonSync] Failed to sync to API:', error);
        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          syncError: error instanceof Error ? error.message : 'Failed to sync',
        }));
      }
    }, DEBOUNCE_MS);
  }, [isAuthenticated, identity]);

  /**
   * Save project immediately (bypass debounce)
   */
  const saveProjectImmediate = useCallback(async (project: LocalCanonProject, mode: SaveMode = 'full'): Promise<void> => {
    // Clear any pending debounce
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingSaveRef.current = null;

    // Save to localStorage
    const localData = loadFromStorage();
    const existingIndex = localData.projects.findIndex(p => p.id === project.id);
    const updatedProjects = [...localData.projects];
    const storedProject = existingIndex >= 0 ? localData.projects[existingIndex] : null;
    const nextProject = storedProject
      ? { ...project, revision_id: storedProject.revision_id }
      : project;

    if (existingIndex >= 0) {
      updatedProjects[existingIndex] = nextProject;
    } else {
      updatedProjects.push(nextProject);
    }

    saveToStorage(updatedProjects, project.id);

    // If not authenticated, we're done
    if (!isAuthenticated || !identity || identity.isGuest) {
      return;
    }

    // Sync to API immediately
    setSyncState((prev) => {
      const pendingContentChanges = mode === 'content' || mode === 'full'
        ? true
        : prev.pendingContentChanges;
      const pendingMetadataChanges = mode === 'metadata' || mode === 'full'
        ? true
        : prev.pendingMetadataChanges;
      return {
        ...prev,
        isSyncing: true,
        pendingChanges: pendingContentChanges || pendingMetadataChanges || prev.queuedChanges > 0,
        pendingContentChanges,
        pendingMetadataChanges,
      };
    });

    try {
      const storedRevision = getStoredRevision(project.id);
      const baseRevision = storedRevision ?? project.revision_id;
      const updatedProject = await canonApi.updateProjectFull(project.id, {
        name: project.name,
        output_format: project.output_format,
        voice_profile: project.voice_profile,
        canon_graph: project.canon_graph,
        documents: project.documents,
        base_revision: baseRevision,
      });

      const localProject = apiToLocal(updatedProject);
      applyLocalProject(localProject);

      const queuedChanges = removeQueuedProject(project.id);
      setSyncState(prev => ({
        ...prev,
        isSyncing: false,
        pendingChanges: queuedChanges > 0,
        pendingContentChanges: false,
        pendingMetadataChanges: false,
        queuedChanges,
        lastSyncedAt: new Date().toISOString(),
        syncError: null,
        conflict: null,
        lastSyncedProject: localProject,
      }));
    } catch (error) {
      if (!navigator.onLine || error instanceof TypeError) {
        const storedRevision = getStoredRevision(project.id);
        const queuedCount = enqueueSave(project, storedRevision ?? project.revision_id);
        if (pendingSaveRef.current?.id === project.id) {
          pendingSaveRef.current = null;
        }
        setSyncState((prev) => ({
          ...prev,
          isSyncing: false,
          queuedChanges: queuedCount,
          syncError: 'Offline - changes queued',
        }));
        return;
      }

      if (error instanceof ApiRequestError && error.status === 409) {
        const conflictProject = getConflictProject(error);
        if (conflictProject) {
          const conflict = {
            projectId: project.id,
            local: project,
            remote: apiToLocal(conflictProject),
          };
          conflictRef.current = conflict;
          if (pendingSaveRef.current?.id === project.id) {
            pendingSaveRef.current = null;
          }
          setSyncState((prev) => ({
            ...prev,
            isSyncing: false,
            pendingChanges: false,
            pendingContentChanges: false,
            pendingMetadataChanges: false,
            conflict,
            syncError: 'Conflict detected',
          }));
          return;
        }
      }

      console.error('[CanonSync] Failed to sync to API:', error);
      setSyncState(prev => ({
        ...prev,
        isSyncing: false,
        syncError: error instanceof Error ? error.message : 'Failed to sync',
      }));
      throw error;
    }
  }, [isAuthenticated, identity]);

  /**
   * Create a new project
   */
  const createProject = useCallback(async (name: string): Promise<LocalCanonProject> => {
    const generateId = (prefix: string) =>
      `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    // If authenticated, create via API
    if (isAuthenticated && identity && !identity.isGuest) {
      setSyncState(prev => ({ ...prev, isSyncing: true }));

      try {
        const apiProject = await canonApi.createProject(DEFAULT_WORKSPACE_ID, name);
        const localProject = apiToLocal(apiProject);

        // Cache to localStorage
        const localData = loadFromStorage();
        saveToStorage([...localData.projects, localProject], localProject.id);

        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          lastSyncedAt: new Date().toISOString(),
        }));

        return localProject;
      } catch (error) {
        console.error('[CanonSync] Failed to create via API:', error);
        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          syncError: error instanceof Error ? error.message : 'Failed to create project',
        }));
        // Fall through to local creation
      }
    }

    // Create locally
    const localProject: LocalCanonProject = {
      id: generateId('proj'),
      workspace_id: DEFAULT_WORKSPACE_ID,
      name,
      world_id: generateId('world'),
      world_version: '0.1.0',
      revision_id: generateId('rev'),
      output_format: 'screenplay',
      canon_graph: { entities: [], links: [] },
      voice_profile: null,
      documents: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const localData = loadFromStorage();
    saveToStorage([...localData.projects, localProject], localProject.id);

    return localProject;
  }, [isAuthenticated, identity]);

  /**
   * Delete a project
   */
  const deleteProject = useCallback(async (projectId: string): Promise<void> => {
    // Remove from localStorage
    const localData = loadFromStorage();
    const updatedProjects = localData.projects.filter(p => p.id !== projectId);
    const newSelectedId = localData.selectedProjectId === projectId
      ? (updatedProjects[0]?.id ?? null)
      : localData.selectedProjectId;
    saveToStorage(updatedProjects, newSelectedId);

    // If authenticated, delete via API
    if (isAuthenticated && identity && !identity.isGuest) {
      try {
        await canonApi.deleteProject(projectId);
      } catch (error) {
        console.error('[CanonSync] Failed to delete from API:', error);
        // Don't throw - local delete succeeded
      }
    }
  }, [isAuthenticated, identity]);

  const resolveConflict = useCallback(async (resolution: ConflictResolution): Promise<LocalCanonProject | null> => {
    const conflict = conflictRef.current;
    if (!conflict) return null;

    if (resolution === 'use_remote') {
      applyLocalProject(conflict.remote);
      setSyncState((prev) => ({ ...prev, conflict: null, syncError: null }));
      conflictRef.current = null;
      return conflict.remote;
    }

    if (resolution === 'create_copy') {
      const copyId = `${conflict.local.id}-copy-${Date.now().toString(36)}`;
      const copyProject = {
        ...conflict.local,
        id: copyId,
        name: `${conflict.local.name} (conflict copy)`,
        revision_id: `${conflict.local.revision_id}-copy`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      applyLocalProject(copyProject);
      setSyncState((prev) => ({ ...prev, conflict: null, syncError: null }));
      conflictRef.current = null;
      return copyProject;
    }

    try {
      const updatedProject = await canonApi.updateProjectFull(conflict.local.id, {
        name: conflict.local.name,
        output_format: conflict.local.output_format,
        voice_profile: conflict.local.voice_profile,
        canon_graph: conflict.local.canon_graph,
        documents: conflict.local.documents,
        base_revision: conflict.remote.revision_id,
      });
      const localProject = apiToLocal(updatedProject);
      applyLocalProject(localProject);
      setSyncState((prev) => ({ ...prev, conflict: null, syncError: null }));
      conflictRef.current = null;
      return localProject;
    } catch (error) {
      console.error('[CanonSync] Failed to resolve conflict:', error);
      setSyncState((prev) => ({
        ...prev,
        syncError: error instanceof Error ? error.message : 'Failed to resolve conflict',
      }));
      throw error;
    }
  }, []);

  const dismissConflict = useCallback(() => {
    conflictRef.current = null;
    setSyncState((prev) => ({ ...prev, conflict: null, syncError: null }));
  }, []);

  const flushQueue = useCallback(async () => {
    if (!isAuthenticated || !identity || identity.isGuest) return;
    if (!navigator.onLine) return;

    const queue = loadQueue();
    if (queue.length === 0) return;

    setSyncState((prev) => ({ ...prev, isSyncing: true, syncError: null }));

    const remaining: PendingSave[] = [];
    let lastSyncedProject: LocalCanonProject | null = null;
    for (const entry of queue) {
      try {
        const updatedProject = await canonApi.updateProjectFull(entry.project.id, {
          name: entry.project.name,
          output_format: entry.project.output_format,
          voice_profile: entry.project.voice_profile,
          canon_graph: entry.project.canon_graph,
          documents: entry.project.documents,
          base_revision: entry.base_revision ?? entry.project.revision_id,
        });
        const localProject = apiToLocal(updatedProject);
        applyLocalProject(localProject);
        lastSyncedProject = localProject;
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 409) {
          const conflictProject = getConflictProject(error);
          if (conflictProject) {
            const conflict = {
              projectId: entry.project.id,
              local: entry.project,
              remote: apiToLocal(conflictProject),
            };
            conflictRef.current = conflict;
            setSyncState((prev) => ({
              ...prev,
              isSyncing: false,
              pendingChanges: false,
              pendingContentChanges: false,
              pendingMetadataChanges: false,
              conflict,
              syncError: 'Conflict detected',
            }));
            remaining.push(...queue.slice(queue.indexOf(entry)));
            break;
          }
        }
        remaining.push(entry);
      }
    }

    saveQueue(remaining);
    const hasLocalPending = Boolean(pendingSaveRef.current || debounceTimerRef.current);
    setSyncState((prev) => {
      const pendingContentChanges = hasLocalPending ? prev.pendingContentChanges : false;
      const pendingMetadataChanges = hasLocalPending ? prev.pendingMetadataChanges : false;
      return {
        ...prev,
        isSyncing: false,
        queuedChanges: remaining.length,
        pendingContentChanges,
        pendingMetadataChanges,
        pendingChanges: pendingContentChanges || pendingMetadataChanges || remaining.length > 0,
        lastSyncedAt: remaining.length === 0 ? new Date().toISOString() : prev.lastSyncedAt,
        lastSyncedProject: lastSyncedProject ?? prev.lastSyncedProject,
      };
    });
  }, [isAuthenticated, identity]);

  useEffect(() => {
    const handleOnline = () => {
      flushQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [flushQueue]);

  useEffect(() => {
    if (isAuthenticated && identity && !identity.isGuest) {
      flushQueue();
    }
  }, [isAuthenticated, identity, flushQueue]);

  return {
    syncState,
    loadProjects,
    saveProject,
    saveProjectImmediate,
    createProject,
    deleteProject,
    resolveConflict,
    dismissConflict,
  };
}

function applyLocalProject(project: LocalCanonProject): void {
  const localData = loadFromStorage();
  const existingIndex = localData.projects.findIndex((p) => p.id === project.id);
  const updatedProjects = [...localData.projects];

  if (existingIndex >= 0) {
    updatedProjects[existingIndex] = project;
  } else {
    updatedProjects.push(project);
  }

  saveToStorage(updatedProjects, project.id);
}

function getConflictProject(error: ApiRequestError): CanonProject | null {
  if (!error.details || typeof error.details !== 'object') return null;
  const details = error.details as { project?: CanonProject };
  return details.project ?? null;
}
