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
  confidence?: number; // For thought type (0-1)
}

/**
 * Blocking question from agent requiring user input.
 */
export interface BlockingQuestion {
  id: string;
  question: string;
  options?: string[];
  timestamp: string;
}

/**
 * Agent thought with optional confidence level.
 */
export interface AgentThought {
  message: string;
  confidence?: number;
}

/**
 * User message to agent (guidance or response).
 */
export interface UserMessage {
  type: 'guidance' | 'response';
  content: string;
  questionId?: string; // If responding to a specific question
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
// Proof Types
// ═══════════════════════════════════════════════════════════════════════════

export interface Proof {
  status: 'pass' | 'fail' | 'running';
  timestamp: string;
  gates: GateResult[];
}

export interface GateResult {
  name: string;
  status: 'pass' | 'fail' | 'skip';
  duration_ms: number;
  output?: string;
  errors?: Array<{ file: string; line: number; message: string }>;
}

export interface ProofUpdate {
  path: string;
  proof: Proof;
}

// ═══════════════════════════════════════════════════════════════════════════
// Artifact Types
// ═══════════════════════════════════════════════════════════════════════════

export interface Artifact {
  name: string;
  path: string;
  type: string;
  size: number;
  modifiedAt: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// Dashboard Metrics Types
// ═══════════════════════════════════════════════════════════════════════════

export interface Metrics {
  uptime_ms: number;
  cpu_percent: number;
  memory_mb: number;
  memory_percent: number;
  tokens_used: number;
  tokens_limit: number;
  current_task: {
    issue_id: string;
    title: string;
    progress?: number;
  } | null;
  recent_activity: ActivityEvent[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type: 'tool_call' | 'file_change' | 'chat' | 'gate' | 'error';
  title: string;
  details?: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// Timeline Types
// ═══════════════════════════════════════════════════════════════════════════

export interface TimelineEvent {
  id: string;
  timestamp: string;
  type: 'tool_call' | 'file_change' | 'chat' | 'gate' | 'error';
  title: string;
  details?: string;
  duration_ms?: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// Agent Telemetry Types
// ═══════════════════════════════════════════════════════════════════════════

export type TelemetryEventType =
  | 'tool_call'
  | 'tool_result'
  | 'thought'
  | 'status'
  | 'error';

export interface TelemetryEvent {
  id: string;
  type: TelemetryEventType;
  timestamp: string;
  tool?: string;
  args?: unknown;
  success?: boolean;
  output?: string;
  message?: string;
  confidence?: number;
  status?: string;
  recoverable?: boolean;
  duration_ms?: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// Aegis Security Event Types
// ═══════════════════════════════════════════════════════════════════════════

export type AegisEventType = 'frame' | 'checkpoint' | 'guard_violation' | 'permission_request';

export interface AegisEventBase {
  id: string;
  timestamp: string;
}

export interface FrameEvent extends AegisEventBase {
  type: 'frame';
  frame_seq: number;
  sha256?: string;
  signature?: string;
  signature_valid?: boolean;
  prev_hash?: string;
}

export interface CheckpointEvent extends AegisEventBase {
  type: 'checkpoint';
  checkpoint_id: number;
  frame_range?: [number, number];
  merkle_root?: string;
}

export interface GuardViolationEvent extends AegisEventBase {
  type: 'guard_violation';
  guard_name: string;
  severity?: 'warning' | 'block' | 'critical';
  violation_message?: string;
  action?: string;
  resource?: string;
}

export interface PermissionRequestEvent extends AegisEventBase {
  type: 'permission_request';
  requested_permission: string;
  status?: 'pending' | 'granted' | 'denied';
  guard_name?: string;
  resource?: string;
}

export type AegisEvent = FrameEvent | CheckpointEvent | GuardViolationEvent | PermissionRequestEvent;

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
// Mock Timeline Event Generator
// ═══════════════════════════════════════════════════════════════════════════

function generateMockTimelineEvents(): TimelineEvent[] {
  const eventTypes: TimelineEvent['type'][] = ['tool_call', 'file_change', 'chat', 'gate', 'error'];
  const toolCallTitles = [
    'Read file: src/main.rs',
    'Write file: Dashboard.tsx',
    'Search: useWorkcellState',
    'Execute: bun test',
    'Glob: **/*.tsx',
  ];
  const fileChangeTitles = [
    'Created: Timeline.tsx',
    'Modified: ipc.ts',
    'Deleted: temp.log',
    'Renamed: old.ts -> new.ts',
    'Modified: package.json',
  ];
  const chatTitles = [
    'Agent thought: Analyzing requirements...',
    'User guidance received',
    'Question: Should I proceed?',
    'Agent thought: Planning implementation...',
    'Agent thought: Reviewing changes...',
  ];
  const gateTitles = [
    'pytest: 42 tests passed',
    'mypy: type checking complete',
    'ruff: no issues found',
    'eslint: 2 warnings',
    'cargo check: success',
  ];
  const errorTitles = [
    'Build failed: missing dependency',
    'Test failed: assertion error',
    'Type error: incompatible types',
    'Lint error: unused variable',
    'Runtime error: null reference',
  ];

  const getTitleForType = (type: TimelineEvent['type']): string => {
    switch (type) {
      case 'tool_call': return toolCallTitles[Math.floor(Math.random() * toolCallTitles.length)];
      case 'file_change': return fileChangeTitles[Math.floor(Math.random() * fileChangeTitles.length)];
      case 'chat': return chatTitles[Math.floor(Math.random() * chatTitles.length)];
      case 'gate': return gateTitles[Math.floor(Math.random() * gateTitles.length)];
      case 'error': return errorTitles[Math.floor(Math.random() * errorTitles.length)];
    }
  };

  const events: TimelineEvent[] = [];
  const now = Date.now();

  for (let i = 0; i < 50; i++) {
    const type = eventTypes[Math.floor(Math.random() * (eventTypes.length - 0.5))]; // Less errors
    const timestamp = new Date(now - i * 30000 - Math.random() * 15000).toISOString();

    events.push({
      id: `evt-${i}`,
      timestamp,
      type,
      title: getTitleForType(type),
      details: Math.random() > 0.3 ? `Additional details for event ${i}...` : undefined,
      duration_ms: type === 'tool_call' || type === 'gate' ? Math.floor(Math.random() * 5000) + 100 : undefined,
    });
  }

  return events;
}

// ═══════════════════════════════════════════════════════════════════════════
// Mock Aegis Event Generator
// ═══════════════════════════════════════════════════════════════════════════

function generateMockAegisEvents(): AegisEvent[] {
  const events: AegisEvent[] = [];
  const now = Date.now();

  // Generate some frame events
  for (let i = 0; i < 10; i++) {
    events.push({
      id: crypto.randomUUID(),
      type: 'frame',
      timestamp: new Date(now - i * 33).toISOString(), // ~30fps
      frame_seq: 100 - i,
      sha256: Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
      signature_valid: Math.random() > 0.1,
      prev_hash: i < 9 ? Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('') : undefined,
    });
  }

  // Add a checkpoint
  events.push({
    id: crypto.randomUUID(),
    type: 'checkpoint',
    timestamp: new Date(now - 5000).toISOString(),
    checkpoint_id: 5,
    frame_range: [50, 100],
    merkle_root: Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
  });

  // Add a guard violation
  events.push({
    id: crypto.randomUUID(),
    type: 'guard_violation',
    timestamp: new Date(now - 10000).toISOString(),
    guard_name: 'sandbox_write',
    severity: 'warning',
    violation_message: 'Attempted write outside workcell sandbox: /etc/passwd',
    action: 'write',
    resource: '/etc/passwd',
  });

  // Add a permission request
  events.push({
    id: crypto.randomUUID(),
    type: 'permission_request',
    timestamp: new Date(now - 15000).toISOString(),
    requested_permission: 'network_access',
    status: 'pending',
    guard_name: 'network_access',
    resource: 'https://api.github.com',
  });

  return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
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
        return `// Mock file content for Editor demo
import React from 'react';

interface HelloProps {
  name: string;
}

export function Hello({ name }: HelloProps) {
  const greeting = \`Hello, \${name}!\`;
  return (
    <div className="hello-container">
      <h1>{greeting}</h1>
    </div>
  );
}

// Export default
export default Hello;
` as T;

      case 'save_file':
        console.log('[IPC] Saving file:', _data);
        return { success: true } as T;

      case 'get_git_diff':
        return `diff --git a/src/components/Editor.tsx b/src/components/Editor.tsx
index 1234567..abcdefg 100644
--- a/src/components/Editor.tsx
+++ b/src/components/Editor.tsx
@@ -15,6 +15,8 @@ interface EditorProps {
   initialFile?: string;
 }

+const EDITOR_VERSION = '1.0.0';
+
 export function Editor({ windowId, initialFile }: EditorProps) {
   const [tabs, setTabs] = useState<FileTab[]>([]);
   const [activeTabId, setActiveTabId] = useState<string | null>(null);
@@ -42,7 +44,7 @@ export function Editor({ windowId, initialFile }: EditorProps) {
-    return token.type === 'keyword' ? 'blue' : 'white';
+    return TOKEN_COLORS[token.type] ?? '#d4d4d4';
   }

   // Handle save
@@ -85,6 +87,12 @@ export function Editor({ windowId, initialFile }: EditorProps) {
+  // New feature: auto-save
+  useEffect(() => {
+    const interval = setInterval(() => {
+      if (hasUnsavedChanges) saveFile();
+    }, 30000);
+    return () => clearInterval(interval);
+  }, [hasUnsavedChanges]);
+
   return (
     <div style={containerStyle}>
       {/* Tab bar */}
diff --git a/src/styles/editor.css b/src/styles/editor.css
new file mode 100644
index 0000000..1111111
--- /dev/null
+++ b/src/styles/editor.css
@@ -0,0 +1,15 @@
+.editor-container {
+  display: flex;
+  flex-direction: column;
+  height: 100%;
+}
+
+.editor-gutter {
+  width: 50px;
+  background: #1e1e1e;
+  border-right: 1px solid #3c3c3c;
+}
+
+.editor-content {
+  flex: 1;
+  overflow: auto;
+}
` as T;

      case 'get_proof':
        return {
          status: 'fail',
          timestamp: new Date().toISOString(),
          gates: [
            { name: 'pytest', status: 'pass', duration_ms: 3240, output: 'All 42 tests passed' },
            { name: 'mypy', status: 'fail', duration_ms: 1520, errors: [
              { file: 'src/main.py', line: 42, message: 'Incompatible types in assignment' },
              { file: 'src/utils.py', line: 18, message: 'Missing return type annotation' },
            ]},
            { name: 'ruff', status: 'pass', duration_ms: 180 },
            { name: 'eslint', status: 'skip', duration_ms: 0, output: 'No JS/TS files to lint' },
          ],
        } as T;

      case 'list_artifacts':
        return [
          { name: 'render_001.png', path: '/artifacts/render_001.png', type: 'image', size: 245760, modifiedAt: Date.now() - 60000 },
          { name: 'render_002.png', path: '/artifacts/render_002.png', type: 'image', size: 198400, modifiedAt: Date.now() - 120000 },
          { name: 'proof.json', path: '/artifacts/proof.json', type: 'json', size: 4096, modifiedAt: Date.now() - 30000 },
          { name: 'model.glb', path: '/artifacts/model.glb', type: 'model', size: 1048576, modifiedAt: Date.now() - 180000 },
          { name: 'output.log', path: '/artifacts/output.log', type: 'log', size: 32768, modifiedAt: Date.now() - 45000 },
          { name: 'verdict.json', path: '/artifacts/verdict.json', type: 'json', size: 2048, modifiedAt: Date.now() - 15000 },
        ] as T;

      case 'get_artifact_preview':
        // Return a mock base64 encoded placeholder
        return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' as T;

      case 'get_workcell_metrics':
        return {
          uptime_ms: Date.now() - 1705900000000,
          cpu_percent: 23.5 + Math.random() * 10,
          memory_mb: 512 + Math.random() * 128,
          memory_percent: 32.4 + Math.random() * 5,
          tokens_used: 45200 + Math.floor(Math.random() * 1000),
          tokens_limit: 100000,
          current_task: {
            issue_id: '42',
            title: 'Implement Dashboard and Timeline apps',
            progress: 0.45 + Math.random() * 0.1,
          },
          recent_activity: [
            { id: '1', timestamp: new Date(Date.now() - 30000).toISOString(), type: 'tool_call', title: 'Read file: src/ipc.ts', details: 'Reading IPC bridge module' },
            { id: '2', timestamp: new Date(Date.now() - 60000).toISOString(), type: 'file_change', title: 'Modified: Dashboard.tsx', details: 'Added metrics display component' },
            { id: '3', timestamp: new Date(Date.now() - 90000).toISOString(), type: 'chat', title: 'Agent thought', details: 'Analyzing codebase structure...' },
            { id: '4', timestamp: new Date(Date.now() - 120000).toISOString(), type: 'gate', title: 'pytest passed', details: 'All 42 tests passed in 3.2s' },
            { id: '5', timestamp: new Date(Date.now() - 150000).toISOString(), type: 'tool_call', title: 'Search: getWorkcellMetrics', details: 'Searching for existing implementations' },
          ],
        } as T;

      case 'get_timeline_events':
        return generateMockTimelineEvents() as T;

      case 'pause_workcell':
        console.log('[IPC] Pausing workcell');
        return undefined as T;

      case 'resume_workcell':
        console.log('[IPC] Resuming workcell');
        return undefined as T;

      case 'get_aegis_events':
        return generateMockAegisEvents() as T;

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

  // Simulate timeline events for live updates
  setInterval(() => {
    const timelineListeners = listeners.get('timeline_event');
    if (timelineListeners && timelineListeners.size > 0) {
      const eventTypes: TimelineEvent['type'][] = ['tool_call', 'file_change', 'chat', 'gate'];
      const type = eventTypes[Math.floor(Math.random() * eventTypes.length)];
      const titles: Record<TimelineEvent['type'], string[]> = {
        tool_call: ['Read file', 'Write file', 'Search codebase', 'Execute command'],
        file_change: ['Modified file', 'Created file', 'Renamed file'],
        chat: ['Agent thought', 'Processing...', 'Analyzing...'],
        gate: ['Test passed', 'Lint check', 'Type check'],
        error: ['Warning detected'],
      };
      timelineListeners.forEach(cb => cb({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type,
        title: titles[type][Math.floor(Math.random() * titles[type].length)],
        details: 'Live event details...',
        duration_ms: type === 'tool_call' || type === 'gate' ? Math.floor(Math.random() * 2000) + 100 : undefined,
      }));
    }
  }, 8000);

  // Simulate agent telemetry events for live updates
  setInterval(() => {
    const telemetryListeners = listeners.get('agent_telemetry');
    if (telemetryListeners && telemetryListeners.size > 0) {
      const eventTypes: TelemetryEventType[] = ['tool_call', 'tool_result', 'thought', 'status'];
      const type = eventTypes[Math.floor(Math.random() * eventTypes.length)];

      const toolNames = ['Read', 'Write', 'Bash', 'Grep', 'Glob', 'Edit'];
      const thoughts = [
        'Analyzing the codebase structure...',
        'Looking for the relevant implementation...',
        'Planning the next steps...',
        'Reviewing the changes made...',
        'Considering alternative approaches...',
      ];
      const statuses = ['thinking', 'running', 'waiting', 'verifying'];

      let event: TelemetryEvent;

      switch (type) {
        case 'tool_call':
          event = {
            id: crypto.randomUUID(),
            type: 'tool_call',
            timestamp: new Date().toISOString(),
            tool: toolNames[Math.floor(Math.random() * toolNames.length)],
            args: { path: '/src/example.ts' },
          };
          break;
        case 'tool_result':
          event = {
            id: crypto.randomUUID(),
            type: 'tool_result',
            timestamp: new Date().toISOString(),
            tool: toolNames[Math.floor(Math.random() * toolNames.length)],
            success: Math.random() > 0.1,
            output: 'Tool execution completed',
            duration_ms: Math.floor(Math.random() * 3000) + 100,
          };
          break;
        case 'thought':
          event = {
            id: crypto.randomUUID(),
            type: 'thought',
            timestamp: new Date().toISOString(),
            message: thoughts[Math.floor(Math.random() * thoughts.length)],
            confidence: Math.random() * 0.5 + 0.5, // 0.5 - 1.0
          };
          break;
        case 'status':
          event = {
            id: crypto.randomUUID(),
            type: 'status',
            timestamp: new Date().toISOString(),
            status: statuses[Math.floor(Math.random() * statuses.length)],
          };
          break;
        default:
          event = {
            id: crypto.randomUUID(),
            type: 'error',
            timestamp: new Date().toISOString(),
            message: 'Unexpected error occurred',
            recoverable: true,
          };
      }

      telemetryListeners.forEach(cb => cb(event));
    }
  }, 5000);

  // Simulate Aegis events
  setInterval(() => {
    const aegisListeners = listeners.get('aegis_event');
    if (aegisListeners && aegisListeners.size > 0) {
      const eventTypes: AegisEvent['type'][] = ['frame', 'guard_violation', 'permission_request'];
      const type = eventTypes[Math.floor(Math.random() * eventTypes.length)];

      let event: AegisEvent;

      switch (type) {
        case 'frame':
          event = {
            id: crypto.randomUUID(),
            type: 'frame',
            timestamp: new Date().toISOString(),
            frame_seq: Math.floor(Math.random() * 10000),
            sha256: Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
            signature_valid: Math.random() > 0.05,
          };
          break;
        case 'guard_violation':
          event = {
            id: crypto.randomUUID(),
            type: 'guard_violation',
            timestamp: new Date().toISOString(),
            guard_name: ['sandbox_write', 'network_access', 'shell_command'][Math.floor(Math.random() * 3)],
            severity: ['warning', 'block', 'critical'][Math.floor(Math.random() * 3)] as 'warning' | 'block' | 'critical',
            violation_message: 'Mock guard violation detected',
          };
          break;
        case 'permission_request':
          event = {
            id: crypto.randomUUID(),
            type: 'permission_request',
            timestamp: new Date().toISOString(),
            requested_permission: ['network_access', 'file_write', 'shell_execute'][Math.floor(Math.random() * 3)],
            status: 'pending',
          };
          break;
        default:
          return;
      }

      aegisListeners.forEach(cb => cb(event));
    }
  }, 10000); // Every 10 seconds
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

// ═══════════════════════════════════════════════════════════════════════════
// Proof API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get proof/verification results.
 */
export async function getProof(path: string): Promise<Proof> {
  return getIPC().invoke<Proof>('get_proof', { path });
}

/**
 * Run a specific quality gate (or 'all' for all gates).
 */
export async function runGate(gateName: string): Promise<void> {
  return getIPC().invoke<void>('run_gate', { gateName });
}

/**
 * Subscribe to proof updates.
 */
export function onProofUpdate(callback: IPCCallback<ProofUpdate>): () => void {
  getIPC().on('proof_update', callback);
  return () => getIPC().off('proof_update', callback);
}

// ═══════════════════════════════════════════════════════════════════════════
// Artifacts API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * List artifacts in a directory.
 */
export async function listArtifacts(path: string): Promise<Artifact[]> {
  return getIPC().invoke<Artifact[]>('list_artifacts', { path });
}

/**
 * Get artifact preview (base64 encoded for images, text for others).
 */
export async function getArtifactPreview(path: string): Promise<string> {
  return getIPC().invoke<string>('get_artifact_preview', { path });
}

// ═══════════════════════════════════════════════════════════════════════════
// Dashboard Metrics API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get workcell metrics for the dashboard.
 */
export async function getWorkcellMetrics(): Promise<Metrics> {
  return getIPC().invoke<Metrics>('get_workcell_metrics');
}

/**
 * Pause the workcell agent.
 */
export async function pauseWorkcell(): Promise<void> {
  return getIPC().invoke<void>('pause_workcell');
}

/**
 * Resume the workcell agent.
 */
export async function resumeWorkcell(): Promise<void> {
  return getIPC().invoke<void>('resume_workcell');
}

// ═══════════════════════════════════════════════════════════════════════════
// Timeline API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get timeline events for the timeline view.
 * @param since Optional ISO timestamp to get events since
 */
export async function getTimelineEvents(since?: string): Promise<TimelineEvent[]> {
  return getIPC().invoke<TimelineEvent[]>('get_timeline_events', { since });
}

/**
 * Subscribe to live timeline events.
 */
export function subscribeToTimeline(callback: IPCCallback<TimelineEvent>): () => void {
  getIPC().on('timeline_event', callback);
  return () => getIPC().off('timeline_event', callback);
}

// ===============================================================================
// Editor API
// ===============================================================================

/**
 * Save file content.
 */
export async function saveFile(path: string, content: string): Promise<{ success: boolean }> {
  return getIPC().invoke<{ success: boolean }>('save_file', { path, content });
}

// ===============================================================================
// Diff Viewer API
// ===============================================================================

/**
 * Get git diff for the workcell.
 */
export async function getGitDiff(): Promise<string> {
  return getIPC().invoke<string>('get_git_diff');
}

// ===============================================================================
// Agent Communication API
// ===============================================================================

/**
 * Subscribe to agent messages (thoughts, questions, responses).
 * This is a higher-level subscription that categorizes messages.
 */
export function onAgentMessage(callback: IPCCallback<ChatMessage>): () => void {
  getIPC().on('agent_message', callback);
  return () => getIPC().off('agent_message', callback);
}

/**
 * Send a user message to the agent (guidance or response to question).
 */
export async function sendUserMessage(message: UserMessage): Promise<void> {
  return getIPC().invoke<void>('send_user_message', message);
}

/**
 * Respond to a blocking question from the agent.
 */
export async function respondToQuestion(questionId: string, answer: string): Promise<void> {
  return getIPC().invoke<void>('respond_to_question', { questionId, answer });
}

/**
 * Send proactive guidance to the agent.
 */
export async function sendGuidance(content: string): Promise<void> {
  return getIPC().invoke<void>('send_guidance', { content });
}

// ===============================================================================
// Agent Telemetry API
// ===============================================================================

/**
 * Subscribe to agent telemetry events.
 * Provides real-time updates on tool calls, thoughts, status changes, and errors.
 */
export function onAgentTelemetry(callback: IPCCallback<TelemetryEvent>): () => void {
  getIPC().on('agent_telemetry', callback);
  return () => getIPC().off('agent_telemetry', callback);
}

// ═══════════════════════════════════════════════════════════════════════════
// Aegis Security API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get historical Aegis events.
 */
export async function getAegisEvents(): Promise<AegisEvent[]> {
  return getIPC().invoke<AegisEvent[]>('get_aegis_events');
}

/**
 * Subscribe to live Aegis events.
 */
export function onAegisEvent(callback: IPCCallback<AegisEvent>): () => void {
  getIPC().on('aegis_event', callback);
  return () => getIPC().off('aegis_event', callback);
}
