/**
 * NPC.TV API types - Maps BFF Prisma models to frontend types
 */

// -----------------------------------------------------------------------------
// Toolchain and Status Enums
// -----------------------------------------------------------------------------

export type Toolchain = 'codex' | 'claude' | 'opencode' | 'crush';

export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export type ChannelCategory = 'coding' | 'gaming' | 'fab' | 'research' | 'testing';

// -----------------------------------------------------------------------------
// NpcChannel - Maps to CreatorRun model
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
