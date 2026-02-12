/**
 * NPC.TV API types - Maps BFF Prisma models to frontend types
 */

// -----------------------------------------------------------------------------
// Toolchain and Status Enums
// -----------------------------------------------------------------------------

export type Toolchain = 'codex' | 'claude' | 'opencode' | 'crush';

export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export type ChannelCategory = 'coding' | 'gaming' | 'fab' | 'research' | 'testing';

export type ChannelSource = 'run' | 'job' | 'workcell' | 'external';

// -----------------------------------------------------------------------------
// NpcChannel - Maps to CreatorRun model (or external channel)
// -----------------------------------------------------------------------------

export interface NpcChannel {
  id: string;
  name: string;
  agentId: string;
  agentName: string;
  toolchain: Toolchain;
  status: RunStatus;
  prompt?: string;
  projectId?: string;
  projectName?: string;
  createdAt: string;
  updatedAt: string;
  // Computed for UI
  viewerCount: number;
  category: ChannelCategory;
  /** Which type of channel this is (run, job, workcell, external) */
  source: ChannelSource;
  /** Whether this channel has video streaming configured */
  hasVideo?: boolean;
}

// -----------------------------------------------------------------------------
// StreamEvent - Maps to OpsJobLog
// -----------------------------------------------------------------------------

export interface StreamEvent {
  id: string;
  timestamp: number;
  type: 'command' | 'output' | 'success' | 'error' | 'info';
  content: string;
}

// -----------------------------------------------------------------------------
// LiveTickerItem - Maps to LiveEvent
// -----------------------------------------------------------------------------

export interface LiveTickerItem {
  id: string;
  category: string;
  message: string;
  timestamp: string;
}

// -----------------------------------------------------------------------------
// RunStreamEvent - SSE event from run stream
// -----------------------------------------------------------------------------

export interface RunStreamEvent {
  type: 'status' | 'log' | 'progress' | 'complete' | 'error';
  data: {
    status?: RunStatus;
    progress?: number;
    message?: string;
    log?: string;
  };
}

// -----------------------------------------------------------------------------
// API Response Types
// -----------------------------------------------------------------------------

export interface RunsResponse {
  runs: NpcChannel[];
  total: number;
}

export interface RunResponse {
  run: NpcChannel;
}

export interface OpsJobsResponse {
  jobs: NpcChannel[];
  total: number;
}

export interface WorkcellsResponse {
  workcells: NpcChannel[];
  total: number;
}

export interface LiveEventsResponse {
  events: LiveTickerItem[];
}

// -----------------------------------------------------------------------------
// BFF Raw Types (for mapping)
// -----------------------------------------------------------------------------

/** Raw CreatorRun from BFF */
export interface BffCreatorRun {
  id: string;
  name: string;
  agentId: string;
  agentName?: string;
  toolchain: string;
  status: string;
  prompt?: string;
  projectId?: string;
  projectName?: string;
  createdAt: string;
  updatedAt: string;
  metadata?: Record<string, unknown>;
}

/** Raw OpsJob from BFF */
export interface BffOpsJob {
  id: string;
  type: string;
  name: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  progress?: number;
  metadata?: Record<string, unknown>;
}

/** Raw Workcell from BFF */
export interface BffWorkcell {
  id: string;
  name: string;
  status: string;
  toolchain?: string;
  issueId?: string;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
}

/** Raw LiveEvent from BFF */
export interface BffLiveEvent {
  id: string;
  category: string;
  message: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

// -----------------------------------------------------------------------------
// NPC.tv Module Types (external channels)
// -----------------------------------------------------------------------------

/** External channel from NPC.tv module */
export interface NpctvExternalChannel {
  id: string;
  name: string;
  category: string;
  agentId?: string;
  status: string;
  viewerCount: number;
  lastHeartbeat?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

/** Check if an external channel has video streaming configured */
export function hasVideoConfig(channel: NpctvExternalChannel): boolean {
  const meta = channel.metadata;
  if (!meta || typeof meta !== 'object') return false;
  const vc = meta.videoConfig;
  return (
    vc !== null &&
    typeof vc === 'object' &&
    typeof (vc as Record<string, unknown>).url === 'string' &&
    typeof (vc as Record<string, unknown>).room === 'string'
  );
}

/** NPC.tv chat message */
export interface NpctvChatMessage {
  id: string;
  channelId: string;
  author: string;
  content: string;
  isAgent: boolean;
  createdAt: string;
}

/** NPC.tv reaction counts */
export interface NpctvReactionCounts {
  love: number;
  fire: number;
  clip: number;
}

// -----------------------------------------------------------------------------
// Clip Economy Types
// -----------------------------------------------------------------------------

/** Server-side clip record from the BFF */
export interface NpctvClipRecord {
  id: string;
  channelId: string;
  title: string;
  agentName: string;
  duration: number;
  size: number;
  mimeType: string;
  ipfsCid: string | null;
  ipfsUrl: string | null;
  attestationUid: string | null;
  attestationChain: string | null;
  creatorId: string | null;
  metadata: unknown;
  createdAt: string;
  updatedAt: string;
}

/** Response from clip video upload */
export interface NpctvClipUploadResponse {
  filename: string;
  size: number;
  videoUrl: string;
}

// -----------------------------------------------------------------------------
// Agent Profile Types
// -----------------------------------------------------------------------------

/** Agent profile stats */
export interface NpctvAgentProfileStats {
  totalStreams: number;
  totalHoursLive: number;
  totalEvents: number;
  successCount: number;
  errorCount: number;
  commandCount: number;
  successRate: number;
  longestCombo: number;
  totalViewersServed: number;
  totalClips: number;
}

/** Agent achievement */
export interface NpctvAgentAchievement {
  id: string;
  name: string;
  emoji: string;
  description: string;
  unlocked: boolean;
}

/** Agent profile top clip */
export interface NpctvAgentTopClip {
  id: string;
  title: string;
  duration: number;
  createdAt: string;
  ipfsUrl?: string;
  attestationUid?: string;
}

/** Agent profile recent stream */
export interface NpctvAgentRecentStream {
  id: string;
  name: string;
  category: string;
  eventCount: number;
  startedAt: string;
  endedAt: string;
  peakViewers: number;
}

/** Full agent profile response from /npctv/agents/:agentId/profile */
export interface NpctvAgentProfile {
  agentId: string;
  name: string;
  category: string;
  stats: NpctvAgentProfileStats;
  achievements: NpctvAgentAchievement[];
  topClips: NpctvAgentTopClip[];
  recentStreams: NpctvAgentRecentStream[];
}

/** Stream history entry from /npctv/agents/:agentId/history */
export interface NpctvStreamHistoryEntry {
  id: string;
  name: string;
  category: string;
  status: string;
  eventCount: number;
  createdAt: string;
  updatedAt: string;
  viewerCount: number;
}
