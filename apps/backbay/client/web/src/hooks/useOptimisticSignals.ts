'use client';

import { useCallback, useRef, useState } from 'react';
import { executeAction } from '@/lib/signals/actions';
import type { ActionContext, ActionResult } from '@/lib/signals/actions';
import { useLensStore } from '@/state/lensStore';
import type { Action, SignalMap, NodeStatus } from '@/types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseOptimisticSignalsOptions {
  /** Called when an action fails (for toast notifications) */
  onError?: (action: Action, error: Error) => void;
  /** Called when an action succeeds */
  onSuccess?: (action: Action, result: ActionResult) => void;
}

export interface UseOptimisticSignalsResult {
  /** Execute an action with optimistic updates */
  executeWithOptimism: (
    action: Action,
    nodeId: string,
    context: ActionContext
  ) => Promise<ActionResult>;
  /** Map of pending actions by nodeId */
  pendingActions: Map<string, Action>;
  /** Check if a node has a pending action */
  isPending: (nodeId: string) => boolean;
}

/** Saved state for rollback */
interface RollbackState {
  signals: SignalMap | undefined;
  status?: NodeStatus;
}

// -----------------------------------------------------------------------------
// Optimistic Update Rules
// -----------------------------------------------------------------------------

/**
 * Get the optimistic signal updates for an action type.
 * These are applied immediately before the server confirms.
 *
 * Rules from plan:
 * - rerun → status: 'running', show halo
 * - resolve → confidence: 1, urgency: 0
 * - defer → urgency reduced by 0.5
 */
function getOptimisticUpdate(
  action: Action,
  currentSignals: SignalMap | undefined
): { signals?: Partial<SignalMap>; status?: NodeStatus } {
  switch (action.type) {
    case 'rerun':
      return {
        signals: {
          urgency: 0.7, // Running task has elevated urgency
          confidence: 0.5, // Confidence resets while running
        },
        status: 'running',
      };

    case 'resolve':
      return {
        signals: {
          confidence: 1,
          urgency: 0,
        },
        status: 'ok',
      };

    case 'defer':
      return {
        signals: {
          // Reduce urgency by 0.5, clamped to 0
          urgency: Math.max(0, (currentSignals?.urgency ?? 0.5) - 0.5),
        },
      };

    case 'focus':
      return {
        signals: {
          focus: 1.0,
        },
      };

    case 'pin':
      return {
        signals: {
          focus: 0.8, // Pinned items maintain elevated focus
        },
      };

    case 'annotate':
      return {
        signals: {
          drift: Math.min(1, (currentSignals?.drift ?? 0) + 0.1),
        },
      };

    case 'split':
      return {
        signals: {
          effort: 0.8,
          confidence: 0.6,
        },
      };

    case 'link':
      return {
        signals: {
          confidence: 0.7,
        },
      };

    default:
      return {};
  }
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useOptimisticSignals(
  options: UseOptimisticSignalsOptions = {}
): UseOptimisticSignalsResult {
  const { onError, onSuccess } = options;

  // Track pending actions by nodeId
  const [pendingActions, setPendingActions] = useState<Map<string, Action>>(
    () => new Map()
  );

  // Store reference for accessing current state during async operations
  const storeRef = useRef(useLensStore.getState);

  // Get store actions
  const setNodeSignals = useLensStore((state) => state.setNodeSignals);
  const getNodeSignals = useLensStore((state) => state.getNodeSignals);
  const recordAction = useLensStore((state) => state.recordAction);

  /**
   * Execute an action with optimistic updates.
   *
   * 1. Save current state for potential rollback
   * 2. Apply optimistic update immediately
   * 3. Execute the actual action
   * 4. On error: rollback and notify
   * 5. On success: real data will arrive via SSE
   */
  const executeWithOptimism = useCallback(
    async (
      action: Action,
      nodeId: string,
      context: ActionContext
    ): Promise<ActionResult> => {
      // Get current store state
      const store = storeRef.current();

      // 1. Save current state for rollback
      const currentSignals = store.nodeSignals[nodeId];
      const rollbackState: RollbackState = {
        signals: currentSignals ? { ...currentSignals } : undefined,
      };

      // 2. Get optimistic updates
      const optimisticUpdate = getOptimisticUpdate(action, currentSignals);

      // 3. Mark action as pending
      setPendingActions((prev) => {
        const next = new Map(prev);
        next.set(nodeId, action);
        return next;
      });

      // 4. Apply optimistic update immediately
      if (optimisticUpdate.signals) {
        setNodeSignals(nodeId, optimisticUpdate.signals);
      }

      try {
        // 5. Execute the actual action
        const result = await executeAction(action, context);

        if (!result.success) {
          // Action returned failure - rollback
          throw new Error(result.message);
        }

        // 6. On success: record the action and notify
        recordAction(action);

        // Apply any additional optimistic updates from the result
        // (the server result may have more specific updates)
        if (result.optimisticUpdate) {
          setNodeSignals(nodeId, result.optimisticUpdate);
        }

        onSuccess?.(action, result);

        return result;
      } catch (error) {
        // 7. On error: rollback
        if (rollbackState.signals) {
          // Restore previous signals
          setNodeSignals(nodeId, rollbackState.signals);
        }

        // Notify error handler
        const errorObj =
          error instanceof Error ? error : new Error(String(error));
        onError?.(action, errorObj);

        return {
          success: false,
          message: errorObj.message,
        };
      } finally {
        // 8. Remove from pending actions
        setPendingActions((prev) => {
          const next = new Map(prev);
          next.delete(nodeId);
          return next;
        });
      }
    },
    [setNodeSignals, getNodeSignals, recordAction, onError, onSuccess]
  );

  /**
   * Check if a node has a pending action.
   */
  const isPending = useCallback(
    (nodeId: string): boolean => {
      return pendingActions.has(nodeId);
    },
    [pendingActions]
  );

  return {
    executeWithOptimism,
    pendingActions,
    isPending,
  };
}

// -----------------------------------------------------------------------------
// Convenience Hooks
// -----------------------------------------------------------------------------

/**
 * Pre-configured hook that logs errors to console.
 * For production, wire up your toast/notification system.
 */
export function useOptimisticSignalsWithLogging(): UseOptimisticSignalsResult {
  return useOptimisticSignals({
    onError: (action, error) => {
      console.error(
        `[OptimisticSignals] Action ${action.type} on ${action.targetId} failed:`,
        error.message
      );
    },
    onSuccess: (action, result) => {
      console.debug(
        `[OptimisticSignals] Action ${action.type} succeeded:`,
        result.message
      );
    },
  });
}

export default useOptimisticSignals;
