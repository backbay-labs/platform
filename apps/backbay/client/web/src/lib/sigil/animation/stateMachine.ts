/**
 * Sigil State Machine
 *
 * Manages valid mode transitions for sigil animations.
 * Based on the cod3x lifecycle: idle → routing → dispatch → speculate/single → voting → gating → commit/error
 */

import type { SigilMode } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// State Graph
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Valid transitions from each mode.
 * Any mode can transition to 'error'.
 * 'error' and 'commit' can only go back to 'idle'.
 */
const VALID_TRANSITIONS: Record<SigilMode, SigilMode[]> = {
  idle: ['routing', 'error'],
  routing: ['dispatch', 'idle', 'error'],
  dispatch: ['speculate', 'voting', 'idle', 'error'], // voting for single-agent path
  speculate: ['voting', 'idle', 'error'],
  voting: ['gating', 'idle', 'error'],
  gating: ['idle', 'error'], // commit is handled via idle with success state
  error: ['idle'],
};

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Check if a transition from one mode to another is valid.
 */
export function isValidTransition(from: SigilMode, to: SigilMode): boolean {
  // Same mode is always valid (no-op)
  if (from === to) return true;

  // Any mode can go to error
  if (to === 'error') return true;

  return VALID_TRANSITIONS[from].includes(to);
}

/**
 * Get all valid next modes from a given mode.
 */
export function getValidNextModes(from: SigilMode): SigilMode[] {
  return VALID_TRANSITIONS[from];
}

// ─────────────────────────────────────────────────────────────────────────────
// State Machine
// ─────────────────────────────────────────────────────────────────────────────

export interface SigilStateMachineState {
  mode: SigilMode;
  previousMode: SigilMode | null;
  transitionInProgress: boolean;
  history: SigilMode[];
}

export type SigilStateMachineAction =
  | { type: 'TRANSITION'; to: SigilMode; force?: boolean }
  | { type: 'TRANSITION_COMPLETE' }
  | { type: 'RESET' };

export function createInitialState(mode: SigilMode = 'idle'): SigilStateMachineState {
  return {
    mode,
    previousMode: null,
    transitionInProgress: false,
    history: [mode],
  };
}

export function sigilStateMachineReducer(
  state: SigilStateMachineState,
  action: SigilStateMachineAction
): SigilStateMachineState {
  switch (action.type) {
    case 'TRANSITION': {
      const { to, force = false } = action;

      // No-op if same mode
      if (state.mode === to) return state;

      // Validate transition (unless forced)
      if (!force && !isValidTransition(state.mode, to)) {
        console.warn(
          `Invalid sigil transition: ${state.mode} → ${to}. Valid: ${VALID_TRANSITIONS[state.mode].join(', ')}`
        );
        return state;
      }

      return {
        ...state,
        previousMode: state.mode,
        mode: to,
        transitionInProgress: true,
        history: [...state.history.slice(-9), to], // Keep last 10
      };
    }

    case 'TRANSITION_COMPLETE': {
      return {
        ...state,
        transitionInProgress: false,
      };
    }

    case 'RESET': {
      return createInitialState();
    }

    default:
      return state;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// React Hook
// ─────────────────────────────────────────────────────────────────────────────

import { useReducer, useCallback, useMemo } from 'react';

export interface UseSigilStateMachineReturn {
  state: SigilStateMachineState;
  mode: SigilMode;
  previousMode: SigilMode | null;
  isTransitioning: boolean;
  transition: (to: SigilMode, force?: boolean) => boolean;
  completeTransition: () => void;
  reset: () => void;
  canTransitionTo: (to: SigilMode) => boolean;
  validNextModes: SigilMode[];
}

export function useSigilStateMachine(
  initialMode: SigilMode = 'idle'
): UseSigilStateMachineReturn {
  const [state, dispatch] = useReducer(
    sigilStateMachineReducer,
    initialMode,
    createInitialState
  );

  const transition = useCallback((to: SigilMode, force = false): boolean => {
    if (!force && !isValidTransition(state.mode, to)) {
      return false;
    }
    dispatch({ type: 'TRANSITION', to, force });
    return true;
  }, [state.mode]);

  const completeTransition = useCallback(() => {
    dispatch({ type: 'TRANSITION_COMPLETE' });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: 'RESET' });
  }, []);

  const canTransitionTo = useCallback(
    (to: SigilMode) => isValidTransition(state.mode, to),
    [state.mode]
  );

  const validNextModes = useMemo(
    () => getValidNextModes(state.mode),
    [state.mode]
  );

  return {
    state,
    mode: state.mode,
    previousMode: state.previousMode,
    isTransitioning: state.transitionInProgress,
    transition,
    completeTransition,
    reset,
    canTransitionTo,
    validNextModes,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Telemetry Mapping
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps cod3x kernel status to sigil modes.
 * Use this to drive sigil animation from real telemetry.
 */
export type Cod3xStatus =
  | 'idle'
  | 'selecting'
  | 'dispatching'
  | 'running'
  | 'speculating'
  | 'voting'
  | 'gating'
  | 'committing'
  | 'error'
  | 'blocked';

export function mapCod3xStatusToMode(status: Cod3xStatus): SigilMode {
  switch (status) {
    case 'idle':
      return 'idle';
    case 'selecting':
    case 'dispatching':
      return 'routing';
    case 'running':
      return 'dispatch';
    case 'speculating':
      return 'speculate';
    case 'voting':
      return 'voting';
    case 'gating':
    case 'committing':
      return 'gating';
    case 'error':
    case 'blocked':
      return 'error';
    default:
      return 'idle';
  }
}
