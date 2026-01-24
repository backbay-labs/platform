/**
 * NPC.TV API client - Connects to Backbay BFF endpoints
 */

import { get, getAuthToken } from '@/lib/api/client';
import type {
  NpcChannel,
  LiveTickerItem,
  BffCreatorRun,
  BffOpsJob,
  BffWorkcell,
  BffLiveEvent,
  Toolchain,
  RunStatus,
  ChannelCategory,
} from './types';

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8081';

// Category inference based on run/job metadata
function inferCategory(
  name: string,
  metadata?: Record<string, unknown>
): ChannelCategory {
  const lowerName = name.toLowerCase();

  if (metadata?.category) {
    return metadata.category as ChannelCategory;
  }

  if (lowerName.includes('fab') || lowerName.includes('render') || lowerName.includes('blender')) {
    return 'fab';
  }
  if (lowerName.includes('test') || lowerName.includes('pytest') || lowerName.includes('jest')) {
    return 'testing';
  }
  if (lowerName.includes('research') || lowerName.includes('search') || lowerName.includes('arxiv')) {
    return 'research';
  }
  if (lowerName.includes('game') || lowerName.includes('play')) {
    return 'gaming';
  }

  return 'coding';
}

// Generate pseudo-random viewer count based on ID (for consistent UI)
function generateViewerCount(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash) + id.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash % 5000) + 50;
}

// Normalize toolchain string
function normalizeToolchain(toolchain?: string): Toolchain {
  const normalized = (toolchain || 'claude').toLowerCase();
  if (['codex', 'claude', 'opencode', 'crush'].includes(normalized)) {
    return normalized as Toolchain;
  }
  return 'claude';
}

// Normalize run status
function normalizeStatus(status?: string): RunStatus {
  const normalized = (status || 'queued').toLowerCase();
  if (['queued', 'running', 'completed', 'failed', 'cancelled'].includes(normalized)) {
    return normalized as RunStatus;
  }
  return 'queued';
}

// -----------------------------------------------------------------------------
// Mapping Functions
// -----------------------------------------------------------------------------

function mapCreatorRunToChannel(run: BffCreatorRun): NpcChannel {
  return {
    id: run.id,
    name: run.name,
    agentId: run.agentId,
    agentName: run.agentName || run.agentId,
    toolchain: normalizeToolchain(run.toolchain),
    status: normalizeStatus(run.status),
    prompt: run.prompt,
    projectId: run.projectId,
    projectName: run.projectName,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    viewerCount: generateViewerCount(run.id),
    category: inferCategory(run.name, run.metadata),
  };
}

function mapOpsJobToChannel(job: BffOpsJob): NpcChannel {
  return {
    id: job.id,
    name: job.name,
    agentId: `ops-${job.id.slice(0, 8)}`,
    agentName: job.type,
    toolchain: 'claude',
    status: normalizeStatus(job.status),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    viewerCount: generateViewerCount(job.id),
    category: inferCategory(job.name, job.metadata),
  };
}

function mapWorkcellToChannel(workcell: BffWorkcell): NpcChannel {
  return {
    id: workcell.id,
    name: workcell.name,
    agentId: workcell.id,
    agentName: workcell.name,
    toolchain: normalizeToolchain(workcell.toolchain),
    status: normalizeStatus(workcell.status),
    projectId: workcell.projectId,
    createdAt: workcell.createdAt,
    updatedAt: workcell.updatedAt,
    viewerCount: generateViewerCount(workcell.id),
    category: 'coding',
  };
}

function mapLiveEventToTicker(event: BffLiveEvent): LiveTickerItem {
  return {
    id: event.id,
    category: event.category,
    message: event.message,
    timestamp: event.timestamp,
  };
}

// -----------------------------------------------------------------------------
// REST API Functions
// -----------------------------------------------------------------------------

/**
 * Fetch active runs (channels)
 */
export async function fetchActiveRuns(): Promise<NpcChannel[]> {
  try {
    const response = await get<{ runs: BffCreatorRun[] }>('/runs?status=running');
    return response.runs.map(mapCreatorRunToChannel);
  } catch (error) {
    console.warn('[NpcTv] Failed to fetch active runs:', error);
    return [];
  }
}

/**
 * Fetch run details by ID
 */
export async function fetchRun(runId: string): Promise<NpcChannel | null> {
  try {
    const response = await get<{ run: BffCreatorRun }>(`/runs/${runId}`);
    return mapCreatorRunToChannel(response.run);
  } catch (error) {
    console.warn(`[NpcTv] Failed to fetch run ${runId}:`, error);
    return null;
  }
}

/**
 * Fetch ops jobs as channels
 */
export async function fetchOpsJobs(): Promise<NpcChannel[]> {
  try {
    const response = await get<{ jobs: BffOpsJob[] }>('/ops/jobs?status=running');
    return response.jobs.map(mapOpsJobToChannel);
  } catch (error) {
    console.warn('[NpcTv] Failed to fetch ops jobs:', error);
    return [];
  }
}

/**
 * Fetch live events for ticker
 */
export async function fetchLiveEvents(limit: number = 20): Promise<LiveTickerItem[]> {
  try {
    const response = await get<{ events: BffLiveEvent[] }>(`/live/events?limit=${limit}`);
    return response.events.map(mapLiveEventToTicker);
  } catch (error) {
    console.warn('[NpcTv] Failed to fetch live events:', error);
    return [];
  }
}

/**
 * Fetch workcells as channels
 */
export async function fetchWorkcells(): Promise<NpcChannel[]> {
  try {
    const response = await get<{ workcells: BffWorkcell[] }>('/terminal/workcells');
    return response.workcells.map(mapWorkcellToChannel);
  } catch (error) {
    console.warn('[NpcTv] Failed to fetch workcells:', error);
    return [];
  }
}

// -----------------------------------------------------------------------------
// SSE Stream Functions
// -----------------------------------------------------------------------------

/**
 * Create SSE connection to run stream
 */
export function createRunStream(runId: string): EventSource {
  const url = new URL(`/api/v1/runs/${runId}/stream`, API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  return new EventSource(url.toString(), { withCredentials: true });
}

/**
 * Create SSE connection to live events stream
 */
export function createLiveStream(): EventSource {
  const url = new URL('/api/v1/live/stream', API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  return new EventSource(url.toString(), { withCredentials: true });
}

/**
 * Create SSE connection to ops job stream
 */
export function createJobStream(jobId: string): EventSource {
  const url = new URL(`/api/v1/ops/jobs/${jobId}/stream`, API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  return new EventSource(url.toString(), { withCredentials: true });
}

/**
 * Create SSE connection to workcell stream
 */
export function createWorkcellStream(workcellId: string): EventSource {
  const url = new URL(`/api/v1/terminal/workcells/${workcellId}/stream`, API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  return new EventSource(url.toString(), { withCredentials: true });
}
