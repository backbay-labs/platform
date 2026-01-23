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

export interface Stream {
  agentId: string;
  events: StreamEvent[];
  progress?: number;
  taskDescription?: string;
}

export interface Channel {
  agent: Agent;
  isLive: boolean;
  stream: Stream;
}
