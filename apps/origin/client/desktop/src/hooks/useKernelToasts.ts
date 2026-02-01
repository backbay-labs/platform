/**
 * useKernelToasts - Toast notifications for kernel job events
 *
 * Listens to kernel events and shows toast notifications for:
 * - Job/issue completion
 * - Job/issue failures
 * - Workcell creation (speculation started)
 * - Critical errors
 */

import { useCallback, useRef } from "react";
import type { KernelEvent } from "@/types";
import { toast, toastSuccess, toastError } from "@/state/toastStore";

// =============================================================================
// Types
// =============================================================================

interface ToastConfig {
  /** Minimum time between toasts of same type (ms) */
  debounceMs?: number;
  /** Show toasts for workcell creation */
  showWorkcellCreated?: boolean;
  /** Show toasts for stage changes */
  showStageChanges?: boolean;
  /** Show toasts for critic results */
  showCriticResults?: boolean;
}

const DEFAULT_CONFIG: Required<ToastConfig> = {
  debounceMs: 1000,
  showWorkcellCreated: true,
  showStageChanges: false,
  showCriticResults: false,
};

// =============================================================================
// Helper functions
// =============================================================================

function extractIssueTitle(event: KernelEvent): string {
  if (!event.data || typeof event.data !== "object") return "Unknown issue";
  const data = event.data as Record<string, unknown>;
  if (typeof data.title === "string") return data.title;
  if (typeof data.issueTitle === "string") return data.issueTitle;
  if (event.issueId) return `Issue ${event.issueId.slice(0, 8)}`;
  return "Build";
}

function extractToolchain(event: KernelEvent): string {
  if (!event.data || typeof event.data !== "object") return "agent";
  const data = event.data as Record<string, unknown>;
  if (typeof data.toolchain === "string") return data.toolchain;
  return "agent";
}

function extractErrorMessage(event: KernelEvent): string {
  if (!event.data || typeof event.data !== "object") return "Unknown error";
  const data = event.data as Record<string, unknown>;
  if (typeof data.error === "string") return data.error;
  if (typeof data.reason === "string") return data.reason;
  if (typeof data.message === "string") return data.message;
  return "Build failed";
}

function extractFitness(event: KernelEvent): number | null {
  if (!event.data || typeof event.data !== "object") return null;
  const data = event.data as Record<string, unknown>;
  if (typeof data.fitness === "number") return data.fitness;
  return null;
}

function extractStageName(eventType: string): string {
  const stage = eventType.replace("fab.stage.", "");
  const stageNames: Record<string, string> = {
    concept: "Concept",
    geometry: "Geometry",
    texture: "Texturing",
    render: "Rendering",
    export: "Exporting",
    bake: "Baking",
    prepare: "Preparing",
  };
  return stageNames[stage] ?? stage;
}

// =============================================================================
// Hook
// =============================================================================

/**
 * Hook that processes kernel events and shows toast notifications.
 *
 * Returns a callback to be passed to useKernelEventStream.
 *
 * @example
 * ```tsx
 * const handleKernelEvents = useKernelToasts();
 * useKernelEventStream(projectRoot, handleKernelEvents);
 * ```
 */
export function useKernelToasts(config: ToastConfig = {}) {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };
  const lastToastTimeRef = useRef<Record<string, number>>({});

  const shouldShowToast = useCallback(
    (key: string): boolean => {
      const now = Date.now();
      const lastTime = lastToastTimeRef.current[key] ?? 0;
      if (now - lastTime < mergedConfig.debounceMs) {
        return false;
      }
      lastToastTimeRef.current[key] = now;
      return true;
    },
    [mergedConfig.debounceMs]
  );

  const handleEvents = useCallback(
    (events: KernelEvent[]) => {
      for (const event of events) {
        // Issue completed - success toast
        if (event.type === "issue.completed") {
          if (shouldShowToast(`completed-${event.issueId}`)) {
            const title = extractIssueTitle(event);
            toastSuccess(`${title} completed successfully`, "Build Complete");
          }
          continue;
        }

        // Issue failed - error toast
        if (event.type === "issue.failed") {
          if (shouldShowToast(`failed-${event.issueId}`)) {
            const title = extractIssueTitle(event);
            const error = extractErrorMessage(event);
            toastError(`${title}: ${error}`, "Build Failed");
          }
          continue;
        }

        // Workcell created - info toast (optional)
        if (event.type === "workcell.created" && mergedConfig.showWorkcellCreated) {
          if (shouldShowToast(`workcell-${event.workcellId}`)) {
            const toolchain = extractToolchain(event);
            toast(`${toolchain} agent started`, "info");
          }
          continue;
        }

        // Critic result - info toast (optional)
        if (event.type === "fab.critic.result" && mergedConfig.showCriticResults) {
          const fitness = extractFitness(event);
          if (fitness !== null && shouldShowToast(`critic-${event.workcellId}`)) {
            const fitnessPercent = Math.round(fitness * 100);
            toast(`Critic score: ${fitnessPercent}%`, "info");
          }
          continue;
        }

        // Stage changes - info toast (optional)
        if (event.type.startsWith("fab.stage.") && mergedConfig.showStageChanges) {
          if (shouldShowToast(`stage-${event.type}`)) {
            const stageName = extractStageName(event.type);
            toast(`Stage: ${stageName}`, "info");
          }
          continue;
        }

        // Telemetry errors
        if (event.type === "telemetry.error") {
          if (shouldShowToast(`telemetry-error-${event.workcellId}`)) {
            const error = extractErrorMessage(event);
            toastError(error, "Agent Error");
          }
          continue;
        }

        // Kernel errors
        if (event.type === "kernel.error" || event.type === "error") {
          if (shouldShowToast(`kernel-error`)) {
            const error = extractErrorMessage(event);
            toastError(error, "Kernel Error");
          }
          continue;
        }

        // Iteration complete - mission toast
        if (event.type === "fab.iteration.complete") {
          if (shouldShowToast("iteration-complete")) {
            toast("Generation complete, evaluating results...", "mission");
          }
          continue;
        }

        // Vote complete - success for winner
        if (event.type === "speculation.vote.complete") {
          if (shouldShowToast("vote-complete")) {
            const toolchain = extractToolchain(event);
            toastSuccess(`${toolchain} agent won the vote`, "Speculation Complete");
          }
          continue;
        }
      }
    },
    [shouldShowToast, mergedConfig.showWorkcellCreated, mergedConfig.showCriticResults, mergedConfig.showStageChanges]
  );

  return handleEvents;
}

export default useKernelToasts;
