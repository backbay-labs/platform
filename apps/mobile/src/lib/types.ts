export type RunId = string;

export interface Run {
  id: RunId;
  title: string;
  missionId?: string | null;
  realmId?: string | null;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  status: "idle" | "active" | "paused" | "completed";
  durationMinutes: number;
  origin: "mobile" | "desktop" | "web";
}

export type RunEventType =
  | "run_started"
  | "run_paused"
  | "run_resumed"
  | "run_ended"
  | "distraction_logged"
  | "note_logged"
  | "notification_tapped";

export interface RunEvent {
  id: string;
  runId: RunId;
  type: RunEventType;
  timestamp: string;
  payload?: Record<string, unknown>;
}

export interface Reflection {
  id: string;
  runId: RunId;
  createdAt: string;
  focusScore?: number;
  notes?: string;
}

export interface RealmOption {
  id: string;
  label: string;
}
