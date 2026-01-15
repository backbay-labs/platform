export type PresenceState = "online" | "lurking" | "shielded";

export interface Person {
  id: string;
  name: string;
  avatarUrl?: string; // Optional, we can use initials if missing
  presence: PresenceState;
  circles: string[];
}

export type PodType = "mission" | "syndicate" | "quiet";

export interface Pod {
  id: string;
  name: string;
  type: PodType;
  activityLevel: number; // 0-1
  circleIds: string[];
  memberIds: string[];
  description?: string;
}

export interface Message {
  id: string;
  podId: string;
  authorId: string;
  text: string;
  timestamp: string; // ISO string or relative time
}

export interface Circle {
  id: string;
  name: string;
  memberCount: number;
}
