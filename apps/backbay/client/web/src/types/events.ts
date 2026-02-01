// Event Types for LIVE Feed

export type EventCategory = 'MARKET' | 'OPS' | 'VERIFY' | 'SECURITY' | 'PLAY';
export type EventSeverity = 'info' | 'warn' | 'critical';

export interface EventRef {
  app: string;        // e.g., 'exchange', 'ops', 'verify'
  entity_type: string; // e.g., 'listing', 'job', 'receipt'
  entity_id: string;
}

export interface LiveEvent {
  event_id: string;
  category: EventCategory;
  title: string;
  severity: EventSeverity;
  timestamp: string; // ISO 8601
  ref: EventRef;
}

// Helper to generate event IDs
export function generateEventId(): string {
  return `EVT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
}

// Helper to get current ISO timestamp
export function nowTimestamp(): string {
  return new Date().toISOString();
}
