import type { Person, Syndicate } from "@/types/syndicates";

export const CURRENT_USER_ID = "u1";

export const people: Person[] = [
  { id: "u1", name: "Connor", initials: "CO", timezoneBand: "Americas", primaryFocus: "Build" },
  { id: "u2", name: "Izzy", initials: "IZ", timezoneBand: "Americas", primaryFocus: "Study" },
  { id: "u3", name: "Marcus", initials: "MA", timezoneBand: "Europe/Africa", primaryFocus: "Career" },
  { id: "u4", name: "Sarah", initials: "SA", timezoneBand: "Asia/Pacific", primaryFocus: "Health" },
  { id: "u5", name: "Alex", initials: "AL", timezoneBand: "Americas", primaryFocus: "Social" },
  { id: "u6", name: "Dr. K", initials: "DK", timezoneBand: "Europe/Africa", primaryFocus: "Health" },
];

export const syndicates: Syndicate[] = [
  {
    id: "s1",
    name: "Deep Work Daily",
    description: "Daily 4-hour blocks of uninterrupted focus. No cameras, just presence.",
    focusTags: ["Build", "Study"],
    cadence: "Daily",
    access: "open",
    timezoneBand: "Americas",
    members: [
      { personId: "u1", role: "admin" },
      { personId: "u2", role: "member" },
      { personId: "u3", role: "member" },
    ],
    activityLevel: 0.9,
    discoverable: true,
    anchorMissionName: "Ship MVP",
    rituals: [
      { id: "r1", name: "Morning Standup", scheduleText: "Daily · 9am EST", core: true, participates: true, remind: true },
      { id: "r2", name: "Deep Block 1", scheduleText: "Daily · 9:30am - 12:30pm EST", core: true, participates: true },
    ]
  },
  {
    id: "s2",
    name: "MCAT Crushers",
    description: "High-intensity prep for the upcoming MCAT cycle. Accountability only.",
    focusTags: ["Study", "Career"],
    cadence: "Weekly",
    access: "request",
    timezoneBand: "Americas",
    members: [
      { personId: "u2", role: "admin" },
      { personId: "u4", role: "member" },
    ],
    pendingRequests: [
      { personId: "u5", role: "prospective" },
    ],
    activityLevel: 0.7,
    discoverable: true,
    anchorMissionName: "Score 520+",
    rituals: [
      { id: "r3", name: "Sunday Sim", scheduleText: "Sun · 8am - 4pm EST", core: true },
    ]
  },
  {
    id: "s3",
    name: "Night Owls",
    description: "For those who build while the world sleeps.",
    focusTags: ["Build", "Social"],
    cadence: "Daily",
    access: "invite",
    timezoneBand: "Asia/Pacific",
    members: [
      { personId: "u1", role: "member" },
      { personId: "u4", role: "admin" },
    ],
    activityLevel: 0.5,
    discoverable: false,
    rituals: []
  },
  {
    id: "s4",
    name: "Biohackers Unite",
    description: "Experimenting with sleep, nutrition, and focus protocols.",
    focusTags: ["Health"],
    cadence: "Seasonal",
    access: "open",
    timezoneBand: "Europe/Africa",
    members: [
      { personId: "u3", role: "admin" },
      { personId: "u6", role: "member" },
    ],
    activityLevel: 0.3,
    discoverable: true,
    anchorMissionName: "Optimize Sleep",
    rituals: [
      { id: "r4", name: "Quarterly Review", scheduleText: "Start of Season", core: true },
    ]
  },
];




