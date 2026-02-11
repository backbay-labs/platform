"use client";

import { CoConspiratorApplicationPanel } from "@/components/co-conspirators/CoConspiratorApplicationPanel";
import { CoConspiratorDetailPanel } from "@/components/co-conspirators/CoConspiratorDetailPanel";
import { CoConspiratorList } from "@/components/co-conspirators/CoConspiratorList";
import { CoConspiratorsFilterRail } from "@/components/co-conspirators/CoConspiratorsFilterRail";
import { coConspirators as initialData } from "@/data/co-conspirators";
import { cn } from "@/lib/utils";
import { useHudStore } from "@/state/hudStore";
import type { FocusTag, LevelTag, ModeTag } from "@/types/co-conspirators";
import { Sidebar, SidebarBody, SidebarLink, SidebarSection } from "@/compat/oos-stubs";
import {
  BookOpen,
  Compass,
  Flower,
  Group,
  Link2,
  MessageSquare,
  Moon,
  Radio,
  Users,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useChatRoom } from "@/hooks/useChatRoom";
import { useUserSession } from "@/hooks/useUserSession";
import { getCurrentUser } from "@/lib/currentUser";

export default function CoConspiratorsPage() {
  const currentUser = getCurrentUser();
  const userSession = useUserSession({ userId: currentUser.id });
  const { joinRoom, leaveRoom } = userSession;
  const { sidebarOpen, setSidebarOpen } = useHudStore((state) => ({
    sidebarOpen: state.sidebarOpen,
    setSidebarOpen: state.setSidebarOpen,
  }));
  const handleSidebarOpen = useCallback<Dispatch<SetStateAction<boolean>>>(
    (value) => setSidebarOpen(typeof value === "function" ? value(sidebarOpen) : value),
    [setSidebarOpen, sidebarOpen],
  );
  
  // --- Page State ---
  const [mode, setMode] = useState<"featured" | "foryou" | "all" | "application">("featured");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Filters
  const [selectedFocus, setSelectedFocus] = useState<FocusTag[]>([]);
  const [selectedFormats, setSelectedFormats] = useState<ModeTag[]>([]);
  const [selectedLevels, setSelectedLevels] = useState<LevelTag[]>([]);
  
  // Local state for following (keyed by ID)
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});

  // --- Filter Logic ---
  const filteredCoConspirators = initialData.filter((c) => {
    // 1. Mode Filter
    if (mode === "featured" && !c.featured) return false;
    // For "foryou", we'll just mock it by showing featured + a random subset or specific logic
    // For now, let's treat "foryou" as "featured" + "trusted" for demo purposes
    if (mode === "foryou" && !c.trusted) return false;

    // 2. Search Filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        c.callSign.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.focusTags.some((t) => t.toLowerCase().includes(q));
      if (!matchesSearch) return false;
    }

    // 3. Chip Filters
    if (selectedFocus.length > 0) {
      if (!c.focusTags.some((t) => selectedFocus.includes(t))) return false;
    }
    if (selectedFormats.length > 0) {
      if (!c.modeTags.some((t) => selectedFormats.includes(t))) return false;
    }
    if (selectedLevels.length > 0) {
      if (!c.levelTags.some((t) => selectedLevels.includes(t))) return false;
    }

    return true;
  });

  const selectedCoConspirator =
    initialData.find((c) => c.id === selectedId) || null;

  const dmRoomId = useMemo(() => {
    if (!selectedCoConspirator) return "dm:idle";
    const ids = [currentUser.id, selectedCoConspirator.id].sort();
    return `dm:${ids[0]}:${ids[1]}`;
  }, [currentUser.id, selectedCoConspirator]);

  const chatRoom = useChatRoom({
    roomId: dmRoomId,
    kind: "dm",
    title: selectedCoConspirator?.name,
    description: selectedCoConspirator?.about,
    currentUserId: currentUser.id,
    enabled: Boolean(selectedCoConspirator),
    loadOnMount: Boolean(selectedCoConspirator),
  });

  useEffect(() => {
    if (selectedCoConspirator) {
      joinRoom(dmRoomId);
      return () => leaveRoom(dmRoomId);
    }
  }, [selectedCoConspirator, dmRoomId, joinRoom, leaveRoom]);

  const handleToggleFollow = () => {
    if (selectedId) {
      setFollowingMap((prev) => ({
        ...prev,
        [selectedId]: !prev[selectedId],
      }));
    }
  };

  const handleClearFilters = () => {
    setMode("all");
    setSearchQuery("");
    setSelectedFocus([]);
    setSelectedFormats([]);
    setSelectedLevels([]);
  };

  // Sidebar configuration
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

  const handleSelect = (id: string) => {
    setSelectedId(id);
    if (mode === "application") {
      setMode("all");
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#050609] text-white">
      {/* Sidebar */}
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

      {/* Main Content Area - 3 Panes */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Rail */}
        <CoConspiratorsFilterRail
          mode={mode}
          setMode={setMode}
          selectedFocus={selectedFocus}
          setSelectedFocus={setSelectedFocus}
          selectedFormats={selectedFormats}
          setSelectedFormats={setSelectedFormats}
          selectedLevels={selectedLevels}
          setSelectedLevels={setSelectedLevels}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
        />

        {/* Center List */}
        <CoConspiratorList
          coConspirators={filteredCoConspirators}
          selectedId={selectedId}
          onSelect={handleSelect}
          onClearFilters={handleClearFilters}
        />

        {/* Right Detail + DM Panel */}
        <div className="flex w-[430px] flex-col border-l border-cyan-neon/20 bg-[#05080f]/80 backdrop-blur-xl">
          {mode === "application" ? (
            <CoConspiratorApplicationPanel />
          ) : (
            <CoConspiratorDetailPanel
              coConspirator={selectedCoConspirator}
              following={selectedId ? !!followingMap[selectedId] : false}
              onToggleFollow={handleToggleFollow}
              onSelectFeature={() => setMode("featured")}
            />
          )}
          {selectedCoConspirator ? (
            <div className="border-t border-white/10 p-4">
              <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-slate-400">
                <span>Direct Chat</span>
                <span className="text-slate-500">
                  {chatRoom.isConnecting
                    ? "Connecting…"
                    : chatRoom.isConnected
                      ? "Live"
                      : "Offline"}
                </span>
              </div>
              <div className="flex h-56 flex-col gap-2 rounded-lg border border-white/10 bg-black/30 p-3">
                <div className="flex-1 space-y-2 overflow-y-auto text-sm text-slate-200">
                  {chatRoom.messages.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      No messages yet. Say hello to {selectedCoConspirator.name}.
                    </div>
                  ) : (
                    chatRoom.messages.map((msg) => {
                      const isMine = msg.senderId === currentUser.id;
                      const text =
                        msg.payload.type === "text" || msg.payload.type === "system"
                          ? msg.payload.text
                          : `[${msg.payload.type} payload]`;
                      return (
                        <div
                          key={msg.id}
                          className={cn(
                            "flex flex-col gap-1 rounded-md border px-2 py-1",
                            isMine
                              ? "border-cyan-neon/30 bg-cyan-neon/5 text-cyan-neon"
                              : "border-white/10 bg-white/5 text-slate-200"
                          )}
                        >
                          <span className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                            {isMine ? "You" : selectedCoConspirator.name}
                          </span>
                          <span>{text}</span>
                        </div>
                      );
                    })
                  )}
                </div>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.target as HTMLFormElement;
                    const input = form.elements.namedItem("dmText") as HTMLInputElement;
                    const text = input.value.trim();
                    if (!text) return;
                    chatRoom.sendMessage(text);
                    input.value = "";
                  }}
                >
                  <input
                    name="dmText"
                    className="flex-1 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-cyan-neon/50"
                    placeholder={`Send a note to ${selectedCoConspirator.name}`}
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-cyan-neon/20 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-neon hover:bg-cyan-neon/30"
                  >
                    Send
                  </button>
                </form>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
