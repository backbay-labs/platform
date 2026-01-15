export type FocusTag = "Build" | "Study" | "Health" | "Career" | "Social";
export type Cadence = "Daily" | "Weekly" | "Seasonal";
export type AccessType = "open" | "request" | "invite";
export type TimezoneBand = "Americas" | "Europe/Africa" | "Asia/Pacific";
export type Role = "admin" | "operator" | "member" | "prospective";
export type SyndicateMode = "All" | "Yours" | "Discover" | "Admin";

export interface Person {
  id: string;
  name: string;
  initials: string;
  avatarColor?: string;
  timezoneBand: TimezoneBand;
  primaryFocus?: FocusTag;
}

export interface SyndicateMember {
  personId: string;
  role: Role;
  joinedAt?: string;
}

export interface Ritual {
  id: string;
  name: string;
  scheduleText: string;
  description?: string;
  core?: boolean;
  participates?: boolean;
  remind?: boolean;
  muted?: boolean;
}

export interface Syndicate {
  id: string;
  name: string;
  description: string;
  focusTags: FocusTag[];
  cadence: Cadence;
  access: AccessType;
  timezoneBand: TimezoneBand;
  members: SyndicateMember[];
  pendingRequests?: SyndicateMember[]; // use role "prospective"
  activityLevel: number; // 0–1
  maxSeats?: number;
  discoverable: boolean;
  archived?: boolean;
  rituals?: Ritual[];
  anchorMissionName?: string;
  introQuestions?: string;
}

export interface FilterState {
  focusTags: FocusTag[];
  cadence: Cadence[];
  access: AccessType[];
  timezone: TimezoneBand[];
}




