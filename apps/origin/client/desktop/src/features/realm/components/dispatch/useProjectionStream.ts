/**
 * useProjectionStream - Hook for streaming dispatch output
 *
 * Simulates streaming output for development; will connect to kernel websocket
 * for real dispatch output in production.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type { DispatchStatus } from "../../types";

export interface ProjectionStreamState {
  /** Accumulated output text */
  output: string;
  /** Current dispatch status */
  status: DispatchStatus;
  /** Elapsed time in milliseconds since start */
  elapsedTime: number;
  /** Whether the stream is actively receiving data */
  isStreaming: boolean;
}

export interface UseProjectionStreamOptions {
  /** Initial task description for simulation */
  task?: string;
  /** Whether the stream is active */
  active?: boolean;
  /** Callback when stream completes */
  onComplete?: (output: string, status: DispatchStatus) => void;
}

/** Simulated output lines for demo purposes */
const SIMULATED_LINES = [
  "Initializing workspace...",
  "Loading context from .cyntra/config.yaml",
  "Analyzing task requirements...",
  "",
  "Working on: {task}",
  "",
  "Reading project structure...",
  "  - apps/desktop/",
  "  - kernel/",
  "  - fab/",
  "",
  "Searching for relevant files...",
  "  Found: 12 matching patterns",
  "",
  "Analyzing dependencies...",
  "  TypeScript: 4.9.5",
  "  React: 18.2.0",
  "  Three.js: 0.157.0",
  "",
  "Generating implementation plan...",
  "  Step 1: Create base component",
  "  Step 2: Add styling",
  "  Step 3: Wire up state",
  "  Step 4: Test integration",
  "",
  "Implementing changes...",
  "  [+] Created WorkProjection.tsx",
  "  [+] Created ProjectionContent.tsx",
  "  [+] Added CSS styles",
  "",
  "Running type checks...",
  "  tsc --noEmit: PASS",
  "",
  "Running linter...",
  "  eslint: PASS",
  "",
  "All checks passed.",
  "Task completed successfully.",
];

/**
 * Hook to manage streaming output for work projections.
 * Currently simulates streaming; will connect to kernel websocket.
 */
export function useProjectionStream({
  task = "Processing...",
  active = true,
  onComplete,
}: UseProjectionStreamOptions = {}): ProjectionStreamState {
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<DispatchStatus>("running");
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);

  const lineIndexRef = useRef(0);
  const startTimeRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Reset state when active changes
  useEffect(() => {
    if (active) {
      setOutput("");
      setStatus("running");
      setElapsedTime(0);
      setIsStreaming(true);
      lineIndexRef.current = 0;
      startTimeRef.current = Date.now();
    } else {
      setIsStreaming(false);
    }
  }, [active]);

  // Elapsed time counter
  useEffect(() => {
    if (!active || status !== "running") {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      if (startTimeRef.current) {
        setElapsedTime(Date.now() - startTimeRef.current);
      }
    }, 100);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active, status]);

  // Simulate streaming output
  useEffect(() => {
    if (!active || status !== "running") {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    // Variable interval for more natural feeling
    const scheduleNextLine = () => {
      const baseDelay = 80;
      const variance = Math.random() * 120;
      const delay = baseDelay + variance;

      intervalRef.current = setTimeout(() => {
        if (lineIndexRef.current < SIMULATED_LINES.length) {
          const line = SIMULATED_LINES[lineIndexRef.current].replace("{task}", task);
          setOutput((prev) => (prev ? `${prev}\n${line}` : line));
          lineIndexRef.current += 1;
          scheduleNextLine();
        } else {
          // Simulation complete
          setIsStreaming(false);
          setStatus("completed");
          onComplete?.(output, "completed");
        }
      }, delay);
    };

    scheduleNextLine();

    return () => {
      if (intervalRef.current) {
        clearTimeout(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [active, status, task, onComplete, output]);

  return {
    output,
    status,
    elapsedTime,
    isStreaming,
  };
}

export default useProjectionStream;
