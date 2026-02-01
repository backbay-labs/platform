'use client';

/**
 * Lens Accessibility Hook
 *
 * Provides keyboard navigation, touch support, and reduced motion preference
 * for SignalLens components.
 *
 * Features:
 * - Tab between nodes (cycle through visible nodes)
 * - Arrow keys for action selection in L3 mode
 * - Enter to execute selected action
 * - Escape to go back a layer
 * - Touch: tap = click (focus node), long-press = hover (show L1 tooltip)
 * - Respects prefers-reduced-motion media query
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DisclosureLayer } from '@/types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseLensAccessibilityOptions {
  /** Array of node IDs to navigate through */
  nodeIds: string[];
  /** Current disclosure layer */
  disclosureLayer: DisclosureLayer;
  /** Number of available actions in L3 mode */
  actionCount?: number;
  /** Callback when a node should be focused via keyboard */
  onFocusNode: (nodeId: string) => void;
  /** Callback when an action index is selected via arrow keys */
  onSelectAction: (index: number) => void;
  /** Callback when Enter is pressed to execute selected action */
  onExecuteAction: () => void;
  /** Callback when Escape is pressed */
  onEscape: () => void;
  /** Callback when a node is hovered (for long-press) */
  onHoverNode?: (nodeId: string | null) => void;
}

export interface UseLensAccessibilityResult {
  /** Index of currently focused node in nodeIds array (-1 if none) */
  focusedIndex: number;
  /** Index of currently selected action in L3 mode (-1 if none) */
  selectedActionIndex: number;
  /** Whether user prefers reduced motion */
  prefersReducedMotion: boolean;
  /** Event handlers to attach */
  handlers: {
    /** Keyboard handler for the container */
    onKeyDown: (e: React.KeyboardEvent | KeyboardEvent) => void;
    /** Touch start handler factory for nodes */
    onTouchStart: (nodeId: string) => (e: React.TouchEvent | TouchEvent) => void;
    /** Touch end handler factory for nodes */
    onTouchEnd: (nodeId: string) => (e: React.TouchEvent | TouchEvent) => void;
  };
  /** Set the focused index programmatically */
  setFocusedIndex: (index: number) => void;
  /** Reset focus state */
  resetFocus: () => void;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

/** Long press duration in ms to trigger hover state */
const LONG_PRESS_DURATION_MS = 500;

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useLensAccessibility(
  options: UseLensAccessibilityOptions
): UseLensAccessibilityResult {
  const {
    nodeIds,
    disclosureLayer,
    actionCount = 0,
    onFocusNode,
    onSelectAction,
    onExecuteAction,
    onEscape,
    onHoverNode,
  } = options;

  // State
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [selectedActionIndex, setSelectedActionIndex] = useState(-1);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Refs for touch handling
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const activeTouchNodeRef = useRef<string | null>(null);

  // Detect reduced motion preference
  useEffect(() => {
    // Check initial value
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    // Listen for changes
    const handler = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Reset action selection when leaving L3
  useEffect(() => {
    if (disclosureLayer !== 'L3') {
      setSelectedActionIndex(-1);
    }
  }, [disclosureLayer]);

  // Clear long press timer on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  // Keyboard handler
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent | KeyboardEvent) => {
      const key = e.key;

      // Tab navigation between nodes
      if (key === 'Tab' && nodeIds.length > 0) {
        e.preventDefault();

        const direction = e.shiftKey ? -1 : 1;
        let nextIndex: number;

        if (focusedIndex === -1) {
          // Start from beginning or end
          nextIndex = direction === 1 ? 0 : nodeIds.length - 1;
        } else {
          // Cycle through nodes
          nextIndex = (focusedIndex + direction + nodeIds.length) % nodeIds.length;
        }

        setFocusedIndex(nextIndex);
        onFocusNode(nodeIds[nextIndex]);
        return;
      }

      // Escape to go back a layer
      if (key === 'Escape') {
        e.preventDefault();

        if (disclosureLayer === 'L3') {
          // In L3, escape cancels pending action
          onEscape();
        } else if (focusedIndex !== -1) {
          // Clear focus
          setFocusedIndex(-1);
          onEscape();
        } else {
          // Let parent handle
          onEscape();
        }
        return;
      }

      // L3 mode: arrow keys for action selection
      if (disclosureLayer === 'L3' && actionCount > 0) {
        if (key === 'ArrowUp' || key === 'ArrowLeft') {
          e.preventDefault();
          const nextAction =
            selectedActionIndex <= 0 ? actionCount - 1 : selectedActionIndex - 1;
          setSelectedActionIndex(nextAction);
          onSelectAction(nextAction);
          return;
        }

        if (key === 'ArrowDown' || key === 'ArrowRight') {
          e.preventDefault();
          const nextAction = (selectedActionIndex + 1) % actionCount;
          setSelectedActionIndex(nextAction);
          onSelectAction(nextAction);
          return;
        }
      }

      // Enter to execute action or select node
      if (key === 'Enter') {
        e.preventDefault();

        if (disclosureLayer === 'L3') {
          // Execute pending action
          onExecuteAction();
        } else if (focusedIndex !== -1 && nodeIds[focusedIndex]) {
          // Select focused node (triggers L2)
          onFocusNode(nodeIds[focusedIndex]);
        }
        return;
      }

      // Arrow keys for node navigation when not in L3
      if (disclosureLayer !== 'L3' && nodeIds.length > 0) {
        if (key === 'ArrowRight' || key === 'ArrowDown') {
          e.preventDefault();
          const nextIndex = (focusedIndex + 1 + nodeIds.length) % nodeIds.length;
          setFocusedIndex(nextIndex);
          onFocusNode(nodeIds[nextIndex]);
          return;
        }

        if (key === 'ArrowLeft' || key === 'ArrowUp') {
          e.preventDefault();
          const nextIndex =
            focusedIndex <= 0 ? nodeIds.length - 1 : focusedIndex - 1;
          setFocusedIndex(nextIndex);
          onFocusNode(nodeIds[nextIndex]);
          return;
        }
      }
    },
    [
      nodeIds,
      focusedIndex,
      disclosureLayer,
      actionCount,
      selectedActionIndex,
      onFocusNode,
      onSelectAction,
      onExecuteAction,
      onEscape,
    ]
  );

  // Touch start handler factory
  const createTouchStartHandler = useCallback(
    (nodeId: string) => (e: React.TouchEvent | TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;

      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      activeTouchNodeRef.current = nodeId;

      // Start long press timer
      longPressTimerRef.current = setTimeout(() => {
        // Long press triggers hover state (L1 tooltip)
        onHoverNode?.(nodeId);
        longPressTimerRef.current = null;
      }, LONG_PRESS_DURATION_MS);
    },
    [onHoverNode]
  );

  // Touch end handler factory
  const createTouchEndHandler = useCallback(
    (nodeId: string) => (e: React.TouchEvent | TouchEvent) => {
      // Clear long press timer
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      // Clear hover state
      onHoverNode?.(null);

      const touch = e.changedTouches?.[0];
      const startPos = touchStartRef.current;

      // Check if this was a tap (short touch without much movement)
      if (touch && startPos && activeTouchNodeRef.current === nodeId) {
        const dx = touch.clientX - startPos.x;
        const dy = touch.clientY - startPos.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // If tap (not drag), trigger focus
        if (distance < 10) {
          const index = nodeIds.indexOf(nodeId);
          if (index !== -1) {
            setFocusedIndex(index);
          }
          onFocusNode(nodeId);
        }
      }

      // Reset touch state
      touchStartRef.current = null;
      activeTouchNodeRef.current = null;
    },
    [nodeIds, onFocusNode, onHoverNode]
  );

  // Reset focus
  const resetFocus = useCallback(() => {
    setFocusedIndex(-1);
    setSelectedActionIndex(-1);
  }, []);

  // Memoize handlers object
  const handlers = useMemo(
    () => ({
      onKeyDown: handleKeyDown,
      onTouchStart: createTouchStartHandler,
      onTouchEnd: createTouchEndHandler,
    }),
    [handleKeyDown, createTouchStartHandler, createTouchEndHandler]
  );

  return {
    focusedIndex,
    selectedActionIndex,
    prefersReducedMotion,
    handlers,
    setFocusedIndex,
    resetFocus,
  };
}

export default useLensAccessibility;
