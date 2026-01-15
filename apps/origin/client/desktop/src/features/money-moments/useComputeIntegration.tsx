/**
 * useComputeIntegration - Bridges Compute Job events to Money Moments
 *
 * Watches for compute job state changes and dispatches corresponding
 * Money Moments for energy streams (job start) and particle bursts (job complete).
 */

import { useEffect, useRef } from "react";
import { useComputeSafe } from "../compute/ComputeContext";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";
import type { ComputeJobStartedMoment, ComputeJobCompletedMoment } from "./types";

interface TrackedJob {
  id: string;
  status: string;
  startedAt?: string;
}

export function useComputeIntegration() {
  const computeContext = useComputeSafe();
  const momentsContext = useMoneyMomentsSafe();

  // Safe accessors
  const computeState = computeContext?.state ?? null;
  const dispatchMoment = momentsContext?.dispatchMoment;
  const momentsState = momentsContext?.state ?? null;

  // Track previous job states
  const trackedJobsRef = useRef<Map<string, TrackedJob>>(new Map());
  const initializedRef = useRef(false);

  // Watch for job state changes
  useEffect(() => {
    // Skip if contexts not available
    if (!computeState || !dispatchMoment) return;

    const jobs = computeState.jobs;

    // Skip first render to avoid triggering on initial load
    if (!initializedRef.current) {
      // Initialize tracking state
      for (const job of jobs) {
        trackedJobsRef.current.set(job.id, {
          id: job.id,
          status: job.status,
          startedAt: job.startedAt,
        });
      }
      initializedRef.current = true;
      return;
    }

    // Check for job status changes
    for (const job of jobs) {
      const tracked = trackedJobsRef.current.get(job.id);

      if (!tracked) {
        // New job
        trackedJobsRef.current.set(job.id, {
          id: job.id,
          status: job.status,
          startedAt: job.startedAt,
        });

        // If job is already running, dispatch start event
        if (job.status === "running") {
          dispatchMoment({
            type: "compute_job_started",
            jobId: job.id,
            jobType: job.jobType,
            estimatedMinutes: 5, // Default estimate
          } as ComputeJobStartedMoment);
        }
        continue;
      }

      // Check for job started (queued/routing -> running)
      if (
        tracked.status !== "running" &&
        job.status === "running"
      ) {
        dispatchMoment({
          type: "compute_job_started",
          jobId: job.id,
          jobType: job.jobType,
          estimatedMinutes: 5, // Default estimate
        } as ComputeJobStartedMoment);
      }

      // Check for job completed (running -> completed)
      // Note: JobStatus doesn't include "succeeded", only "completed"
      if (
        tracked.status === "running" &&
        job.status !== "running" &&
        job.status !== "failed" &&
        job.status !== "cancelled"
      ) {
        const durationMs = job.completedAt && job.startedAt
          ? new Date(job.completedAt).getTime() - new Date(job.startedAt).getTime()
          : 0;
        const durationMinutes = Math.ceil(durationMs / 60000);

        dispatchMoment({
          type: "compute_job_completed",
          jobId: job.id,
          jobType: job.jobType,
          durationMinutes,
          costCents: job.costUserCents || 0,
        } as ComputeJobCompletedMoment);
      }

      // Update tracked state
      trackedJobsRef.current.set(job.id, {
        id: job.id,
        status: job.status,
        startedAt: job.startedAt,
      });
    }

    // Clean up old tracked jobs (keep last 50)
    if (trackedJobsRef.current.size > 100) {
      const entries = Array.from(trackedJobsRef.current.entries());
      trackedJobsRef.current = new Map(entries.slice(-50));
    }
  }, [computeState, dispatchMoment]);

  return {
    runningJobs: computeState?.jobs.filter((j) => j.status === "running").length ?? 0,
    totalComputeJobs: momentsState?.stats.totalComputeJobs ?? 0,
  };
}
