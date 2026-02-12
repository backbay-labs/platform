"use client";

/**
 * Mission Run Loader Hook
 * Loads mission definitions and manages run lifecycle
 */

import { useCallback, useEffect, useState } from "react";
import type { MissionDefinition, MissionRunId } from "@/compat/oos-stubs";
import {
  resolveMissionDefinition,
  type DefinitionSource,
  type ResolutionError,
} from "./adapters/resolveMissionDefinition";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type LoadState = "idle" | "loading" | "ready" | "error";

export interface MissionRunLoaderState {
  loadState: LoadState;
  definition: MissionDefinition | null;
  runId: MissionRunId | null;
  source: DefinitionSource | null;
  sourceId: string | null;
  error: ResolutionError | null;
}

export interface UseMissionRunLoaderOptions {
  /** The mission ID to load (definition ID or BFF StudyPlan ID) */
  missionId: string;
  /** Optional existing run ID to restore */
  existingRunId?: MissionRunId;
  /** Whether to auto-load on mount (default: true) */
  autoLoad?: boolean;
}

export interface UseMissionRunLoaderResult extends MissionRunLoaderState {
  /** Manually trigger loading */
  load: () => Promise<void>;
  /** Reset the loader state */
  reset: () => void;
  /** Whether the loader is ready to render the shell */
  isReady: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Run ID Generation
// ─────────────────────────────────────────────────────────────────────────────

const LAST_RUN_ID_PREFIX = "glia:lastRunIdForMission:";

/**
 * Generate a new run ID
 */
function generateRunId(): MissionRunId {
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function readLastRunId(missionId: string): MissionRunId | null {
  try {
    const raw = window.localStorage.getItem(`${LAST_RUN_ID_PREFIX}${missionId}`);
    if (!raw) return null;
    return raw as MissionRunId;
  } catch {
    return null;
  }
}

function writeLastRunId(missionId: string, runId: MissionRunId) {
  try {
    window.localStorage.setItem(`${LAST_RUN_ID_PREFIX}${missionId}`, runId);
  } catch {
    // Ignore storage errors in v0.
  }
}

/**
 * Parse run context from route param
 * Supports: run_xxx, mission-xxx, definition-id, uuid
 */
function parseRouteParam(param: string): { 
  type: "run" | "definition"; 
  id: string;
} {
  // Already a run ID
  if (param.startsWith("run_")) {
    return { type: "run", id: param };
  }
  
  // Definition ID or BFF ID
  return { type: "definition", id: param };
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook Implementation
// ─────────────────────────────────────────────────────────────────────────────

export function useMissionRunLoader(
  options: UseMissionRunLoaderOptions
): UseMissionRunLoaderResult {
  const { missionId, existingRunId, autoLoad = true } = options;

  const [state, setState] = useState<MissionRunLoaderState>({
    loadState: "idle",
    definition: null,
    runId: existingRunId ?? null,
    source: null,
    sourceId: null,
    error: null,
  });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loadState: "loading", error: null }));

    try {
      const parsed = parseRouteParam(missionId);
      
      // Resolve the definition
      const result = await resolveMissionDefinition(
        parsed.type === "definition" ? parsed.id : missionId
      );

      if (!result.success) {
        setState({
          loadState: "error",
          definition: null,
          runId: null,
          source: null,
          sourceId: null,
          error: result.error,
        });
        return;
      }

      // Generate or use existing run ID
      const storedRunId =
        !existingRunId && parsed.type === "definition"
          ? readLastRunId(parsed.id)
          : null;
      const runId =
        existingRunId ??
        storedRunId ??
        (parsed.type === "run" ? parsed.id : generateRunId());

      if (parsed.type === "definition") {
        writeLastRunId(parsed.id, runId);
      }

      setState({
        loadState: "ready",
        definition: result.data.definition,
        runId,
        source: result.data.source,
        sourceId: result.data.sourceId,
        error: null,
      });
    } catch (err) {
      setState({
        loadState: "error",
        definition: null,
        runId: null,
        source: null,
        sourceId: null,
        error: {
          type: "fetch_error",
          message: err instanceof Error ? err.message : "Unknown error",
          sourceId: missionId,
        },
      });
    }
  }, [missionId, existingRunId]);

  const reset = useCallback(() => {
    setState({
      loadState: "idle",
      definition: null,
      runId: existingRunId ?? null,
      source: null,
      sourceId: null,
      error: null,
    });
  }, [existingRunId]);

  useEffect(() => {
    if (!autoLoad) return;
    load();
  }, [autoLoad, load]);

  return {
    ...state,
    load,
    reset,
    isReady: state.loadState === "ready" && state.definition !== null,
  };
}
