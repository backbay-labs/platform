/**
 * Workcell state hook - manages workcell state from IPC.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  type WorkcellState,
  getInitialState,
  onWorkcellStateChange,
  reportWindowState,
  type WindowStateReport,
} from '../ipc';

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

export interface UseWorkcellStateReturn {
  /** Workcell ID */
  workcellId: string;
  /** Path to workcell directory */
  workcellPath: string;
  /** Issue ID being worked on */
  issueId: string;
  /** Toolchain running the agent */
  toolchain: 'claude' | 'codex' | 'opencode' | 'crush';
  /** Current workcell status */
  status: 'running' | 'completed' | 'failed' | 'idle';
  /** Progress percentage (0-1) */
  progress?: number;
  /** Whether the agent is currently thinking */
  agentThinking?: boolean;
  /** Loading state */
  isLoading: boolean;
  /** Error state */
  error?: Error;
  /** Sync window state to Rust backend */
  syncWindowState: (state: WindowStateReport) => void;
}

// ═══════════════════════════════════════════════════════════════════════════
// Default state
// ═══════════════════════════════════════════════════════════════════════════

const defaultState: WorkcellState = {
  workcellId: 'wc-unknown',
  workcellPath: '/unknown',
  issueId: '0',
  toolchain: 'claude',
  status: 'idle',
  progress: 0,
  agentThinking: false,
};

// ═══════════════════════════════════════════════════════════════════════════
// Hook
// ═══════════════════════════════════════════════════════════════════════════

export function useWorkcellState(): UseWorkcellStateReturn {
  const [state, setState] = useState<WorkcellState>(
    window.__WORKCELL_CONFIG__ ?? defaultState
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | undefined>();

  // Load initial state
  useEffect(() => {
    let mounted = true;

    getInitialState()
      .then((initialState) => {
        if (mounted) {
          setState(initialState);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Subscribe to state changes
  useEffect(() => {
    const unsubscribe = onWorkcellStateChange((update) => {
      setState((prev) => ({ ...prev, ...update }));
    });
    return unsubscribe;
  }, []);

  // Sync window state callback
  const syncWindowState = useCallback((windowState: WindowStateReport) => {
    reportWindowState(windowState);
  }, []);

  return {
    ...state,
    isLoading,
    error,
    syncWindowState,
  };
}

/**
 * Get the agent accent color based on toolchain.
 */
export function getAgentAccentHue(toolchain: WorkcellState['toolchain']): number {
  switch (toolchain) {
    case 'claude':
      return 30; // Orange
    case 'codex':
      return 145; // Green
    case 'opencode':
      return 210; // Blue
    case 'crush':
      return 280; // Purple
    default:
      return 45; // Gold (default)
  }
}

/**
 * Get the agent display name.
 */
export function getAgentName(toolchain: WorkcellState['toolchain']): string {
  switch (toolchain) {
    case 'claude':
      return 'Claude';
    case 'codex':
      return 'Codex';
    case 'opencode':
      return 'OpenCode';
    case 'crush':
      return 'Crush';
    default:
      return 'Agent';
  }
}
