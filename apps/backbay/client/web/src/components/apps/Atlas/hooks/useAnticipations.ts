'use client';

/**
 * useAnticipations Hook
 *
 * React hook that generates intelligent suggestions based on current terminal context.
 * Uses debouncing for performance and tracks recent activity for context-aware suggestions.
 */

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { generateAnticipations } from '../lib/anticipation/rules';
import type { Anticipation, AnticipationContext } from '../lib/anticipation/types';
import { KERNEL_DEFINITIONS, PACK_DEFINITIONS } from '@/types/intelligence';

// =============================================================================
// Types
// =============================================================================

export interface UseAnticipationsOptions {
  currentQuery: string;
  currentSymbol?: string;
  currentMode?: string;
  activePanel?: string;
  activePanelData?: Record<string, unknown>;
  kernelId?: string;
  enabled?: boolean;
}

export interface UseAnticipationsReturn {
  anticipations: Anticipation[];
  selectAnticipation: (anticipation: Anticipation) => string;
  isLoading: boolean;
  context: AnticipationContext;
}

// =============================================================================
// Constants
// =============================================================================

const MAX_RECENT_ITEMS = 10;
const DEBOUNCE_MS = 150;
const DEFAULT_KERNEL_ID = 'derivatives';

// =============================================================================
// Utilities
// =============================================================================

/**
 * Shallow equality comparison for context objects.
 * Returns true if all top-level keys have identical values (by reference).
 */
function shallowEqual(a: AnticipationContext, b: AnticipationContext): boolean {
  if (a === b) return true;
  const keysA = Object.keys(a) as Array<keyof AnticipationContext>;
  const keysB = Object.keys(b) as Array<keyof AnticipationContext>;
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => a[key] === b[key]);
}

// =============================================================================
// Hook Implementation
// =============================================================================

export function useAnticipations(
  options: UseAnticipationsOptions
): UseAnticipationsReturn {
  const {
    currentQuery,
    currentSymbol,
    currentMode,
    activePanel,
    activePanelData,
    kernelId = DEFAULT_KERNEL_ID,
    enabled = true,
  } = options;

  const [anticipations, setAnticipations] = useState<Anticipation[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Track recent queries and symbols
  const recentQueriesRef = useRef<string[]>([]);
  const recentSymbolsRef = useRef<string[]>([]);

  // Track previous context for shallow equality check
  const prevContextRef = useRef<AnticipationContext | null>(null);

  // Get available packs for current kernel
  const availablePacks = useMemo(() => {
    const kernel = KERNEL_DEFINITIONS[kernelId];
    if (!kernel) {
      return Object.keys(PACK_DEFINITIONS);
    }
    return kernel.packs.map((p) => p.id);
  }, [kernelId]);

  // Update recent items when query/symbol changes
  useEffect(() => {
    if (currentQuery && currentQuery.length > 2) {
      recentQueriesRef.current = [
        currentQuery,
        ...recentQueriesRef.current.filter((q) => q !== currentQuery),
      ].slice(0, MAX_RECENT_ITEMS);
    }

    if (currentSymbol) {
      recentSymbolsRef.current = [
        currentSymbol,
        ...recentSymbolsRef.current.filter((s) => s !== currentSymbol),
      ].slice(0, MAX_RECENT_ITEMS);
    }
  }, [currentQuery, currentSymbol]);

  // Build context
  const context = useMemo<AnticipationContext>(
    () => ({
      currentQuery: currentQuery || '',
      currentSymbol,
      currentMode,
      recentQueries: recentQueriesRef.current,
      recentSymbols: recentSymbolsRef.current,
      kernelId,
      availablePacks,
      activePanel,
      activePanelData,
    }),
    [
      currentQuery,
      currentSymbol,
      currentMode,
      kernelId,
      availablePacks,
      activePanel,
      activePanelData,
    ]
  );

  // Debounced generation with shallow equality check
  useEffect(() => {
    if (!enabled) {
      setAnticipations([]);
      return;
    }

    // Skip processing if context hasn't meaningfully changed
    if (
      prevContextRef.current !== null &&
      shallowEqual(prevContextRef.current, context)
    ) {
      return;
    }

    setIsLoading(true);

    const timeout = setTimeout(() => {
      const results = generateAnticipations(context);
      setAnticipations(results);
      setIsLoading(false);
      // Update ref after processing completes
      prevContextRef.current = context;
    }, DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [context, enabled]);

  // Select handler - returns the query to execute
  const selectAnticipation = useCallback(
    (anticipation: Anticipation): string => {
      // Add to recent queries
      if (anticipation.query) {
        recentQueriesRef.current = [
          anticipation.query,
          ...recentQueriesRef.current.filter((q) => q !== anticipation.query),
        ].slice(0, MAX_RECENT_ITEMS);
      }

      return anticipation.query;
    },
    []
  );

  return {
    anticipations,
    selectAnticipation,
    isLoading,
    context,
  };
}

// =============================================================================
// Helper Hooks
// =============================================================================

/**
 * Extract a symbol from a query string if present.
 */
export function extractSymbolFromQuery(query: string): string | undefined {
  // Common crypto pairs
  const cryptoMatch = query.match(
    /\b(BTC|ETH|SOL|BNB|XRP|ADA|DOGE|DOT|LINK|AVAX|MATIC)(USDT|USD|BTC|BUSD|USDC)\b/i
  );
  if (cryptoMatch) {
    return cryptoMatch[0].toUpperCase();
  }

  // Stock tickers (1-5 uppercase letters)
  const stockMatch = query.match(/\b([A-Z]{1,5})\b/);
  if (stockMatch && stockMatch[1].length >= 2) {
    return stockMatch[1];
  }

  return undefined;
}
