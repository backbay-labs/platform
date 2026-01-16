/**
 * Frame Pack Registry
 *
 * Loads and caches SVG frame packs for sigil animations.
 * Handles graceful fallback when mode-specific frames don't exist yet.
 */

import type { SigilName, SigilMode, FramePack, FramePackKey } from './types';
import { STYLE_PROFILES } from './profiles';

const FRAME_COUNT = 8;

// ─────────────────────────────────────────────────────────────────────────────
// Cache
// ─────────────────────────────────────────────────────────────────────────────

const frameCache = new Map<FramePackKey, FramePack>();
const loadingPromises = new Map<FramePackKey, Promise<FramePack>>();

// ─────────────────────────────────────────────────────────────────────────────
// Path Resolution
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get the URL path for a frame SVG.
 *
 * Current structure (legacy):
 *   /cod3x-1.svg ... /cod3x-8.svg
 *
 * Future structure:
 *   /sigils/cod3x/idle/idle-1.svg
 *   /sigils/cod3x/routing/routing-1.svg
 */
function getFramePath(sigil: SigilName, mode: SigilMode, frameIndex: number): string {
  // Legacy: existing cod3x frames are in root as cod3x-{n}.svg
  // These serve as the "idle" mode frames
  if (sigil === 'cod3x') {
    // For now, all modes use the same base frames
    // TODO: When mode-specific frames exist, check for them first
    return `/cod3x-${frameIndex + 1}.svg`;
  }

  // Other sigils: check for mode-specific, fall back to idle
  // Future: /sigils/{sigil}/{mode}/{mode}-{n}.svg
  return `/sigils/${sigil}/${mode}/${mode}-${frameIndex + 1}.svg`;
}

/**
 * Get fallback path when mode-specific frames don't exist.
 */
function getFallbackPath(sigil: SigilName, frameIndex: number): string {
  if (sigil === 'cod3x') {
    return `/cod3x-${frameIndex + 1}.svg`;
  }
  return `/${sigil}.svg`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Frame Loading
// ─────────────────────────────────────────────────────────────────────────────

async function fetchSvg(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load SVG: ${url}`);
  }
  return response.text();
}

async function loadFrameWithFallback(
  sigil: SigilName,
  mode: SigilMode,
  frameIndex: number
): Promise<string> {
  const primaryPath = getFramePath(sigil, mode, frameIndex);

  try {
    return await fetchSvg(primaryPath);
  } catch {
    // Try fallback (idle frames or base sigil)
    const fallbackPath = getFallbackPath(sigil, frameIndex);
    try {
      return await fetchSvg(fallbackPath);
    } catch {
      // Last resort: return empty SVG
      console.warn(`Could not load frame: ${sigil}/${mode}/${frameIndex}`);
      return '<svg viewBox="0 0 100 100"></svg>';
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Load a frame pack for a sigil/mode combination.
 * Returns cached pack if available, otherwise fetches and caches.
 */
export async function loadFramePack(
  sigil: SigilName,
  mode: SigilMode
): Promise<FramePack> {
  const key: FramePackKey = `${sigil}:${mode}`;

  // Return cached
  const cached = frameCache.get(key);
  if (cached) return cached;

  // Return in-flight promise if already loading
  const loading = loadingPromises.get(key);
  if (loading) return loading;

  // Start loading
  const promise = (async () => {
    const frames = await Promise.all(
      Array.from({ length: FRAME_COUNT }, (_, i) =>
        loadFrameWithFallback(sigil, mode, i)
      )
    );

    const pack: FramePack = {
      sigil,
      mode,
      frames,
      defaultDuration: STYLE_PROFILES.clockwork.duration,
      defaultEasing: STYLE_PROFILES.clockwork.easing,
    };

    frameCache.set(key, pack);
    loadingPromises.delete(key);

    return pack;
  })();

  loadingPromises.set(key, promise);
  return promise;
}

/**
 * Preload frame packs for common modes.
 * Call this early to avoid loading delays.
 */
export async function preloadFramePacks(sigil: SigilName): Promise<void> {
  const priorityModes: SigilMode[] = ['idle', 'error', 'routing'];
  await Promise.all(priorityModes.map((mode) => loadFramePack(sigil, mode)));
}

/**
 * Get a cached frame pack synchronously.
 * Returns undefined if not loaded yet.
 */
export function getFramePackSync(
  sigil: SigilName,
  mode: SigilMode
): FramePack | undefined {
  return frameCache.get(`${sigil}:${mode}`);
}

/**
 * Clear the frame cache (useful for hot reload).
 */
export function clearFrameCache(): void {
  frameCache.clear();
  loadingPromises.clear();
}

// ─────────────────────────────────────────────────────────────────────────────
// React Hook
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react';

export function useFramePack(
  sigil: SigilName,
  mode: SigilMode
): { framePack: FramePack | null; loading: boolean; error: Error | null } {
  const [framePack, setFramePack] = useState<FramePack | null>(() =>
    getFramePackSync(sigil, mode) ?? null
  );
  const [loading, setLoading] = useState(!framePack);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Check cache first
    const cached = getFramePackSync(sigil, mode);
    if (cached) {
      setFramePack(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    loadFramePack(sigil, mode)
      .then((pack) => {
        if (!cancelled) {
          setFramePack(pack);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sigil, mode]);

  return { framePack, loading, error };
}
