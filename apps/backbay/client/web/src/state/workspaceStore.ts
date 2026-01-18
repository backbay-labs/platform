'use client';

import { create } from 'zustand';

// =============================================================================
// Types
// =============================================================================

export interface Workspace {
  id: string;
  name: string;
  index: number;
}

export type WorkspaceTransition = 'left' | 'right' | null;

interface WorkspaceStore {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  transition: WorkspaceTransition;

  // Actions
  switchWorkspace: (id: string) => void;
  switchToIndex: (index: number) => void;
  switchPrevious: () => void;
  switchNext: () => void;
  createWorkspace: (name?: string) => string;
  deleteWorkspace: (id: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  clearTransition: () => void;
}

// =============================================================================
// Initial State
// =============================================================================

const DEFAULT_WORKSPACES: Workspace[] = [
  { id: 'ws-1', name: 'Primary', index: 0 },
  { id: 'ws-2', name: 'Secondary', index: 1 },
  { id: 'ws-3', name: 'Tertiary', index: 2 },
];

// =============================================================================
// Store
// =============================================================================

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  workspaces: DEFAULT_WORKSPACES,
  activeWorkspaceId: 'ws-1',
  transition: null,

  switchWorkspace: (id) => {
    const { workspaces, activeWorkspaceId } = get();
    if (id === activeWorkspaceId) return;

    const currentWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);
    const targetWorkspace = workspaces.find((ws) => ws.id === id);

    if (!targetWorkspace) return;

    // Determine transition direction
    const transition: WorkspaceTransition =
      currentWorkspace && targetWorkspace.index > currentWorkspace.index ? 'left' : 'right';

    set({ activeWorkspaceId: id, transition });
  },

  switchToIndex: (index) => {
    const { workspaces } = get();
    const workspace = workspaces.find((ws) => ws.index === index);
    if (workspace) {
      get().switchWorkspace(workspace.id);
    }
  },

  switchPrevious: () => {
    const { workspaces, activeWorkspaceId } = get();
    const currentWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);
    if (!currentWorkspace) return;

    const prevIndex = currentWorkspace.index - 1;
    if (prevIndex >= 0) {
      get().switchToIndex(prevIndex);
    }
  },

  switchNext: () => {
    const { workspaces, activeWorkspaceId } = get();
    const currentWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);
    if (!currentWorkspace) return;

    const nextIndex = currentWorkspace.index + 1;
    if (nextIndex < workspaces.length) {
      get().switchToIndex(nextIndex);
    }
  },

  createWorkspace: (name) => {
    const { workspaces } = get();
    const newIndex = workspaces.length;
    const id = `ws-${Date.now()}`;
    const defaultName = name || `Workspace ${newIndex + 1}`;

    set((state) => ({
      workspaces: [
        ...state.workspaces,
        { id, name: defaultName, index: newIndex },
      ],
    }));

    return id;
  },

  deleteWorkspace: (id) => {
    const { workspaces, activeWorkspaceId } = get();

    // Don't allow deleting the last workspace
    if (workspaces.length <= 1) return;

    const deletedWorkspace = workspaces.find((ws) => ws.id === id);
    if (!deletedWorkspace) return;

    // Re-index remaining workspaces
    const remaining = workspaces
      .filter((ws) => ws.id !== id)
      .map((ws, i) => ({ ...ws, index: i }));

    // If deleting active workspace, switch to previous or first
    let newActiveId = activeWorkspaceId;
    if (activeWorkspaceId === id) {
      const prevIndex = Math.max(0, deletedWorkspace.index - 1);
      newActiveId = remaining[prevIndex]?.id || remaining[0].id;
    }

    set({
      workspaces: remaining,
      activeWorkspaceId: newActiveId,
    });
  },

  renameWorkspace: (id, name) => {
    set((state) => ({
      workspaces: state.workspaces.map((ws) =>
        ws.id === id ? { ...ws, name } : ws
      ),
    }));
  },

  clearTransition: () => {
    set({ transition: null });
  },
}));
