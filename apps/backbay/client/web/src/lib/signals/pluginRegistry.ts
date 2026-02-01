/**
 * Plugin Registry
 *
 * Discovers and manages lens plugins for the signal system.
 * Provides a centralized registry for built-in and custom plugins.
 */

import { BUILT_IN_PLUGINS } from './plugins';
import type { LensPlugin } from './lensPluginContract';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

/** Extended metadata for registered plugins */
export interface PluginMetadata {
  /** Unique plugin identifier */
  id: string;
  /** Human-readable name */
  name: string;
  /** Plugin description */
  description: string;
  /** Plugin author */
  author: string;
  /** Semantic version string */
  version: string;
  /** Plugin source code */
  source: string;
  /** Optional tags for filtering */
  tags?: string[];
  /** Whether this is a built-in plugin */
  builtin?: boolean;
}

/** Plugin registry interface */
export interface PluginRegistry {
  /** List all registered plugins */
  list(): PluginMetadata[];

  /** Get a specific plugin by ID */
  get(id: string): PluginMetadata | undefined;

  /** Register a new plugin */
  register(metadata: PluginMetadata): void;

  /** Unregister a plugin by ID */
  unregister(id: string): void;

  /** Check if plugin exists */
  has(id: string): boolean;

  /** Filter plugins by tag */
  filterByTag(tag: string): PluginMetadata[];

  /** Get all built-in plugins */
  getBuiltins(): PluginMetadata[];
}

/** Registry creation options */
export interface PluginRegistryOptions {
  /** Whether to include built-in plugins (default: true) */
  includeBuiltins?: boolean;
}

// -----------------------------------------------------------------------------
// Built-in Plugin Metadata
// -----------------------------------------------------------------------------

/**
 * Convert built-in LensPlugin definitions to full PluginMetadata.
 */
function createBuiltinMetadata(plugin: LensPlugin): PluginMetadata {
  // Map plugin IDs to their specific metadata
  const metadataMap: Record<
    string,
    Pick<PluginMetadata, 'author' | 'version' | 'tags'>
  > = {
    'urgency-highlighter': {
      author: 'Backbay',
      version: '1.0.0',
      tags: ['signals', 'urgency'],
    },
    'drift-detector': {
      author: 'Backbay',
      version: '1.0.0',
      tags: ['signals', 'drift'],
    },
    'cost-monitor': {
      author: 'Backbay',
      version: '1.0.0',
      tags: ['signals', 'cost'],
    },
  };

  const meta = metadataMap[plugin.id] ?? {
    author: 'Backbay',
    version: '1.0.0',
    tags: ['signals'],
  };

  return {
    id: plugin.id,
    name: plugin.name,
    description: plugin.description,
    source: plugin.source,
    author: meta.author,
    version: meta.version,
    tags: meta.tags,
    builtin: true,
  };
}

// -----------------------------------------------------------------------------
// Validation
// -----------------------------------------------------------------------------

/**
 * Validate plugin metadata has required fields.
 * Throws if validation fails.
 */
function validateMetadata(metadata: PluginMetadata): void {
  if (!metadata.id || typeof metadata.id !== 'string') {
    throw new Error('Plugin metadata requires a non-empty "id" string');
  }
  if (!metadata.name || typeof metadata.name !== 'string') {
    throw new Error('Plugin metadata requires a non-empty "name" string');
  }
  if (!metadata.source || typeof metadata.source !== 'string') {
    throw new Error('Plugin metadata requires a non-empty "source" string');
  }
}

// -----------------------------------------------------------------------------
// Registry Implementation
// -----------------------------------------------------------------------------

/**
 * Create a plugin registry instance.
 *
 * @example
 * ```typescript
 * const registry = createPluginRegistry();
 *
 * // List all plugins (including built-ins)
 * const plugins = registry.list();
 *
 * // Get a specific plugin
 * const urgency = registry.get('urgency-highlighter');
 *
 * // Register a custom plugin
 * registry.register({
 *   id: 'my-plugin',
 *   name: 'My Plugin',
 *   description: 'Does something cool',
 *   author: 'Me',
 *   version: '1.0.0',
 *   source: 'exports.process = function(input) { ... }',
 *   tags: ['custom'],
 * });
 *
 * // Filter by tag
 * const signalPlugins = registry.filterByTag('signals');
 *
 * // Get only built-ins
 * const builtins = registry.getBuiltins();
 * ```
 */
export function createPluginRegistry(
  options?: PluginRegistryOptions
): PluginRegistry {
  const { includeBuiltins = true } = options ?? {};

  // Internal storage
  const plugins = new Map<string, PluginMetadata>();

  // Pre-register built-in plugins
  if (includeBuiltins) {
    for (const plugin of BUILT_IN_PLUGINS) {
      const metadata = createBuiltinMetadata(plugin);
      plugins.set(metadata.id, metadata);
    }
  }

  /**
   * List all registered plugins.
   * Returns immutable copies of metadata.
   */
  function list(): PluginMetadata[] {
    return Array.from(plugins.values()).map((m) => ({ ...m }));
  }

  /**
   * Get a specific plugin by ID.
   * Returns an immutable copy of metadata, or undefined if not found.
   */
  function get(id: string): PluginMetadata | undefined {
    const metadata = plugins.get(id);
    return metadata ? { ...metadata } : undefined;
  }

  /**
   * Register a new plugin.
   * Validates metadata and throws if invalid.
   * Overwrites existing plugin with same ID.
   */
  function register(metadata: PluginMetadata): void {
    validateMetadata(metadata);

    // Store a copy to prevent external mutation
    plugins.set(metadata.id, { ...metadata });
  }

  /**
   * Unregister a plugin by ID.
   * No-op if plugin doesn't exist.
   */
  function unregister(id: string): void {
    plugins.delete(id);
  }

  /**
   * Check if plugin exists.
   */
  function has(id: string): boolean {
    return plugins.has(id);
  }

  /**
   * Filter plugins by tag.
   * Returns immutable copies of matching metadata.
   */
  function filterByTag(tag: string): PluginMetadata[] {
    return Array.from(plugins.values())
      .filter((m) => m.tags?.includes(tag))
      .map((m) => ({ ...m }));
  }

  /**
   * Get all built-in plugins.
   * Returns immutable copies of built-in metadata.
   */
  function getBuiltins(): PluginMetadata[] {
    return Array.from(plugins.values())
      .filter((m) => m.builtin === true)
      .map((m) => ({ ...m }));
  }

  return {
    list,
    get,
    register,
    unregister,
    has,
    filterByTag,
    getBuiltins,
  };
}
