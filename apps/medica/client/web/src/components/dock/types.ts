// apps/outofscope/src/components/dock/types.ts

export type ShelfMode = "signals" | "comms" | "profile";

export interface ShelfState {
  isOpen: boolean;
  mode: ShelfMode | null;
}

export type CapsuleKind = "signal" | "thread" | "profile";

export type CapsuleViewMode = "compact" | "expanded" | "fullView";

export interface DockCapsuleState {
  id: string;            // stable key
  kind: CapsuleKind;
  title: string;
  badgeCount?: number;
  anchor: "right";       // MVP: always bottom-right hugging the rail
  
  // Data identifiers
  sourceId?: string;     // e.g. threadId, notificationChannelId
  
  // UI State
  viewMode: CapsuleViewMode;  // compact (collapsed header), expanded (tall card), fullView (terminal)
  isMinimized: boolean;       // hidden as floating window, shows as tab in dock
  isPinned: boolean;          // future use; for now treat all as pinned
  
  // For backward compatibility
  isExpanded?: boolean;
}

// Capsule tab representation for the SessionRail
export interface CapsuleTabState {
  id: string;
  capsuleId: string;
  kind: CapsuleKind;
  title: string;
  badgeCount?: number;
  isMinimized: boolean;
}

export interface NotificationItem {
  id: string;
  kind: "system" | "mission" | "social";
  title: string;
  preview: string;
  createdAt: string;
  unread: boolean;
  route?: string;
}

export interface CommsThreadSummary {
  id: string;
  title: string;
  lastMessagePreview: string;
  unreadCount: number;
  participantsLabel: string;
}

// Extended thread data for capsule content
export interface ThreadMessage {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  timestamp: string;
  isOwn?: boolean;
}

export interface ThreadDetail extends CommsThreadSummary {
  messages: ThreadMessage[];
}

// Extended signal data for capsule content  
export interface SignalDetail extends NotificationItem {
  summary?: string;
  nextActions?: string[];
}

