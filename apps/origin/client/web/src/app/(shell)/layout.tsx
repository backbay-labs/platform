"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

import {
  DockCapsules,
  FocusShelf,
  FullViewContainer,
  type CapsuleTabState,
  type CapsuleViewMode,
  type DockCapsuleState,
  type ShelfMode,
} from "@/components/dock";
import { SessionRail, type SessionItem } from "@/components/layout/SessionRail";
import { ThemeRoot } from "@/components/layout/ThemeRoot";
import { NewMissionModal } from "@/components/mission/NewMissionModal";
import { useHudStore, type HudState } from "@/state/hudStore";
import { useMissionManager } from "@/lib/missions";
import { createMission } from "@/actions/missions";
import { useAppUser } from "@/hooks/useAppUser";
import { cn } from "@/lib/utils";
import type { AppUser } from "@/types/appUser";
import { useUiTheme } from "@backbay/glia";
import {
  Sidebar,
  SidebarBody,
  ThemedAmbientLayer,
  useAmbientTokens,
  type DockItem,
  type RealmDef,
} from "@/compat/oos-stubs";
import { Play } from "lucide-react";
import { UniverseDock } from "@/components/layout/UniverseDock";
import { type NavUserContext, realmConfigs } from "@/config/nav";
import type { HudProfile } from "@/types/missions";

// ============================================================================
// THEMED NEBULA RIPPLE OVERLAY
// ============================================================================

interface ThemedRippleProps {
  isActive: boolean;
  position?: "bottom-right" | "center-right";
}

function ThemedRipple({ isActive, position = "bottom-right" }: ThemedRippleProps) {
  const ambientTokens = useAmbientTokens();
  
  const positionClasses = {
    "bottom-right": "bottom-24 right-8",
    "center-right": "bottom-1/3 right-12",
  };

  return (
    <motion.div
      initial={false}
      animate={{
        opacity: isActive ? 1 : 0,
        scale: isActive ? 1 : 0.85,
      }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={cn(
        "pointer-events-none fixed z-5",
        positionClasses[position],
        "h-48 w-64"
      )}
    >
      <motion.div
        animate={{
          scale: isActive ? [1, 1.05, 1] : 1,
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute inset-0 rounded-full blur-[60px]"
        style={{
          background: `radial-gradient(circle, ${ambientTokens.rippleColorPrimary}, ${ambientTokens.rippleColorPrimary.replace(/[\d.]+\)$/, '0.015)')}, transparent)`,
        }}
      />
      <div 
        className="absolute inset-4 rounded-full blur-[50px] translate-x-8"
        style={{
          background: `radial-gradient(circle, ${ambientTokens.rippleColorSecondary}, transparent)`,
        }}
      />
    </motion.div>
  );
}

// ============================================================================
// CAPSULE STATE HELPERS
// ============================================================================

function createCapsuleTabs(capsules: DockCapsuleState[]): CapsuleTabState[] {
  return capsules
    .filter((c) => c.isMinimized)
    .map((c) => ({
      id: `tab-${c.id}`,
      capsuleId: c.id,
      kind: c.kind,
      title: c.title,
      badgeCount: c.badgeCount,
      isMinimized: true,
    }));
}

// ============================================================================
// SHELL LAYOUT
// ============================================================================

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  
  const {
    sidebarOpen,
    setSidebarOpen,
    activeRealmId,
    setActiveRealm,
    dockShelf,
    dockCapsules,
    openShelf: openShelfAction,
    closeShelf: closeShelfAction,
    openCapsule: openCapsuleAction,
    closeCapsule: closeCapsuleAction,
    minimizeCapsule: minimizeCapsuleAction,
    restoreCapsule: restoreCapsuleAction,
    setCapsuleViewMode: setCapsuleViewModeAction,
    openCapsuleFullView: openCapsuleFullViewAction,
    hudHoverActive,
    setHudHoverActive: setHudHoverActiveAction,
    showToast: showToastAction,
    clearToast: clearToastAction,
  } = useHudStore((state) => ({
    sidebarOpen: state.sidebarOpen,
    setSidebarOpen: state.setSidebarOpen,
    activeRealmId: state.activeRealmId,
    setActiveRealm: state.setActiveRealm,
    dockShelf: state.dockShelf,
    dockCapsules: state.dockCapsules,
    openShelf: state.openShelf,
    closeShelf: state.closeShelf,
    openCapsule: state.openCapsule,
    closeCapsule: state.closeCapsule,
    minimizeCapsule: state.minimizeCapsule,
    restoreCapsule: state.restoreCapsule,
    setCapsuleViewMode: state.setCapsuleViewMode,
    openCapsuleFullView: state.openCapsuleFullView,
    hudHoverActive: state.hudHoverActive,
    setHudHoverActive: state.setHudHoverActive,
    showToast: state.showToast,
    clearToast: state.clearToast,
  }));

  const handleSidebarOpen = useCallback<Dispatch<SetStateAction<boolean>>>(
    (value) => setSidebarOpen(typeof value === "function" ? value(sidebarOpen) : value),
    [setSidebarOpen, sidebarOpen]
  );

  const { lastActiveMission, createDraftMission, realms, defaultTags, vibes } = useMissionManager();
  const { data: appUser } = useAppUser();
  const [missionModalOpen, setMissionModalOpen] = useState(false);

  // Listen for mission modal open events from child pages
  useEffect(() => {
    const handleOpenModal = () => setMissionModalOpen(true);
    window.addEventListener("oos:openMissionModal", handleOpenModal);
    return () => window.removeEventListener("oos:openMissionModal", handleOpenModal);
  }, []);

  // --- Mock Data ---
  const mockNotifications = [
    { id: "1", kind: "system" as const, title: "System Update", preview: "Out-of-Scope v2.1 deployed.", createdAt: "2m", unread: true },
    { id: "2", kind: "mission" as const, title: "Mission Debrief", preview: "Review your last session metrics.", createdAt: "1h", unread: true, route: "/mission/last" },
    { id: "3", kind: "social" as const, title: "@izzy", preview: "Mentioned you in #general.", createdAt: "3h", unread: false },
  ];

  const mockThreads = [
    { id: "t1", title: "Squad: Finals", lastMessagePreview: "Did we ship the hotfix?", unreadCount: 2, participantsLabel: "You + 3" },
    { id: "t2", title: "Design Sync", lastMessagePreview: "Figma link updated.", unreadCount: 0, participantsLabel: "You + 1" },
    { id: "t3", title: "Product Team", lastMessagePreview: "Sprint planning tomorrow.", unreadCount: 1, participantsLabel: "You + 5" },
  ];

  // --- Dock Actions ---
  const handleOpenShelf = useCallback((mode: ShelfMode) => {
    const { dockShelf } = useHudStore.getState();
    if (dockShelf.isOpen && dockShelf.mode === mode) {
      closeShelfAction();
      return;
    }
    openShelfAction(mode);
  }, [closeShelfAction, openShelfAction]);

  const handleCloseShelf = useCallback(() => {
    closeShelfAction();
  }, [closeShelfAction]);

  const handlePopToCapsule = useCallback((capsule: DockCapsuleState) => {
    const { dockCapsules: currentCapsules, openCapsule: openCapsuleFn } = useHudStore.getState();
    const existing = currentCapsules.find(
      (c) => c.kind === capsule.kind && c.sourceId === capsule.sourceId
    );
    if (existing) {
      openCapsuleFn({ ...existing, isMinimized: false, viewMode: "expanded" as CapsuleViewMode });
      return;
    }
    openCapsuleFn(capsule);
  }, []);

  const handleCloseCapsule = useCallback((id: string) => {
    closeCapsuleAction(id);
  }, [closeCapsuleAction]);

  const handleMinimizeCapsule = useCallback((id: string) => {
    minimizeCapsuleAction(id);
  }, [minimizeCapsuleAction]);

  const handleRestoreCapsule = useCallback((id: string) => {
    restoreCapsuleAction(id);
  }, [restoreCapsuleAction]);

  const handleToggleViewMode = useCallback((id: string, mode: CapsuleViewMode) => {
    setCapsuleViewModeAction(id, mode);
  }, [setCapsuleViewModeAction]);

  const handleOpenFullView = useCallback((id: string) => {
    openCapsuleFullViewAction(id);
  }, [openCapsuleFullViewAction]);

  const handleHudHoverChange = useCallback((hovered: boolean) => {
    setHudHoverActiveAction(hovered);
  }, [setHudHoverActiveAction]);

  const openMissionModal = useCallback(() => {
    setMissionModalOpen(true);
  }, []);

  const handleLaunchMission = useCallback(async (input: {
    title: string;
    durationMinutes: number;
    realmId: string;
    tags?: string[];
    vibePresetId?: string;
    hudProfile?: string;
  }) => {
    setMissionModalOpen(false);
    
    // Create mission via BFF API (works for both authenticated and guest users)
    const result = await createMission({
      title: input.title,
      durationMinutes: input.durationMinutes,
      mode: "solo",
      realmId: input.realmId,
      tags: input.tags,
    });
    
    if (result.success) {
      // Navigate to the BFF mission
      router.push(`/mission/${result.mission.id}`);
    } else {
      console.warn("[handleLaunchMission] BFF API failed, falling back to local:", result.error);
      
      // Fallback to local mission creation if BFF fails
      const mission = createDraftMission({
        ...input,
        hudProfile: input.hudProfile as HudProfile | undefined,
      });
      router.push(`/mission/${mission.id}`);
    }
  }, [createDraftMission, router]);

  const handleResumeMission = useCallback((id?: string) => {
    const targetId = id || lastActiveMission?.id;
    if (!targetId) {
      showToastAction({
        id: "mission-resume-toast",
        message: "No active missions to resume. Start a new one instead.",
        kind: "mission",
        expiresAt: Date.now() + 3200,
      });
      setTimeout(() => clearToastAction(), 3200);
      return;
    }
    router.push(`/mission/${targetId}`);
  }, [lastActiveMission?.id, router, showToastAction, clearToastAction]);

  // --- Capsule Tabs (minimized capsules) ---
  const capsuleTabs = useMemo(() => createCapsuleTabs(dockCapsules), [dockCapsules]);

  // --- Sessions ---
  const sessions: SessionItem[] = lastActiveMission
    ? [
        {
          id: lastActiveMission.id,
          kind: "mission",
          title: lastActiveMission.title,
          scopeLabel: "Mission",
          originRoute: `/mission/${lastActiveMission.id}`,
          icon: <Play className="h-3 w-3" />,
          isPrimary: true,
          status: lastActiveMission.status === "PAUSED" ? "paused" : "active",
          progress: 0.25,
          actIndex: 1,
        },
      ]
    : [];

  // Realm definitions for the collapsed shard (from centralized config)
  const realmDefs: RealmDef[] = realmConfigs.map((r) => ({
    id: r.id,
    name: r.name,
    shortName: r.shortName,
    pixelColors: r.pixelColors,
    accentColor: r.pixelColors[1], // Use second color as accent
    isLocked: r.isLocked,
  }));

  const activeRealm = realmDefs.find((r) => r.id === activeRealmId) || realmDefs[0];

  // Convert appUser to NavUserContext for sidebar
  const navUserContext: NavUserContext | undefined = useMemo(() => {
    if (!appUser || appUser.kind === "guest") return undefined;
    // Check if user has creator capabilities
    const isCreator = Boolean(appUser.profile?.email?.includes("@outofscope") || appUser.profile?.email?.includes("@glia"));
    return {
      role: isCreator ? "creator" : "user",
      flags: {
        canCreate: isCreator,
        canBroadcast: isCreator,
      },
    };
  }, [appUser]);

  // Minimal dock items for collapsed shard (derived from nav config)
  const studioDocks: DockItem[] = [
    { id: "missions", label: "Missions", href: "/missions", icon: <Play className="h-4 w-4" />, hasActivity: true },
    { id: "loop", label: "Loop", href: "/loop", icon: <Play className="h-4 w-4" />, hasActivity: false },
  ];

  const socialDocks: DockItem[] = [
    { id: "pods", label: "Pods", href: "/pods", icon: <Play className="h-4 w-4" />, hasActivity: false },
    { id: "comms", label: "Comms", href: "/comms", icon: <Play className="h-4 w-4" />, hasActivity: true },
  ];

  const handleDockClick = useCallback((dock: DockItem) => {
    router.push(dock.href as Parameters<typeof router.push>[0]);
  }, [router]);

  const shelfWidth = 320;

  // Derive active nav segment from pathname
  const activeSegment = pathname?.split("/")[1] || "";

  return (
    <ThemeRoot>
      <ShellContent
        sidebarOpen={sidebarOpen}
        handleSidebarOpen={handleSidebarOpen}
        activeRealm={activeRealm}
        realmDefs={realmDefs}
        studioDocks={studioDocks}
        socialDocks={socialDocks}
        handleDockClick={handleDockClick}
        setActiveRealm={setActiveRealm}
        lastActiveMission={lastActiveMission}
        navUserContext={navUserContext}
        pathname={pathname}
        hudHoverActive={hudHoverActive}
        dockShelf={dockShelf}
        mockNotifications={mockNotifications}
        mockThreads={mockThreads}
        appUser={appUser}
        handleCloseShelf={handleCloseShelf}
        handlePopToCapsule={handlePopToCapsule}
        handleHudHoverChange={handleHudHoverChange}
        dockCapsules={dockCapsules}
        shelfWidth={shelfWidth}
        handleCloseCapsule={handleCloseCapsule}
        handleMinimizeCapsule={handleMinimizeCapsule}
        handleToggleViewMode={handleToggleViewMode}
        handleOpenFullView={handleOpenFullView}
        sessions={sessions}
        capsuleTabs={capsuleTabs}
        router={router}
        openMissionModal={openMissionModal}
        handleResumeMission={handleResumeMission}
        handleOpenShelf={handleOpenShelf}
        handleRestoreCapsule={handleRestoreCapsule}
        missionModalOpen={missionModalOpen}
        setMissionModalOpen={setMissionModalOpen}
        handleLaunchMission={handleLaunchMission}
        realms={realms}
        defaultTags={defaultTags}
        vibes={vibes}
      >
        {children}
      </ShellContent>
    </ThemeRoot>
  );
}

// ============================================================================
// SHELL CONTENT (needs to be inside ThemeRoot to access theme context)
// ============================================================================

interface ShellContentProps {
  children: React.ReactNode;
  sidebarOpen: boolean;
  handleSidebarOpen: Dispatch<SetStateAction<boolean>>;
  activeRealm: RealmDef;
  realmDefs: RealmDef[];
  studioDocks: DockItem[];
  socialDocks: DockItem[];
  handleDockClick: (dock: DockItem) => void;
  setActiveRealm: (id: string) => void;
  lastActiveMission: ReturnType<typeof useMissionManager>["lastActiveMission"];
  navUserContext?: NavUserContext;
  pathname: string | null;
  hudHoverActive: boolean;
  dockShelf: HudState["dockShelf"];
  mockNotifications: Array<{ id: string; kind: "system" | "mission" | "social"; title: string; preview: string; createdAt: string; unread: boolean; route?: string }>;
  mockThreads: Array<{ id: string; title: string; lastMessagePreview: string; unreadCount: number; participantsLabel: string }>;
  appUser?: AppUser;
  handleCloseShelf: () => void;
  handlePopToCapsule: (capsule: DockCapsuleState) => void;
  handleHudHoverChange: (hovered: boolean) => void;
  dockCapsules: DockCapsuleState[];
  shelfWidth: number;
  handleCloseCapsule: (id: string) => void;
  handleMinimizeCapsule: (id: string) => void;
  handleToggleViewMode: (id: string, mode: CapsuleViewMode) => void;
  handleOpenFullView: (id: string) => void;
  sessions: SessionItem[];
  capsuleTabs: CapsuleTabState[];
  router: ReturnType<typeof useRouter>;
  openMissionModal: () => void;
  handleResumeMission: (id?: string) => void;
  handleOpenShelf: (mode: ShelfMode) => void;
  handleRestoreCapsule: (id: string) => void;
  missionModalOpen: boolean;
  setMissionModalOpen: (open: boolean) => void;
  handleLaunchMission: (input: {
    title: string;
    durationMinutes: number;
    realmId: string;
    tags?: string[];
    vibePresetId?: string;
    hudProfile?: string;
  }) => void;
  realms: ReturnType<typeof useMissionManager>["realms"];
  defaultTags: ReturnType<typeof useMissionManager>["defaultTags"];
  vibes: ReturnType<typeof useMissionManager>["vibes"];
}

function ShellContent({
  children,
  sidebarOpen,
  handleSidebarOpen,
  activeRealm,
  realmDefs,
  studioDocks,
  socialDocks,
  handleDockClick,
  setActiveRealm,
  lastActiveMission,
  navUserContext,
  pathname,
  hudHoverActive,
  dockShelf,
  mockNotifications,
  mockThreads,
  appUser,
  handleCloseShelf,
  handlePopToCapsule,
  handleHudHoverChange,
  dockCapsules,
  shelfWidth,
  handleCloseCapsule,
  handleMinimizeCapsule,
  handleToggleViewMode,
  handleOpenFullView,
  sessions,
  capsuleTabs,
  router,
  openMissionModal,
  handleResumeMission,
  handleOpenShelf,
  handleRestoreCapsule,
  missionModalOpen,
  setMissionModalOpen,
  handleLaunchMission,
  realms,
  defaultTags,
  vibes,
}: ShellContentProps) {
  const { theme } = useUiTheme();
  const hudStyle = useMemo(() => {
    const sidebarInsetPx = sidebarOpen ? 280 : 56;
    return {
      backgroundColor: theme.color.bg.body,
      ["--hud-left-inset" as any]: `${sidebarInsetPx}px`,
      ["--hud-rail-height" as any]: "4.25rem",
      ["--hud-rail-gap" as any]: "0.5rem",
      ["--hud-bottom-pad" as any]: "calc(env(safe-area-inset-bottom) + var(--hud-rail-gap))",
      ["--hud-bottom-inset" as any]:
        "calc(var(--hud-rail-height) + var(--hud-rail-gap) + env(safe-area-inset-bottom))",
    } as CSSProperties;
  }, [sidebarOpen, theme.color.bg.body]);

  const Masthead = () => (
    <div className="flex flex-col gap-3 pb-1">
      <div className="flex items-center gap-2.5">
        <div 
          className="h-5 w-5 flex-shrink-0 rounded-full border bg-opacity-15"
          style={{
            borderColor: `${theme.color.accent.primary}30`,
            backgroundColor: `${theme.color.accent.primary}15`,
            boxShadow: `0 0 12px ${theme.color.accent.primary}66`,
          }}
        />
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-[11px] font-medium tracking-[0.15em] uppercase text-slate-200/90"
        >
          Glia
        </motion.span>
      </div>
      <div 
        className="h-px"
        style={{
          background: `linear-gradient(to right, ${theme.color.accent.primary}33, ${theme.color.accent.primary}14, transparent)`,
        }}
      />
    </div>
  );

  const LogoIcon = () => (
    <div className="flex items-center justify-center py-1">
      <div 
        className="h-5 w-5 flex-shrink-0 rounded-full border bg-opacity-15"
        style={{
          borderColor: `${theme.color.accent.primary}30`,
          backgroundColor: `${theme.color.accent.primary}15`,
          boxShadow: `0 0 12px ${theme.color.accent.primary}66`,
        }}
      />
    </div>
  );

  return (
    <div 
      className="relative w-full min-h-screen text-white overflow-hidden"
      style={hudStyle}
    >
      {/* Sidebar - persistent across all shell routes */}
      <div className="fixed inset-y-0 left-0 z-30 h-full flex flex-col">
        <Sidebar open={sidebarOpen} setOpen={handleSidebarOpen}>
          <SidebarBody
            className={cn(
              "justify-between gap-10 text-white h-full pt-4 pb-24",
              sidebarOpen ? "px-3" : "px-1"
            )}
            shardMode
            activeRealm={activeRealm}
            realms={realmDefs}
            studioDocks={studioDocks}
            socialDocks={socialDocks}
            onDockClick={handleDockClick}
            onRealmChange={(realm: RealmDef) => setActiveRealm(realm.id)}
            sessionProgress={lastActiveMission ? 0.35 : undefined}
          >
            <div className="flex flex-1 flex-col overflow-visible">
              {sidebarOpen ? <Masthead /> : <LogoIcon />}
              <div className="mt-2">
                <UniverseDock user={navUserContext} />
              </div>
            </div>
          </SidebarBody>
        </Sidebar>
      </div>

      {/* Themed Ambient Background */}
      <div 
        className="fixed inset-0 z-0"
        style={{ backgroundColor: theme.color.bg.body }}
      >
        <ThemedAmbientLayer />
      </div>

      {/* Main Content Area - this is where page content renders */}
      <main className="relative z-10 min-h-screen">
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="min-h-screen"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Themed Ripple - Soft atmospheric response to HUD interactions */}
      <ThemedRipple isActive={hudHoverActive} position="bottom-right" />

      {/* Focus Shelf - Signals / Comms / Profile Panel */}
      <FocusShelf
        state={dockShelf}
        notifications={mockNotifications}
        threads={mockThreads}
        user={appUser?.kind === "user" && appUser.profile?.firstName ? { name: appUser.profile.firstName } : { name: "Guest" }}
        onClose={handleCloseShelf}
        onPopToCapsule={handlePopToCapsule}
        onHoverChange={handleHudHoverChange}
      />

      {/* Dock Capsules - Floating Windows */}
      <DockCapsules
        capsules={dockCapsules}
        shelfState={dockShelf}
        shelfWidth={shelfWidth}
        onClose={handleCloseCapsule}
        onMinimize={handleMinimizeCapsule}
        onToggleViewMode={handleToggleViewMode}
        onOpenFullView={handleOpenFullView}
        onHoverChange={handleHudHoverChange}
      />

      {/* Full View Terminal - Maximized Capsule */}
      <FullViewContainer
        capsules={dockCapsules}
        onClose={handleCloseCapsule}
        onMinimize={handleMinimizeCapsule}
      />

      {/* Session Rail - Bottom Taskbar */}
      <SessionRail
        sessions={sessions}
        signals={{
          notificationCount: mockNotifications.filter((n) => n.unread).length,
          unreadMessagesCount: mockThreads.reduce((sum, t) => sum + t.unreadCount, 0),
        }}
        user={appUser?.kind === "user" && appUser.profile?.firstName ? { name: appUser.profile.firstName } : { name: "Guest" }}
        capsuleTabs={capsuleTabs}
        sidebarOpen={sidebarOpen}
        shelfState={dockShelf}
        onHomeClick={() => router.push("/")}
        onOpenNewMenu={openMissionModal}
        onMissionPlayPause={(id) => handleResumeMission(id)}
        onOpenSession={(id) => router.push(`/mission/${id}`)}
        onOpenNotifications={() => handleOpenShelf("signals")}
        onOpenMessages={() => handleOpenShelf("comms")}
        onOpenProfile={() => handleOpenShelf("profile")}
        onCloseShelf={handleCloseShelf}
        onOpenCommandPalette={() => {}}
        onRestoreCapsule={handleRestoreCapsule}
        onCloseCapsule={handleCloseCapsule}
        onHoverChange={handleHudHoverChange}
      />

      {/* New Mission Modal */}
      <NewMissionModal
        open={missionModalOpen}
        onClose={() => setMissionModalOpen(false)}
        onLaunch={handleLaunchMission}
        realms={realms}
        defaultTags={defaultTags}
        defaultRealmId={lastActiveMission?.realmId ?? realms[0]?.id}
        vibePresets={vibes}
      />
    </div>
  );
}
