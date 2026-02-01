/**
 * useArtifactCache - LRU cache for artifact content
 *
 * Caches text/json/html artifact content to avoid re-fetching.
 * Implements size-based eviction and time-based expiration.
 */
import { useState, useCallback, useRef, useEffect } from "react";
import { stripAnsi } from "@/utils";

interface CacheEntry {
  content: string;
  size: number;
  fetchedAt: number;
  accessedAt: number;
}

interface ArtifactCacheConfig {
  maxSize: number; // bytes
  maxAge: number; // milliseconds
}

const DEFAULT_CONFIG: ArtifactCacheConfig = {
  maxSize: 50 * 1024 * 1024, // 50MB
  maxAge: 30 * 60 * 1000, // 30 minutes
};

interface UseArtifactCacheReturn {
  get: (key: string) => string | null;
  set: (key: string, content: string) => void;
  has: (key: string) => boolean;
  remove: (key: string) => void;
  clear: () => void;
  fetchArtifact: (url: string, kind: string) => Promise<string | null>;
  stats: {
    entries: number;
    totalSize: number;
    hitRate: number;
  };
}

export function useArtifactCache(
  config: Partial<ArtifactCacheConfig> = {}
): UseArtifactCacheReturn {
  const { maxSize, maxAge } = { ...DEFAULT_CONFIG, ...config };

  const [cache, setCache] = useState<Map<string, CacheEntry>>(new Map());
  const statsRef = useRef({ hits: 0, misses: 0 });

  // Evict expired entries periodically
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setCache((prev) => {
        const next = new Map(prev);
        let changed = false;
        for (const [key, entry] of next) {
          if (now - entry.fetchedAt > maxAge) {
            next.delete(key);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, [maxAge]);

  const getCurrentSize = useCallback(() => {
    let total = 0;
    for (const entry of cache.values()) {
      total += entry.size;
    }
    return total;
  }, [cache]);

  const evictLRU = useCallback(() => {
    setCache((prev) => {
      const next = new Map(prev);
      const currentSize = getCurrentSize();

      if (currentSize <= maxSize) return prev;

      // Sort by accessedAt (oldest first)
      const entries = [...next.entries()].sort(
        (a, b) => a[1].accessedAt - b[1].accessedAt
      );

      let freed = 0;
      const targetFree = currentSize - maxSize + maxSize * 0.1; // Free 10% extra

      for (const [key, entry] of entries) {
        if (freed >= targetFree) break;
        freed += entry.size;
        next.delete(key);
      }

      return next;
    });
  }, [getCurrentSize, maxSize]);

  const get = useCallback(
    (key: string): string | null => {
      const entry = cache.get(key);
      if (!entry) {
        statsRef.current.misses++;
        return null;
      }

      // Check expiration
      if (Date.now() - entry.fetchedAt > maxAge) {
        setCache((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
        statsRef.current.misses++;
        return null;
      }

      // Update access time
      setCache((prev) => {
        const next = new Map(prev);
        next.set(key, { ...entry, accessedAt: Date.now() });
        return next;
      });

      statsRef.current.hits++;
      return entry.content;
    },
    [cache, maxAge]
  );

  const set = useCallback(
    (key: string, content: string) => {
      const size = new Blob([content]).size;

      // Don't cache if single item exceeds max size
      if (size > maxSize * 0.5) {
        console.warn(`[ArtifactCache] Item too large to cache: ${size} bytes`);
        return;
      }

      const now = Date.now();
      setCache((prev) => {
        const next = new Map(prev);
        next.set(key, {
          content,
          size,
          fetchedAt: now,
          accessedAt: now,
        });
        return next;
      });

      // Trigger eviction if needed
      evictLRU();
    },
    [maxSize, evictLRU]
  );

  const has = useCallback(
    (key: string): boolean => {
      const entry = cache.get(key);
      if (!entry) return false;
      if (Date.now() - entry.fetchedAt > maxAge) return false;
      return true;
    },
    [cache, maxAge]
  );

  const remove = useCallback((key: string) => {
    setCache((prev) => {
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setCache(new Map());
    statsRef.current = { hits: 0, misses: 0 };
  }, []);

  const fetchArtifact = useCallback(
    async (url: string, kind: string): Promise<string | null> => {
      // Only cache text-based artifacts
      if (kind !== "json" && kind !== "text" && kind !== "html") {
        return null;
      }

      // Check cache first
      const cached = get(url);
      if (cached !== null) {
        return cached;
      }

      try {
        const res = await fetch(url, { cache: "no-store" });
        const text = await res.text();
        const cleanedText = stripAnsi(text);

        let content = cleanedText;
        if (kind === "json") {
          try {
            content = JSON.stringify(JSON.parse(text), null, 2);
          } catch {
            // Use cleaned text if JSON parsing fails
          }
        }

        set(url, content);
        return content;
      } catch (e) {
        console.error("[ArtifactCache] Fetch failed:", e);
        return null;
      }
    },
    [get, set]
  );

  const { hits, misses } = statsRef.current;
  const stats = {
    entries: cache.size,
    totalSize: getCurrentSize(),
    hitRate: hits + misses > 0 ? hits / (hits + misses) : 0,
  };

  return {
    get,
    set,
    has,
    remove,
    clear,
    fetchArtifact,
    stats,
  };
}
