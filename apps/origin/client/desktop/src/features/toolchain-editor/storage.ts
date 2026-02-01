/**
 * Toolchain Editor Storage
 *
 * Persistence layer for toolchain configurations.
 * Uses localStorage in browser, Tauri store when available.
 */

import type {
  ToolchainEditorStorage,
  ProviderStatus,
  CustomToolchain,
  MCPServerConfig,
  ChatGPTBridgeConfig,
} from './types';
import { DEFAULT_STORAGE } from './types';

const STORAGE_KEY = 'cyntra:toolchain-editor';

/**
 * Check if Tauri store is available
 */
function isTauriAvailable(): boolean {
  return typeof window !== 'undefined' && '__TAURI__' in window;
}

/**
 * Load storage from localStorage
 */
function loadFromLocalStorage(): ToolchainEditorStorage {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_STORAGE, ...JSON.parse(stored) };
    }
  } catch (e) {
    console.warn('Failed to load toolchain editor storage:', e);
  }
  return DEFAULT_STORAGE;
}

/**
 * Save storage to localStorage
 */
function saveToLocalStorage(storage: ToolchainEditorStorage): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
  } catch (e) {
    console.warn('Failed to save toolchain editor storage:', e);
  }
}

/**
 * Storage manager with sync capabilities
 */
class ToolchainStorage {
  private storage: ToolchainEditorStorage;
  private listeners: Set<(storage: ToolchainEditorStorage) => void> = new Set();

  constructor() {
    this.storage = loadFromLocalStorage();
  }

  /**
   * Get current storage state
   */
  getAll(): ToolchainEditorStorage {
    return this.storage;
  }

  /**
   * Subscribe to storage changes
   */
  subscribe(listener: (storage: ToolchainEditorStorage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of changes
   */
  private notify(): void {
    saveToLocalStorage(this.storage);
    this.listeners.forEach((listener) => listener(this.storage));
  }

  // =============================================================================
  // Provider Operations
  // =============================================================================

  getProviders(): Record<string, ProviderStatus> {
    return this.storage.providers;
  }

  getProvider(id: string): ProviderStatus | undefined {
    return this.storage.providers[id];
  }

  setProvider(id: string, status: ProviderStatus): void {
    this.storage = {
      ...this.storage,
      providers: {
        ...this.storage.providers,
        [id]: status,
      },
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  updateProvider(id: string, updates: Partial<ProviderStatus>): void {
    const existing = this.storage.providers[id];
    if (existing) {
      this.setProvider(id, { ...existing, ...updates });
    }
  }

  removeProvider(id: string): void {
    const { [id]: _, ...rest } = this.storage.providers;
    this.storage = {
      ...this.storage,
      providers: rest,
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  // =============================================================================
  // Toolchain Operations
  // =============================================================================

  getToolchains(): Record<string, CustomToolchain> {
    return this.storage.customToolchains;
  }

  getToolchain(id: string): CustomToolchain | undefined {
    return this.storage.customToolchains[id];
  }

  setToolchain(toolchain: CustomToolchain): void {
    this.storage = {
      ...this.storage,
      customToolchains: {
        ...this.storage.customToolchains,
        [toolchain.id]: {
          ...toolchain,
          updatedAt: new Date().toISOString(),
        },
      },
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  removeToolchain(id: string): void {
    const { [id]: _, ...rest } = this.storage.customToolchains;
    this.storage = {
      ...this.storage,
      customToolchains: rest,
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  // =============================================================================
  // MCP Server Operations
  // =============================================================================

  getMCPServers(): Record<string, MCPServerConfig> {
    return this.storage.mcpServers;
  }

  getMCPServer(id: string): MCPServerConfig | undefined {
    return this.storage.mcpServers[id];
  }

  setMCPServer(server: MCPServerConfig): void {
    this.storage = {
      ...this.storage,
      mcpServers: {
        ...this.storage.mcpServers,
        [server.id]: server,
      },
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  updateMCPServer(id: string, updates: Partial<MCPServerConfig>): void {
    const existing = this.storage.mcpServers[id];
    if (existing) {
      this.setMCPServer({ ...existing, ...updates });
    }
  }

  removeMCPServer(id: string): void {
    const { [id]: _, ...rest } = this.storage.mcpServers;
    this.storage = {
      ...this.storage,
      mcpServers: rest,
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  // =============================================================================
  // ChatGPT Bridge Operations
  // =============================================================================

  getChatGPTBridge(): ChatGPTBridgeConfig {
    return this.storage.chatgptBridge;
  }

  setChatGPTBridge(config: ChatGPTBridgeConfig): void {
    this.storage = {
      ...this.storage,
      chatgptBridge: config,
      lastSync: new Date().toISOString(),
    };
    this.notify();
  }

  updateChatGPTBridge(updates: Partial<ChatGPTBridgeConfig>): void {
    this.setChatGPTBridge({ ...this.storage.chatgptBridge, ...updates });
  }

  // =============================================================================
  // Bulk Operations
  // =============================================================================

  /**
   * Import storage from JSON
   */
  importFromJSON(json: string): void {
    try {
      const imported = JSON.parse(json) as Partial<ToolchainEditorStorage>;
      this.storage = {
        ...this.storage,
        ...imported,
        lastSync: new Date().toISOString(),
      };
      this.notify();
    } catch (e) {
      throw new Error(`Failed to import storage: ${e}`);
    }
  }

  /**
   * Export storage to JSON
   */
  exportToJSON(): string {
    return JSON.stringify(this.storage, null, 2);
  }

  /**
   * Reset to defaults
   */
  reset(): void {
    this.storage = DEFAULT_STORAGE;
    this.notify();
  }
}

// Singleton instance
export const toolchainStorage = new ToolchainStorage();

// React hook for storage access
export function useToolchainStorage() {
  // In a real implementation, this would use useSyncExternalStore
  // For now, return the storage instance
  return toolchainStorage;
}
