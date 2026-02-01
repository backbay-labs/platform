/**
 * Whisper Vault - Persistent knowledge storage with TTL
 *
 * Stores accumulated insights, learnings, and briefing nodes
 * in IndexedDB with automatic 30-day expiration.
 */

import { useCallback, useEffect, useState, useRef } from 'react';

// =============================================================================
// Types
// =============================================================================

export type InsightCategory =
  | 'arbitrage'
  | 'pipeline'
  | 'markets'
  | 'agents'
  | 'fundamentals'
  | 'edge';

export type InsightDepth = 'surface' | 'context' | 'technical' | 'alpha';

export interface KnowledgeNode {
  id: string;
  category: InsightCategory;
  depth: InsightDepth;
  title: string;
  content: string;
  /** Deeper layers of this insight */
  layers?: KnowledgeNode[];
  /** When this was created */
  createdAt: number;
  /** When this expires (30 days from creation) */
  expiresAt: number;
  /** Last time user interacted with this */
  lastAccessedAt: number;
  /** Has new content since last view */
  hasUpdate: boolean;
  /** User's understanding level 0-1 */
  comprehension: number;
  /** Related node IDs */
  relatedIds: string[];
  /** Tags for filtering */
  tags: string[];
}

export interface UserProfile {
  /** Unique user identifier */
  userId: string;
  /** Topics user has shown interest in */
  interests: string[];
  /** User's estimated knowledge level per category */
  knowledgeLevels: Record<InsightCategory, number>;
  /** Number of briefings viewed */
  briefingsViewed: number;
  /** Last active timestamp */
  lastActive: number;
  /** Preferred insight depth */
  preferredDepth: InsightDepth;
}

export interface WhisperVaultState {
  nodes: KnowledgeNode[];
  profile: UserProfile | null;
  loading: boolean;
  error: Error | null;
}

export interface WhisperVaultActions {
  addNode: (node: Omit<KnowledgeNode, 'id' | 'createdAt' | 'expiresAt' | 'lastAccessedAt'>) => Promise<KnowledgeNode>;
  updateNode: (id: string, updates: Partial<KnowledgeNode>) => Promise<void>;
  removeNode: (id: string) => Promise<void>;
  accessNode: (id: string) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  getNodesByCategory: (category: InsightCategory) => KnowledgeNode[];
  getRecentNodes: (limit?: number) => KnowledgeNode[];
  getUpdatedNodes: () => KnowledgeNode[];
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  clearExpired: () => Promise<number>;
  clearAll: () => Promise<void>;
}

export type UseWhisperVaultReturn = WhisperVaultState & WhisperVaultActions;

// =============================================================================
// Constants
// =============================================================================

const DB_NAME = 'whisper-vault';
const DB_VERSION = 1;
const NODES_STORE = 'nodes';
const PROFILE_STORE = 'profile';
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// =============================================================================
// Database Helpers
// =============================================================================

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Nodes store with indexes
      if (!db.objectStoreNames.contains(NODES_STORE)) {
        const nodesStore = db.createObjectStore(NODES_STORE, { keyPath: 'id' });
        nodesStore.createIndex('category', 'category', { unique: false });
        nodesStore.createIndex('expiresAt', 'expiresAt', { unique: false });
        nodesStore.createIndex('createdAt', 'createdAt', { unique: false });
        nodesStore.createIndex('hasUpdate', 'hasUpdate', { unique: false });
      }

      // Profile store (single record)
      if (!db.objectStoreNames.contains(PROFILE_STORE)) {
        db.createObjectStore(PROFILE_STORE, { keyPath: 'userId' });
      }
    };
  });
}

function generateId(): string {
  return `wn_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// =============================================================================
// Hook
// =============================================================================

export function useWhisperVault(): UseWhisperVaultReturn {
  const [nodes, setNodes] = useState<KnowledgeNode[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const dbRef = useRef<IDBDatabase | null>(null);

  // Initialize database and load data
  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const db = await openDatabase();
        if (!mounted) {
          db.close();
          return;
        }
        dbRef.current = db;

        // Load all nodes
        const loadedNodes = await new Promise<KnowledgeNode[]>((resolve, reject) => {
          const tx = db.transaction(NODES_STORE, 'readonly');
          const store = tx.objectStore(NODES_STORE);
          const request = store.getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        });

        // Load profile
        const loadedProfile = await new Promise<UserProfile | null>((resolve, reject) => {
          const tx = db.transaction(PROFILE_STORE, 'readonly');
          const store = tx.objectStore(PROFILE_STORE);
          const request = store.getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result[0] ?? null);
        });

        if (mounted) {
          // Filter out expired nodes
          const now = Date.now();
          const validNodes = loadedNodes.filter((n) => n.expiresAt > now);
          setNodes(validNodes);
          setProfile(loadedProfile);
          setLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err : new Error('Failed to initialize vault'));
          setLoading(false);
        }
      }
    }

    init();

    return () => {
      mounted = false;
      if (dbRef.current) {
        dbRef.current.close();
        dbRef.current = null;
      }
    };
  }, []);

  // Add a new knowledge node
  const addNode = useCallback(
    async (
      nodeData: Omit<KnowledgeNode, 'id' | 'createdAt' | 'expiresAt' | 'lastAccessedAt'>
    ): Promise<KnowledgeNode> => {
      const db = dbRef.current;
      if (!db) throw new Error('Database not initialized');

      const now = Date.now();
      const node: KnowledgeNode = {
        ...nodeData,
        id: generateId(),
        createdAt: now,
        expiresAt: now + TTL_MS,
        lastAccessedAt: now,
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(NODES_STORE, 'readwrite');
        const store = tx.objectStore(NODES_STORE);
        const request = store.add(node);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve();
      });

      setNodes((prev) => [...prev, node]);
      return node;
    },
    []
  );

  // Update an existing node
  const updateNode = useCallback(async (id: string, updates: Partial<KnowledgeNode>): Promise<void> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    setNodes((prev) => {
      const idx = prev.findIndex((n) => n.id === id);
      if (idx === -1) return prev;

      const updated = { ...prev[idx], ...updates };

      // Persist to DB
      const tx = db.transaction(NODES_STORE, 'readwrite');
      const store = tx.objectStore(NODES_STORE);
      store.put(updated);

      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  // Remove a node
  const removeNode = useCallback(async (id: string): Promise<void> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NODES_STORE, 'readwrite');
      const store = tx.objectStore(NODES_STORE);
      const request = store.delete(id);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });

    setNodes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Record access to a node (updates lastAccessedAt)
  const accessNode = useCallback(
    async (id: string): Promise<void> => {
      await updateNode(id, { lastAccessedAt: Date.now() });
    },
    [updateNode]
  );

  // Mark node as read (clear hasUpdate flag)
  const markAsRead = useCallback(
    async (id: string): Promise<void> => {
      await updateNode(id, { hasUpdate: false, lastAccessedAt: Date.now() });
    },
    [updateNode]
  );

  // Get nodes by category
  const getNodesByCategory = useCallback(
    (category: InsightCategory): KnowledgeNode[] => {
      return nodes.filter((n) => n.category === category);
    },
    [nodes]
  );

  // Get most recent nodes
  const getRecentNodes = useCallback(
    (limit = 10): KnowledgeNode[] => {
      return [...nodes].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
    },
    [nodes]
  );

  // Get nodes with updates
  const getUpdatedNodes = useCallback((): KnowledgeNode[] => {
    return nodes.filter((n) => n.hasUpdate);
  }, [nodes]);

  // Update user profile
  const updateProfile = useCallback(async (updates: Partial<UserProfile>): Promise<void> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    setProfile((prev) => {
      const updated: UserProfile = prev
        ? { ...prev, ...updates }
        : {
            userId: `user_${Date.now()}`,
            interests: [],
            knowledgeLevels: {
              arbitrage: 0,
              pipeline: 0,
              markets: 0,
              agents: 0,
              fundamentals: 0,
              edge: 0,
            },
            briefingsViewed: 0,
            lastActive: Date.now(),
            preferredDepth: 'context',
            ...updates,
          };

      // Persist
      const tx = db.transaction(PROFILE_STORE, 'readwrite');
      const store = tx.objectStore(PROFILE_STORE);
      store.put(updated);

      return updated;
    });
  }, []);

  // Clear expired nodes
  const clearExpired = useCallback(async (): Promise<number> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    const now = Date.now();
    const expiredIds = nodes.filter((n) => n.expiresAt <= now).map((n) => n.id);

    if (expiredIds.length === 0) return 0;

    await Promise.all(
      expiredIds.map(
        (id) =>
          new Promise<void>((resolve, reject) => {
            const tx = db.transaction(NODES_STORE, 'readwrite');
            const store = tx.objectStore(NODES_STORE);
            const request = store.delete(id);
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve();
          })
      )
    );

    setNodes((prev) => prev.filter((n) => n.expiresAt > now));
    return expiredIds.length;
  }, [nodes]);

  // Clear all data
  const clearAll = useCallback(async (): Promise<void> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([NODES_STORE, PROFILE_STORE], 'readwrite');
      tx.objectStore(NODES_STORE).clear();
      tx.objectStore(PROFILE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    setNodes([]);
    setProfile(null);
  }, []);

  return {
    nodes,
    profile,
    loading,
    error,
    addNode,
    updateNode,
    removeNode,
    accessNode,
    markAsRead,
    getNodesByCategory,
    getRecentNodes,
    getUpdatedNodes,
    updateProfile,
    clearExpired,
    clearAll,
  };
}
