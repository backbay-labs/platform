'use client';

/**
 * useJobs - Hook for managing jobs with real-time updates.
 *
 * Fetches initial jobs and subscribes to SSE for live updates.
 * Provides optimistic update methods for creating/updating/deleting jobs.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { jobsApi, type Job, type JobStatus, type CreateJobInput, type UpdateJobInput, type JobStreamEvent } from '@/lib/api/jobs';

export interface UseJobsOptions {
  /** Enable SSE subscription for real-time updates */
  realtime?: boolean;
  /** Filter by status */
  status?: JobStatus;
  /** Filter by type */
  type?: string;
  /** Whether to enable the hook */
  enabled?: boolean;
}

export interface UseJobsResult {
  /** Current list of jobs */
  jobs: Job[];
  /** Loading state for initial fetch */
  isLoading: boolean;
  /** Error from fetch or SSE */
  error: Error | null;
  /** Whether SSE is connected */
  isConnected: boolean;
  /** Create a new job (optimistic) */
  createJob: (input: CreateJobInput) => Promise<Job>;
  /** Update an existing job (optimistic) */
  updateJob: (id: string, input: UpdateJobInput) => Promise<Job>;
  /** Delete a job (optimistic) */
  deleteJob: (id: string) => Promise<void>;
  /** Manually refetch jobs */
  refetch: () => Promise<void>;
  /** Start demo simulation */
  startSimulation: () => Promise<void>;
}

export function useJobs(options: UseJobsOptions = {}): UseJobsResult {
  const { realtime = true, status, type, enabled = true } = options;

  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const unsubscribeRef = useRef<(() => void) | null>(null);

  // Fetch jobs
  const fetchJobs = useCallback(async () => {
    if (!enabled) return;
    try {
      setIsLoading(true);
      setError(null);
      const data = await jobsApi.listJobs({ status, type });
      setJobs(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch jobs'));
    } finally {
      setIsLoading(false);
    }
  }, [enabled, status, type]);

  // Handle SSE events
  const handleEvent = useCallback((event: JobStreamEvent) => {
    if (event.type === 'connected') {
      setIsConnected(true);
      // Use jobs from connected event as initial state
      setJobs(event.jobs);
      setIsLoading(false);
      return;
    }

    setJobs((prev) => {
      switch (event.type) {
        case 'job:created':
          // Add new job at the beginning
          return [event.job, ...prev.filter((j) => j.id !== event.job.id)];

        case 'job:updated':
          // Update existing job
          return prev.map((j) => (j.id === event.job.id ? event.job : j));

        case 'job:deleted':
          // Remove job
          return prev.filter((j) => j.id !== event.job.id);

        default:
          return prev;
      }
    });
  }, []);

  // Handle SSE errors
  const handleError = useCallback(() => {
    setIsConnected(false);
    // EventSource will auto-retry, so we don't set error here
  }, []);

  // Subscribe to SSE
  useEffect(() => {
    if (!enabled) return;

    if (realtime) {
      // Use SSE - it provides initial jobs in connected event
      unsubscribeRef.current = jobsApi.subscribeToJobEvents(handleEvent, handleError);
    } else {
      // Fallback to REST polling
      fetchJobs();
    }

    return () => {
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      setIsConnected(false);
    };
  }, [enabled, realtime, handleEvent, handleError, fetchJobs]);

  // Create job with optimistic update
  const createJob = useCallback(async (input: CreateJobInput): Promise<Job> => {
    const tempId = `temp-${Date.now()}`;
    const now = new Date().toISOString();
    const optimisticJob: Job = {
      id: tempId,
      status: input.status ?? 'queued',
      type: input.type,
      name: input.name,
      createdAt: now,
      updatedAt: now,
      metadata: input.metadata,
    };

    // Optimistic add
    setJobs((prev) => [optimisticJob, ...prev]);

    try {
      const job = await jobsApi.createJob(input);
      // Replace temp with real job
      setJobs((prev) => prev.map((j) => (j.id === tempId ? job : j)));
      return job;
    } catch (err) {
      // Rollback on error
      setJobs((prev) => prev.filter((j) => j.id !== tempId));
      throw err;
    }
  }, []);

  // Update job with optimistic update
  const updateJob = useCallback(async (id: string, input: UpdateJobInput): Promise<Job> => {
    let previousJob: Job | undefined;

    // Optimistic update
    setJobs((prev) => {
      previousJob = prev.find((j) => j.id === id);
      return prev.map((j) =>
        j.id === id
          ? { ...j, ...input, updatedAt: new Date().toISOString() }
          : j
      );
    });

    try {
      const job = await jobsApi.updateJob(id, input);
      // Replace with server response
      setJobs((prev) => prev.map((j) => (j.id === id ? job : j)));
      return job;
    } catch (err) {
      // Rollback on error
      if (previousJob) {
        setJobs((prev) => prev.map((j) => (j.id === id ? previousJob! : j)));
      }
      throw err;
    }
  }, []);

  // Delete job with optimistic update
  const deleteJob = useCallback(async (id: string): Promise<void> => {
    let deletedJob: Job | undefined;

    // Optimistic delete
    setJobs((prev) => {
      deletedJob = prev.find((j) => j.id === id);
      return prev.filter((j) => j.id !== id);
    });

    try {
      await jobsApi.deleteJob(id);
    } catch (err) {
      // Rollback on error
      if (deletedJob) {
        setJobs((prev) => [deletedJob!, ...prev]);
      }
      throw err;
    }
  }, []);

  // Start simulation
  const startSimulation = useCallback(async (): Promise<void> => {
    await jobsApi.startSimulation();
  }, []);

  return {
    jobs,
    isLoading,
    error,
    isConnected,
    createJob,
    updateJob,
    deleteJob,
    refetch: fetchJobs,
    startSimulation,
  };
}
