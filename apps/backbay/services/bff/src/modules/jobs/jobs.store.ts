/**
 * In-memory job store with event emitter for SSE.
 *
 * Jobs are stored in memory and reset on server restart.
 * For demo/visualization purposes - not persistent.
 */

import { randomUUID } from "crypto";
import type { Job, JobEvent, JobStatus, CreateJobInput, UpdateJobInput } from "./jobs.dto";

// -----------------------------------------------------------------------------
// Event Emitter
// -----------------------------------------------------------------------------

type JobEventListener = (event: JobEvent) => void;

const listeners = new Set<JobEventListener>();

function emit(event: JobEvent): void {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribe(listener: JobEventListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// -----------------------------------------------------------------------------
// In-Memory Store
// -----------------------------------------------------------------------------

const jobs = new Map<string, Job>();

// Seed with some initial jobs for demo
function seedJobs(): void {
  const now = new Date().toISOString();
  const demoJobs: Job[] = [
    { id: "job-1", status: "running", type: "build", name: "Build main branch", createdAt: now, updatedAt: now, progress: 45 },
    { id: "job-2", status: "running", type: "test", name: "Integration tests", createdAt: now, updatedAt: now, progress: 72 },
    { id: "job-3", status: "queued", type: "deploy", name: "Deploy to staging", createdAt: now, updatedAt: now },
    { id: "job-4", status: "queued", type: "analyze", name: "Code analysis", createdAt: now, updatedAt: now },
    { id: "job-5", status: "completed", type: "build", name: "Build feature-x", createdAt: now, updatedAt: now },
    { id: "job-6", status: "completed", type: "test", name: "Unit tests", createdAt: now, updatedAt: now },
    { id: "job-7", status: "blocked", type: "deploy", name: "Deploy to prod", createdAt: now, updatedAt: now },
    { id: "job-8", status: "quarantine", type: "test", name: "Flaky test suite", createdAt: now, updatedAt: now },
  ];

  demoJobs.forEach((job) => jobs.set(job.id, job));
}

// Initialize on module load
seedJobs();

// -----------------------------------------------------------------------------
// CRUD Operations
// -----------------------------------------------------------------------------

export function listJobs(options?: {
  status?: JobStatus;
  type?: string;
  limit?: number;
  offset?: number;
}): Job[] {
  let result = Array.from(jobs.values());

  if (options?.status) {
    result = result.filter((j) => j.status === options.status);
  }
  if (options?.type) {
    result = result.filter((j) => j.type === options.type);
  }

  // Sort by updatedAt descending
  result.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const offset = options?.offset ?? 0;
  const limit = options?.limit ?? 50;
  return result.slice(offset, offset + limit);
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export function createJob(input: CreateJobInput): Job {
  const now = new Date().toISOString();
  const job: Job = {
    id: randomUUID(),
    status: input.status ?? "queued",
    type: input.type,
    name: input.name,
    createdAt: now,
    updatedAt: now,
    metadata: input.metadata,
  };

  jobs.set(job.id, job);

  emit({ type: "job:created", job });

  return job;
}

export function updateJob(id: string, input: UpdateJobInput): Job | undefined {
  const existing = jobs.get(id);
  if (!existing) return undefined;

  const previousStatus = existing.status;
  const now = new Date().toISOString();

  const updated: Job = {
    ...existing,
    ...input,
    updatedAt: now,
  };

  jobs.set(id, updated);

  emit({
    type: "job:updated",
    job: updated,
    previousStatus: input.status && input.status !== previousStatus ? previousStatus : undefined,
  });

  return updated;
}

export function deleteJob(id: string): boolean {
  const existing = jobs.get(id);
  if (!existing) return false;

  jobs.delete(id);

  emit({ type: "job:deleted", job: existing });

  return true;
}

// -----------------------------------------------------------------------------
// Demo Helpers
// -----------------------------------------------------------------------------

/**
 * Simulate job progress updates for demo purposes.
 * Call this to start automatic progress simulation.
 */
export function startProgressSimulation(intervalMs = 2000): () => void {
  const interval = setInterval(() => {
    const runningJobs = Array.from(jobs.values()).filter((j) => j.status === "running");

    runningJobs.forEach((job) => {
      const currentProgress = job.progress ?? 0;
      if (currentProgress < 100) {
        const newProgress = Math.min(100, currentProgress + Math.floor(Math.random() * 15) + 5);
        updateJob(job.id, {
          progress: newProgress,
          status: newProgress >= 100 ? "completed" : "running",
        });
      }
    });
  }, intervalMs);

  return () => clearInterval(interval);
}
