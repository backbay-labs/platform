import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { Identity } from '../../../../state/authStore';
import type { CanonProject, OutputFormat } from '../types';
import { ApiRequestError } from '../../../../lib/api/client';

// Create hoisted mocks that are available before the vi.mock calls
const { mockListProjects, mockCreateProject, mockUpdateProject, mockUpdateProjectFull, mockDeleteProject, mockAuthState } = vi.hoisted(() => {
  return {
    mockListProjects: vi.fn(),
    mockCreateProject: vi.fn(),
    mockUpdateProject: vi.fn(),
    mockUpdateProjectFull: vi.fn(),
    mockDeleteProject: vi.fn(),
    mockAuthState: {
      isAuthenticated: false,
      identity: null as Identity | null,
    },
  };
});

// Mock the auth store
vi.mock('../../../../state/authStore', () => ({
  useAuthStore: () => mockAuthState,
}));

// Mock the canon API
vi.mock('../../../../lib/api/canon', () => ({
  canonApi: {
    listProjects: mockListProjects,
    createProject: mockCreateProject,
    updateProject: mockUpdateProject,
    updateProjectFull: mockUpdateProjectFull,
    deleteProject: mockDeleteProject,
  },
}));

// Import after mocks are set up
import { useCanonSync } from '../hooks/useCanonSync';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
    length: 0,
    key: vi.fn(() => null),
  };
})();

Object.defineProperty(window, 'localStorage', { value: localStorageMock });

function createMockProject(overrides: Partial<CanonProject> = {}): CanonProject {
  return {
    id: 'proj-1',
    workspace_id: 'ws-demo-001',
    name: 'Test Project',
    world_id: 'world-1',
    world_version: '0.1.0',
    revision_id: 'rev-1',
    output_format: 'screenplay',
    canon_graph: { entities: [], links: [] },
    voice_profile: null,
    documents: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('useCanonSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.clear();
    mockAuthState.isAuthenticated = false;
    mockAuthState.identity = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('loadProjects', () => {
    it('should load from localStorage when not authenticated', async () => {
      const mockProjects = [createMockProject()];

      localStorageMock.setItem(
        'backbay:canon',
        JSON.stringify({ projects: mockProjects, selectedProjectId: 'proj-1' })
      );

      const { result } = renderHook(() => useCanonSync());

      let projects: CanonProject[] = [];
      await act(async () => {
        projects = await result.current.loadProjects();
      });

      expect(projects).toHaveLength(1);
      expect(projects[0].name).toBe('Test Project');
      expect(mockListProjects).not.toHaveBeenCalled();
    });

    it('should return empty array when localStorage is empty', async () => {
      const { result } = renderHook(() => useCanonSync());

      let projects: CanonProject[] = [];
      await act(async () => {
        projects = await result.current.loadProjects();
      });

      expect(projects).toHaveLength(0);
    });

    it('should fetch from API when authenticated', async () => {
      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      const apiProjects = [
        {
          id: 'proj-api-1',
          workspace_id: 'ws-demo-001',
          name: 'API Project',
          world_id: 'world-api-1',
          world_version: '1.0.0',
          app: 'canon' as const,
          revision_id: 'rev-api-1',
          canon_graph: { entities: [], links: [] },
          output_format: 'screenplay' as OutputFormat,
          voice_profile: null,
          documents: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ];

      mockListProjects.mockResolvedValue(apiProjects);

      const { result } = renderHook(() => useCanonSync());

      let projects: CanonProject[] = [];
      await act(async () => {
        projects = await result.current.loadProjects();
      });

      expect(mockListProjects).toHaveBeenCalledWith('ws-demo-001');
      expect(projects).toHaveLength(1);
      expect(projects[0].name).toBe('API Project');
    });

    it('should fallback to localStorage when API fails', async () => {
      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      const localProjects = [createMockProject({ id: 'proj-local-1', name: 'Local Project' })];

      localStorageMock.setItem(
        'backbay:canon',
        JSON.stringify({ projects: localProjects, selectedProjectId: 'proj-local-1' })
      );

      mockListProjects.mockRejectedValue(new Error('API Error'));

      const { result } = renderHook(() => useCanonSync());

      let projects: CanonProject[] = [];
      await act(async () => {
        projects = await result.current.loadProjects();
      });

      expect(projects).toHaveLength(1);
      expect(projects[0].name).toBe('Local Project');
      expect(result.current.syncState.syncError).toBe('API Error');
    });
  });

  describe('saveProject', () => {
    it('should save to localStorage immediately when not authenticated', async () => {
      const { result } = renderHook(() => useCanonSync());
      const project = createMockProject();

      act(() => {
        result.current.saveProject(project);
      });

      expect(localStorageMock.setItem).toHaveBeenCalled();
      const savedData = JSON.parse(
        localStorageMock.setItem.mock.calls[0][1]
      );
      expect(savedData.projects[0].name).toBe('Test Project');
    });

    it('should debounce API save when authenticated', async () => {
      vi.useFakeTimers();

      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      mockUpdateProjectFull.mockResolvedValue(createMockProject({ id: 'proj-1' }));

      const { result } = renderHook(() => useCanonSync());
      const project = createMockProject();

      act(() => {
        result.current.saveProject(project);
      });

      // Should mark pending immediately
      expect(result.current.syncState.pendingChanges).toBe(true);

      // API should not be called yet
      expect(mockUpdateProjectFull).not.toHaveBeenCalled();

      // Advance past debounce timer (2000ms)
      await act(async () => {
        vi.advanceTimersByTime(2100);
      });

      // Now API should be called
      expect(mockUpdateProjectFull).toHaveBeenCalled();
      expect(mockUpdateProjectFull).toHaveBeenCalledWith(
        project.id,
        expect.objectContaining({ base_revision: project.revision_id })
      );
    });

    it('should only make one API call for rapid typing', async () => {
      vi.useFakeTimers();

      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      mockUpdateProjectFull.mockResolvedValue(createMockProject({ id: 'proj-1' }));

      const { result } = renderHook(() => useCanonSync());

      // Simulate rapid typing - multiple saves within debounce window
      act(() => {
        result.current.saveProject(createMockProject({ name: 'Test 1' }));
      });

      vi.advanceTimersByTime(500);

      act(() => {
        result.current.saveProject(createMockProject({ name: 'Test 2' }));
      });

      vi.advanceTimersByTime(500);

      act(() => {
        result.current.saveProject(createMockProject({ name: 'Test 3' }));
      });

      // At this point, no API calls should have been made
      expect(mockUpdateProjectFull).not.toHaveBeenCalled();

      // Advance past debounce timer
      await act(async () => {
        vi.advanceTimersByTime(2100);
      });

      // Only one API call should have been made
      expect(mockUpdateProjectFull).toHaveBeenCalledTimes(1);
    });

    it('queues changes when offline', async () => {
      vi.useFakeTimers();

      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      const onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      mockUpdateProjectFull.mockRejectedValue(new TypeError('Failed to fetch'));

      const { result } = renderHook(() => useCanonSync());
      const project = createMockProject();

      act(() => {
        result.current.saveProject(project);
      });

      await act(async () => {
        vi.advanceTimersByTime(2100);
      });

      const queueData = JSON.parse(localStorageMock.getItem('backbay:canon:queue') ?? '[]');
      expect(queueData).toHaveLength(1);
      expect(queueData[0].project.id).toBe(project.id);

      onlineSpy.mockRestore();
    });

    it('captures conflicts from 409 responses', async () => {
      vi.useFakeTimers();

      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      const remoteProject = createMockProject({ id: 'proj-1', revision_id: 'rev-remote' });
      mockUpdateProjectFull.mockRejectedValue(
        new ApiRequestError('Conflict', 'CONFLICT', 409, { project: remoteProject })
      );

      const { result } = renderHook(() => useCanonSync());
      const project = createMockProject({ revision_id: 'rev-local' });

      act(() => {
        result.current.saveProject(project);
      });

      await act(async () => {
        vi.advanceTimersByTime(2100);
      });

      expect(result.current.syncState.conflict).not.toBeNull();
      expect(result.current.syncState.conflict?.projectId).toBe(project.id);
      expect(result.current.syncState.syncError).toBe('Conflict detected');
    });
  });

  describe('createProject', () => {
    it('should create locally when not authenticated', async () => {
      const { result } = renderHook(() => useCanonSync());

      let newProject: CanonProject | null = null;
      await act(async () => {
        newProject = await result.current.createProject('New Project');
      });

      expect(newProject).not.toBeNull();
      expect(newProject!.name).toBe('New Project');
      expect(newProject!.id).toMatch(/^proj-/);
      expect(mockCreateProject).not.toHaveBeenCalled();
    });

    it('should create via API when authenticated', async () => {
      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      const apiProject = {
        id: 'proj-api-new',
        workspace_id: 'ws-demo-001',
        name: 'API Created Project',
        world_id: 'world-api-new',
        world_version: '1.0.0',
        app: 'canon' as const,
        revision_id: 'rev-api-new',
        canon_graph: { entities: [], links: [] },
        output_format: 'screenplay' as OutputFormat,
        voice_profile: null,
        documents: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockCreateProject.mockResolvedValue(apiProject);

      const { result } = renderHook(() => useCanonSync());

      let newProject: CanonProject | null = null;
      await act(async () => {
        newProject = await result.current.createProject('API Created Project');
      });

      expect(mockCreateProject).toHaveBeenCalledWith('ws-demo-001', 'API Created Project');
      expect(newProject).not.toBeNull();
      expect(newProject!.id).toBe('proj-api-new');
    });
  });

  describe('deleteProject', () => {
    it('should remove from localStorage', async () => {
      const projects = [
        createMockProject({ id: 'proj-1', name: 'Project 1' }),
        createMockProject({ id: 'proj-2', name: 'Project 2' }),
      ];

      localStorageMock.setItem(
        'backbay:canon',
        JSON.stringify({ projects, selectedProjectId: 'proj-1' })
      );

      const { result } = renderHook(() => useCanonSync());

      await act(async () => {
        await result.current.deleteProject('proj-1');
      });

      // Check localStorage was updated
      const lastCall = localStorageMock.setItem.mock.calls[localStorageMock.setItem.mock.calls.length - 1];
      const savedData = JSON.parse(lastCall[1]);
      expect(savedData.projects).toHaveLength(1);
      expect(savedData.projects[0].id).toBe('proj-2');
    });
  });

  describe('syncState', () => {
    it('should start with initial state', () => {
      const { result } = renderHook(() => useCanonSync());

      expect(result.current.syncState).toEqual({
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
    });

    it('should update syncing state during load', async () => {
      mockAuthState.isAuthenticated = true;
      mockAuthState.identity = {
        kind: 'user',
        userId: 'user-1',
        isGuest: false,
        role: 'authenticated',
        email: 'test@example.com',
      };

      let resolvePromise: (value: unknown[]) => void;
      const loadPromise = new Promise<unknown[]>((resolve) => {
        resolvePromise = resolve;
      });

      mockListProjects.mockReturnValue(loadPromise);

      const { result } = renderHook(() => useCanonSync());

      // Start loading
      let loadPromiseResult: Promise<CanonProject[]>;
      act(() => {
        loadPromiseResult = result.current.loadProjects();
      });

      // Check syncing is true while loading
      expect(result.current.syncState.isSyncing).toBe(true);

      // Resolve the promise
      await act(async () => {
        resolvePromise!([]);
        await loadPromiseResult;
      });

      // Check syncing is false after loading
      expect(result.current.syncState.isSyncing).toBe(false);
      expect(result.current.syncState.lastSyncedAt).not.toBeNull();
    });
  });
});
