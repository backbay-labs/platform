/**
 * NPC.TV API client - Connects to Backbay BFF endpoints
 */

import { get, post, patch, del, getAuthToken } from '@/lib/api/client';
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
  NpctvExternalChannel,
  NpctvChatMessage,
  NpctvReactionCounts,
  NpctvClipRecord,
  NpctvClipUploadResponse,
  NpctvAgentProfile,
  NpctvStreamHistoryEntry,
} from './types';
import { hasVideoConfig } from './types';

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
    source: 'run',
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
    source: 'job',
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
    source: 'workcell',
  };
}

function mapExternalChannelToNpcChannel(ext: NpctvExternalChannel): NpcChannel {
  return {
    id: ext.id,
    name: ext.name,
    agentId: ext.agentId || ext.id,
    agentName: ext.name,
    toolchain: 'claude',
    status: normalizeStatus(ext.status === 'live' ? 'running' : ext.status),
    createdAt: ext.createdAt,
    updatedAt: ext.updatedAt,
    viewerCount: ext.viewerCount,
    category: inferCategory(ext.name, ext.metadata),
    source: 'external',
    hasVideo: hasVideoConfig(ext),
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
// NPC.tv External Channel API Functions
// -----------------------------------------------------------------------------

/**
 * Fetch external channels (from NPC.tv module)
 */
export async function fetchExternalChannels(): Promise<NpctvExternalChannel[]> {
  try {
    const response = await get<{ channels: NpctvExternalChannel[] }>(
      '/npctv/channels?status=live'
    );
    return response.channels;
  } catch (error) {
    console.warn('[NpcTv] Failed to fetch external channels:', error);
    return [];
  }
}

/**
 * Fetch external channels mapped to NpcChannel format
 */
export async function fetchExternalChannelsAsNpc(): Promise<NpcChannel[]> {
  const channels = await fetchExternalChannels();
  return channels.map(mapExternalChannelToNpcChannel);
}

/**
 * Fetch a single external channel by ID
 */
export async function fetchExternalChannel(
  id: string
): Promise<NpctvExternalChannel | null> {
  try {
    return await get<NpctvExternalChannel>(`/npctv/channels/${id}`);
  } catch (error) {
    console.warn(`[NpcTv] Failed to fetch external channel ${id}:`, error);
    return null;
  }
}

/**
 * Fetch chat messages for an external channel
 */
export async function fetchChat(
  channelId: string,
  limit?: number
): Promise<NpctvChatMessage[]> {
  try {
    const query = limit ? `?limit=${limit}` : '';
    const response = await get<{ messages: NpctvChatMessage[] }>(
      `/npctv/channels/${channelId}/chat${query}`
    );
    return response.messages;
  } catch (error) {
    console.warn(`[NpcTv] Failed to fetch chat for ${channelId}:`, error);
    return [];
  }
}

/**
 * Send a chat message to an external channel
 */
export async function sendChat(
  channelId: string,
  author: string,
  content: string
): Promise<NpctvChatMessage> {
  const url = `${API_BASE}/api/v1/npctv/channels/${channelId}/chat`;
  const authToken = getAuthToken();

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ author, content }),
  });

  if (!response.ok) {
    throw new Error(`Failed to send chat: ${response.status}`);
  }

  return response.json();
}

/**
 * Fetch reaction counts for an external channel
 */
export async function fetchReactionCounts(
  channelId: string
): Promise<NpctvReactionCounts> {
  try {
    return await get<NpctvReactionCounts>(
      `/npctv/channels/${channelId}/reactions`
    );
  } catch (error) {
    console.warn(`[NpcTv] Failed to fetch reactions for ${channelId}:`, error);
    return { love: 0, fire: 0, clip: 0 };
  }
}

/**
 * Send a reaction to an external channel
 */
export async function sendReaction(
  channelId: string,
  type: 'love' | 'fire' | 'clip'
): Promise<void> {
  const url = `${API_BASE}/api/v1/npctv/channels/${channelId}/reactions`;
  const authToken = getAuthToken();

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ type }),
  });

  if (!response.ok) {
    throw new Error(`Failed to send reaction: ${response.status}`);
  }
}

// -----------------------------------------------------------------------------
// Clip Economy API Functions
// -----------------------------------------------------------------------------

/**
 * Create a clip record on the server
 */
export async function createClipRecord(data: {
  channelId: string;
  title: string;
  agentName: string;
  duration: number;
  size: number;
  mimeType?: string;
}): Promise<NpctvClipRecord> {
  return post<NpctvClipRecord>('/npctv/clips', data);
}

/**
 * Upload a clip video file to the server
 */
export async function uploadClipVideo(
  clipId: string,
  videoBlob: Blob,
  onProgress?: (progress: number) => void
): Promise<NpctvClipUploadResponse> {
  const url = `${API_BASE}/api/v1/npctv/clips/${clipId}/upload`;
  const authToken = getAuthToken();

  const formData = new FormData();
  formData.append('video', videoBlob, `clip-${clipId}.webm`);

  // Use XMLHttpRequest for progress tracking
  if (onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);

      if (authToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
      }
      xhr.withCredentials = true;

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const result = JSON.parse(xhr.responseText);
            resolve(result.data);
          } catch {
            reject(new Error('Failed to parse upload response'));
          }
        } else {
          reject(new Error(`Upload failed: ${xhr.status}`));
        }
      });

      xhr.addEventListener('error', () => reject(new Error('Upload network error')));
      xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));

      xhr.send(formData);
    });
  }

  // Simple fetch fallback when no progress callback needed
  const response = await fetch(url, {
    method: 'POST',
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    credentials: 'include',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Upload failed: ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

/**
 * Update a clip with IPFS CID
 */
export async function updateClipIpfs(
  clipId: string,
  cid: string,
  url: string
): Promise<NpctvClipRecord> {
  return patch<NpctvClipRecord>(`/npctv/clips/${clipId}/ipfs`, { cid, url });
}

/**
 * Update a clip with EAS attestation
 */
export async function updateClipAttestation(
  clipId: string,
  uid: string,
  chain: string
): Promise<NpctvClipRecord> {
  return patch<NpctvClipRecord>(`/npctv/clips/${clipId}/attestation`, { uid, chain });
}

/**
 * Get a clip record by ID
 */
export async function getClipRecord(clipId: string): Promise<NpctvClipRecord> {
  return get<NpctvClipRecord>(`/npctv/clips/${clipId}`);
}

/**
 * List clips, optionally filtered by channel
 */
export async function listClips(
  channelId?: string,
  limit?: number
): Promise<NpctvClipRecord[]> {
  const params = new URLSearchParams();
  if (channelId) params.set('channelId', channelId);
  if (limit) params.set('limit', String(limit));
  const query = params.toString();
  return get<NpctvClipRecord[]>(`/npctv/clips${query ? `?${query}` : ''}`);
}

/**
 * Delete a clip
 */
export async function deleteClipRecord(clipId: string): Promise<void> {
  await del<{ deleted: boolean }>(`/npctv/clips/${clipId}`);
}

/**
 * Get the share URL for a clip
 */
export function getClipShareUrl(clipId: string): string {
  return `${API_BASE}/api/v1/npctv/embed/${clipId}`;
}

/**
 * Get the direct video URL for a clip
 */
export function getClipVideoUrl(clipId: string): string {
  return `${API_BASE}/api/v1/npctv/clips/${clipId}/video`;
}

// -----------------------------------------------------------------------------
// Agent Profile Functions
// -----------------------------------------------------------------------------

/**
 * Fetch agent profile with aggregated stats, achievements, clips, and streams
 */
export async function fetchAgentProfile(
  agentId: string
): Promise<NpctvAgentProfile> {
  return get<NpctvAgentProfile>(`/npctv/agents/${agentId}/profile`);
}

/**
 * Fetch paginated stream history for an agent
 */
export async function fetchAgentHistory(
  agentId: string,
  limit?: number,
  offset?: number
): Promise<NpctvStreamHistoryEntry[]> {
  const params = new URLSearchParams();
  if (limit != null) params.set('limit', String(limit));
  if (offset != null) params.set('offset', String(offset));
  const query = params.toString();
  return get<NpctvStreamHistoryEntry[]>(
    `/npctv/agents/${agentId}/history${query ? `?${query}` : ''}`
  );
}

// -----------------------------------------------------------------------------
// Video Token Functions
// -----------------------------------------------------------------------------

/**
 * Fetch a viewer (subscribe-only) LiveKit token for a channel's video stream.
 * POST /api/v1/npctv/channels/:id/video/viewer-token
 */
export async function fetchViewerVideoToken(
  channelId: string,
  viewerIdentity?: string,
): Promise<{ url: string; token: string }> {
  const body = viewerIdentity ? { viewerIdentity } : {};
  return post<{ url: string; token: string }>(
    `/npctv/channels/${channelId}/video/viewer-token`,
    body,
  );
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

/**
 * Create SSE connection to external channel stream (NPC.tv module)
 */
export function createExternalChannelStream(channelId: string): EventSource {
  const url = new URL(`/api/v1/npctv/channels/${channelId}/stream`, API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  return new EventSource(url.toString(), { withCredentials: true });
}

/**
 * Create SSE connection to external channel chat stream
 */
export function createChatStream(channelId: string): EventSource {
  const url = new URL(`/api/v1/npctv/channels/${channelId}/chat/stream`, API_BASE);
  const authToken = getAuthToken();
  if (authToken) {
    url.searchParams.set('access_token', authToken);
  }

  return new EventSource(url.toString(), { withCredentials: true });
}
