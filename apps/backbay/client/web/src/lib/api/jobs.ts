/**
 * Jobs API client with REST and SSE support.
 */

import { get, post, patch, del, getAuthToken } from './client';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type JobStatus = 'queued' | 'running' | 'completed' | 'blocked' | 'quarantine';

export interface Job {
  id: string;
  status: JobStatus;
  type: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  progress?: number;
  metadata?: Record<string, unknown>;
}

export interface CreateJobInput {
  type: string;
  name: string;
  status?: JobStatus;
  metadata?: Record<string, unknown>;
}

export interface UpdateJobInput {
  status?: JobStatus;
  name?: string;
  progress?: number;
  metadata?: Record<string, unknown>;
}

export type JobEventType = 'job:created' | 'job:updated' | 'job:deleted';

export interface JobEvent {
  type: JobEventType;
  job: Job;
  previousStatus?: JobStatus;
}

export type JobStreamEvent =
  | { type: 'connected'; jobs: Job[] }
  | JobEvent;

// -----------------------------------------------------------------------------
// REST API
// -----------------------------------------------------------------------------

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const jobsApi = {
  /**
   * List all jobs with optional filtering.
   */
  async listJobs(params?: {
    status?: JobStatus;
    type?: string;
    limit?: number;
    offset?: number;
  }): Promise<Job[]> {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set('status', params.status);
    if (params?.type) searchParams.set('type', params.type);
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.offset) searchParams.set('offset', String(params.offset));
    const query = searchParams.toString();
    return get<Job[]>(`/jobs${query ? `?${query}` : ''}`);
  },

  /**
   * Get a single job by ID.
   */
  async getJob(id: string): Promise<Job> {
    return get<Job>(`/jobs/${id}`);
  },

  /**
   * Create a new job.
   */
  async createJob(input: CreateJobInput): Promise<Job> {
    return post<Job>('/jobs', input);
  },

  /**
   * Update an existing job.
   */
  async updateJob(id: string, input: UpdateJobInput): Promise<Job> {
    return patch<Job>(`/jobs/${id}`, input);
  },

  /**
   * Delete a job.
   */
  async deleteJob(id: string): Promise<void> {
    await del<{ deleted: boolean }>(`/jobs/${id}`);
  },

  /**
   * Start the demo progress simulation on the server.
   */
  async startSimulation(): Promise<void> {
    await post<{ message: string }>('/jobs/simulate');
  },

  // ---------------------------------------------------------------------------
  // SSE Subscription
  // ---------------------------------------------------------------------------

  /**
   * Subscribe to job events via SSE.
   * Returns a cleanup function to close the connection.
   */
  subscribeToJobEvents(
    onEvent: (event: JobStreamEvent) => void,
    onError?: (error: Event) => void
  ): () => void {
    const url = new URL('/api/v1/jobs/stream', API_BASE);
    const authToken = getAuthToken();
    if (authToken) {
      url.searchParams.set('access_token', authToken);
    }

    const source = new EventSource(url.toString(), { withCredentials: true });

    // Handle initial connection with jobs list
    source.addEventListener('connected', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { jobs: Job[] };
        onEvent({ type: 'connected', jobs: data.jobs });
      } catch (err) {
        console.error('Failed to parse connected event:', err);
      }
    });

    // Handle job:created events
    source.addEventListener('job:created', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as JobEvent;
        onEvent(data);
      } catch (err) {
        console.error('Failed to parse job:created event:', err);
      }
    });

    // Handle job:updated events
    source.addEventListener('job:updated', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as JobEvent;
        onEvent(data);
      } catch (err) {
        console.error('Failed to parse job:updated event:', err);
      }
    });

    // Handle job:deleted events
    source.addEventListener('job:deleted', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as JobEvent;
        onEvent(data);
      } catch (err) {
        console.error('Failed to parse job:deleted event:', err);
      }
    });

    // Handle errors
    source.onerror = (err) => {
      onError?.(err);
      // EventSource will auto-retry
    };

    // Return cleanup function
    return () => {
      source.close();
    };
  },
};
