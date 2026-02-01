/**
 * Plugin Runtime Tests
 *
 * Tests the sandboxed Web Worker plugin execution system.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPluginRuntime } from '../pluginRuntime';
import type { LensPluginInput } from '../../../types/primitives';

// Mock Web Worker interface
interface MockWorkerInstance {
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  postMessage(data: unknown): void;
  terminate(): void;
  _setMessageHandler(handler: (data: unknown) => void): void;
  _simulateMessage(data: unknown): void;
  _simulateError(message: string): void;
}

// Factory to create mock workers
function createMockWorker(blobUrl: string): MockWorkerInstance {
  let messageHandler: ((data: unknown) => void) | null = null;

  const worker: MockWorkerInstance = {
    onmessage: null,
    onerror: null,

    postMessage(data: unknown) {
      setTimeout(() => {
        if (messageHandler) {
          messageHandler(data);
        }
      }, 0);
    },

    terminate() {
      messageHandler = null;
    },

    _setMessageHandler(handler: (data: unknown) => void) {
      messageHandler = handler;
    },

    _simulateMessage(data: unknown) {
      if (worker.onmessage) {
        worker.onmessage({ data } as MessageEvent);
      }
    },

    _simulateError(message: string) {
      if (worker.onerror) {
        worker.onerror({ message } as ErrorEvent);
      }
    },
  };

  return worker;
}

// Store created workers for test access
let createdWorkers: MockWorkerInstance[] = [];

// Mock URL.createObjectURL and URL.revokeObjectURL
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
const originalWorker = globalThis.Worker;

describe('createPluginRuntime', () => {
  beforeEach(() => {
    createdWorkers = [];

    // Mock URL methods
    URL.createObjectURL = vi.fn().mockReturnValue('blob:test-url');
    URL.revokeObjectURL = vi.fn();

    // Mock Worker constructor using a function
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).Worker = function MockWorkerConstructor(
      url: string,
      _options?: WorkerOptions
    ) {
      const worker = createMockWorker(url);
      createdWorkers.push(worker);

      // Simulate ready signal after construction
      setTimeout(() => {
        worker._simulateMessage({ requestId: 0, success: true, result: { ready: true } });
      }, 0);

      return worker;
    };
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).Worker = originalWorker;
  });

  it('should create runtime with default options', () => {
    const runtime = createPluginRuntime();
    expect(runtime).toBeDefined();
    expect(runtime.list()).toEqual([]);
    runtime.dispose();
  });

  it('should create runtime with custom options', () => {
    const runtime = createPluginRuntime({ timeout: 32, maxPayloadSize: 5000 });
    expect(runtime).toBeDefined();
    runtime.dispose();
  });

  it('should register a plugin', async () => {
    const runtime = createPluginRuntime();

    await runtime.register(
      'test-plugin',
      'exports.process = function(input) { return { overlays: [], suggestions: [] }; }'
    );

    expect(runtime.list()).toEqual(['test-plugin']);
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(createdWorkers.length).toBe(1);

    runtime.dispose();
  });

  it('should unregister a plugin', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('test-plugin', 'exports.process = function() { return {}; }');
    expect(runtime.list()).toEqual(['test-plugin']);

    runtime.unregister('test-plugin');
    expect(runtime.list()).toEqual([]);
    expect(URL.revokeObjectURL).toHaveBeenCalled();

    runtime.dispose();
  });

  it('should replace existing plugin with same id', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('test-plugin', 'exports.process = function() { return { v: 1 }; }');
    await runtime.register('test-plugin', 'exports.process = function() { return { v: 2 }; }');

    expect(runtime.list()).toEqual(['test-plugin']);
    expect(createdWorkers.length).toBe(2); // One terminated, one active

    runtime.dispose();
  });

  it('should execute plugin and return sanitized output', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('test-plugin', 'exports.process = function() {}');

    // Get the worker and set up response
    const worker = createdWorkers[0];
    worker._setMessageHandler((data: unknown) => {
      const req = data as { requestId: number };
      worker._simulateMessage({
        requestId: req.requestId,
        success: true,
        result: {
          overlays: [{ nodeId: 'node-1', label: 'Test' }],
          suggestions: [{ nodeId: 'node-2', reason: 'Important' }],
        },
      });
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    const output = await runtime.execute('test-plugin', input);

    expect(output.overlays).toEqual([{ nodeId: 'node-1', label: 'Test' }]);
    expect(output.suggestions).toEqual([{ nodeId: 'node-2', reason: 'Important' }]);

    runtime.dispose();
  });

  it('should throw on execute for unregistered plugin', async () => {
    const runtime = createPluginRuntime();

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    await expect(runtime.execute('nonexistent', input)).rejects.toThrow(
      'Plugin not found: nonexistent'
    );

    runtime.dispose();
  });

  it('should timeout on slow plugin execution', async () => {
    const runtime = createPluginRuntime({ timeout: 10 });

    await runtime.register('slow-plugin', 'exports.process = function() {}');

    // Don't respond - let it timeout
    const worker = createdWorkers[0];
    worker._setMessageHandler(() => {
      // No response - simulates hanging plugin
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    await expect(runtime.execute('slow-plugin', input)).rejects.toThrow('Plugin timeout');

    runtime.dispose();
  });

  it('should sanitize HTML in output strings', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('xss-plugin', 'exports.process = function() {}');

    const worker = createdWorkers[0];
    worker._setMessageHandler((data: unknown) => {
      const req = data as { requestId: number };
      worker._simulateMessage({
        requestId: req.requestId,
        success: true,
        result: {
          overlays: [
            {
              nodeId: 'node-1',
              label: '<script>alert("xss")</script>',
              annotation: '<img onerror="evil()">',
            },
          ],
          suggestions: [
            {
              nodeId: 'node-2',
              reason: 'javascript:void(0)',
            },
          ],
        },
      });
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    const output = await runtime.execute('xss-plugin', input);

    // Should be sanitized - no script tags or event handlers
    expect(output.overlays[0].label).not.toContain('<script>');
    expect(output.overlays[0].annotation).not.toContain('onerror');
    expect(output.suggestions[0].reason).not.toContain('javascript:');

    runtime.dispose();
  });

  it('should reject oversized output payloads', async () => {
    const runtime = createPluginRuntime({ maxPayloadSize: 100 });

    await runtime.register('large-plugin', 'exports.process = function() {}');

    const worker = createdWorkers[0];
    worker._setMessageHandler((data: unknown) => {
      const req = data as { requestId: number };
      // Generate large payload
      const largeOverlays = Array(100)
        .fill(null)
        .map((_, i) => ({
          nodeId: `node-${i}`,
          label: 'This is a long label that will make the payload too large',
        }));

      worker._simulateMessage({
        requestId: req.requestId,
        success: true,
        result: {
          overlays: largeOverlays,
          suggestions: [],
        },
      });
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    await expect(runtime.execute('large-plugin', input)).rejects.toThrow('exceeds max size');

    runtime.dispose();
  });

  it('should handle plugin execution errors', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('error-plugin', 'exports.process = function() {}');

    const worker = createdWorkers[0];
    worker._setMessageHandler((data: unknown) => {
      const req = data as { requestId: number };
      worker._simulateMessage({
        requestId: req.requestId,
        success: false,
        error: 'Plugin threw an error',
      });
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    await expect(runtime.execute('error-plugin', input)).rejects.toThrow(
      'Plugin threw an error'
    );

    runtime.dispose();
  });

  it('should filter invalid output items', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('invalid-plugin', 'exports.process = function() {}');

    const worker = createdWorkers[0];
    worker._setMessageHandler((data: unknown) => {
      const req = data as { requestId: number };
      worker._simulateMessage({
        requestId: req.requestId,
        success: true,
        result: {
          overlays: [
            { nodeId: 'valid', label: 'OK' },
            { nodeId: '', label: 'Empty ID - invalid' }, // Invalid: empty nodeId
            { label: 'Missing ID' }, // Invalid: no nodeId
            null, // Invalid: null
            'string', // Invalid: not an object
          ],
          suggestions: [
            { nodeId: 'valid', reason: 'Good suggestion' },
            { nodeId: 'missing-reason' }, // Invalid: no reason
          ],
          softActions: [
            { type: 'proposeLink', targetId: 'a', reason: 'Link them' },
            { type: 'invalidType', targetId: 'b', reason: 'Bad type' }, // Invalid type
          ],
        },
      });
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    const output = await runtime.execute('invalid-plugin', input);

    expect(output.overlays).toHaveLength(1);
    expect(output.overlays[0].nodeId).toBe('valid');

    expect(output.suggestions).toHaveLength(1);
    expect(output.suggestions[0].nodeId).toBe('valid');

    expect(output.softActions).toHaveLength(1);
    expect(output.softActions![0].type).toBe('proposeLink');

    runtime.dispose();
  });

  it('should dispose all workers', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('plugin-1', 'exports.process = function() {}');
    await runtime.register('plugin-2', 'exports.process = function() {}');

    expect(runtime.list()).toHaveLength(2);

    runtime.dispose();

    expect(runtime.list()).toEqual([]);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('should clamp opacity values to 0-1 range', async () => {
    const runtime = createPluginRuntime();

    await runtime.register('opacity-plugin', 'exports.process = function() {}');

    const worker = createdWorkers[0];
    worker._setMessageHandler((data: unknown) => {
      const req = data as { requestId: number };
      worker._simulateMessage({
        requestId: req.requestId,
        success: true,
        result: {
          overlays: [
            { nodeId: 'node-1', opacity: -0.5 },
            { nodeId: 'node-2', opacity: 1.5 },
            { nodeId: 'node-3', opacity: 0.7 },
          ],
          suggestions: [],
        },
      });
    });

    const input: LensPluginInput = {
      graph: { nodes: [], edges: [] },
      nodeSignals: {},
      edgeSignals: {},
      focusState: {},
    };

    const output = await runtime.execute('opacity-plugin', input);

    expect(output.overlays[0].opacity).toBe(0);
    expect(output.overlays[1].opacity).toBe(1);
    expect(output.overlays[2].opacity).toBe(0.7);

    runtime.dispose();
  });
});
