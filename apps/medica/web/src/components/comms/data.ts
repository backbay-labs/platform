import type { Circle, Message, Person, Pod } from "./types";

export const circles: Circle[] = [
  { id: "inner", name: "Inner Circuit", memberCount: 4 },
  { id: "syndicates", name: "Syndicates", memberCount: 12 },
  { id: "signals", name: "Loose Signals", memberCount: 48 },
];

export const people: Person[] = [
  { id: "p1", name: "Connor", presence: "online", circles: ["inner", "syndicates"] },
  { id: "p2", name: "Izzy", presence: "online", circles: ["inner"] },
  { id: "p3", name: "Sarah", presence: "lurking", circles: ["syndicates"] },
  { id: "p4", name: "Mike", presence: "shielded", circles: ["syndicates"] },
  { id: "p5", name: "Alex", presence: "online", circles: ["signals"] },
  { id: "p6", name: "Elena", presence: "lurking", circles: ["inner", "syndicates"] },
  { id: "p7", name: "Davide", presence: "online", circles: ["syndicates"] },
];

export const pods: Pod[] = [
  {
    id: "pod1",
    name: "Ship Resume V3",
    type: "mission",
    activityLevel: 0.8,
    circleIds: ["inner"],
    memberIds: ["p1", "p2"],
    description: "Final polish on the resume for the new role.",
  },
  {
    id: "pod2",
    name: "MCAT Squad",
    type: "syndicate",
    activityLevel: 0.4,
    circleIds: ["syndicates"],
    memberIds: ["p3", "p4", "p7"],
    description: "Study group for the upcoming MCAT.",
  },
  {
    id: "pod3",
    name: "Deep Work Solo",
    type: "quiet",
    activityLevel: 0.1,
    circleIds: ["inner"],
    memberIds: ["p6"],
    description: "Do not disturb. Deep focus mode.",
  },
  {
    id: "pod4",
    name: "Design System Migration",
    type: "mission",
    activityLevel: 0.6,
    circleIds: ["syndicates"],
    memberIds: ["p5", "p7"],
    description: "Migrating components to the new design system.",
  },
  {
    id: "pod5",
    name: "Weekly Sync",
    type: "syndicate",
    activityLevel: 0.9,
    circleIds: ["syndicates", "inner"],
    memberIds: ["p1", "p2", "p3", "p4", "p5", "p6", "p7"],
    description: "Weekly sync for the entire team.",
  },
];

export const messages: Message[] = [
  { id: "m1", podId: "pod1", authorId: "p2", text: "Resume looks great, just fix the typo in the header.", timestamp: "2m ago" },
  { id: "m2", podId: "pod1", authorId: "p1", text: "Good catch! Fixing it now.", timestamp: "1m ago" },
  { id: "m3", podId: "pod2", authorId: "p3", text: "Anyone up for a practice test tonight?", timestamp: "1h ago" },
  { id: "m4", podId: "pod2", authorId: "p4", text: "I'm in.", timestamp: "55m ago" },
  { id: "m5", podId: "pod4", authorId: "p5", text: "Button component is done.", timestamp: "3h ago" },
];
