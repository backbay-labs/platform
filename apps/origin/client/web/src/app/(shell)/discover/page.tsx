"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Clock3,
  Compass,
  Flower,
  Group,
  Link2,
  Map,
  MessageSquare,
  Moon,
  Network,
  Radio,
  Sparkles,
  Users,
  X,
  Zap
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction
} from "react";

import { cn } from "@/lib/utils";
import { useHudStore } from "@/state/hudStore";
import { Sidebar, SidebarBody, SidebarLink, SidebarSection } from "@/compat/oos-stubs";

type Season = "Study" | "Ship" | "Recover";
type TimeBudget = "< 30 min" | "1-2 hours" | "Weekend";
type Mode = "Solo" | "With others" | "Either";

type PresencePodType = "hyperfocus_pod" | "social_room" | "syndicate_run";
interface PresencePod {
  id: string;
  title: string;
  type: PresencePodType;
  status: string;
  peopleCount: number;
  avatars: string[];
  description: string;
  seasonTags?: Season[];
}

type EventType = "run" | "broadcast" | "office_hours";
interface UpcomingEvent {
  id: string;
  title: string;
  type: EventType;
  startTimeText: string;
  group: "now" | "tonight" | "week";
  hostName: string;
  hostCallSign?: string;
  attendeesCount: number;
  seatsLeft?: number;
  isHighlightedForSeason?: Season[];
}

type BulletinItemType = "mission_pack" | "syndicate" | "win" | "experiment" | "announcement";
interface BulletinItem {
  id: string;
  type: BulletinItemType;
  title: string;
  description: string;
  ctaLabel?: string;
  seasonTags?: Season[];
  emphasis?: "hero" | "half" | "small";
}

interface Realm {
  id: string;
  name: string;
  vibe: string;
  liveCountText: string;
  state: "Open" | "Quiet" | "Soon";
  description: string;
}

type Lane = "MCAT" | "Med" | "Infra" | "Founders" | "ADHD" | "General";
interface LanePerson {
  id: string;
  name: string;
  avatarInitials: string;
  lane: Lane;
  tagline: string;
  currentlyDoing: string;
  season: Season;
}

type DiscoverDetailType = "presence_pod" | "event" | "bulletin" | "realm" | "lane_person";
interface DiscoverDetailBase {
  id: string;
  type: DiscoverDetailType;
}

type DiscoverDetail =
  | (DiscoverDetailBase & { type: "presence_pod"; pod: PresencePod })
  | (DiscoverDetailBase & { type: "event"; event: UpcomingEvent })
  | (DiscoverDetailBase & { type: "bulletin"; item: BulletinItem })
  | (DiscoverDetailBase & { type: "realm"; realm: Realm })
  | (DiscoverDetailBase & { type: "lane_person"; person: LanePerson });

type ExpeditionState = "idle" | "running" | "complete";
type ExpeditionResultKind = "pod" | "event" | "bulletin";

interface ExpeditionResult {
  id: string;
  kind: ExpeditionResultKind;
  title: string;
  description: string;
  sourceId: string;
}

const presencePods: PresencePod[] = [
  {
    id: "pod-deep-work",
    title: "Deep Work Solo",
    type: "hyperfocus_pod",
    status: "Live - 8 focusing",
    peopleCount: 8,
    avatars: ["AL", "KR", "MJ", "TT", "DS"],
    description: "Door shut, noise-cancelled. Logs auto-post to Comms every 45 minutes.",
    seasonTags: ["Study", "Ship"],
  },
  {
    id: "pod-mcat-lab",
    title: "MCAT Lab",
    type: "hyperfocus_pod",
    status: "Live - 7 focusing",
    peopleCount: 7,
    avatars: ["RY", "IZ", "AN", "SB"],
    description: "CARS timers synced. Everyone in browser lockdown.",
    seasonTags: ["Study"],
  },
  {
    id: "pod-night-owls",
    title: "Night Owls",
    type: "social_room",
    status: "Live - 10 roaming",
    peopleCount: 10,
    avatars: ["MA", "DV", "ZH", "LE", "OC"],
    description: "Late-night roam for builders and exam-crammers. Infra office hours running in the corner.",
    seasonTags: ["Study", "Ship"],
  },
  {
    id: "pod-adhd-admin",
    title: "ADHD Admin Corner",
    type: "social_room",
    status: "Quiet - 3 lurking",
    peopleCount: 3,
    avatars: ["ME", "SA", "LM"],
    description: "Soft accountability. Folks clearing life admin with gentle music.",
    seasonTags: ["Recover", "Study"],
  },
  {
    id: "pod-syndicate-run",
    title: "Syndicate Run - Infra",
    type: "syndicate_run",
    status: "Run ends in 23 min",
    peopleCount: 6,
    avatars: ["DV", "TR", "OK", "YW"],
    description: "Infra Interview Circle sprinting through mock loops.",
    seasonTags: ["Ship"],
  },
];

const upcomingEvents: UpcomingEvent[] = [
  {
    id: "event-night-owls-cars",
    title: "Night Owls - MCAT CARS",
    type: "run",
    startTimeText: "Starts in 9 min",
    group: "tonight",
    hostName: "Riya",
    attendeesCount: 12,
    seatsLeft: 3,
    isHighlightedForSeason: ["Study"],
  },
  {
    id: "event-deep-work",
    title: "Deep Work Daily Run - 4h block",
    type: "run",
    startTimeText: "Live - ends 11:30pm",
    group: "now",
    hostName: "Mai",
    attendeesCount: 18,
    seatsLeft: 5,
    isHighlightedForSeason: ["Study", "Ship"],
  },
  {
    id: "event-mcat-office",
    title: "MCAT King Office Hours",
    type: "office_hours",
    startTimeText: "Tonight - 9-11pm EST",
    group: "tonight",
    hostName: "Dr. Izzy",
    attendeesCount: 23,
    seatsLeft: 2,
    isHighlightedForSeason: ["Study"],
  },
  {
    id: "event-infra-ama",
    title: "Infra Interview AMA",
    type: "broadcast",
    startTimeText: "Wed - 7pm EST",
    group: "week",
    hostName: "Dev",
    hostCallSign: "Signal 7",
    attendeesCount: 41,
    isHighlightedForSeason: ["Ship"],
  },
  {
    id: "event-garden",
    title: "Astren Garden Wind-Down",
    type: "broadcast",
    startTimeText: "Tonight - 10pm EST",
    group: "tonight",
    hostName: "Astren Crew",
    attendeesCount: 16,
    isHighlightedForSeason: ["Recover"],
  },
  {
    id: "event-outora",
    title: "Outora Library Walkthrough",
    type: "run",
    startTimeText: "Fri - 5pm EST",
    group: "week",
    hostName: "Lumen",
    attendeesCount: 14,
    seatsLeft: 6,
    isHighlightedForSeason: ["Study", "Recover"],
  },
];

const bulletinItems: BulletinItem[] = [
  {
    id: "bulletin-mcat-pack",
    type: "mission_pack",
    title: "MCAT King just shipped: 6-Week CARS Deep Dive",
    description: "Daily CARS drills + review prompts tuned for April 2026 exams.",
    ctaLabel: "Preview pack",
    seasonTags: ["Study"],
    emphasis: "hero",
  },
  {
    id: "bulletin-syndicate",
    type: "syndicate",
    title: "New syndicate: Infra Interview Circle",
    description: "Weekly mocks for senior infra roles - 3 seats left.",
    ctaLabel: "View roster",
    seasonTags: ["Ship"],
    emphasis: "half",
  },
  {
    id: "bulletin-experiment",
    type: "experiment",
    title: "Experiment: Leak Hunter for Reddit",
    description: "Flag doomscroll leaks from Reddit before they melt your focus.",
    ctaLabel: "Run it",
    seasonTags: ["Study", "Ship"],
    emphasis: "half",
  },
  {
    id: "bulletin-win",
    type: "win",
    title: "Izzy hit a new CARS PR",
    description: "+3 points over last month's average.",
    seasonTags: ["Study"],
    emphasis: "small",
  },
  {
    id: "bulletin-announce",
    type: "announcement",
    title: "Astren Garden is in beta",
    description: "Soft landing between intense runs.",
    ctaLabel: "Enter Garden",
    seasonTags: ["Recover"],
    emphasis: "small",
  },
  {
    id: "bulletin-win2",
    type: "win",
    title: "Nia wrapped a 6-week Ship arc",
    description: "Shipped resume v3 + two mock panels.",
    seasonTags: ["Ship"],
    emphasis: "small",
  },
];

const realms: Realm[] = [
  {
    id: "realm-lab",
    name: "Hyperfocus Lab",
    vibe: "Where missions actually get built.",
    liveCountText: "5 inside now",
    state: "Open",
    description: "Silent pods, weekly arcs, and crewed runs.",
  },
  {
    id: "realm-library",
    name: "Outora Library",
    vibe: "3D stacks of everything you know.",
    liveCountText: "Quiet",
    state: "Quiet",
    description: "Knowledge graph, annotated packs, memory palaces.",
  },
  {
    id: "realm-garden",
    name: "Astren Garden",
    vibe: "Soft landing after hard runs.",
    liveCountText: "Opening soon",
    state: "Soon",
    description: "Recovery rituals, reflection prompts, slow radio.",
  },
  {
    id: "realm-rooftop",
    name: "Lunara Rooftop",
    vibe: "Debrief, brag, and breathe.",
    liveCountText: "3 hanging",
    state: "Open",
    description: "Post-run debriefs and light social orbit.",
  },
  {
    id: "realm-broadcasts",
    name: "Broadcasts",
    vibe: "Signals from the station core.",
    liveCountText: "1 live now",
    state: "Open",
    description: "AMAs, garden radios, and live study cams.",
  },
  {
    id: "realm-comms",
    name: "Comms",
    vibe: "Threads, alerts, and secure pings.",
    liveCountText: "Quiet",
    state: "Quiet",
    description: "Syndicate alerts and run recaps routed here.",
  },
];

const createSeededRandom = (seed: number) => {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
};

const shuffleWithSeed = <T,>(list: T[], seed: number) => {
  const random = createSeededRandom(seed);
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const badgeByType: Record<PresencePodType, string> = {
  hyperfocus_pod: "Hyperfocus",
  social_room: "Room",
  syndicate_run: "Run",
};

const badgeTone: Record<EventType, string> = {
  run: "Run",
  broadcast: "Broadcast",
  office_hours: "Office hours",
};

function GridCell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex flex-col">
      {children}
    </div>
  );
}

export default function DiscoverPage() {
  const { sidebarOpen, setSidebarOpen } = useHudStore((state) => ({
    sidebarOpen: state.sidebarOpen,
    setSidebarOpen: state.setSidebarOpen,
  }));
  const handleSidebarOpen = useCallback<Dispatch<SetStateAction<boolean>>>(
    (value) => setSidebarOpen(typeof value === "function" ? value(sidebarOpen) : value),
    [setSidebarOpen, sidebarOpen],
  );
  const [season, setSeason] = useState<Season>("Study");
  const [timeBudget, setTimeBudget] = useState<TimeBudget>("< 30 min");
  const [mode, setMode] = useState<Mode>("Either");
  const [shuffleKey, setShuffleKey] = useState<number>(1);
  const [selected, setSelected] = useState<DiscoverDetail | null>(null);

  // NEW: layout refs/state
  const shellRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const [gridHeight, setGridHeight] = useState<number | null>(null);

  // Expedition state
  const [expeditionState, setExpeditionState] = useState<ExpeditionState>("idle");
  const [expeditionPrompt, setExpeditionPrompt] = useState("");
  const [expeditionResults, setExpeditionResults] = useState<ExpeditionResult[]>([]);
  const expeditionTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const updateGridHeight = () => {
      if (!shellRef.current || !headerRef.current) return;

      const shellRect = shellRef.current.getBoundingClientRect();
      const headerRect = headerRef.current.getBoundingClientRect();

      const GAP_Y = 16; // Tailwind gap-4 between header and grid
      const available = shellRect.height - headerRect.height - GAP_Y;

      setGridHeight(Math.max(0, available));
    };

    updateGridHeight();
    window.addEventListener("resize", updateGridHeight);
    return () => window.removeEventListener("resize", updateGridHeight);
  }, []);

  // Avoid SSR/client mismatch by starting deterministic and randomizing after mount.
  useEffect(() => {
    setShuffleKey(Date.now());
  }, []);

  // Clear timeout on unmount
  useEffect(() => {
    return () => {
      if (expeditionTimeoutRef.current) {
        window.clearTimeout(expeditionTimeoutRef.current);
      }
    };
  }, []);

  const rollAgain = () => {
    setShuffleKey(prev => prev + 1);
  };

  const launchExpedition = (promptText: string) => {
    if (!promptText.trim()) return;

    setExpeditionState("running");
    setExpeditionPrompt(promptText);

    const seed = Date.now();
    const pods = shuffleWithSeed(presencePods, seed).slice(0, 1);
    const events = shuffleWithSeed(upcomingEvents, seed + 1).slice(0, 2);
    const bulletins = shuffleWithSeed(bulletinItems, seed + 2).slice(0, 1);

    const results: ExpeditionResult[] = [
      ...pods.map(p => ({
        id: `pod-${p.id}`,
        kind: "pod" as const,
        title: p.title,
        description: p.description,
        sourceId: p.id,
      })),
      ...events.map(e => ({
        id: `event-${e.id}`,
        kind: "event" as const,
        title: e.title,
        description: `${e.startTimeText} · ${e.hostName}`,
        sourceId: e.id,
      })),
      ...bulletins.map(b => ({
        id: `bulletin-${b.id}`,
        kind: "bulletin" as const,
        title: b.title,
        description: b.description,
        sourceId: b.id,
      })),
    ];

    // Simulate roaming delay
    expeditionTimeoutRef.current = window.setTimeout(() => {
      setExpeditionResults(results);
      setExpeditionState("complete");
    }, 1500);
  };

  const resetExpedition = () => {
    setExpeditionResults([]);
    setExpeditionState("idle");
    setExpeditionPrompt("");
  };

  const presenceList = useMemo(() => {
    const weighted = presencePods.map(pod => ({
      pod,
      weight: (pod.seasonTags?.includes(season) ? 1 : 0) + pod.peopleCount * 0.01,
    }));
    const sorted = weighted.sort((a, b) => b.weight - a.weight);
    return sorted.map(item => item.pod);
  }, [season]);

  const eventsByGroup = useMemo(() => {
    const highlight = (event: UpcomingEvent) => (event.isHighlightedForSeason?.includes(season) ? 1 : 0);
    const seededOrder = shuffleWithSeed(upcomingEvents, shuffleKey);
    return {
      now: seededOrder.filter(e => e.group === "now").sort((a, b) => highlight(b) - highlight(a)),
      tonight: seededOrder.filter(e => e.group === "tonight").sort((a, b) => highlight(b) - highlight(a)),
      week: seededOrder.filter(e => e.group === "week").sort((a, b) => highlight(b) - highlight(a)),
    };
  }, [season, shuffleKey]);

  const realmCards = useMemo(() => shuffleWithSeed(realms, shuffleKey), [shuffleKey]);

  const sidebarGroups = [
    {
      title: "Studio",
      items: [
        { label: "Hyperfocus Lab", href: "/lab", icon: <Zap className="h-5 w-5 flex-shrink-0" /> },
        { label: "Broadcasts", href: "/episodes", icon: <Radio className="h-5 w-5 flex-shrink-0" /> },
        { label: "Connections", href: "/connections", icon: <Link2 className="h-5 w-5 flex-shrink-0" /> },
      ],
    },
    {
      title: "Social",
      items: [
        { label: "Co-Conspirators", href: "/co-conspirators", icon: <Users className="h-5 w-5 flex-shrink-0" /> },
        { label: "Syndicates", href: "/syndicates", icon: <Group className="h-5 w-5 flex-shrink-0" /> },
        { label: "Comms", href: "/comms", icon: <MessageSquare className="h-5 w-5 flex-shrink-0" /> },
        { label: "Discover", href: "/discover", icon: <Compass className="h-5 w-5 flex-shrink-0" /> },
      ],
    },
    {
      title: "Realms",
      items: [
        { label: "Outora Library", href: "/outora-library", icon: <BookOpen className="h-5 w-5 flex-shrink-0" /> },
        { label: "Astren Garden", href: "/astren-garden", icon: <Flower className="h-5 w-5 flex-shrink-0" /> },
        { label: "Lunara Rooftop", href: "/lunara-rooftop", icon: <Moon className="h-5 w-5 flex-shrink-0" /> },
      ],
    },
  ];

  const Logo = () => (
    <div className="flex items-center gap-3 py-1 text-xs font-display font-semibold uppercase tracking-[0.35em] text-slate-300">
      <div className="h-6 w-6 flex-shrink-0 rounded-full border border-white/20 bg-cyan-neon/25 shadow-[0_0_15px_rgba(34,211,238,0.5)]" />
      <span className="whitespace-pre font-medium text-white">Out-of-Scope</span>
    </div>
  );

  const LogoIcon = () => (
    <div className="flex items-center justify-center py-1">
      <div className="h-6 w-6 flex-shrink-0 rounded-full border border-white/20 bg-cyan-neon/25 shadow-[0_0_15px_rgba(34,211,238,0.5)]" />
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#050609] text-white">
      <div className="z-30 flex h-full flex-col">
        <Sidebar open={sidebarOpen} setOpen={handleSidebarOpen}>
          <SidebarBody
            className={cn(
              "justify-between gap-10 text-white h-full bg-[#05080f]/85 backdrop-blur-2xl border-r border-cyan-neon/35 shadow-[7px_0_22px_rgba(34,211,238,0.12)] pt-4 pb-24",
              sidebarOpen ? "px-3" : "px-1"
            )}
          >
            <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
              {sidebarOpen ? <Logo /> : <LogoIcon />}
              <div className="mt-6 flex flex-col gap-6">
                {sidebarGroups.map((group, idx) => (
                  <div key={idx} className="flex flex-col gap-1">
                    <SidebarSection title={group.title} className="font-display" />
                    {group.items.map((link, linkIdx) => (
                      <SidebarLink key={linkIdx} link={link} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <SidebarLink
                link={{
                  label: "Connor",
                  href: "#",
                  icon: (
                    <div className="h-7 w-7 flex-shrink-0 rounded-full border border-cyan-neon/40 bg-white/10 shadow-[0_0_16px_rgba(34,211,238,0.35)]" />
                  ),
                }}
              />
            </div>
          </SidebarBody>
        </Sidebar>
      </div>

      <div className="relative h-full flex-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-10 top-16 h-64 w-64 rounded-full bg-cyan-500/10 blur-[110px]" />
          <div className="absolute bottom-10 right-0 h-72 w-72 rounded-full bg-indigo-500/10 blur-[130px]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(14,116,144,0.08),rgba(1,5,10,0))]" />
        </div>

        {/* FULL-WIDTH STACK: header panel + 2×2 grid */}
        <div
          ref={shellRef}
          className="relative z-10 mx-auto flex h-full w-full flex-col gap-4 px-6 py-4"
        >
          {/* HEADER AS ITS OWN PANEL */}
          <header ref={headerRef} className="shrink-0">
            <div className="rounded-xl border border-white/5 bg-white/[0.02] px-6 py-4 shadow-[0_10px_40px_-20px_rgba(34,211,238,0.5)] backdrop-blur-sm space-y-4">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-cyan-200/70">Atrium</p>
              <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Discover</h1>
              <p className="mt-2 max-w-3xl text-sm text-slate-300">
                See where everyone is, what&apos;s about to happen, and what&apos;s new in the Out-of-Scope universe.
              </p>
            </div>
            <SeasonHud
              season={season}
              timeBudget={timeBudget}
              mode={mode}
              onSeasonChange={setSeason}
              onTimeChange={setTimeBudget}
              onModeChange={setMode}
              onRoll={rollAgain}
            />
            </div>
          </header>

          {/* 2×2 GRID TAKES THE REST OF THE HEIGHT */}
          <main className="flex-1 min-h-0">
            <div
              style={gridHeight != null ? { height: gridHeight } : undefined}
              className="grid min-h-0 gap-4 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]"
            >
              <GridCell>
                <Panel
                  title="Now in Out-of-Scope"
                  subtitle="People currently running, lurking, and scheming."
                >
                  <NowPresenceStrip
                    pods={presenceList}
                    onSelect={pod => setSelected({ id: pod.id, type: "presence_pod", pod })}
                  />
                </Panel>
              </GridCell>

              <GridCell>
                <Panel
                  title="Upcoming Signals"
                  subtitle="Today in your orbit."
                >
                  <TodayTimelinePanel
                eventsByGroup={eventsByGroup}
                season={season}
                onSelect={event => setSelected({ id: event.id, type: "event", event })}
              />
                </Panel>
              </GridCell>

              <GridCell>
                <Panel
                  title="Realms of Out-of-Scope"
                  subtitle="Different corners of the station, each with its own gravity."
                >
                  <RealmsSection
                    realms={realmCards}
                    onSelect={realm => setSelected({ id: realm.id, type: "realm", realm })}
                  />
                </Panel>
              </GridCell>

              <GridCell>
                <Panel
                  title="Glyph Expedition"
                  subtitle="Send your avatar roaming the station for you."
                >
                  <ExpeditionDock
                    season={season}
                    state={expeditionState}
                    prompt={expeditionPrompt}
                    setPrompt={setExpeditionPrompt}
                    results={expeditionResults}
                    onLaunch={launchExpedition}
                    onReset={resetExpedition}
                    onSelectResult={result => {
                      if (result.kind === "pod") {
                        const pod = presencePods.find(p => p.id === result.sourceId);
                        if (pod) setSelected({ id: pod.id, type: "presence_pod", pod });
                      } else if (result.kind === "event") {
                        const event = upcomingEvents.find(e => e.id === result.sourceId);
                        if (event) setSelected({ id: event.id, type: "event", event });
                      } else if (result.kind === "bulletin") {
                        const item = bulletinItems.find(b => b.id === result.sourceId);
                        if (item) setSelected({ id: item.id, type: "bulletin", item });
                      }
                    }}
                  />
                </Panel>
              </GridCell>
            </div>
          </main>

        </div>
      </div>

      <DiscoverDetailDrawer detail={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function Panel({
  title,
  subtitle,
  className,
  headerRight,
  children,
}: {
  title: string;
  subtitle?: string;
  className?: string;
  headerRight?: ReactNode;
  children: ReactNode;
}) {
  return (
          <section
      className={cn(
        "flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/5 bg-white/[0.02] shadow-[0_10px_40px_-20px_rgba(34,211,238,0.5)] backdrop-blur-sm",
        className,
      )}
    >
      <div className="flex shrink-0 items-center justify-between px-4 pt-3 pb-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-cyan-200/70">{title}</p>
          {subtitle ? <h2 className="mt-1 text-sm text-slate-100">{subtitle}</h2> : null}
        </div>
        {headerRight}
      </div>
      <div className="flex-1 min-h-0 overflow-hidden px-4 pb-4 pt-1 flex flex-col">
        {children}
      </div>
          </section>
  );
}

function NowPresenceStrip({ pods, onSelect }: { pods: PresencePod[]; onSelect: (pod: PresencePod) => void }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col justify-center">
      <div className="flex gap-3 overflow-x-auto py-2 no-scrollbar">
        {pods.map(pod => (
          <PresencePodCard key={pod.id} pod={pod} onSelect={onSelect} />
        ))}
        </div>
      </div>
  );
}

function TodayTimelinePanel({
  eventsByGroup,
  season,
  onSelect,
}: {
  eventsByGroup: { now: UpcomingEvent[]; tonight: UpcomingEvent[]; week: UpcomingEvent[] };
  season: Season;
  onSelect: (event: UpcomingEvent) => void;
}) {
  const [tab, setTab] = useState<"now" | "tonight" | "week">("now");

  const groups: { key: "now" | "tonight" | "week"; label: string }[] = [
    { key: "now", label: "Now" },
    { key: "tonight", label: "Tonight" },
    { key: "week", label: "This week" },
  ];

  const events = eventsByGroup[tab] ?? [];

  return (
    <>
      <div className="mb-3 flex items-center justify-between text-xs">
        <div className="inline-flex rounded-full bg-white/5 p-1">
          {groups.map(g => (
            <button
              key={g.key}
              onClick={() => setTab(g.key)}
              className={cn(
                "rounded-full px-3 py-1 text-xs",
                tab === g.key ? "bg-cyan-500/20 text-cyan-100" : "text-slate-400",
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="hidden items-center gap-1 text-[10px] uppercase tracking-[0.2em] text-slate-500 sm:flex">
          <Clock3 className="h-3 w-3" />
          <span>Timeline</span>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
        {events.map(event => (
          <EventCard key={event.id} event={event} season={season} onSelect={onSelect} />
        ))}
      </div>
    </>
  );
}

function ExpeditionDock({
  season,
  state,
  prompt,
  setPrompt,
  results,
  onLaunch,
  onReset,
  onSelectResult,
}: {
  season: Season;
  state: ExpeditionState;
  prompt: string;
  setPrompt: (value: string) => void;
  results: ExpeditionResult[];
  onLaunch: (prompt: string) => void;
  onReset: () => void;
  onSelectResult: (result: ExpeditionResult) => void;
}) {
  return (
    <div className="flex flex-1 min-h-0 flex-col gap-4">
      <div className="flex items-center gap-3 shrink-0">
        <div className="relative">
          <div className="h-10 w-10 rounded-full border border-cyan-400/60 bg-white/5 shadow-[0_0_20px_rgba(34,211,238,0.7)] flex items-center justify-center">
            <Zap className="h-5 w-5 text-cyan-300" />
          </div>
          {state === "running" ? (
            <motion.span
              className="pointer-events-none absolute inset-0 rounded-full border border-cyan-400/40"
              initial={{ opacity: 0.4, scale: 1 }}
              animate={{ opacity: 0, scale: 1.4 }}
              transition={{ repeat: Infinity, duration: 1.4, ease: "easeOut" }}
            />
          ) : null}
        </div>
        <div className="text-xs text-slate-300">
          <p className="font-medium text-slate-100">Your Glyph</p>
          <p className="text-[11px] text-slate-400">
            {state === "idle" && "Idling in the station. Send them scouting?"}
            {state === "running" && "Roaming the station for a moment..."}
            {state === "complete" && "Returned with a few doors worth opening."}
          </p>
        </div>
      </div>

      <div className="space-y-2 shrink-0">
        <label className="text-[10px] uppercase tracking-wide text-cyan-200/50">Expedition brief</label>
        <input
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="e.g. Find 2 MCAT CARS runs and 1 person to co-study with"
          disabled={state === "running" || state === "complete"}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey && state === "idle") {
              onLaunch(prompt);
            }
          }}
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
        />

        {state === "idle" ? (
          <div className="flex flex-wrap gap-2">
            {["MCAT CARS sprint", "Infra interview month", "Sunday reset rituals", "ADHD admin corner"].map(suggestion => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setPrompt(suggestion)}
                className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-slate-300 hover:bg-white/10"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {state === "idle" || state === "running" ? (
        <div className="mt-auto shrink-0">
          <button
            type="button"
            onClick={() => onLaunch(prompt)}
            disabled={state !== "idle" || !prompt.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500/20 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {state === "running" ? (
              <>
                <Sparkles className="h-3 w-3 animate-spin" />
                Roaming...
              </>
            ) : (
              <>
                <Compass className="h-3 w-3" />
                Send on expedition
              </>
            )}
          </button>
        </div>
      ) : null}

      {state === "running" || state === "complete" ? (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
           {state === "running" ? (
             <div className="space-y-2 pt-2">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-12 w-full animate-pulse rounded-lg bg-white/5" />
                ))}
             </div>
           ) : null}

           {state === "complete" ? (
             <div className="space-y-2 pt-2 pb-2">
               {results.map(result => (
                 <button
                   key={result.id}
                   onClick={() => onSelectResult(result)}
                   className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-left transition hover:bg-white/5"
                 >
                   <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-sm bg-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-cyan-100">
                          {result.kind === "pod" ? "Pod" : result.kind === "event" ? "Event" : "Pack"}
                        </span>
                        <h4 className="truncate text-xs font-medium text-slate-200">{result.title}</h4>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-slate-400">{result.description}</p>
                   </div>
                   <ArrowRight className="h-3 w-3 flex-shrink-0 text-cyan-500/50" />
                 </button>
               ))}
               <button
                  onClick={onReset}
                  className="mt-3 w-full rounded-lg border border-dashed border-white/10 py-2 text-[10px] uppercase tracking-wide text-slate-400 hover:border-cyan-500/30 hover:text-cyan-100"
               >
                 Run another expedition
               </button>
             </div>
           ) : null}
        </div>
      ) : null}
      
      {state === "idle" && (
        <div className="mt-4 flex flex-1 items-center justify-center text-center">
            <p className="max-w-[200px] text-xs text-slate-500">
                Results will land here once your Glyph returns.
            </p>
        </div>
      )}
    </div>
  );
}

function SeasonHud({
  season,
  timeBudget,
  mode,
  onSeasonChange,
  onTimeChange,
  onModeChange,
  onRoll,
}: {
  season: Season;
  timeBudget: TimeBudget;
  mode: Mode;
  onSeasonChange: (season: Season) => void;
  onTimeChange: (time: TimeBudget) => void;
  onModeChange: (mode: Mode) => void;
  onRoll: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-3">
          <ChipGroup label="Season" chips={["Study", "Ship", "Recover"] as Season[]} value={season} onChange={onSeasonChange} />
          <ChipGroup
            label="Time"
            chips={["< 30 min", "1-2 hours", "Weekend"] as TimeBudget[]}
            value={timeBudget}
            onChange={onTimeChange}
          />
          <ChipGroup label="Mode" chips={["Solo", "With others", "Either"] as Mode[]} value={mode} onChange={onModeChange} />
        </div>
        <button
          onClick={onRoll}
          className="inline-flex items-center gap-2 rounded-full border border-cyan-400/50 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-100 hover:bg-cyan-500/20"
        >
          <Sparkles className="h-4 w-4" />
          Roll again
        </button>
    </div>
  );
}

function ChipGroup<T extends string>({
  label,
  chips,
  value,
  onChange,
}: {
  label: string;
  chips: T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{label}</span>
      <div className="flex items-center gap-2">
        {chips.map(chip => (
          <button
            key={chip}
            onClick={() => onChange(chip)}
            className={cn(
              "rounded-full px-3 py-1 text-xs transition-all",
              chip === value
                ? "bg-cyan-400/20 text-cyan-100 shadow-[0_0_0_1px_rgba(34,211,238,0.5)]"
                : "bg-white/5 text-slate-300 hover:bg-white/10"
            )}
          >
            {chip}
          </button>
        ))}
      </div>
    </div>
  );
}

function PresencePodCard({ pod, onSelect }: { pod: PresencePod; onSelect: (pod: PresencePod) => void }) {
  const color =
    pod.type === "hyperfocus_pod" ? "from-cyan-500/30" : pod.type === "social_room" ? "from-indigo-500/30" : "from-emerald-500/30";
  return (
    <motion.button
      whileHover={{ scale: 1.02, translateY: -2 }}
      transition={{ type: "spring", stiffness: 220, damping: 18 }}
      onClick={() => onSelect(pod)}
      className="relative flex w-64 flex-shrink-0 flex-col gap-2 rounded-lg border border-white/5 bg-white/[0.03] px-4 py-3 text-left shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_15px_40px_-24px_rgba(34,211,238,0.7)]"
    >
      <div className={cn("absolute inset-0 rounded-lg bg-gradient-to-br opacity-40 blur-xl", color, "to-transparent")} />
      <div className="relative z-10 flex items-center justify-between">
        <span className="text-sm font-medium">{pod.title}</span>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-cyan-100">
          {badgeByType[pod.type]}
        </span>
      </div>
      <div className="relative z-10 flex items-center gap-2 text-xs text-slate-300">
        <div className="flex -space-x-2">
          {pod.avatars.slice(0, 4).map((avatar, idx) => (
            <span
              key={avatar}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-slate-900/80 text-[10px]"
            >
              {avatar}
            </span>
          ))}
          {pod.peopleCount > 4 ? (
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-cyan-500/20 text-[10px]">
              +{pod.peopleCount - 4}
            </span>
          ) : null}
        </div>
        <span className="text-cyan-100">{pod.status}</span>
      </div>
      <p className="relative z-10 text-xs text-slate-400">{pod.description}</p>
    </motion.button>
  );
}

function EventCard({ event, season, onSelect }: { event: UpcomingEvent; season: Season; onSelect: (event: UpcomingEvent) => void }) {
  const highlighted = event.isHighlightedForSeason?.includes(season);
  return (
    <motion.button
      whileHover={{ scale: 1.01 }}
      onClick={() => onSelect(event)}
      className={cn(
        "group flex w-full items-center justify-between gap-4 rounded-lg border border-white/5 bg-white/[0.03] px-4 py-3 text-left transition",
        highlighted ? "shadow-[0_0_0_1px_rgba(34,211,238,0.6),0_12px_50px_-30px_rgba(34,211,238,0.9)]" : "hover:border-cyan-500/40"
      )}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-xs text-cyan-100">
          <Radio className="h-4 w-4" />
          <span>{event.startTimeText}</span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-cyan-100">
            {badgeTone[event.type]}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{event.title}</h3>
          <span className="text-xs text-slate-400">{event.hostCallSign ? `${event.hostName} - ${event.hostCallSign}` : event.hostName}</span>
        </div>
        <div className="text-xs text-slate-400">
          {event.attendeesCount} joined {event.seatsLeft ? `- ${event.seatsLeft} seats left` : "- Open drop-in"}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-500/20 text-xs font-semibold text-cyan-100">
          {event.hostName.slice(0, 2).toUpperCase()}
        </div>
        <ArrowRight className="h-4 w-4 text-cyan-200 opacity-0 transition group-hover:opacity-100" />
      </div>
    </motion.button>
  );
}

function RealmsSection({ realms, onSelect }: { realms: Realm[]; onSelect: (realm: Realm) => void }) {
  return (
      <div className="relative flex-1 min-h-0">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.08),rgba(2,4,10,0))]" />
        <div className="relative grid h-full grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-2 pr-1">
          {realms.map(realm => (
            <RealmCard key={realm.id} realm={realm} onSelect={onSelect} />
          ))}
        </div>
      </div>
  );
}

function RealmCard({ realm, onSelect }: { realm: Realm; onSelect: (realm: Realm) => void }) {
  const icon = realm.name.includes("Lab") ? <Activity className="h-4 w-4" /> : realm.name.includes("Library") ? <Map className="h-4 w-4" /> : realm.name.includes("Garden") ? <Compass className="h-4 w-4" /> : realm.name.includes("Broadcast") ? <Radio className="h-4 w-4" /> : <Network className="h-4 w-4" />;
  return (
    <motion.button
      whileHover={{ scale: 1.01, y: -2 }}
      onClick={() => onSelect(realm)}
      className="relative flex h-full flex-col gap-2 rounded-lg border border-white/5 bg-white/[0.03] p-4 text-left shadow-[0_0_0_1px_rgba(255,255,255,0.03)] min-h-[100px]"
    >
      <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-cyan-500/10 to-transparent opacity-50" />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs text-cyan-100">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-500/15">{icon}</span>
          <div>
            <p className="text-sm font-semibold">{realm.name}</p>
            <p className="text-xs text-slate-400">{realm.vibe}</p>
          </div>
        </div>
        <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] uppercase tracking-wide text-slate-300">{realm.state}</span>
      </div>
      <div className="relative flex items-center justify-between text-xs text-slate-300 mt-auto">
        <span className="truncate mr-2">{realm.description}</span>
        <span className="text-cyan-100 whitespace-nowrap">{realm.liveCountText}</span>
      </div>
    </motion.button>
  );
}

function DiscoverDetailDrawer({ detail, onClose }: { detail: DiscoverDetail | null; onClose: () => void }) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <AnimatePresence>
      {detail ? (
        <>
          <motion.div
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            className="fixed right-0 top-0 z-40 h-full w-[420px] max-w-full border-l border-white/10 bg-[#050814] shadow-2xl"
            initial={{ x: 480 }}
            animate={{ x: 0 }}
            exit={{ x: 480 }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
          >
            <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-cyan-200/70">
                <Sparkles className="h-4 w-4" />
                <span>Detail</span>
              </div>
              <button onClick={onClose} aria-label="Close" className="rounded-full bg-white/5 p-2 text-slate-300 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 px-5 py-6">
              <DrawerContent detail={detail} />
              <button
                onClick={() => {
                  // CTA clicked - detail action pending implementation
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500/20 px-4 py-3 text-sm font-medium text-cyan-100 hover:bg-cyan-500/30"
              >
                <ArrowRight className="h-4 w-4" />
                {ctaLabel(detail)}
              </button>
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}

function DrawerContent({ detail }: { detail: DiscoverDetail }) {
  switch (detail.type) {
    case "presence_pod":
      return (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{detail.pod.title}</h3>
          <p className="text-sm text-slate-300">{detail.pod.description}</p>
          <div className="text-xs text-slate-400">Status: {detail.pod.status}</div>
        </div>
      );
    case "event":
      return (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{detail.event.title}</h3>
          <p className="text-sm text-slate-300">Host: {detail.event.hostName}</p>
          <div className="text-xs text-slate-400">{detail.event.attendeesCount} already in</div>
        </div>
      );
    case "bulletin":
      return (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{detail.item.title}</h3>
          <p className="text-sm text-slate-300">{detail.item.description}</p>
        </div>
      );
    case "realm":
      return (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{detail.realm.name}</h3>
          <p className="text-sm text-slate-300">{detail.realm.description}</p>
          <p className="text-xs text-slate-400">{detail.realm.liveCountText}</p>
        </div>
      );
    case "lane_person":
      return (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{detail.person.name}</h3>
          <p className="text-sm text-slate-300">{detail.person.tagline}</p>
          <p className="text-xs text-slate-400">{detail.person.currentlyDoing}</p>
        </div>
      );
    default:
      return null;
  }
}

function ctaLabel(detail: DiscoverDetail) {
  switch (detail.type) {
    case "presence_pod":
      return detail.pod.type === "hyperfocus_pod" ? "Start a solo block" : "Drop into room";
    case "event":
      return "Join run";
    case "bulletin":
      return detail.item.ctaLabel ?? "Open";
    case "realm":
      return `Enter ${detail.realm.name}`;
    case "lane_person":
      return "View profile";
    default:
      return "Open";
  }
}
