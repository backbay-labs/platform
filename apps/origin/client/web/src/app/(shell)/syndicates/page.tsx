"use client";

import { useCallback, useState, useMemo, useEffect, type Dispatch, type SetStateAction } from "react";
import { cn } from "@/lib/utils";
import { Sidebar, SidebarBody, SidebarLink, SidebarSection } from "@/compat/oos-stubs";
import { 
  Zap, Radio, Link2, Users, Group, MessageSquare, Compass, 
  BookOpen, Flower, Moon 
} from "lucide-react";

import { useHudStore } from "@/state/hudStore";

import { SyndicatesFilterRail } from "@/components/syndicates/SyndicatesFilterRail";
import { SyndicateList } from "@/components/syndicates/SyndicateList";
import { SyndicateDetailPanel } from "@/components/syndicates/SyndicateDetailPanel";
import { CreateSyndicateWizard } from "@/components/syndicates/CreateSyndicateWizard";
import { syndicates as initialSyndicates } from "@/components/syndicates/data";
import type { Syndicate, SyndicateMode, FilterState } from "@/types/syndicates";
import { useChatRoom } from "@/hooks/useChatRoom";
import { useLobby } from "@/hooks/useLobby";
import { useUserSession } from "@/hooks/useUserSession";
import { getCurrentUser } from "@/lib/currentUser";

export default function SyndicatesPage() {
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
  
  // -- Data State --
  const [syndicates, setSyndicates] = useState<Syndicate[]>(initialSyndicates);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  // -- UI State --
  const [mode, setMode] = useState<SyndicateMode>("All");
  const [filters, setFilters] = useState<FilterState>({
    focusTags: [],
    cadence: [],
    access: [],
    timezone: [],
  });
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // -- Helpers --
  const selectedSyndicate = useMemo(
    () => syndicates.find(s => s.id === selectedId) || null,
    [syndicates, selectedId]
  );

  const stats = useMemo(() => {
    const userSyndicates = syndicates.filter(s => 
      s.members.some(m => m.personId === currentUser.id)
    );
    return {
      total: userSyndicates.length,
      recruiting: syndicates.filter(s => s.access !== "invite").length,
      paused: syndicates.filter(s => s.activityLevel < 0.3).length,
    };
  }, [syndicates, currentUser.id]);

  const podRoomId = useMemo(
    () => (selectedId ? `pod:${selectedId}` : "pod:idle"),
    [selectedId]
  );
  const syndicateLobbyId = useMemo(
    () => (selectedId ? `syndicate-lobby:${selectedId}` : "syndicate-lobby:idle"),
    [selectedId]
  );
  const syndicateChat = useChatRoom({
    roomId: podRoomId,
    kind: "pod",
    title: selectedSyndicate?.name,
    description: selectedSyndicate?.description,
    currentUserId: currentUser.id,
    enabled: Boolean(selectedId),
    loadOnMount: Boolean(selectedId),
  });
  const syndicateLobby = useLobby({
    lobbyId: syndicateLobbyId,
    name: selectedSyndicate?.name ?? "Syndicate Lobby",
    type: "syndicate",
    currentUserId: currentUser.id,
    role: "member",
  });

  useEffect(() => {
    if (selectedId) {
      joinRoom(podRoomId);
      return () => leaveRoom(podRoomId);
    }
  }, [selectedId, podRoomId, joinRoom, leaveRoom]);

  // -- Filtering Logic --
  const filteredSyndicates = useMemo(() => {
    return syndicates.filter(s => {
      // 1. Mode Filter
        if (mode === "Yours") {
        if (!s.members.some(m => m.personId === currentUser.id)) return false;
      }
      if (mode === "Admin") {
        if (!s.members.some(m => m.personId === currentUser.id && m.role === "admin")) return false;
      }
      if (mode === "Discover") {
         // Show if discoverable AND NOT a member (usually discover means finding new things)
         // But spec says "recommended / discoverable". Let's say not member + discoverable.
         const isMember = s.members.some(m => m.personId === currentUser.id);
         if (isMember || !s.discoverable) return false;
      }
      // "All" shows everything visible to user (member OR discoverable)
      if (mode === "All") {
         const isMember = s.members.some(m => m.personId === currentUser.id);
         if (!isMember && !s.discoverable) return false;
      }

      // 2. Attribute Filters (AND across groups, OR within group)
      if (filters.focusTags.length > 0) {
        if (!s.focusTags.some(tag => filters.focusTags.includes(tag))) return false;
      }
      if (filters.cadence.length > 0) {
        if (!filters.cadence.includes(s.cadence)) return false;
      }
      if (filters.access.length > 0) {
        if (!filters.access.includes(s.access)) return false;
      }
      if (filters.timezone.length > 0) {
        if (!filters.timezone.includes(s.timezoneBand)) return false;
      }

      return true;
    });
  }, [syndicates, mode, filters, currentUser.id]);

  // -- Actions --
  const handleCreate = (newSyndicate: Partial<Syndicate>) => {
    const created = newSyndicate as Syndicate; // Cast for mock
    setSyndicates([created, ...syndicates]);
    setIsCreateOpen(false);
    setSelectedId(created.id);
    setMode("Admin"); // Switch to admin to see it
  };

  const handleUpdate = (id: string, updates: Partial<Syndicate>) => {
    setSyndicates(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
  };

  const handleJoin = (id: string) => {
    setSyndicates(prev => prev.map(s => {
      if (s.id !== id) return s;
      return {
        ...s,
        members: [...s.members, { personId: currentUser.id, role: "member" }]
      };
    }));
  };

  const handleRequest = (id: string) => {
    setSyndicates(prev => prev.map(s => {
      if (s.id !== id) return s;
      const existingReq = s.pendingRequests?.find(r => r.personId === currentUser.id);
      if (existingReq) return s;
      return {
        ...s,
        pendingRequests: [...(s.pendingRequests || []), { personId: currentUser.id, role: "prospective" }]
      };
    }));
    alert("Request sent!");
  };

  const handleLeave = (id: string) => {
    if (!confirm("Are you sure you want to leave this syndicate?")) return;
    setSyndicates(prev => prev.map(s => {
       if (s.id !== id) return s;
       return {
         ...s,
         members: s.members.filter(m => m.personId !== currentUser.id)
       };
    }));
    if (selectedId === id) setSelectedId(null);
  };


  // -- Navigation Copy (Sidebar) --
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
    <div className="flex h-screen w-full overflow-hidden bg-[#050609] text-white font-sans selection:bg-cyan-neon/30">
      {/* Sidebar */}
      <div className="z-30 flex h-full flex-col">
        <Sidebar open={sidebarOpen} setOpen={handleSidebarOpen}>
          <SidebarBody className={cn("justify-between gap-10 text-white h-full bg-[#05080f]/85 backdrop-blur-2xl border-r border-cyan-neon/35 shadow-[7px_0_22px_rgba(34,211,238,0.12)] pt-4 pb-24", sidebarOpen ? "px-3" : "px-1")}>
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
                  icon: <div className="h-7 w-7 flex-shrink-0 rounded-full border border-cyan-neon/40 bg-white/10 shadow-[0_0_16px_rgba(34,211,238,0.35)]" />,
                }}
              />
            </div>
          </SidebarBody>
        </Sidebar>
      </div>

      {/* Main Content Area - 3 Panes */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* Left Rail */}
        <SyndicatesFilterRail 
          mode={mode}
          onModeChange={setMode}
          filters={filters}
          onFilterChange={setFilters}
          onCreateSyndicate={() => setIsCreateOpen(true)}
          stats={stats}
        />

        {/* Center List */}
        <SyndicateList 
          syndicates={filteredSyndicates}
          selectedId={selectedId}
          onSelect={setSelectedId}
          currentUserId={currentUser.id}
          onJoin={handleJoin}
          onRequest={handleRequest}
          onClearFilters={() => {
            setFilters({ focusTags: [], cadence: [], access: [], timezone: [] });
            setMode("All");
          }}
        />

        {/* Right Detail + Chat Panel */}
        <div className="flex w-[430px] flex-col border-l border-cyan-neon/20 bg-[#05080f]/80 backdrop-blur-xl">
          <SyndicateDetailPanel 
            syndicate={selectedSyndicate}
            currentUserId={currentUser.id}
            onJoin={handleJoin}
            onRequest={handleRequest}
            onLeave={handleLeave}
            onOpenComms={() => {}}
            onUpdateSyndicate={handleUpdate}
            onBrowseFeatured={() => setMode("Discover")}
          />
          {selectedSyndicate ? (
            <div className="border-t border-white/10 p-4">
              <div className="mb-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-slate-400">
                  <span>Pod Chat</span>
                  <span className="text-slate-500">
                    {syndicateChat.isConnecting
                      ? "Connecting…"
                      : syndicateChat.isConnected
                        ? "Live"
                        : "Offline"}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-slate-300">
                  <span>Lobby</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">
                      {syndicateLobby.lobby?.status ?? "open"}
                    </span>
                    <button
                      onClick={() =>
                        syndicateLobby.setStatus(
                          syndicateLobby.lobby?.status === "in_progress" ? "open" : "in_progress"
                        )
                      }
                      className="rounded-md border border-cyan-neon/30 bg-cyan-neon/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-neon"
                    >
                      {syndicateLobby.lobby?.status === "in_progress" ? "Mark Open" : "Start"}
                    </button>
                    <button
                      onClick={() =>
                        syndicateLobby.setReady(
                          !syndicateLobby.lobby?.members?.some(
                            (m) => m.userId === currentUser.id && m.ready
                          )
                        )
                      }
                      className="rounded-md border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-200"
                    >
                      Ready
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex h-56 flex-col gap-2 rounded-lg border border-white/10 bg-black/30 p-3">
                <div className="flex-1 space-y-2 overflow-y-auto text-sm text-slate-200">
                  {syndicateChat.messages.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      No messages yet. Sync with the pod here.
                    </div>
                  ) : (
                    syndicateChat.messages.map((msg) => {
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
                            {isMine ? "You" : msg.senderId}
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
                    const input = form.elements.namedItem("syndicateText") as HTMLInputElement;
                    const text = input.value.trim();
                    if (!text) return;
                    syndicateChat.sendMessage(text);
                    input.value = "";
                  }}
                >
                  <input
                    name="syndicateText"
                    className="flex-1 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-cyan-neon/50"
                    placeholder={`Send a note to ${selectedSyndicate.name}`}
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

      {/* Create Wizard Overlay */}
      <CreateSyndicateWizard 
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreate={handleCreate}
        currentUserId={currentUser.id}
      />
    </div>
  );
}
