import { get, post, getAuthToken } from './client';
import type { AgentRun } from '../../components/apps/Canon/types';

type RunStatus = AgentRun['status'];

export interface CreatorRun {
  id: string;
  project_id: string;
  toolchain: string;
  status: RunStatus;
  agent_id: string;
  agent_name: string;
  prompt: string | null;
  parameters: Record<string, unknown> | null;
  access_scope: 'artifact' | 'project' | 'workspace';
  cost_usd: number;
  receipt_hash: string | null;
  bundle_uri: string | null;
  verdict: {
    passed: boolean;
    gate_id?: string;
    scores?: Record<string, unknown>;
    threshold?: number;
  } | null;
  input_artifact_ids: string[];
  output_artifact_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface RunOutputArtifact {
  id: string;
  project_id: string;
  name: string;
  type: string;
  mime_type: string;
  storage_uri: string;
  size_bytes: number;
  sha256: string;
  version: number;
  parent_id: string | null;
  creator_type: string;
  creator_id: string;
  creator_name: string;
  run_id: string | null;
  mintable: boolean;
  minted_listing_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface RunOutputResponse {
  run_id: string;
  artifacts: RunOutputArtifact[];
  preview: string | null;
}

export type RunEventPayload =
  | { type: 'connected'; run_id: string }
  | { type: 'status'; status: RunStatus }
  | { type: 'completed'; run: CreatorRun }
  | { type: 'failed'; error?: string }
  | { type: 'cancelled' };

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function computeLatencyMs(run: CreatorRun): number | undefined {
  if (run.status !== 'completed' && run.status !== 'failed' && run.status !== 'cancelled') {
    return undefined;
  }
  const started = Date.parse(run.created_at);
  const finished = Date.parse(run.updated_at);
  if (Number.isNaN(started) || Number.isNaN(finished)) return undefined;
  return Math.max(0, finished - started);
}

export function toAgentRun(run: CreatorRun): AgentRun {
  const tokenCount = run.parameters && typeof run.parameters['token_count'] === 'number'
    ? (run.parameters['token_count'] as number)
    : undefined;
  return {
    id: run.id,
    agent_id: run.agent_id,
    agent_name: run.agent_name,
    status: run.status,
    prompt: run.prompt ?? '',
    toolchain: run.toolchain,
    started_at: run.created_at,
    completed_at: run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled'
      ? run.updated_at
      : null,
    output_preview: null,
    cost_usd: run.cost_usd ?? 0,
    latency_ms: computeLatencyMs(run),
    token_count: tokenCount,
  };
}

function parseEventPayload(raw: string, fallbackType?: 'connected'): RunEventPayload | null {
  try {
    const data = JSON.parse(raw) as RunEventPayload & { run_id?: string };
    if (fallbackType === 'connected' && typeof data.run_id === 'string') {
      return { type: 'connected', run_id: data.run_id };
    }
    if (data && typeof data === 'object' && 'type' in data) {
      return data;
    }
  } catch (error) {
    console.error('Failed to parse run event payload:', error);
  }
  return null;
}

export const runsApi = {
  async listRuns(projectId: string, params?: {
    status?: RunStatus;
    toolchain?: string;
    limit?: number;
    offset?: number;
  }): Promise<AgentRun[]> {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set('status', params.status);
    if (params?.toolchain) searchParams.set('toolchain', params.toolchain);
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.offset) searchParams.set('offset', String(params.offset));
    const query = searchParams.toString();
    const runs = await get<CreatorRun[]>(`/projects/${projectId}/runs${query ? `?${query}` : ''}`);
    return runs.map(toAgentRun);
  },

  async getRun(runId: string): Promise<AgentRun> {
    const run = await get<CreatorRun>(`/runs/${runId}`);
    return toAgentRun(run);
  },

  async getRunOutput(runId: string): Promise<RunOutputResponse> {
    return get<RunOutputResponse>(`/runs/${runId}/output`);
  },

  async createRun(projectId: string, input: {
    agent_id: string;
    toolchain: string;
    prompt?: string;
    parameters?: Record<string, unknown>;
    access_scope?: 'artifact' | 'project' | 'workspace';
    input_artifact_ids?: string[];
    cost_estimate_usd?: number;
  }): Promise<AgentRun> {
    const run = await post<CreatorRun>(`/projects/${projectId}/runs`, input);
    return toAgentRun(run);
  },

  async cancelRun(runId: string): Promise<AgentRun> {
    const run = await post<CreatorRun>(`/runs/${runId}/cancel`);
    return toAgentRun(run);
  },

  subscribeToRunEvents(runId: string, onEvent: (event: RunEventPayload) => void): EventSource {
    const url = new URL(`/api/v1/runs/${runId}/stream`, API_BASE);
    const authToken = getAuthToken();
    if (authToken) {
      url.searchParams.set('access_token', authToken);
    }
    const source = new EventSource(url.toString(), { withCredentials: true });

    source.addEventListener('connected', (event) => {
      const payload = parseEventPayload((event as MessageEvent).data, 'connected');
      if (payload) {
        onEvent(payload);
      }
    });

    source.addEventListener('update', (event) => {
      const payload = parseEventPayload((event as MessageEvent).data);
      if (payload) {
        onEvent(payload);
      }
    });

    source.onerror = () => {
      // Allow EventSource to retry automatically; polling can cover gaps.
    };

    return source;
  },

  toAgentRun,
};
