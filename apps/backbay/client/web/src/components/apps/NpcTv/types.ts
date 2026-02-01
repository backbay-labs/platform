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
  type: 'command' | 'output' | 'success' | 'error' | 'info';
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
