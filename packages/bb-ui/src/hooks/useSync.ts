/**
 * useSync - Offline-first sync hook with conflict resolution
 *
 * Implements the hybrid local+API sync pattern from Backbay.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import type { SyncStatus, SyncConflict, ConflictResolution } from '../protocol/types.js';

// =============================================================================
// Types
// =============================================================================

export interface UseSyncOptions<T> {
  /** Unique key for localStorage */
  key: string;

  /** API endpoint for sync */
  endpoint: string;

  /** Debounce time in ms (default: 2000) */
  debounce?: number;

  /** Initial data */
  initialData?: T;

  /** Custom fetch function */
  fetcher?: (endpoint: string) => Promise<T>;

  /** Custom save function */
  saver?: (endpoint: string, data: T) => Promise<T>;

  /** Called when conflict is detected */
  onConflict?: (conflict: SyncConflict<T>) => void;

  /** Called on sync error */
  onError?: (error: Error) => void;

  /** Called on successful sync */
  onSync?: (data: T) => void;
}

export interface UseSyncReturn<T> {
  /** Current data */
  data: T | null;

  /** Update data locally (triggers debounced sync) */
  setData: (data: T | ((prev: T | null) => T)) => void;

  /** Current sync status */
  status: SyncStatus;

  /** Number of pending changes */
  pendingChanges: number;

  /** Timestamp of last successful sync */
  lastSyncedAt: number | null;

  /** Current conflict if status === 'conflict' */
  conflict: SyncConflict<T> | null;

  /** Resolve a conflict */
  resolveConflict: (resolution: ConflictResolution) => Promise<void>;

  /** Force immediate save (bypass debounce) */
  forceSave: () => Promise<void>;

  /** Refresh from server */
  refresh: () => Promise<void>;

  /** Whether initial load is complete */
  isLoaded: boolean;
}

// =============================================================================
// Local Storage Helpers
// =============================================================================

interface StoredData<T> {
  data: T;
  timestamp: number;
  version: number;
}

function getStoredData<T>(key: string): StoredData<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setStoredData<T>(key: string, data: T, version: number): void {
  const stored: StoredData<T> = {
    data,
    timestamp: Date.now(),
    version,
  };
  localStorage.setItem(key, JSON.stringify(stored));
}

function clearStoredData(key: string): void {
  localStorage.removeItem(key);
}

// =============================================================================
// Hook Implementation
// =============================================================================

export function useSync<T>({
  key,
  endpoint,
  debounce = 2000,
  initialData,
  fetcher,
  saver,
  onConflict,
  onError,
  onSync,
}: UseSyncOptions<T>): UseSyncReturn<T> {
  // State
  const [data, setDataState] = useState<T | null>(initialData ?? null);
  const [status, setStatus] = useState<SyncStatus>('synced');
  const [pendingChanges, setPendingChanges] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [conflict, setConflict] = useState<SyncConflict<T> | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Refs
  const versionRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef(false);

  // Default fetcher
  const doFetch = fetcher ?? (async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<T>;
  });

  // Default saver
  const doSave = saver ?? (async (url: string, payload: T) => {
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<T>;
  });

  // Load initial data
  useEffect(() => {
    const loadInitial = async () => {
      // First, check localStorage for cached data
      const stored = getStoredData<T>(key);
      if (stored) {
        setDataState(stored.data);
        versionRef.current = stored.version;
      }

      // Then fetch from server
      try {
        const serverData = await doFetch(endpoint);
        const serverVersion = Date.now(); // Use timestamp as version

        // Check for conflict with local changes
        if (stored && stored.timestamp > (lastSyncedAt ?? 0)) {
          // We have local changes that haven't been synced
          const localConflict: SyncConflict<T> = {
            local: stored.data,
            remote: serverData,
            localTimestamp: stored.timestamp,
            remoteTimestamp: serverVersion,
          };
          setConflict(localConflict);
          setStatus('conflict');
          onConflict?.(localConflict);
        } else {
          // No conflict, use server data
          setDataState(serverData);
          versionRef.current = serverVersion;
          setStoredData(key, serverData, serverVersion);
          setLastSyncedAt(serverVersion);
          setStatus('synced');
        }
      } catch (error) {
        // Offline - use cached data
        setStatus('offline');
        if (error instanceof Error) {
          onError?.(error);
        }
      }

      setIsLoaded(true);
    };

    loadInitial();
  }, [key, endpoint]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save to server
  const saveToServer = useCallback(async () => {
    if (isSavingRef.current || data === null) return;
    isSavingRef.current = true;

    try {
      setStatus('pending');
      const serverData = await doSave(endpoint, data);
      const newVersion = Date.now();

      versionRef.current = newVersion;
      setStoredData(key, serverData, newVersion);
      setLastSyncedAt(newVersion);
      setPendingChanges(0);
      setStatus('synced');
      onSync?.(serverData);
    } catch (error) {
      setStatus('offline');
      if (error instanceof Error) {
        onError?.(error);
      }
    } finally {
      isSavingRef.current = false;
    }
  }, [data, endpoint, key, doSave, onSync, onError]);

  // Set data with debounced sync
  const setData = useCallback(
    (updater: T | ((prev: T | null) => T)) => {
      setDataState((prev) => {
        const newData = typeof updater === 'function'
          ? (updater as (prev: T | null) => T)(prev)
          : updater;

        // Save to localStorage immediately
        const newVersion = versionRef.current + 1;
        versionRef.current = newVersion;
        setStoredData(key, newData, newVersion);
        setPendingChanges((c) => c + 1);
        setStatus('pending');

        // Clear existing debounce timer
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }

        // Set new debounce timer
        debounceTimerRef.current = setTimeout(() => {
          saveToServer();
        }, debounce);

        return newData;
      });
    },
    [key, debounce, saveToServer]
  );

  // Force save (bypass debounce)
  const forceSave = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    await saveToServer();
  }, [saveToServer]);

  // Refresh from server
  const refresh = useCallback(async () => {
    try {
      const serverData = await doFetch(endpoint);
      const newVersion = Date.now();

      setDataState(serverData);
      versionRef.current = newVersion;
      setStoredData(key, serverData, newVersion);
      setLastSyncedAt(newVersion);
      setPendingChanges(0);
      setStatus('synced');
    } catch (error) {
      setStatus('offline');
      if (error instanceof Error) {
        onError?.(error);
      }
    }
  }, [endpoint, key, doFetch, onError]);

  // Resolve conflict
  const resolveConflict = useCallback(
    async (resolution: ConflictResolution) => {
      if (!conflict) return;

      switch (resolution) {
        case 'keep_local':
          // Keep local, push to server
          setDataState(conflict.local);
          setStoredData(key, conflict.local, Date.now());
          setConflict(null);
          setStatus('pending');
          await saveToServer();
          break;

        case 'use_remote':
          // Use remote, discard local
          setDataState(conflict.remote);
          setStoredData(key, conflict.remote, conflict.remoteTimestamp);
          versionRef.current = conflict.remoteTimestamp;
          setLastSyncedAt(conflict.remoteTimestamp);
          setPendingChanges(0);
          setConflict(null);
          setStatus('synced');
          break;

        case 'create_copy':
          // Keep local as copy, also keep remote
          // This would typically save local to a new key/endpoint
          // For now, we just keep local
          setDataState(conflict.local);
          setConflict(null);
          setStatus('pending');
          await saveToServer();
          break;
      }
    },
    [conflict, key, saveToServer]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  return {
    data,
    setData,
    status,
    pendingChanges,
    lastSyncedAt,
    conflict,
    resolveConflict,
    forceSave,
    refresh,
    isLoaded,
  };
}
