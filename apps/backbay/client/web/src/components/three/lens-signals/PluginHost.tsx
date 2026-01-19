/**
 * Plugin Host Component
 *
 * Manages the lifecycle of lens plugins:
 * - Creates and disposes plugin runtime
 * - Registers/unregisters plugins as props change
 * - Executes plugins at configured interval when enabled
 * - Validates outputs and routes to callbacks
 *
 * This is a side-effect only component that renders nothing.
 */

import { useEffect, useRef, useCallback } from 'react';
import {
  createPluginRuntime,
  type PluginRuntime,
} from '@/lib/signals/pluginRuntime';
import { validatePluginOutput } from '@/lib/signals/pluginValidation';
import type { LensPluginInput, LensPluginOutput } from '@/types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface PluginConfig {
  id: string;
  source: string;
}

export interface PluginHostProps {
  /** List of plugins to register and execute */
  plugins: PluginConfig[];
  /** Input data provided to all plugins */
  input: LensPluginInput;
  /** Callback when a plugin produces valid output */
  onOutput: (pluginId: string, output: LensPluginOutput) => void;
  /** Callback when a plugin fails or produces invalid output */
  onError: (pluginId: string, error: Error) => void;
  /** Execution interval in ms (default: 100 for 10fps plugin updates) */
  updateInterval?: number;
  /** Whether plugins are enabled (default: true) */
  enabled?: boolean;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

/**
 * PluginHost manages the plugin runtime lifecycle.
 *
 * @example
 * ```tsx
 * function LensContainer() {
 *   const [outputs, setOutputs] = useState<Map<string, LensPluginOutput>>(new Map());
 *
 *   const handleOutput = useCallback((id: string, output: LensPluginOutput) => {
 *     setOutputs(prev => new Map(prev).set(id, output));
 *   }, []);
 *
 *   const handleError = useCallback((id: string, error: Error) => {
 *     console.error(`Plugin ${id} error:`, error);
 *   }, []);
 *
 *   return (
 *     <>
 *       <PluginHost
 *         plugins={[
 *           { id: 'urgency', source: urgencyPluginSource },
 *           { id: 'drift', source: driftPluginSource },
 *         ]}
 *         input={currentInput}
 *         onOutput={handleOutput}
 *         onError={handleError}
 *         updateInterval={100}
 *         enabled={true}
 *       />
 *       <LensRenderer outputs={outputs} />
 *     </>
 *   );
 * }
 * ```
 */
export function PluginHost({
  plugins,
  input,
  onOutput,
  onError,
  updateInterval = 100,
  enabled = true,
}: PluginHostProps): null {
  // Track runtime instance
  const runtimeRef = useRef<PluginRuntime | null>(null);

  // Track registered plugin IDs for diffing
  const registeredPluginsRef = useRef<Set<string>>(new Set());

  // Track pending execution to debounce
  const executionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track if execution is in progress to prevent overlapping
  const executingRef = useRef(false);

  // Track last input to detect changes
  const lastInputRef = useRef<LensPluginInput | null>(null);

  // -----------------------------------------------------------------------------
  // Runtime Lifecycle
  // -----------------------------------------------------------------------------

  // Create runtime on mount, dispose on unmount
  useEffect(() => {
    runtimeRef.current = createPluginRuntime({
      // Use 50ms timeout per plugin (allows multiple plugins in interval)
      timeout: Math.max(16, Math.floor(updateInterval / 2)),
    });

    return () => {
      // Clear any pending execution
      if (executionTimeoutRef.current) {
        clearTimeout(executionTimeoutRef.current);
        executionTimeoutRef.current = null;
      }

      // Dispose runtime (unregisters all plugins)
      if (runtimeRef.current) {
        runtimeRef.current.dispose();
        runtimeRef.current = null;
      }

      registeredPluginsRef.current.clear();
    };
  }, []); // Only on mount/unmount

  // -----------------------------------------------------------------------------
  // Plugin Registration
  // -----------------------------------------------------------------------------

  // Sync plugin registrations when plugins prop changes
  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;

    const currentIds = new Set(plugins.map((p) => p.id));
    const registeredIds = registeredPluginsRef.current;

    // Find plugins to add (in currentIds but not in registeredIds)
    const toAdd = plugins.filter((p) => !registeredIds.has(p.id));

    // Find plugins to remove (in registeredIds but not in currentIds)
    const toRemove = Array.from(registeredIds).filter((id) => !currentIds.has(id));

    // Unregister removed plugins
    for (const id of toRemove) {
      runtime.unregister(id);
      registeredIds.delete(id);
    }

    // Register new plugins (async but fire-and-forget with error handling)
    for (const plugin of toAdd) {
      runtime
        .register(plugin.id, plugin.source)
        .then(() => {
          registeredIds.add(plugin.id);
        })
        .catch((err) => {
          onError(plugin.id, err instanceof Error ? err : new Error(String(err)));
        });
    }

    // Update registered plugins for plugins with changed source
    for (const plugin of plugins) {
      if (registeredIds.has(plugin.id)) {
        // Check if source changed by finding the old plugin
        // For simplicity, we re-register if source might have changed
        // This is safe because register() calls unregister() first if ID exists
        const existingPlugins = runtime.list();
        if (existingPlugins.includes(plugin.id)) {
          // Already registered, skip (source change detection would require
          // tracking source per plugin which adds complexity)
        }
      }
    }
  }, [plugins, onError]);

  // -----------------------------------------------------------------------------
  // Execution
  // -----------------------------------------------------------------------------

  // Execute all plugins in parallel
  const executeAllPlugins = useCallback(async () => {
    const runtime = runtimeRef.current;
    if (!runtime || executingRef.current) return;

    executingRef.current = true;

    try {
      const pluginIds = runtime.list();
      const currentInput = lastInputRef.current;

      if (!currentInput || pluginIds.length === 0) {
        executingRef.current = false;
        return;
      }

      // Extract node IDs from the input graph for validation
      const graphNodeIds = currentInput.graph.nodes.map((n) => n.id);

      // Execute all plugins in parallel
      const results = await Promise.allSettled(
        pluginIds.map(async (id) => {
          const output = await runtime.execute(id, currentInput);
          return { id, output };
        })
      );

      // Process results - use index to correlate plugin ID for rejected promises
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const pluginId = pluginIds[i];

        if (result.status === 'fulfilled') {
          const { output } = result.value;

          // Validate output against graph node IDs and sanitize
          const validation = validatePluginOutput(output, graphNodeIds);

          if (validation.valid) {
            onOutput(pluginId, validation.sanitized);
          } else {
            // Still call onOutput with sanitized version (partial results)
            // but also report the validation errors
            onOutput(pluginId, validation.sanitized);
            if (validation.errors.length > 0) {
              onError(pluginId, new Error(`Validation warnings: ${validation.errors.join(', ')}`));
            }
          }
        } else {
          // Use index to get plugin ID for rejected promises
          const errorMessage = result.reason?.message || String(result.reason);
          onError(pluginId, new Error(errorMessage));
        }
      }
    } finally {
      executingRef.current = false;
    }
  }, [onOutput, onError]);

  // Schedule execution with debouncing
  const scheduleExecution = useCallback(() => {
    // Clear any existing scheduled execution
    if (executionTimeoutRef.current) {
      clearTimeout(executionTimeoutRef.current);
    }

    // Schedule new execution
    executionTimeoutRef.current = setTimeout(() => {
      executionTimeoutRef.current = null;
      executeAllPlugins();
    }, updateInterval);
  }, [executeAllPlugins, updateInterval]);

  // Track input changes and trigger execution
  useEffect(() => {
    // Store latest input
    lastInputRef.current = input;

    // Only execute if enabled
    if (!enabled) return;

    // Schedule execution (debounced to updateInterval)
    scheduleExecution();
  }, [input, enabled, scheduleExecution]);

  // Handle enabled toggle
  useEffect(() => {
    if (!enabled) {
      // Clear any pending execution when disabled
      if (executionTimeoutRef.current) {
        clearTimeout(executionTimeoutRef.current);
        executionTimeoutRef.current = null;
      }
    }
  }, [enabled]);

  // Render nothing - this is a side-effect only component
  return null;
}

// -----------------------------------------------------------------------------
// Exports
// -----------------------------------------------------------------------------

export type { LensPluginInput, LensPluginOutput };
