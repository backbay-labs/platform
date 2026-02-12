/**
 * useClipVault - IndexedDB storage for video clips
 *
 * Persists captured video clips in IndexedDB following the WhisperVault pattern.
 * Automatically evicts oldest clips when storage limit is reached.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VideoClip } from '../types';

// =============================================================================
// Types
// =============================================================================

/** Tracks which local clips have been uploaded to the server */
export interface UploadedClipInfo {
  serverClipId: string;
  shareUrl: string;
  ipfsCid: string | null;
  attestationUid: string | null;
}

export interface ClipVaultState {
  clips: VideoClip[];
  loading: boolean;
  error: Error | null;
  totalSize: number; // bytes
  /** Map of local clip ID → server upload info */
  uploadedClips: Map<string, UploadedClipInfo>;
}

// =============================================================================
// Constants
// =============================================================================

const DB_NAME = 'npc-tv-clips';
const DB_VERSION = 1;
const CLIPS_STORE = 'clips';

/** Maximum number of clips to store */
const MAX_CLIPS = 20;

/** Maximum total storage in bytes (~600MB) */
const MAX_STORAGE_BYTES = 600 * 1024 * 1024;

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

      if (!db.objectStoreNames.contains(CLIPS_STORE)) {
        const store = db.createObjectStore(CLIPS_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('agentName', 'agentName', { unique: false });
      }
    };
  });
}

function generateClipId(): string {
  return `clip_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// =============================================================================
// Hook
// =============================================================================

export function useClipVault() {
  const [state, setState] = useState<ClipVaultState>({
    clips: [],
    loading: true,
    error: null,
    totalSize: 0,
    uploadedClips: new Map(),
  });

  const dbRef = useRef<IDBDatabase | null>(null);

  // Initialize database and load clips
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

        // Load all clips
        const loadedClips = await new Promise<VideoClip[]>((resolve, reject) => {
          const tx = db.transaction(CLIPS_STORE, 'readonly');
          const store = tx.objectStore(CLIPS_STORE);
          const request = store.getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        });

        if (mounted) {
          // Sort by createdAt descending (newest first)
          const sortedClips = loadedClips.sort((a, b) => b.createdAt - a.createdAt);
          const totalSize = sortedClips.reduce((sum, clip) => sum + clip.size, 0);

          setState((prev) => ({
            clips: sortedClips,
            loading: false,
            error: null,
            totalSize,
            uploadedClips: prev.uploadedClips,
          }));
        }
      } catch (err) {
        if (mounted) {
          console.error('[useClipVault] Failed to initialize:', err);
          setState((s) => ({
            ...s,
            loading: false,
            error: err instanceof Error ? err : new Error('Failed to initialize clip vault'),
          }));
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

  /**
   * Save a clip to the vault
   * Automatically evicts oldest clips if over limit
   */
  const saveClip = useCallback(
    async (
      clipData: Omit<VideoClip, 'id' | 'createdAt'>
    ): Promise<VideoClip> => {
      const db = dbRef.current;
      if (!db) throw new Error('Database not initialized');

      const clip: VideoClip = {
        ...clipData,
        id: generateClipId(),
        createdAt: Date.now(),
      };

      // Check if we need to evict clips
      let currentClips = [...state.clips];
      let currentSize = state.totalSize;

      // Evict by count
      while (currentClips.length >= MAX_CLIPS) {
        const oldest = currentClips.pop();
        if (oldest) {
          await deleteClipFromDb(db, oldest.id);
          currentSize -= oldest.size;
        }
      }

      // Evict by size
      while (currentSize + clip.size > MAX_STORAGE_BYTES && currentClips.length > 0) {
        const oldest = currentClips.pop();
        if (oldest) {
          await deleteClipFromDb(db, oldest.id);
          currentSize -= oldest.size;
        }
      }

      // Save new clip
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(CLIPS_STORE, 'readwrite');
        const store = tx.objectStore(CLIPS_STORE);
        const request = store.add(clip);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve();
      });

      setState({
        clips: [clip, ...currentClips],
        loading: false,
        error: null,
        totalSize: currentSize + clip.size,
      });

      return clip;
    },
    [state.clips, state.totalSize]
  );

  /**
   * Delete a clip from the vault
   */
  const deleteClip = useCallback(async (clipId: string): Promise<void> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    await deleteClipFromDb(db, clipId);

    setState((prev) => {
      const deletedClip = prev.clips.find((c) => c.id === clipId);
      return {
        ...prev,
        clips: prev.clips.filter((c) => c.id !== clipId),
        totalSize: prev.totalSize - (deletedClip?.size || 0),
      };
    });
  }, []);

  /**
   * Get a clip's video blob for playback
   */
  const getClipBlob = useCallback((clip: VideoClip): Blob => {
    return new Blob([clip.videoData], { type: clip.mimeType });
  }, []);

  /**
   * Clear all clips from the vault
   */
  const clearAll = useCallback(async (): Promise<void> => {
    const db = dbRef.current;
    if (!db) throw new Error('Database not initialized');

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CLIPS_STORE, 'readwrite');
      const store = tx.objectStore(CLIPS_STORE);
      const request = store.clear();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });

    setState({
      clips: [],
      loading: false,
      error: null,
      totalSize: 0,
    });
  }, []);

  /**
   * Get storage usage info
   */
  const getStorageInfo = useCallback(() => {
    return {
      clipCount: state.clips.length,
      maxClips: MAX_CLIPS,
      usedBytes: state.totalSize,
      maxBytes: MAX_STORAGE_BYTES,
      usagePercent: (state.totalSize / MAX_STORAGE_BYTES) * 100,
    };
  }, [state.clips.length, state.totalSize]);

  /**
   * Mark a local clip as uploaded to the server
   */
  const markAsUploaded = useCallback(
    (
      localClipId: string,
      serverClipId: string,
      shareUrl: string,
      ipfsCid?: string | null,
      attestationUid?: string | null
    ) => {
      setState((prev) => {
        const uploadedClips = new Map(prev.uploadedClips);
        uploadedClips.set(localClipId, {
          serverClipId,
          shareUrl,
          ipfsCid: ipfsCid ?? null,
          attestationUid: attestationUid ?? null,
        });
        return { ...prev, uploadedClips };
      });
    },
    []
  );

  /**
   * Check if a local clip has been uploaded
   */
  const getUploadInfo = useCallback(
    (localClipId: string): UploadedClipInfo | undefined => {
      return state.uploadedClips.get(localClipId);
    },
    [state.uploadedClips]
  );

  return {
    ...state,
    saveClip,
    deleteClip,
    getClipBlob,
    clearAll,
    getStorageInfo,
    markAsUploaded,
    getUploadInfo,
  };
}

// Helper to delete from DB
async function deleteClipFromDb(db: IDBDatabase, clipId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    const store = tx.objectStore(CLIPS_STORE);
    const request = store.delete(clipId);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}
