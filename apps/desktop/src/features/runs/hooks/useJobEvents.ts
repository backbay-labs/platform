/**
 * useJobEvents - Subscribe to job output and exit events
 */
import { useState, useEffect, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";

interface JobEventsState {
  outputs: Record<string, string>;
  exitCodes: Record<string, number | null | undefined>;
}

interface UseJobEventsReturn extends JobEventsState {
  getOutput: (runId: string) => string;
  getExitCode: (runId: string) => number | null | undefined;
  clearOutput: (runId: string) => void;
  initJob: (runId: string) => void;
}

export function useJobEvents(): UseJobEventsReturn {
  const [state, setState] = useState<JobEventsState>({
    outputs: {},
    exitCodes: {},
  });

  // Subscribe to job events
  useEffect(() => {
    const unlistenOutput = listen<{ run_id: string; data: string }>("job:output", (event) => {
      const { run_id, data } = event.payload;
      setState((prev) => ({
        ...prev,
        outputs: {
          ...prev.outputs,
          [run_id]: (prev.outputs[run_id] ?? "") + data,
        },
      }));
    });

    const unlistenExit = listen<{ run_id: string; exit_code: number | null }>(
      "job:exit",
      (event) => {
        const { run_id, exit_code } = event.payload;
        setState((prev) => ({
          ...prev,
          exitCodes: {
            ...prev.exitCodes,
            [run_id]: exit_code,
          },
        }));
      }
    );

    return () => {
      unlistenOutput.then((fn) => fn());
      unlistenExit.then((fn) => fn());
    };
  }, []);

  const getOutput = useCallback(
    (runId: string) => state.outputs[runId] ?? "",
    [state.outputs]
  );

  const getExitCode = useCallback(
    (runId: string) => state.exitCodes[runId],
    [state.exitCodes]
  );

  const clearOutput = useCallback((runId: string) => {
    setState((prev) => {
      const { [runId]: _, ...restOutputs } = prev.outputs;
      return { ...prev, outputs: restOutputs };
    });
  }, []);

  const initJob = useCallback((runId: string) => {
    setState((prev) => ({
      outputs: { ...prev.outputs, [runId]: "" },
      exitCodes: { ...prev.exitCodes, [runId]: null },
    }));
  }, []);

  return {
    ...state,
    getOutput,
    getExitCode,
    clearOutput,
    initJob,
  };
}
