export type FocusTag =
  | "MCAT"
  | "Med school"
  | "Infra / SWE"
  | "Deep Work"
  | "ADHD"
  | "Career"
  | "Writing";

export type ModeTag = "Mission author" | "Group runs" | "1:1 mentor" | "Office hours";

export type LevelTag = "Student" | "Early career" | "Senior / lead";

export interface MissionPack {
  id: string;
  title: string;
  description: string;
  durationWeeks: number;
  priceTier: "free" | "paid";
  priceUsd?: number;
  level: LevelTag;
}

export interface StewardedSyndicate {
  id: string;
  name: string;
  description: string;
  cadence: string; // e.g. "Sun–Thu · 9–11pm EST"
  access: "open" | "request" | "invite";
  memberCount: number;
  focusTags?: string[];
  activityLevel?: number;
  timezoneBand?: string;
  archived?: boolean;
}

export interface LiveSession {
  id: string;
  title: string;
  type: "run" | "office_hours" | "one_on_one";
  scheduleText: string; // simple human-readable string
  priceUsd?: number;
  capacity?: number;
  isLiveNow?: boolean;
}

export interface CoConspirator {
  id: string;
  callSign: string; // e.g. "MCAT King"
  name: string; // real name
  location?: string;
  headline: string; // short bio line
  focusTags: FocusTag[];
  modeTags: ModeTag[];
  levelTags: LevelTag[];
  featured?: boolean;
  trusted?: boolean;
  learnersCount: number;
  missionPackCount: number;
  syndicateCount: number;
  liveSessionsSummary?: string;
  currentlyLiveSessionTitle?: string;
  missionPacks: MissionPack[];
  syndicates: StewardedSyndicate[];
  sessions: LiveSession[];
  about: string;
  howIWork: string[];
  whereYouSeeMe: string[];
  testimonials: { id: string; name: string; quote: string }[];
}

