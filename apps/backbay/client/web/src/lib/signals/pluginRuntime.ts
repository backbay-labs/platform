/**
 * Plugin Runtime System
 *
 * Executes lens plugins in sandboxed Web Workers for security.
 * Plugins can add overlays, suggestions, and soft actions to the SignalLens.
 *
 * Security constraints:
 * - Runs in Web Worker (no DOM access)
 * - 16ms timeout per update (60fps target)
 * - 10KB max output payload
 * - String fields sanitized (no HTML/scripts)
 */

import type {
  LensPluginInput,
  LensPluginOutput,
  LensOverlay,
  LensSuggestion,
  LensSoftAction,
} from '../../types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

/** Runtime configuration options */
export interface PluginRuntimeOptions {
  /** Max execution time per update (ms) - default 16ms for 60fps */
  timeout: number;
  /** Max output payload size (bytes) - default 10KB */
  maxPayloadSize: number;
}

/** Plugin runtime interface */
export interface PluginRuntime {
  /** Register a plugin from inline code */
  register(id: string, source: string): Promise<void>;

  /** Execute plugin and get output */
  execute(id: string, input: LensPluginInput): Promise<LensPluginOutput>;

  /** Unregister plugin and terminate its worker */
  unregister(id: string): void;

  /** Get list of registered plugins */
  list(): string[];

  /** Terminate all workers */
  dispose(): void;
}

/** Internal worker message types */
interface WorkerRequest {
  type: 'execute';
  input: LensPluginInput;
  requestId: number;
}

interface WorkerResponse {
  requestId: number;
  success: boolean;
  result?: LensPluginOutput;
  error?: string;
}

/** Internal plugin state */
interface PluginState {
  id: string;
  worker: Worker;
  blobUrl: string;
  pendingRequests: Map<number, {
    resolve: (result: LensPluginOutput) => void;
    reject: (error: Error) => void;
    timeoutId: ReturnType<typeof setTimeout>;
  }>;
  requestCounter: number;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const DEFAULT_OPTIONS: PluginRuntimeOptions = {
  timeout: 16, // 16ms for 60fps target
  maxPayloadSize: 10 * 1024, // 10KB
};

/** Empty output for fallback */
const EMPTY_OUTPUT: LensPluginOutput = {
  overlays: [],
  suggestions: [],
  softActions: [],
};

// -----------------------------------------------------------------------------
// Worker Template
// -----------------------------------------------------------------------------

/**
 * Generate the worker script that wraps plugin code.
 * The plugin must export a `process` function.
 *
 * SECURITY: Plugin code runs in a sandboxed scope where dangerous globals
 * are explicitly shadowed with undefined or safe alternatives.
 */
function createWorkerScript(pluginSource: string): string {
  return `
// Sandboxed plugin worker
'use strict';

// Store original self for internal use only
const _workerSelf = self;

// Define safe globals that plugins CAN access
const _safeConsole = {
  log: function() {},
  warn: function() {},
  error: function() {},
  info: function() {},
  debug: function() {},
};

// Plugin code runs in this sandboxed scope
// Dangerous globals are explicitly shadowed with undefined
let pluginModule;
try {
  pluginModule = (function(
    // Shadow dangerous globals with undefined
    self,
    globalThis,
    fetch,
    XMLHttpRequest,
    WebSocket,
    importScripts,
    postMessage,
    close,
    addEventListener,
    removeEventListener,
    dispatchEvent,
    eval,
    Function,
    Blob,
    URL,
    Worker,
    SharedWorker,
    ServiceWorker,
    BroadcastChannel,
    MessageChannel,
    MessagePort,
    indexedDB,
    caches,
    crypto,
    performance,
    navigator,
    location,
    // Safe globals passed as arguments
    Math,
    Date,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Array,
    ArrayBuffer,
    Int8Array,
    Uint8Array,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    Object,
    String,
    Number,
    Boolean,
    Map,
    Set,
    Error,
    TypeError,
    RangeError,
    Promise,
    console,
    exports
  ) {
    ${pluginSource}
    return exports;
  })(
    // Dangerous globals - shadowed with undefined
    undefined, // self
    undefined, // globalThis
    undefined, // fetch
    undefined, // XMLHttpRequest
    undefined, // WebSocket
    undefined, // importScripts
    undefined, // postMessage
    undefined, // close
    undefined, // addEventListener
    undefined, // removeEventListener
    undefined, // dispatchEvent
    undefined, // eval
    undefined, // Function
    undefined, // Blob
    undefined, // URL
    undefined, // Worker
    undefined, // SharedWorker
    undefined, // ServiceWorker
    undefined, // BroadcastChannel
    undefined, // MessageChannel
    undefined, // MessagePort
    undefined, // indexedDB
    undefined, // caches
    undefined, // crypto
    undefined, // performance
    undefined, // navigator
    undefined, // location
    // Safe globals - passed through
    Math,
    Date,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Array,
    ArrayBuffer,
    Int8Array,
    Uint8Array,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    Object,
    String,
    Number,
    Boolean,
    Map,
    Set,
    Error,
    TypeError,
    RangeError,
    Promise,
    _safeConsole,
    {}
  );
} catch (e) {
  _workerSelf.postMessage({
    requestId: -1,
    success: false,
    error: 'Plugin initialization failed: ' + (e.message || String(e))
  });
}

// Message handler (uses internal _workerSelf, not shadowed self)
_workerSelf.onmessage = async function(e) {
  const { type, input, requestId } = e.data;

  if (type !== 'execute') {
    _workerSelf.postMessage({
      requestId,
      success: false,
      error: 'Unknown message type: ' + type
    });
    return;
  }

  if (!pluginModule || typeof pluginModule.process !== 'function') {
    _workerSelf.postMessage({
      requestId,
      success: false,
      error: 'Plugin must export a process(input) function'
    });
    return;
  }

  try {
    const result = await pluginModule.process(input);
    _workerSelf.postMessage({
      requestId,
      success: true,
      result
    });
  } catch (err) {
    _workerSelf.postMessage({
      requestId,
      success: false,
      error: err.message || String(err)
    });
  }
};

// Signal ready
_workerSelf.postMessage({ requestId: 0, success: true, result: { ready: true } });
`;
}

// -----------------------------------------------------------------------------
// Sanitization
// -----------------------------------------------------------------------------

/** HTML/script tag patterns to strip */
const UNSAFE_PATTERNS = [
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /<[^>]+on\w+\s*=/gi,
  /javascript:/gi,
  /data:/gi,
  /<iframe/gi,
  /<object/gi,
  /<embed/gi,
  /<link/gi,
  /<style/gi,
];

/**
 * Sanitize a string field by removing potentially dangerous content.
 */
function sanitizeString(value: unknown): string {
  if (typeof value !== 'string') {
    return String(value ?? '');
  }

  let sanitized = value;
  for (const pattern of UNSAFE_PATTERNS) {
    sanitized = sanitized.replace(pattern, '');
  }

  // Also escape HTML entities in remaining content
  return sanitized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

/**
 * Validate and sanitize an overlay object.
 */
function sanitizeOverlay(raw: unknown): LensOverlay | null {
  if (!raw || typeof raw !== 'object') return null;

  const overlay = raw as Record<string, unknown>;
  if (typeof overlay.nodeId !== 'string' || !overlay.nodeId) return null;

  return {
    nodeId: overlay.nodeId,
    color: typeof overlay.color === 'string' ? overlay.color : undefined,
    opacity:
      typeof overlay.opacity === 'number'
        ? Math.max(0, Math.min(1, overlay.opacity))
        : undefined,
    label: overlay.label ? sanitizeString(overlay.label) : undefined,
    annotation: overlay.annotation
      ? sanitizeString(overlay.annotation)
      : undefined,
  };
}

/**
 * Validate and sanitize a suggestion object.
 */
function sanitizeSuggestion(raw: unknown): LensSuggestion | null {
  if (!raw || typeof raw !== 'object') return null;

  const suggestion = raw as Record<string, unknown>;
  if (typeof suggestion.nodeId !== 'string' || !suggestion.nodeId) return null;
  if (typeof suggestion.reason !== 'string') return null;

  return {
    nodeId: suggestion.nodeId,
    reason: sanitizeString(suggestion.reason),
  };
}

/**
 * Validate and sanitize a soft action object.
 */
function sanitizeSoftAction(raw: unknown): LensSoftAction | null {
  if (!raw || typeof raw !== 'object') return null;

  const action = raw as Record<string, unknown>;
  if (action.type !== 'proposeLink' && action.type !== 'proposeSplit')
    return null;
  if (typeof action.targetId !== 'string' || !action.targetId) return null;
  if (typeof action.reason !== 'string') return null;

  return {
    type: action.type,
    targetId: action.targetId,
    targetId2:
      typeof action.targetId2 === 'string' ? action.targetId2 : undefined,
    reason: sanitizeString(action.reason),
  };
}

/**
 * Validate and sanitize plugin output.
 */
function sanitizeOutput(raw: unknown): LensPluginOutput {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_OUTPUT };
  }

  const output = raw as Record<string, unknown>;

  const overlays: LensOverlay[] = [];
  if (Array.isArray(output.overlays)) {
    for (const item of output.overlays) {
      const sanitized = sanitizeOverlay(item);
      if (sanitized) overlays.push(sanitized);
    }
  }

  const suggestions: LensSuggestion[] = [];
  if (Array.isArray(output.suggestions)) {
    for (const item of output.suggestions) {
      const sanitized = sanitizeSuggestion(item);
      if (sanitized) suggestions.push(sanitized);
    }
  }

  const softActions: LensSoftAction[] = [];
  if (Array.isArray(output.softActions)) {
    for (const item of output.softActions) {
      const sanitized = sanitizeSoftAction(item);
      if (sanitized) softActions.push(sanitized);
    }
  }

  return { overlays, suggestions, softActions };
}

// -----------------------------------------------------------------------------
// Plugin Runtime Implementation
// -----------------------------------------------------------------------------

/**
 * Create a plugin runtime instance.
 *
 * @example
 * ```typescript
 * const runtime = createPluginRuntime({ timeout: 16 });
 *
 * await runtime.register('urgency-overlay', `
 *   exports.process = function(input) {
 *     const { nodeSignals } = input;
 *     const overlays = [];
 *     for (const [nodeId, signals] of Object.entries(nodeSignals)) {
 *       if (signals.urgency > 0.7) {
 *         overlays.push({ nodeId, color: '#ff4444', label: 'Urgent!' });
 *       }
 *     }
 *     return { overlays, suggestions: [] };
 *   };
 * `);
 *
 * const output = await runtime.execute('urgency-overlay', input);
 * console.log(output.overlays);
 *
 * runtime.unregister('urgency-overlay');
 * ```
 */
export function createPluginRuntime(
  options?: Partial<PluginRuntimeOptions>
): PluginRuntime {
  const config: PluginRuntimeOptions = { ...DEFAULT_OPTIONS, ...options };
  const plugins = new Map<string, PluginState>();

  /**
   * Register a plugin from inline code.
   */
  async function register(id: string, source: string): Promise<void> {
    // Unregister existing plugin with same ID
    if (plugins.has(id)) {
      unregister(id);
    }

    // Create worker from blob
    const script = createWorkerScript(source);
    const blob = new Blob([script], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);

    const worker = new Worker(blobUrl, { type: 'classic' });

    const state: PluginState = {
      id,
      worker,
      blobUrl,
      pendingRequests: new Map(),
      requestCounter: 1,
    };

    // Set up message handler
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const { requestId, success, result, error } = e.data;

      // Handle ready signal (requestId 0)
      if (requestId === 0) {
        return;
      }

      const pending = state.pendingRequests.get(requestId);
      if (!pending) return;

      clearTimeout(pending.timeoutId);
      state.pendingRequests.delete(requestId);

      if (success && result) {
        pending.resolve(sanitizeOutput(result));
      } else {
        pending.reject(new Error(error || 'Plugin execution failed'));
      }
    };

    worker.onerror = (e: ErrorEvent) => {
      // Reject all pending requests
      for (const [, pending] of state.pendingRequests) {
        clearTimeout(pending.timeoutId);
        pending.reject(new Error(e.message || 'Worker error'));
      }
      state.pendingRequests.clear();
    };

    plugins.set(id, state);

    // Wait for ready signal
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Plugin initialization timeout'));
      }, 1000);

      const originalHandler = worker.onmessage;
      worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        if (e.data.requestId === 0) {
          clearTimeout(timeout);
          worker.onmessage = originalHandler;
          if (e.data.success) {
            resolve();
          } else {
            reject(new Error(e.data.error || 'Plugin initialization failed'));
          }
        }
      };
    });
  }

  /**
   * Execute plugin and get output.
   */
  async function execute(
    id: string,
    input: LensPluginInput
  ): Promise<LensPluginOutput> {
    const state = plugins.get(id);
    if (!state) {
      throw new Error(`Plugin not found: ${id}`);
    }

    const requestId = state.requestCounter++;

    return new Promise((resolve, reject) => {
      // Set up timeout
      const timeoutId = setTimeout(() => {
        state.pendingRequests.delete(requestId);
        reject(new Error(`Plugin timeout after ${config.timeout}ms`));
      }, config.timeout);

      state.pendingRequests.set(requestId, { resolve, reject, timeoutId });

      // Send request to worker
      const request: WorkerRequest = {
        type: 'execute',
        input,
        requestId,
      };

      try {
        state.worker.postMessage(request);
      } catch (e) {
        clearTimeout(timeoutId);
        state.pendingRequests.delete(requestId);
        reject(new Error(`Failed to send message to plugin: ${e}`));
      }
    }).then((output) => {
      // Validate payload size
      const serialized = JSON.stringify(output);
      if (serialized.length > config.maxPayloadSize) {
        throw new Error(
          `Plugin output exceeds max size (${serialized.length} > ${config.maxPayloadSize})`
        );
      }
      return output as LensPluginOutput;
    });
  }

  /**
   * Unregister plugin and terminate its worker.
   */
  function unregister(id: string): void {
    const state = plugins.get(id);
    if (!state) return;

    // Reject all pending requests
    for (const [, pending] of state.pendingRequests) {
      clearTimeout(pending.timeoutId);
      pending.reject(new Error('Plugin unregistered'));
    }

    // Terminate worker
    state.worker.terminate();

    // Revoke blob URL
    URL.revokeObjectURL(state.blobUrl);

    plugins.delete(id);
  }

  /**
   * Get list of registered plugins.
   */
  function list(): string[] {
    return Array.from(plugins.keys());
  }

  /**
   * Terminate all workers.
   */
  function dispose(): void {
    for (const id of plugins.keys()) {
      unregister(id);
    }
  }

  return {
    register,
    execute,
    unregister,
    list,
    dispose,
  };
}

// -----------------------------------------------------------------------------
// Exports
// -----------------------------------------------------------------------------

export type { LensPluginInput, LensPluginOutput };
