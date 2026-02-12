"use client";

import { cn } from "@/lib/utils";
import { BentoGrid } from "@backbay/glia";
import {
  ConnectionCard,
  HeroParallax,
  Sidebar,
  SidebarBody,
  SidebarLink,
  SidebarSection,
  SideglyphCard,
} from "@/compat/oos-stubs";
import { motion } from "framer-motion";
import {
  BookOpen,
  Calendar,
  Chrome,
  Code,
  Compass,
  Flower,
  Globe,
  Group,
  Link2,
  Mail,
  MessageSquare,
  Monitor,
  Moon,
  Radio,
  Search,
  Smartphone,
  Terminal,
  Users,
  Webhook,
  Zap
} from "lucide-react";
import { useCallback, useState, type Dispatch, type SetStateAction } from "react";

import { useHudStore } from "@/state/hudStore";

// --- Types ---
type ConnectionCategory = "Apps" | "Browser" | "Data Sources" | "Automations" | "Utility" | "Integration" | "Developer Tool" | "Mobile App";

interface ConnectionItem {
  id: string;
  name: string;
  icon: React.ReactNode;
  label: string;
  category: ConnectionCategory;
  status: "connected" | "disconnected" | "comingSoon";
  description: string;
  scopes?: string[];
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

// --- Data ---
const CONNECTIONS: ConnectionItem[] = [
  {
    id: "sideglyph",
    name: "Sideglyph",
    icon: <Chrome className="h-5 w-5" />,
    label: "Browser",
    category: "Browser",
    status: "disconnected",
    description: "Turn any tab into a mission. Capture pages, threads, and docs and we’ll weave them into your Out-of-Scope universe.",
    scopes: ["URLs", "Highlights", "Screenshots"],
    primaryAction: { label: "Install extension", onClick: () => {} },
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    icon: <Calendar className="h-5 w-5" />,
    label: "Data source",
    category: "Data Sources",
    status: "disconnected",
    description: "Let Out-of-Scope see your time so we can defend it – turn events into missions and nudge you before focus gets ambushed.",
    scopes: ["Events", "Free/Busy"],
    primaryAction: { label: "Connect Google Calendar", onClick: () => {} },
  },
  {
    id: "atrium-mobile",
    name: "Atrium Mobile",
    icon: <Smartphone className="h-5 w-5" />,
    label: "Mobile App",
    category: "Apps",
    status: "comingSoon",
    description: "Take your missions with you. Sync presence and streaks across devices.",
    primaryAction: { label: "Notify me", onClick: () => {} },
  },
  {
    id: "hyperfocus-lab",
    name: "Hyperfocus Lab",
    icon: <Monitor className="h-5 w-5" />,
    label: "Desktop app",
    category: "Apps",
    status: "connected",
    description: "A dedicated focus cockpit for your Mac/PC. Deep work timers, presence, and streaks – all synced back to your Atrium.",
    scopes: ["Sessions", "Streaks", "Presence"],
    primaryAction: { label: "Download Hyperfocus Lab", onClick: () => {} },
    },
  {
    id: "outora-library",
    name: "Outora Library",
    icon: <BookOpen className="h-5 w-5" />,
    label: "App",
    category: "Apps",
    status: "connected",
    description: "Your personal study stacks. Connect reading sessions, cards, and notes into missions, streaks, and pods.",
    scopes: ["Reading time", "Cards", "Bookmarks"],
    primaryAction: { label: "Open Outora Library", onClick: () => {} },
  },
  {
    id: "quick-capture-email",
    name: "Quick Capture Email",
    icon: <Mail className="h-5 w-5" />,
    label: "Utility",
    category: "Browser", // Grouping under Browser/Capture broadly
    status: "connected",
    description: "Forward emails to a unique address to turn them into missions or reading items.",
    scopes: ["Email"],
    primaryAction: { label: "Copy address", onClick: () => {} },
  },
  {
    id: "rss-feeds",
    name: "RSS / Feeds",
    icon: <Globe className="h-5 w-5" />,
    label: "Data source",
    category: "Browser",
    status: "comingSoon",
    description: "Ingest feeds for ambient signals and mission generation.",
    primaryAction: { label: "Notify me", onClick: () => {} },
  },
  {
    id: "apple-calendar",
    name: "Apple Calendar",
    icon: <Calendar className="h-5 w-5" />,
    label: "Data source",
    category: "Data Sources",
    status: "comingSoon",
    description: "Sync your iCloud calendars for mission planning.",
    primaryAction: { label: "Notify me", onClick: () => {} },
  },
  {
    id: "linear",
    name: "Linear",
    icon: <Code className="h-5 w-5" />,
    label: "Integration",
    category: "Automations", // Or Tasks/Knowledge
    status: "connected",
    description: "Sync issues and cycles to your mission board. Automatically track dev time.",
    scopes: ["Issues", "Cycles", "Comments"],
    primaryAction: { label: "Manage", onClick: () => {} },
  },
  {
    id: "notion",
    name: "Notion",
    icon: <BookOpen className="h-5 w-5" />,
    label: "Integration",
    category: "Automations",
    status: "disconnected",
    description: "Import pages and databases as mission contexts.",
    scopes: ["Pages", "Databases"],
    primaryAction: { label: "Connect Notion", onClick: () => {} },
  },
  {
    id: "webhooks-api",
    name: "Webhooks & API",
    icon: <Webhook className="h-5 w-5" />,
    label: "Automation",
    category: "Automations",
    status: "connected",
    description: "Wire anything into Out-of-Scope with a simple webhook or API key. Perfect for hackers, scripts, and home-rolled stacks.",
    scopes: ["Missions", "Metrics", "Signals"],
    primaryAction: { label: "View docs", onClick: () => {} },
  },
  {
    id: "cli",
    name: "CLI",
    icon: <Terminal className="h-5 w-5" />,
    label: "Developer Tool",
    category: "Automations",
    status: "comingSoon",
    description: "Control your missions from the terminal.",
    primaryAction: { label: "Notify me", onClick: () => {} },
  },
];

// --- Mock Data for Sidebar ---
const sidebarGroups = [
  {
    title: "Studio",
    items: [
      {
        label: "Hyperfocus Lab",
        href: "/lab",
        icon: <Zap className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Broadcasts",
        href: "/episodes",
        icon: <Radio className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Connections",
        href: "/connections",
        icon: <Link2 className="h-5 w-5 flex-shrink-0" />,
      },
    ],
  },
  {
    title: "Social",
    items: [
      {
        label: "Co-Conspirators",
        href: "/co-conspirators",
        icon: <Users className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Syndicates",
        href: "/syndicates",
        icon: <Group className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Comms",
        href: "/comms",
        icon: <MessageSquare className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Discover",
        href: "/discover",
        icon: <Compass className="h-5 w-5 flex-shrink-0" />,
      },
    ],
  },
  {
    title: "Realms",
    items: [
      {
        label: "Outora Library",
        href: "/outora-library",
        icon: <BookOpen className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Astren Garden",
        href: "/astren-garden",
        icon: <Flower className="h-5 w-5 flex-shrink-0" />,
      },
      {
        label: "Lunara Rooftop",
        href: "/lunara-rooftop",
        icon: <Moon className="h-5 w-5 flex-shrink-0" />,
      },
    ],
  },
];

const Logo = () => (
  <div className="flex items-center gap-3 py-1 text-xs font-display font-semibold uppercase tracking-[0.35em] text-slate-300">
    <div className="h-6 w-6 flex-shrink-0 rounded-full border border-white/20 bg-cyan-neon/25 shadow-[0_0_15px_rgba(34,211,238,0.5)]" />
    <motion.span
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="whitespace-pre font-medium text-white"
    >
      Out-of-Scope
    </motion.span>
  </div>
);

const LogoIcon = () => (
  <div className="flex items-center justify-center py-1">
    <div className="h-6 w-6 flex-shrink-0 rounded-full border border-white/20 bg-cyan-neon/25 shadow-[0_0_15px_rgba(34,211,238,0.5)]" />
  </div>
);

export default function ConnectionsPage() {
  const { sidebarOpen, setSidebarOpen } = useHudStore((state) => ({
    sidebarOpen: state.sidebarOpen,
    setSidebarOpen: state.setSidebarOpen,
  }));
  const handleSidebarOpen = useCallback<Dispatch<SetStateAction<boolean>>>(
    (value) => setSidebarOpen(typeof value === "function" ? value(sidebarOpen) : value),
    [setSidebarOpen, sidebarOpen],
  );
  const [activeFilter, setActiveFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const filters = ["All", "Apps", "Browser", "Data Sources", "Automations"];

  // Filter Logic
  const filteredConnections = CONNECTIONS.filter((item) => {
    const matchesFilter =
      activeFilter === "All" || item.category === activeFilter || 
      (activeFilter === "Apps" && (item.category === "Apps" || item.category === "Mobile App")) ||
      (activeFilter === "Browser" && (item.category === "Browser")) ||
      (activeFilter === "Data Sources" && (item.category === "Data Sources")) ||
      (activeFilter === "Automations" && (item.category === "Automations"));
    
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[#050609] text-white">
      {/* Zone 1: Global Sidebar */}
      <div className="flex-shrink-0 z-40 h-full">
        <Sidebar open={sidebarOpen} setOpen={handleSidebarOpen}>
          <SidebarBody
            className={cn(
              "justify-between gap-10 text-white h-full bg-[#05080f]/95 backdrop-blur-2xl border-r border-cyan-neon/20 shadow-[7px_0_22px_rgba(34,211,238,0.08)] pt-4 pb-24",
              sidebarOpen ? "px-3" : "px-1"
            )}
          >
            <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
              {sidebarOpen ? <Logo /> : <LogoIcon />}
              <div className="mt-[24px] flex flex-col gap-6">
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

      {/* Zone 2: Inner Left Rail */}
      <div className="hidden w-64 flex-shrink-0 flex-col border-r border-white/5 bg-[#05080f]/50 p-6 backdrop-blur-sm lg:flex">
        <div className="mb-8">
          <h2 className="font-display text-xl font-semibold text-white">
            Connections
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Wire Out-of-Scope into the rest of your world.
          </p>
        </div>

        <div className="mb-8 flex items-center gap-2 text-[10px] font-medium text-slate-500">
          <span className="flex items-center gap-1 text-cyan-neon">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-neon shadow-[0_0_6px_rgba(34,211,238,0.8)]" />
            4 Connected
          </span>
          <span>·</span>
          <span>3 Recommended</span>
          <span>·</span>
          <span>6 Coming soon</span>
        </div>

        <div className="mt-auto">
          <button className="text-xs text-slate-500 hover:text-slate-300 transition-colors">
            Trust & privacy
          </button>
        </div>
      </div>

      {/* Zone 3: Main Content Area */}
      <div className="flex-1 overflow-y-auto bg-[#050609]">
        <HeroParallax
          connections={[...CONNECTIONS, ...CONNECTIONS]} // Duplicate to ensure enough items for parallax rows
          header={
            <div className="max-w-2xl">
              <h1 className="mb-3 font-display text-4xl font-bold tracking-tight text-white">
                Plug in your orbit.
              </h1>
              <p className="text-lg text-slate-400">
                Connect Sideglyph, your calendar, and the tools that run your life.
                We’ll turn them into missions, signals, and streaks.
              </p>
            </div>
          }
        />
        
        <div className="mx-auto max-w-7xl px-8 pb-20 -mt-[40vh] relative z-20">
          {/* Search & Filter Controls */}
          <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-center md:justify-between bg-[#050609]/80 backdrop-blur-xl p-6 rounded-2xl border border-white/5">
              <h2 className="text-xl font-semibold text-white">All Connections</h2>
              <div className="flex flex-col gap-4 md:flex-row md:items-center">
               <div className="relative">
                 <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                 <input 
                   type="text"
                   placeholder="Search connections..."
                   value={searchQuery}
                   onChange={(e) => setSearchQuery(e.target.value)}
                   className="h-10 w-full rounded-lg border border-white/10 bg-white/5 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-neon/30 focus:outline-none focus:ring-1 focus:ring-cyan-neon/30 md:w-64"
                 />
               </div>
               <div className="flex gap-1 overflow-x-auto pb-2 md:pb-0">
                 {filters.map((filter) => (
                   <button
                     key={filter}
                     onClick={() => setActiveFilter(filter)}
                     className={cn(
                       "whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors",
                       activeFilter === filter
                         ? "bg-cyan-neon/10 text-cyan-neon ring-1 ring-cyan-neon/30"
                         : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
                     )}
                   >
                     {filter}
                   </button>
                 ))}
               </div>
            </div>
          </div>

          {/* Main Grid */}
          <BentoGrid className="mx-auto md:auto-rows-[20rem]">
            {filteredConnections.map((item, i) => (
              item.id === "sideglyph" ? (
                <SideglyphCard
                  key={item.id}
                  className={cn("h-full", (i % 4 === 0 || i % 4 === 3) ? "md:col-span-2" : "md:col-span-1")}
                />
              ) : (
                <ConnectionCard
                  key={item.id}
                  icon={item.icon}
                  name={item.name}
                  label={item.label}
                  status={item.status}
                  description={item.description}
                  scopes={item.scopes}
                  primaryAction={item.primaryAction}
                  className={cn("h-full", (i % 4 === 0 || i % 4 === 3) ? "md:col-span-2" : "md:col-span-1")}
                />
              )
            ))}
            {filteredConnections.length === 0 && (
              <div className="col-span-full flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/5 text-center">
                <p className="text-slate-400">No connections found matching your criteria.</p>
                <button 
                  onClick={() => {setActiveFilter("All"); setSearchQuery("");}}
                  className="mt-2 text-sm text-cyan-neon hover:underline"
                >
                  Clear filters
                </button>
              </div>
            )}
          </BentoGrid>
        </div>
      </div>
    </div>
  );
}
