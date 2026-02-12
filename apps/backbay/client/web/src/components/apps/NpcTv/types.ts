import type { ChannelSource } from './api/types';

export interface Agent {
  id: string;
  name: string;
  model: 'opus' | 'codex' | 'haiku' | 'gemini' | 'workcell';
  status: 'live' | 'idle' | 'offline';
  currentActivity: string;
  viewerCount: number;
  category: 'coding' | 'gaming' | 'fab' | 'research' | 'testing';
}

export interface StreamEvent {
  id: string;
  timestamp: number;
  type: 'command' | 'output' | 'success' | 'error' | 'info' | 'commentary';
  content: string;
}

export interface VideoStreamConfig {
  url: string;
  token: string;
}

export interface Stream {
  agentId: string;
  events: StreamEvent[];
  progress?: number;
  taskDescription?: string;
  /** LiveKit video stream configuration (optional) */
  videoConfig?: VideoStreamConfig;
}

export interface Channel {
  agent: Agent;
  isLive: boolean;
  stream: Stream;
  /** Which type of channel this is (run, job, workcell, external) */
  source: ChannelSource;
}

/**
 * Video clip captured from NPC.TV streams
 * Stored in IndexedDB for persistence across page refreshes
 */
export interface VideoClip {
  id: string;
  title: string;
  agentName: string;
  createdAt: number;
  duration: number; // seconds
  /** WebM blob stored as ArrayBuffer for IndexedDB */
  videoData: ArrayBuffer;
  /** Base64 data URL for gallery thumbnail */
  thumbnail?: string;
  /** File size in bytes */
  size: number;
  /** MIME type (e.g., 'video/webm;codecs=vp9,opus') */
  mimeType: string;
}

/**
 * Server-side clip record returned from the BFF
 */
export interface ClipRecord {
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

/**
 * Upload state for tracking clip upload progress
 */
export interface ClipUploadState {
  localClipId: string;
  serverClipId: string | null;
  shareUrl: string | null;
  ipfsCid: string | null;
  attestationUid: string | null;
  status: 'idle' | 'creating' | 'uploading' | 'attesting' | 'done' | 'error';
  progress: number; // 0-100
  error: string | null;
}
