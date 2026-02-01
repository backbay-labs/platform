'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import {
  type Intercept,
  type InterceptsState,
  type RewardKey,
  initialInterceptsState,
  intercepts,
  getInterceptById,
  CLEARANCE_SOLVE_THRESHOLD,
} from '@/content/intercepts';

const STORAGE_KEY = 'backbay-intercepts-state';
const RECENT_BUFFER_SIZE = 10;
const FORCE_HOOK_WITHIN_OPENS = 5; // Ensure hook appears within first 5 opens

// Load state from localStorage
function loadState(): InterceptsState {
  if (typeof window === 'undefined') return initialInterceptsState;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      // Merge with initial state to handle new fields
      return { ...initialInterceptsState, ...parsed };
    }
  } catch {
    // Ignore parse errors
  }
  return initialInterceptsState;
}

// Save state to localStorage
function saveState(state: InterceptsState): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

// Weighted random selection from intercepts
function selectIntercept(
  recentBuffer: string[],
  forceHook: boolean
): Intercept {
  // Filter out recently shown intercepts
  let candidates = intercepts.filter((i) => !recentBuffer.includes(i.id));

  // If we've shown everything, reset buffer effect
  if (candidates.length === 0) {
    candidates = intercepts;
  }

  // If forcing a hook, filter to hooks only
  if (forceHook) {
    const hookCandidates = candidates.filter((i) => i.type === 'hook');
    if (hookCandidates.length > 0) {
      candidates = hookCandidates;
    }
  }

  // Weighted random selection
  const totalWeight = candidates.reduce((sum, i) => sum + (i.weight ?? 1), 0);
  let random = Math.random() * totalWeight;

  for (const intercept of candidates) {
    random -= intercept.weight ?? 1;
    if (random <= 0) {
      return intercept;
    }
  }

  // Fallback (should not reach)
  return candidates[0];
}

export function useIntercepts() {
  const [state, setState] = useState<InterceptsState>(initialInterceptsState);
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentIntercept, setCurrentIntercept] = useState<Intercept | null>(null);

  // Load state on mount
  useEffect(() => {
    const loaded = loadState();
    setState(loaded);
    setIsLoaded(true);

    // Restore current intercept if exists
    if (loaded.lastInterceptId) {
      const intercept = getInterceptById(loaded.lastInterceptId);
      if (intercept) {
        setCurrentIntercept(intercept);
      }
    }
  }, []);

  // Save state on change
  useEffect(() => {
    if (isLoaded) {
      saveState(state);
    }
  }, [state, isLoaded]);

  // Get a new intercept (called on menu open or rotation)
  // Using setState callback to avoid dependency on state values (prevents infinite loops)
  const getNextIntercept = useCallback(() => {
    let selectedIntercept: Intercept | null = null;

    setState((prev) => {
      // Check if we should force a hook (within first N opens, ensure hook appears)
      const hooksSeen = prev.seenInterceptIds.filter((id) => {
        const i = getInterceptById(id);
        return i?.type === 'hook';
      }).length;
      const forceHook = prev.openCount < FORCE_HOOK_WITHIN_OPENS && hooksSeen === 0;

      const intercept = selectIntercept(prev.recentBuffer, forceHook);
      selectedIntercept = intercept;

      const newRecentBuffer = [intercept.id, ...prev.recentBuffer].slice(0, RECENT_BUFFER_SIZE);
      const newSeenIds = prev.seenInterceptIds.includes(intercept.id)
        ? prev.seenInterceptIds
        : [...prev.seenInterceptIds, intercept.id];

      return {
        ...prev,
        lastInterceptId: intercept.id,
        lastShownAt: Date.now(),
        recentBuffer: newRecentBuffer,
        seenInterceptIds: newSeenIds,
        openCount: prev.openCount + 1,
      };
    });

    // Update current intercept after state update
    if (selectedIntercept) {
      setCurrentIntercept(selectedIntercept);
    }

    return selectedIntercept;
  }, []);

  // Mark an intercept as solved and apply rewards
  const solveIntercept = useCallback((interceptId: string) => {
    const intercept = getInterceptById(interceptId);
    if (!intercept || intercept.type !== 'hook') return;

    setState((prev) => {
      // Already solved - return unchanged state
      if (prev.solvedInterceptIds.includes(interceptId)) return prev;

      const newSolvedIds = [...prev.solvedInterceptIds, interceptId];
      const solveCount = newSolvedIds.length;

      // Apply reward if present
      let newUnlocks = { ...prev.unlocks };
      if (intercept.hook?.rewardKey) {
        newUnlocks[intercept.hook.rewardKey] = true;
      }

      // Check for clearance bump
      let newClearanceLevel = prev.clearanceLevel;
      if (prev.clearanceLevel === 3 && solveCount >= CLEARANCE_SOLVE_THRESHOLD) {
        newClearanceLevel = 4;
        newUnlocks.CLEARANCE_IV = true;
      }

      return {
        ...prev,
        solvedInterceptIds: newSolvedIds,
        unlocks: newUnlocks,
        clearanceLevel: newClearanceLevel,
      };
    });
  }, []);

  // Apply a specific reward manually
  const applyReward = useCallback((rewardKey: RewardKey) => {
    setState((prev) => ({
      ...prev,
      unlocks: { ...prev.unlocks, [rewardKey]: true },
    }));
  }, []);

  // Check if a reward is unlocked (uses state directly since it's a getter)
  const isUnlocked = useCallback((rewardKey: RewardKey): boolean => {
    return state.unlocks[rewardKey] ?? false;
  }, [state.unlocks]);

  // Get solve count
  const solveCount = state.solvedInterceptIds.length;

  // Get recent intercepts for terminal command (uses state directly since it's a getter)
  const getRecentIntercepts = useCallback((count: number = 10): Intercept[] => {
    return state.seenInterceptIds
      .slice(-count)
      .reverse()
      .map(getInterceptById)
      .filter((i): i is Intercept => i !== undefined);
  }, [state.seenInterceptIds]);

  return {
    // State
    state,
    isLoaded,
    currentIntercept,
    clearanceLevel: state.clearanceLevel,
    solveCount,

    // Actions
    getNextIntercept,
    solveIntercept,
    applyReward,
    isUnlocked,
    getRecentIntercepts,

    // Utilities
    getInterceptById,
  };
}
