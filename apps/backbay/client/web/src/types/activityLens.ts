export type ActivityWindowId = 'now' | '1h' | '24h' | 'xday';

export type ActivityFocusState = 'steady' | 'drifting' | 'refocus';

export interface ActivityEvent {
  id: string;
  ts: number;
  source: string;
  actor: string;
  verb: string;
  object: {
    type: string;
    id: string;
    label?: string;
  };
  summary: string;
  evidenceId: string;
  confidence: number;
}

export interface EvidenceItem {
  id: string;
  title: string;
  source: string;
  url?: string;
  ts: number;
  excerpt?: string;
  confidence: number;
}

export interface WindowSummary {
  windowId: ActivityWindowId;
  startTs: number;
  endTs: number;
  summary: string;
  confidence: number;
  evidenceIds: string[];
}

export type OpenLoopStatus = 'open' | 'blocked' | 'waiting' | 'stale';

export interface OpenLoop {
  id: string;
  title: string;
  status: OpenLoopStatus;
  owner?: string;
  lastTouchedTs?: number;
  relatedEvidenceIds: string[];
  urgency: number;
  confidence: number;
}

export type ActivityActionType =
  | 'open_artifact'
  | 'create_note'
  | 'create_task'
  | 'defer'
  | 'request_clarification'
  | 'rerun';

export interface NextAction {
  id: string;
  label: string;
  actionType: ActivityActionType | string;
  target: {
    type: string;
    id: string;
  };
  reason: string;
  evidenceIds: string[];
  impactPreview?: string;
  requiresConfirm: true;
}

export interface ActivityLensWindow {
  windowId: ActivityWindowId;
  range: {
    startTs: number;
    endTs: number;
  };
  updatedAt: number;
  summary: WindowSummary;
  events: ActivityEvent[];
  evidence: EvidenceItem[];
  openLoops: OpenLoop[];
  nextActions: NextAction[];
  focusState: ActivityFocusState;
}

export interface ActivityLensPayload {
  windows: Record<ActivityWindowId, ActivityLensWindow>;
  defaults: {
    activeWindowId: ActivityWindowId;
    xdayDays: number;
  };
}
