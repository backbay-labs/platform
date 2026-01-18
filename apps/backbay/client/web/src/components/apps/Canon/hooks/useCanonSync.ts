/**
 * Canon Sync Layer
 *
 * Hybrid local+API sync for Canon projects.
 * - Load: API first (if authenticated), fallback to localStorage
 * - Save: localStorage immediately, debounce API call
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuthStore } from '../../../../state/authStore';
import { canonApi, type CanonProject } from '../../../../lib/api/canon';
import type { CanonProject as LocalCanonProject, Document, CanonGraph } from '../types';

const STORAGE_KEY = 'backbay:canon';
const DEBOUNCE_MS = 2000;
const DEFAULT_WORKSPACE_ID = 'ws-demo-001';

export interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  pendingChanges: boolean;
}

export interface UseCanonSyncResult {
  // State
  syncState: SyncState;

  // Actions
  loadProjects: () => Promise<LocalCanonProject[]>;
  saveProject: (project: LocalCanonProject) => void;
  saveProjectImmediate: (project: LocalCanonProject) => Promise<void>;
  createProject: (name: string) => Promise<LocalCanonProject>;
  deleteProject: (projectId: string) => Promise<void>;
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

export function useCanonSync(): UseCanonSyncResult {
  const { isAuthenticated, identity } = useAuthStore();

  const [syncState, setSyncState] = useState<SyncState>({
    isSyncing: false,
    lastSyncedAt: null,
    syncError: null,
    pendingChanges: false,
  });

  // Debounce timer ref
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track pending saves
  const pendingSaveRef = useRef<LocalCanonProject | null>(null);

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

    // If authenticated, try to fetch from API
    if (isAuthenticated && identity && !identity.isGuest) {
      setSyncState(prev => ({ ...prev, isSyncing: true, syncError: null }));

      try {
        const apiProjects = await canonApi.listProjects(DEFAULT_WORKSPACE_ID);
        const localProjects = apiProjects.map(apiToLocal);

        // Cache to localStorage
        saveToStorage(localProjects, localData.selectedProjectId);

        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          lastSyncedAt: new Date().toISOString(),
        }));

        return localProjects;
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
  const saveProject = useCallback((project: LocalCanonProject) => {
    // Immediately save to localStorage
    const localData = loadFromStorage();
    const existingIndex = localData.projects.findIndex(p => p.id === project.id);
    const updatedProjects = [...localData.projects];

    if (existingIndex >= 0) {
      updatedProjects[existingIndex] = project;
    } else {
      updatedProjects.push(project);
    }

    saveToStorage(updatedProjects, project.id);

    // If not authenticated, we're done
    if (!isAuthenticated || !identity || identity.isGuest) {
      return;
    }

    // Mark pending changes
    setSyncState(prev => ({ ...prev, pendingChanges: true }));
    pendingSaveRef.current = project;

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new debounce timer
    debounceTimerRef.current = setTimeout(async () => {
      const projectToSave = pendingSaveRef.current;
      if (!projectToSave) return;

      setSyncState(prev => ({ ...prev, isSyncing: true }));

      try {
        // Update project via API
        await canonApi.updateProject(projectToSave.id, {
          name: projectToSave.name,
          output_format: projectToSave.output_format,
          voice_profile: projectToSave.voice_profile,
        });

        // If there are documents to save, save them
        // For now we save the entire project metadata
        // A more efficient implementation would track which documents changed

        setSyncState(prev => ({
          ...prev,
          isSyncing: false,
          pendingChanges: false,
          lastSyncedAt: new Date().toISOString(),
          syncError: null,
        }));

        pendingSaveRef.current = null;
      } catch (error) {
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
  const saveProjectImmediate = useCallback(async (project: LocalCanonProject): Promise<void> => {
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

    if (existingIndex >= 0) {
      updatedProjects[existingIndex] = project;
    } else {
      updatedProjects.push(project);
    }

    saveToStorage(updatedProjects, project.id);

    // If not authenticated, we're done
    if (!isAuthenticated || !identity || identity.isGuest) {
      return;
    }

    // Sync to API immediately
    setSyncState(prev => ({ ...prev, isSyncing: true, pendingChanges: false }));

    try {
      await canonApi.updateProject(project.id, {
        name: project.name,
        output_format: project.output_format,
        voice_profile: project.voice_profile,
      });

      setSyncState(prev => ({
        ...prev,
        isSyncing: false,
        lastSyncedAt: new Date().toISOString(),
        syncError: null,
      }));
    } catch (error) {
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

  return {
    syncState,
    loadProjects,
    saveProject,
    saveProjectImmediate,
    createProject,
    deleteProject,
  };
}
