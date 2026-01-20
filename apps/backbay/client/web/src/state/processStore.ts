import { create } from 'zustand';
import { processRegistry, type ProcessDefinition } from './processRegistry';
import { useWindowStore } from './windowStore';

export interface ProcessInstance {
  id: string;
  processId: string;
  windowId: string;
  args?: Record<string, unknown>;
  startedAt: number;
}

interface ProcessStore {
  processes: Map<string, ProcessInstance>;

  // Actions
  open: (
    processId: string,
    args?: Record<string, unknown>
  ) => string | null;
  close: (instanceId: string) => void;
  closeByWindowId: (windowId: string) => void;
  closeByProcessId: (processId: string) => void;
  getProcess: (instanceId: string) => ProcessInstance | undefined;
  getProcessesByType: (processId: string) => ProcessInstance[];
  getDefinition: (processId: string) => ProcessDefinition | undefined;
}

let instanceCounter = 0;

export const useProcessStore = create<ProcessStore>((set, get) => ({
  processes: new Map(),

  open: (processId, args = {}) => {
    const definition = processRegistry[processId];
    if (!definition) {
      console.error(`Unknown process: ${processId}`);
      return null;
    }

    const { processes } = get();
    const windowStore = useWindowStore.getState();

    // Check singleton - if already running, focus existing window
    if (definition.singleton) {
      const existing = Array.from(processes.values()).find(
        (p) => p.processId === processId
      );
      if (existing) {
        if (windowStore.getWindow(existing.windowId)) {
          windowStore.focusWindow(existing.windowId);
          return existing.id;
        }

        // Stale process entry (window was closed directly). Remove and reopen.
        set((state) => {
          const newProcesses = new Map(state.processes);
          newProcesses.delete(existing.id);
          return { processes: newProcesses };
        });
      }
    }

    // Generate unique IDs
    instanceCounter++;
    const instanceId = `${processId}-${instanceCounter}`;
    const windowId = instanceId;

    // Build title
    let title = definition.title;
    if (args.documentId) {
      const docName = String(args.documentId).charAt(0).toUpperCase() +
                      String(args.documentId).slice(1);
      title = `${docName} — ${definition.title}`;
    }

    // Open window with windowType for Hyprland-style sizing
    windowStore.openWindow(windowId, processId, title, {
      width: definition.defaultSize.width,
      height: definition.defaultSize.height,
      minWidth: definition.minSize?.width,
      minHeight: definition.minSize?.height,
      windowType: definition.windowType ?? 'node',
    });

    // Create process instance
    const instance: ProcessInstance = {
      id: instanceId,
      processId,
      windowId,
      args,
      startedAt: Date.now(),
    };

    set((state) => {
      const newProcesses = new Map(state.processes);
      newProcesses.set(instanceId, instance);
      return { processes: newProcesses };
    });

    return instanceId;
  },

  close: (instanceId) => {
    const { processes } = get();
    const instance = processes.get(instanceId);
    if (!instance) return;

    // Close window
    useWindowStore.getState().closeWindow(instance.windowId);

    // Remove process
    set((state) => {
      const newProcesses = new Map(state.processes);
      newProcesses.delete(instanceId);
      return { processes: newProcesses };
    });
  },

  closeByWindowId: (windowId) => {
    const { processes, close } = get();
    const instance = Array.from(processes.values()).find(
      (p) => p.windowId === windowId
    );
    if (instance) {
      close(instance.id);
      return;
    }

    // Fallback: allow closing orphan windows without a process.
    useWindowStore.getState().closeWindow(windowId);
  },

  closeByProcessId: (processId) => {
    const { processes, close } = get();
    const toClose = Array.from(processes.values()).filter(
      (p) => p.processId === processId
    );
    toClose.forEach((p) => close(p.id));
  },

  getProcess: (instanceId) => get().processes.get(instanceId),

  getProcessesByType: (processId) =>
    Array.from(get().processes.values()).filter((p) => p.processId === processId),

  getDefinition: (processId) => processRegistry[processId],
}));
