/**
 * IPC bridge for communication between workcell-os UI and Rust backend.
 *
 * Communication channels:
 * - Window state: Report window positions, focus, size to Rust
 * - Input events: Receive input from Rust to inject into WebView
 * - Chat messages: Bidirectional agent communication
 * - Workcell state: File changes, terminal output, telemetry
 */

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

export interface WindowStateReport {
  windows: Array<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    focused: boolean;
    minimized: boolean;
    maximized: boolean;
  }>;
  focusedWindowId: string | null;
}

export interface InputEvent {
  type: 'mouse' | 'keyboard';
  windowId?: string;
  // Mouse events
  mouseType?: 'click' | 'dblclick' | 'mousedown' | 'mouseup' | 'mousemove';
  x?: number;
  y?: number;
  button?: number;
  // Keyboard events
  keyType?: 'keydown' | 'keyup' | 'keypress';
  key?: string;
  code?: string;
  modifiers?: {
    ctrl: boolean;
    alt: boolean;
    shift: boolean;
    meta: boolean;
  };
}

export interface ChatMessage {
  id: string;
  timestamp: number;
  direction: 'to_agent' | 'from_agent';
  type: 'message' | 'question' | 'thought' | 'guidance';
  content: string;
  options?: string[]; // For question type
}

export interface WorkcellState {
  workcellId: string;
  workcellPath: string;
  issueId: string;
  toolchain: 'claude' | 'codex' | 'opencode' | 'crush';
  status: 'running' | 'completed' | 'failed' | 'idle';
  progress?: number;
  agentThinking?: boolean;
}

export interface TerminalOutput {
  type: 'stdout' | 'stderr' | 'command';
  content: string;
  timestamp: number;
  ansiCodes?: boolean;
}

export interface FileChange {
  type: 'create' | 'modify' | 'delete' | 'rename';
  path: string;
  oldPath?: string; // For rename
}

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  modifiedAt?: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// IPC Interface
// ═══════════════════════════════════════════════════════════════════════════

type IPCCallback<T> = (data: T) => void;

interface IPCInterface {
  // Send to Rust
  send: (channel: string, data: unknown) => void;

  // Receive from Rust
  on: <T>(channel: string, callback: IPCCallback<T>) => void;
  off: <T>(channel: string, callback: IPCCallback<T>) => void;

  // Invoke with response (async)
  invoke: <T>(channel: string, data?: unknown) => Promise<T>;
}

// Declare the global IPC interface injected by wry
declare global {
  interface Window {
    ipc?: IPCInterface;
    __WORKCELL_CONFIG__?: WorkcellState;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Mock IPC for development
// ═══════════════════════════════════════════════════════════════════════════

const listeners = new Map<string, Set<IPCCallback<unknown>>>();

const mockIPC: IPCInterface = {
  send: (channel: string, data: unknown) => {
    console.log(`[IPC] send(${channel}):`, data);
  },

  on: <T>(channel: string, callback: IPCCallback<T>) => {
    if (!listeners.has(channel)) {
      listeners.set(channel, new Set());
    }
    listeners.get(channel)!.add(callback as IPCCallback<unknown>);
  },

  off: <T>(channel: string, callback: IPCCallback<T>) => {
    listeners.get(channel)?.delete(callback as IPCCallback<unknown>);
  },

  invoke: async <T>(channel: string, _data?: unknown): Promise<T> => {
    console.log(`[IPC] invoke(${channel})`);

    // Mock responses for development
    switch (channel) {
      case 'get_initial_state':
        return {
          workcellId: 'wc-42-20260121T234500Z',
          workcellPath: '/Users/dev/.workcells/wc-42-20260121T234500Z',
          issueId: '42',
          toolchain: 'claude',
          status: 'running',
          progress: 0.45,
          agentThinking: true,
        } as T;

      case 'list_directory':
        return [
          { name: 'src', path: '/src', isDirectory: true },
          { name: 'tests', path: '/tests', isDirectory: true },
          { name: 'package.json', path: '/package.json', isDirectory: false, size: 1024 },
          { name: 'README.md', path: '/README.md', isDirectory: false, size: 512 },
          { name: 'tsconfig.json', path: '/tsconfig.json', isDirectory: false, size: 256 },
        ] as T;

      case 'read_file':
        return '// Mock file content\nconsole.log("Hello, World!");' as T;

      default:
        return null as T;
    }
  },
};

// Emit mock events for development
if (typeof window !== 'undefined' && !window.ipc) {
  // Simulate terminal output
  setInterval(() => {
    const content = [
      '$ bun test\n',
      'Running tests...\n',
      '\x1b[32m PASS \x1b[0m tests/unit/example.test.ts\n',
      '\x1b[33m WARN \x1b[0m Some deprecation warning\n',
      '\x1b[31m FAIL \x1b[0m tests/integration/api.test.ts\n',
    ][Math.floor(Math.random() * 5)];

    const terminalListeners = listeners.get('terminal_output');
    if (terminalListeners) {
      terminalListeners.forEach(cb => cb({
        type: 'stdout',
        content,
        timestamp: Date.now(),
        ansiCodes: true,
      }));
    }
  }, 3000);

  // Simulate chat messages from agent
  setTimeout(() => {
    const chatListeners = listeners.get('chat_message');
    if (chatListeners) {
      chatListeners.forEach(cb => cb({
        id: '1',
        timestamp: Date.now(),
        direction: 'from_agent',
        type: 'thought',
        content: 'Analyzing the codebase structure...',
      }));
    }
  }, 2000);
}

// ═══════════════════════════════════════════════════════════════════════════
// Public API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get the IPC interface (real or mock).
 */
export function getIPC(): IPCInterface {
  return window.ipc ?? mockIPC;
}

/**
 * Report window state to Rust backend.
 */
export function reportWindowState(state: WindowStateReport): void {
  getIPC().send('window_state_changed', state);
}

/**
 * Send a chat message to the agent.
 */
export function sendChatMessage(message: Omit<ChatMessage, 'id' | 'timestamp'>): void {
  getIPC().send('chat_message', {
    ...message,
    id: crypto.randomUUID(),
    timestamp: Date.now(),
  });
}

/**
 * Request initial workcell state.
 */
export async function getInitialState(): Promise<WorkcellState> {
  return getIPC().invoke<WorkcellState>('get_initial_state');
}

/**
 * List directory contents.
 */
export async function listDirectory(path: string): Promise<FileEntry[]> {
  return getIPC().invoke<FileEntry[]>('list_directory', { path });
}

/**
 * Read file content.
 */
export async function readFile(path: string): Promise<string> {
  return getIPC().invoke<string>('read_file', { path });
}

/**
 * Subscribe to terminal output.
 */
export function onTerminalOutput(callback: IPCCallback<TerminalOutput>): () => void {
  getIPC().on('terminal_output', callback);
  return () => getIPC().off('terminal_output', callback);
}

/**
 * Subscribe to chat messages.
 */
export function onChatMessage(callback: IPCCallback<ChatMessage>): () => void {
  getIPC().on('chat_message', callback);
  return () => getIPC().off('chat_message', callback);
}

/**
 * Subscribe to file changes.
 */
export function onFileChange(callback: IPCCallback<FileChange>): () => void {
  getIPC().on('file_change', callback);
  return () => getIPC().off('file_change', callback);
}

/**
 * Subscribe to workcell state changes.
 */
export function onWorkcellStateChange(callback: IPCCallback<Partial<WorkcellState>>): () => void {
  getIPC().on('workcell_state', callback);
  return () => getIPC().off('workcell_state', callback);
}

/**
 * Send input event to Rust (for content input forwarding).
 */
export function sendInputEvent(event: InputEvent): void {
  getIPC().send('input_event', event);
}
