import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useProcessStore } from '../processStore';
import { useWindowStore } from '../windowStore';
import { useWorkspaceStore } from '../workspaceStore';

// Mock window dimensions for consistent testing
const mockWindowDimensions = () => {
  Object.defineProperty(globalThis, 'innerWidth', { value: 1920, writable: true });
  Object.defineProperty(globalThis, 'innerHeight', { value: 1080, writable: true });
};

describe('processStore', () => {
  beforeEach(() => {
    // Reset stores to initial state before each test
    useProcessStore.setState({
      processes: new Map(),
    });
    useWindowStore.setState({
      windows: new Map(),
      groups: new Map(),
      focusedWindowId: null,
      nextZIndex: 1,
    });
    useWorkspaceStore.setState({
      workspaces: [
        { id: 'ws-1', name: 'Primary', index: 0 },
        { id: 'ws-2', name: 'Secondary', index: 1 },
      ],
      activeWorkspaceId: 'ws-1',
      transition: null,
    });
    mockWindowDimensions();
  });

  // ===========================================================================
  // Opening Processes
  // ===========================================================================
  describe('open', () => {
    it('should create a new process and window for terminal', () => {
      const { open } = useProcessStore.getState();

      const instanceId = open('terminal');

      expect(instanceId).toBeDefined();

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(1);

      const process = processState.processes.get(instanceId!);
      expect(process).toBeDefined();
      expect(process?.processId).toBe('terminal');
      expect(process?.windowId).toBe(instanceId);

      // Verify window was created
      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(1);
      expect(windowState.windows.has(instanceId!)).toBe(true);
    });

    it('should pass args to process instance', () => {
      const { open } = useProcessStore.getState();

      const instanceId = open('dossier', { documentId: 'alexandria' });

      const processState = useProcessStore.getState();
      const process = processState.processes.get(instanceId!);

      expect(process?.args).toEqual({ documentId: 'alexandria' });
    });

    it('should create window with custom title for dossier documents', () => {
      const { open } = useProcessStore.getState();

      const instanceId = open('dossier', { documentId: 'alexandria' });

      const windowState = useWindowStore.getState();
      const window = windowState.windows.get(instanceId!);

      expect(window?.title).toBe('Alexandria — Dossier');
    });

    it('should return null for unknown process', () => {
      const { open } = useProcessStore.getState();

      // Suppress console.error for this test
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const instanceId = open('non-existent-process');

      expect(instanceId).toBe(null);
      expect(consoleSpy).toHaveBeenCalledWith('Unknown process: non-existent-process');

      consoleSpy.mockRestore();
    });

    it('should track startedAt timestamp', () => {
      const { open } = useProcessStore.getState();

      const before = Date.now();
      const instanceId = open('terminal');
      const after = Date.now();

      const process = useProcessStore.getState().processes.get(instanceId!);

      expect(process?.startedAt).toBeGreaterThanOrEqual(before);
      expect(process?.startedAt).toBeLessThanOrEqual(after);
    });
  });

  // ===========================================================================
  // Singleton Behavior
  // ===========================================================================
  describe('singleton processes', () => {
    it('should focus existing window instead of creating duplicate for singleton', () => {
      const { open } = useProcessStore.getState();

      // Terminal is defined as singleton
      const instanceId1 = open('terminal');
      const instanceId2 = open('terminal');

      expect(instanceId1).toBe(instanceId2);

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(1);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(1);
      expect(windowState.focusedWindowId).toBe(instanceId1);
    });

    it('should reopen singleton if its window was closed directly', () => {
      const { open } = useProcessStore.getState();

      const instanceId1 = open('terminal');
      useWindowStore.getState().closeWindow(instanceId1!);

      const instanceId2 = open('terminal');

      expect(instanceId2).toBeDefined();
      expect(instanceId2).not.toBe(instanceId1);

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(1);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(1);
      expect(windowState.windows.has(instanceId2!)).toBe(true);
    });

    it('should allow multiple instances for non-singleton processes', () => {
      const { open } = useProcessStore.getState();

      // Canon is not a singleton (singleton: false in registry)
      const instanceId1 = open('canon', { documentId: 'doc1' });
      const instanceId2 = open('canon', { documentId: 'doc2' });

      expect(instanceId1).not.toBe(instanceId2);

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(2);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(2);
    });
  });

  // ===========================================================================
  // Window Type (Cluster vs Node)
  // ===========================================================================
  describe('window types', () => {
    it('should create cluster window for baia', () => {
      const { open } = useProcessStore.getState();

      const instanceId = open('baia');

      const windowState = useWindowStore.getState();
      const window = windowState.windows.get(instanceId!);

      expect(window?.windowType).toBe('cluster');
      // Cluster windows get near full-screen sizing
      expect(window?.width).toBeGreaterThan(1000);
    });

    it('should create node window for terminal', () => {
      const { open } = useProcessStore.getState();

      const instanceId = open('terminal');

      const windowState = useWindowStore.getState();
      const window = windowState.windows.get(instanceId!);

      expect(window?.windowType).toBe('node');
    });
  });

  // ===========================================================================
  // Closing Processes
  // ===========================================================================
  describe('close', () => {
    it('should close process and its window', () => {
      const { open, close } = useProcessStore.getState();

      const instanceId = open('terminal');
      close(instanceId!);

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(0);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(0);
    });

    it('should do nothing for non-existent instance', () => {
      const { close } = useProcessStore.getState();

      // Should not throw
      close('non-existent');

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(0);
    });
  });

  describe('closeByWindowId', () => {
    it('should close process and window by window id', () => {
      const { open, closeByWindowId } = useProcessStore.getState();

      const instanceId = open('terminal');
      closeByWindowId(instanceId!);

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(0);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(0);
    });
  });

  describe('closeByProcessId', () => {
    it('should close all instances of a process type', () => {
      const { open, closeByProcessId } = useProcessStore.getState();

      // Open multiple canon instances
      open('canon', { documentId: 'doc1' });
      open('canon', { documentId: 'doc2' });
      open('terminal');

      expect(useProcessStore.getState().processes.size).toBe(3);

      closeByProcessId('canon');

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(1);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(1);
    });
  });

  // ===========================================================================
  // Getters
  // ===========================================================================
  describe('getProcess', () => {
    it('should return process by instance id', () => {
      const { open, getProcess } = useProcessStore.getState();

      const instanceId = open('terminal');
      const process = getProcess(instanceId!);

      expect(process).toBeDefined();
      expect(process?.processId).toBe('terminal');
    });

    it('should return undefined for non-existent instance', () => {
      const { getProcess } = useProcessStore.getState();

      const process = getProcess('non-existent');
      expect(process).toBeUndefined();
    });
  });

  describe('getProcessesByType', () => {
    it('should return all processes of a type', () => {
      const { open, getProcessesByType } = useProcessStore.getState();

      open('canon', { documentId: 'doc1' });
      open('canon', { documentId: 'doc2' });
      open('terminal');

      const canonProcesses = getProcessesByType('canon');

      expect(canonProcesses.length).toBe(2);
      expect(canonProcesses.every((p) => p.processId === 'canon')).toBe(true);
    });

    it('should return empty array for type with no instances', () => {
      const { open, getProcessesByType } = useProcessStore.getState();

      open('terminal');

      const canonProcesses = getProcessesByType('canon');

      expect(canonProcesses.length).toBe(0);
    });
  });

  describe('getDefinition', () => {
    it('should return process definition from registry', () => {
      const { getDefinition } = useProcessStore.getState();

      const definition = getDefinition('terminal');

      expect(definition).toBeDefined();
      expect(definition?.title).toBe('Terminal');
      expect(definition?.singleton).toBe(true);
      expect(definition?.windowType).toBe('node');
    });

    it('should return undefined for non-existent process', () => {
      const { getDefinition } = useProcessStore.getState();

      const definition = getDefinition('non-existent');
      expect(definition).toBeUndefined();
    });
  });

  // ===========================================================================
  // Window Focus Integration
  // ===========================================================================
  describe('window focus integration', () => {
    it('should focus window when process is opened', () => {
      const { open } = useProcessStore.getState();

      open('terminal');
      open('musicae');

      const windowState = useWindowStore.getState();
      const lastInstanceId = Array.from(useProcessStore.getState().processes.keys()).pop();

      expect(windowState.focusedWindowId).toBe(lastInstanceId);
    });

    it('should update focus when closing focused window', () => {
      const { open, close } = useProcessStore.getState();

      const terminalId = open('terminal');
      const musicaeId = open('musicae');

      // Musicae is focused
      expect(useWindowStore.getState().focusedWindowId).toBe(musicaeId);

      close(musicaeId!);

      // Terminal should now be focused
      expect(useWindowStore.getState().focusedWindowId).toBe(terminalId);
    });
  });

  // ===========================================================================
  // Multiple Process Types
  // ===========================================================================
  describe('opening different process types', () => {
    it('should open various process types correctly', () => {
      const { open } = useProcessStore.getState();

      const ids = [
        open('terminal'),
        open('musicae'),
        open('baia'),
        open('atlas'),
        open('exchange'),
      ];

      expect(ids.every((id) => id !== null)).toBe(true);

      const processState = useProcessStore.getState();
      expect(processState.processes.size).toBe(5);

      const windowState = useWindowStore.getState();
      expect(windowState.windows.size).toBe(5);
    });

    it('should respect minSize from process definition', () => {
      const { open } = useProcessStore.getState();

      const instanceId = open('terminal');

      const windowState = useWindowStore.getState();
      const window = windowState.windows.get(instanceId!);

      expect(window?.minWidth).toBe(400);
      expect(window?.minHeight).toBe(300);
    });
  });
});
