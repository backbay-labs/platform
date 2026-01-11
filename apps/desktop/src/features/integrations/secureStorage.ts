/**
 * Secure Storage Service for Integration Credentials
 *
 * Uses Tauri's secure storage (OS keychain) when available,
 * falls back to encrypted localStorage for development.
 */

import type { SecureStorageAPI } from './types';

// Simple encryption for localStorage fallback (NOT for production secrets)
// In production, Tauri keychain provides OS-level security
const STORAGE_KEY = 'cyntra_integrations_v1';
const ENCRYPTION_KEY = 'cyntra-local-dev-key'; // Only for dev fallback

function simpleEncrypt(text: string): string {
  // Base64 encode with prefix - NOT secure, just obfuscation for dev
  return 'enc:' + btoa(encodeURIComponent(text));
}

function simpleDecrypt(encoded: string): string {
  if (!encoded.startsWith('enc:')) return encoded;
  return decodeURIComponent(atob(encoded.slice(4)));
}

interface StorageData {
  credentials: Record<string, Record<string, string>>;
  meta: Record<string, { createdAt: string; updatedAt: string }>;
}

function loadStorageData(): StorageData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { credentials: {}, meta: {} };
    return JSON.parse(raw);
  } catch {
    return { credentials: {}, meta: {} };
  }
}

function saveStorageData(data: StorageData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

/**
 * Check if Tauri APIs are available
 */
function isTauriAvailable(): boolean {
  return typeof window !== 'undefined' && '__TAURI__' in window;
}

/**
 * Tauri-based secure storage using OS keychain
 */
class TauriSecureStorage implements SecureStorageAPI {
  private serviceName = 'com.cyntra.desktop';

  async setCredential(integrationId: string, key: string, value: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    const fullKey = `${integrationId}:${key}`;
    await invoke('set_keychain_item', {
      service: this.serviceName,
      key: fullKey,
      value,
    });
  }

  async getCredential(integrationId: string, key: string): Promise<string | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    const fullKey = `${integrationId}:${key}`;
    try {
      const result = await invoke<string | null>('get_keychain_item', {
        service: this.serviceName,
        key: fullKey,
      });
      return result;
    } catch {
      return null;
    }
  }

  async deleteCredential(integrationId: string, key: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    const fullKey = `${integrationId}:${key}`;
    await invoke('delete_keychain_item', {
      service: this.serviceName,
      key: fullKey,
    });
  }

  async deleteAllForIntegration(integrationId: string): Promise<void> {
    // In Tauri, we'd need to track keys separately or iterate
    // For now, use localStorage index
    const data = loadStorageData();
    const keys = Object.keys(data.credentials[integrationId] || {});
    for (const key of keys) {
      await this.deleteCredential(integrationId, key);
    }
  }

  async listIntegrations(): Promise<string[]> {
    // Use localStorage index for listing
    const data = loadStorageData();
    return Object.keys(data.credentials);
  }

  async hasCredential(integrationId: string, key: string): Promise<boolean> {
    const value = await this.getCredential(integrationId, key);
    return value !== null;
  }
}

/**
 * LocalStorage-based secure storage (development fallback)
 */
class LocalSecureStorage implements SecureStorageAPI {
  async setCredential(integrationId: string, key: string, value: string): Promise<void> {
    const data = loadStorageData();
    if (!data.credentials[integrationId]) {
      data.credentials[integrationId] = {};
    }
    data.credentials[integrationId][key] = simpleEncrypt(value);

    const now = new Date().toISOString();
    if (!data.meta[integrationId]) {
      data.meta[integrationId] = { createdAt: now, updatedAt: now };
    } else {
      data.meta[integrationId].updatedAt = now;
    }

    saveStorageData(data);
  }

  async getCredential(integrationId: string, key: string): Promise<string | null> {
    const data = loadStorageData();
    const encrypted = data.credentials[integrationId]?.[key];
    if (!encrypted) return null;
    return simpleDecrypt(encrypted);
  }

  async deleteCredential(integrationId: string, key: string): Promise<void> {
    const data = loadStorageData();
    if (data.credentials[integrationId]) {
      delete data.credentials[integrationId][key];
      if (Object.keys(data.credentials[integrationId]).length === 0) {
        delete data.credentials[integrationId];
        delete data.meta[integrationId];
      }
    }
    saveStorageData(data);
  }

  async deleteAllForIntegration(integrationId: string): Promise<void> {
    const data = loadStorageData();
    delete data.credentials[integrationId];
    delete data.meta[integrationId];
    saveStorageData(data);
  }

  async listIntegrations(): Promise<string[]> {
    const data = loadStorageData();
    return Object.keys(data.credentials);
  }

  async hasCredential(integrationId: string, key: string): Promise<boolean> {
    const data = loadStorageData();
    return !!data.credentials[integrationId]?.[key];
  }
}

/**
 * Get the appropriate secure storage implementation
 */
export function getSecureStorage(): SecureStorageAPI {
  // For now, always use localStorage since Tauri keychain commands
  // need to be implemented in Rust. Can upgrade later.
  return new LocalSecureStorage();
}

/**
 * Singleton instance
 */
let storageInstance: SecureStorageAPI | null = null;

export function secureStorage(): SecureStorageAPI {
  if (!storageInstance) {
    storageInstance = getSecureStorage();
  }
  return storageInstance;
}

// =============================================================================
// Connection State Storage (non-sensitive)
// =============================================================================

const CONNECTIONS_KEY = 'cyntra_integration_connections_v1';

export interface ConnectionsStore {
  connections: Record<string, {
    integrationId: string;
    status: string;
    statusMessage?: string;
    connectedAt?: string;
    lastChecked?: string;
    config?: Record<string, unknown>;
    usage?: {
      current: number;
      limit: number;
      unit: string;
      period: string;
      resetAt?: string;
      percentage: number;
    };
  }>;
}

export function loadConnections(): ConnectionsStore {
  try {
    const raw = localStorage.getItem(CONNECTIONS_KEY);
    if (!raw) return { connections: {} };
    return JSON.parse(raw);
  } catch {
    return { connections: {} };
  }
}

export function saveConnections(store: ConnectionsStore): void {
  localStorage.setItem(CONNECTIONS_KEY, JSON.stringify(store));
}

export function updateConnection(
  integrationId: string,
  updates: Partial<ConnectionsStore['connections'][string]>
): void {
  const store = loadConnections();
  store.connections[integrationId] = {
    ...store.connections[integrationId],
    integrationId,
    ...updates,
  };
  saveConnections(store);
}

export function removeConnection(integrationId: string): void {
  const store = loadConnections();
  delete store.connections[integrationId];
  saveConnections(store);
}
