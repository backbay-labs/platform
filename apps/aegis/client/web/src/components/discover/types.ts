export type Season = "Study" | "Ship" | "Recover";
export type TimeBudget = "< 30 min" | "1-2 hours" | "Weekend";
export type Socialness = "Solo" | "With others" | "Either";

export type DiscoverItemType = "mission" | "crew" | "brain" | "realm" | "tool";

export interface BaseDiscoverItem {
  id: string;
  type: DiscoverItemType;
  title: string;
  subtitle?: string;
  seasonTags: Season[];
  timeBudget?: TimeBudget[];
  socialness?: Socialness[];
}

export interface MissionItem extends BaseDiscoverItem {
  type: "mission";
  description: string;
  duration: string;
  designedBy?: string;
  focusTags: string[];
}

export interface CrewItem extends BaseDiscoverItem {
  type: "crew";
  description: string;
  scheduleText: string;
  seatsText?: string;
  access: "open" | "request";
  focusTags: string[];
  memberCount?: number;
}

export interface BrainItem extends BaseDiscoverItem {
  type: "brain";
  callSign: string;
  name: string; // usually same as title, but keeping explicit for flexibility
  focusTags: string[];
  headline: string; // usually subtitle
  keyOfferings: string[];
  location?: string;
  description?: string;
}

export interface RealmItem extends BaseDiscoverItem {
  type: "realm";
  description: string;
  status: "beta" | "live" | "prototype";
  linkLabel?: string;
}

export interface ToolItem extends BaseDiscoverItem {
  type: "tool";
  description: string;
  status: "active" | "inactive";
}

export type DiscoverItem = MissionItem | CrewItem | BrainItem | RealmItem | ToolItem;
