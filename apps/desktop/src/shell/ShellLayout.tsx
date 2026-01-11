/**
 * ShellLayout - Main application layout with 2-tier sidebar
 *
 * Supports both legacy PrimaryRail (14 icons) and new ModeRail (3 modes)
 * controlled by feature flag for gradual rollout.
 */
import React, { Suspense, useCallback, useMemo, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { PrimaryRail } from "./components/PrimaryRail";
import { SessionDrawer } from "./components/SessionDrawer";
import { getPlugins, getPlugin } from "./plugins";
import { useSessions, useActiveApp, useSessionActions } from "./sessions";
import { sessionStore } from "./sessions/sessionStore";
import { useShellShortcuts } from "./keyboard";
import type { AppId } from "./plugins/types";
import { CommandPalette, ToastContainer } from "@/components/shared";
import { CommandBar, PcbAmbientLayer, StatusBar, RippleLayer } from "@/components/layout";
import { SyncSettingsModal } from "@/components/modals";
import { useServerInfo, useProjectSelector } from "@/context/ProjectContext";
import { useKernel } from "@/context/KernelContext";
import { DockProvider, DockSystem } from "./dock";
import { ThemeProvider } from "@/theme";
import { useCyntraSync } from "@/hooks";
import { ModeRail, ContextDrawer, useModeState, isNewModeRailEnabled, getModes } from "./modes";

export function ShellLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  // Feature flag for new mode rail
  const useNewModeRail = useMemo(() => isNewModeRailEnabled(), []);

  const plugins = useMemo(() => getPlugins(), []);
  const routeAppId = useMemo(() => {
    const seg = location.pathname.split("/").filter(Boolean)[0];
    return seg ?? null;
  }, [location.pathname]);

  const storedActiveAppId = useActiveApp();
  const activeAppId = useMemo<AppId>(() => {
    const fromRoute = routeAppId && plugins.some((p) => p.id === routeAppId) ? routeAppId : null;
    const fromStore =
      storedActiveAppId && plugins.some((p) => p.id === storedActiveAppId)
        ? storedActiveAppId
        : null;
    return (fromRoute ?? fromStore ?? plugins[0]?.id ?? "universe") as AppId;
  }, [plugins, routeAppId, storedActiveAppId]);

  const activePlugin = getPlugin(activeAppId);

  const sessions = useSessions({ appId: activeAppId, archived: false });
  const { createSession, setActiveSession, setActiveApp, togglePin } = useSessionActions();

  // Get active session from URL or store
  const { sessionId: routeSessionId } = useParams<{ sessionId: string }>();
  const activeSessionId = routeSessionId ?? null;

  // Keep store selection in sync with the URL (route is source of truth)
  useEffect(() => {
    setActiveApp(activeAppId);
  }, [activeAppId, setActiveApp]);

  useEffect(() => {
    if (activeSessionId) {
      setActiveSession(activeSessionId);
    } else {
      setActiveSession(null);
    }
  }, [activeSessionId, setActiveSession]);

  // Keep Universe sessions aligned with legacy WorldBuilder storage for now.
  useEffect(() => {
    if (activeAppId !== "universe") return;
    sessionStore.syncLegacyRecentWorlds();
    const interval = window.setInterval(() => sessionStore.syncLegacyRecentWorlds(), 1000);
    return () => window.clearInterval(interval);
  }, [activeAppId]);

  const handleSelectApp = useCallback(
    (appId: string) => {
      setActiveApp(appId as AppId);
      navigate(`/${appId}`);
    },
    [navigate, setActiveApp]
  );

  // Mode state for new 3-mode navigation
  const { currentMode, switchMode } = useModeState({
    activeAppId,
    onSelectApp: handleSelectApp,
  });

  // Settings panel state (for new mode rail)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleSelectSession = useCallback(
    (sessionId: string) => {
      setActiveSession(sessionId);
      navigate(`/${activeAppId}/${sessionId}`);
    },
    [navigate, activeAppId, setActiveSession]
  );

  const handleNewSession = useCallback(() => {
    if (activeAppId === "universe") {
      setActiveSession(null);
      navigate(`/${activeAppId}`);
      return;
    }
    const session = createSession(activeAppId);
    navigate(`/${activeAppId}/${session.id}`);
  }, [activeAppId, createSession, navigate, setActiveSession]);

  const handleTogglePin = useCallback(
    (sessionId: string) => {
      togglePin(sessionId);
    },
    [togglePin]
  );

  // Keyboard shortcuts
  const handleSelectSessionByIndex = useCallback(
    (index: number) => {
      if (sessions[index]) {
        handleSelectSession(sessions[index].id);
      }
    },
    [sessions, handleSelectSession]
  );

  const handleNextApp = useCallback(() => {
    const currentIndex = plugins.findIndex((p) => p.id === activeAppId);
    const nextIndex = (currentIndex + 1) % plugins.length;
    handleSelectApp(plugins[nextIndex].id);
  }, [plugins, activeAppId, handleSelectApp]);

  const handlePrevApp = useCallback(() => {
    const currentIndex = plugins.findIndex((p) => p.id === activeAppId);
    const prevIndex = (currentIndex - 1 + plugins.length) % plugins.length;
    handleSelectApp(plugins[prevIndex].id);
  }, [plugins, activeAppId, handleSelectApp]);

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSyncSettingsOpen, setIsSyncSettingsOpen] = useState(false);
  const allSessions = useSessions();
  const serverInfo = useServerInfo();
  const activeProjectRoot = useProjectSelector((ctx) => ctx.activeProjectRoot);
  const { snapshot: kernelSnapshot, kernelState } = useKernel();

  // Cloud sync
  const cyntraSync = useCyntraSync({ autoSync: true });

  const handleSyncClick = useCallback(async () => {
    if (cyntraSync.hasConflicts) {
      // TODO: Open conflict resolution modal
      setIsSyncSettingsOpen(true);
      return;
    }
    if (cyntraSync.hasPendingChanges) {
      await cyntraSync.push();
    } else {
      await cyntraSync.sync();
    }
  }, [cyntraSync]);

  const handleSyncSettingsClick = useCallback(() => {
    setIsSyncSettingsOpen(true);
  }, []);

  const commandPaletteItems = useMemo(() => {
    const items: Array<{
      id: string;
      type: "command" | "navigation" | "recent";
      title: string;
      icon?: string;
      isSigil?: boolean;
      action?: () => void;
    }> = [];

    items.push({
      id: "shell-new-session",
      type: "command",
      title: "New session",
      action: handleNewSession,
    });

    // Sync commands
    if (cyntraSync.isLinked) {
      items.push({
        id: "sync-now",
        type: "command",
        title: "Sync now",
        icon: "\u2601",
        action: () => cyntraSync.sync(),
      });
      items.push({
        id: "sync-push",
        type: "command",
        title: "Push changes",
        icon: "\u2191",
        action: () => cyntraSync.push(),
      });
      items.push({
        id: "sync-pull",
        type: "command",
        title: "Pull changes",
        icon: "\u2193",
        action: () => cyntraSync.pull(),
      });
    }
    items.push({
      id: "sync-settings",
      type: "command",
      title: cyntraSync.isLinked ? "Sync settings" : "Connect to cloud",
      icon: "\u2699",
      action: () => setIsSyncSettingsOpen(true),
    });

    // Mode switching commands (when new mode rail enabled)
    if (useNewModeRail) {
      const modes = getModes();
      for (const mode of modes) {
        items.push({
          id: `mode-${mode.id}`,
          type: "navigation",
          title: `Switch to ${mode.name}`,
          icon: mode.sigil,
          isSigil: true,
          action: () => switchMode(mode.id),
        });
      }
    }

    for (const plugin of plugins) {
      items.push({
        id: `nav-${plugin.id}`,
        type: "navigation",
        title: `Go to ${plugin.name}`,
        icon: plugin.sigil,
        isSigil: true,
        action: () => handleSelectApp(plugin.id),
      });
    }

    // Recent sessions across apps
    for (const session of allSessions.slice(0, 20)) {
      const plugin = plugins.find((p) => p.id === session.appId);
      items.push({
        id: `session-${session.id}`,
        type: "recent",
        title: session.title,
        icon: plugin?.sigil,
        isSigil: Boolean(plugin?.sigil),
        action: () => navigate(`/${session.appId}/${session.id}`),
      });
    }

    return items;
  }, [allSessions, handleNewSession, handleSelectApp, navigate, plugins, cyntraSync, useNewModeRail, switchMode]);

  useShellShortcuts({
    onNewSession: handleNewSession,
    onOpenPalette: () => setIsCommandPaletteOpen(true),
    onSelectSessionByIndex: handleSelectSessionByIndex,
    onNextApp: handleNextApp,
    onPrevApp: handlePrevApp,
    // Quick number key navigation to dashboard views (1=kernel, 2=terminals, 3=runs, 4=projects)
    onSelectApp: handleSelectApp,
    // Mode switching shortcuts (when new mode rail enabled)
    onSwitchMode: useNewModeRail ? switchMode : undefined,
  });

  return (
    <ThemeProvider>
      <DockProvider>
        <PcbAmbientLayer performance="medium" />
        <RippleLayer />

        <div className="shell-app-layout">
          <CommandBar
            kernelSnapshot={kernelSnapshot}
            serverInfo={serverInfo}
            kernelState={kernelState}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            onSyncClick={handleSyncClick}
            onSyncSettingsClick={handleSyncSettingsClick}
          />

          {useNewModeRail ? (
            <>
              <ModeRail
                activeMode={currentMode}
                onSelectMode={switchMode}
                onSettingsClick={() => setIsSettingsOpen(!isSettingsOpen)}
                settingsOpen={isSettingsOpen}
              />
              <ContextDrawer
                mode={currentMode}
                activeAppId={activeAppId}
                onSelectApp={handleSelectApp}
                sessions={sessions}
                selectedSessionId={activeSessionId}
                onSelectSession={handleSelectSession}
                onNewSession={handleNewSession}
                onTogglePin={handleTogglePin}
              />
            </>
          ) : (
            <>
              <PrimaryRail plugins={plugins} activeAppId={activeAppId} onSelectApp={handleSelectApp} />
              <SessionDrawer
                appId={activeAppId}
                appName={activePlugin?.name}
                sessions={sessions}
                selectedSessionId={activeSessionId}
                onSelectSession={handleSelectSession}
                onNewSession={handleNewSession}
                onTogglePin={handleTogglePin}
              />
            </>
          )}

          <main className="shell-main-viewport">
            <div className="shell-content">
              <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                <Outlet />
              </Suspense>
            </div>
          </main>
          <StatusBar
            serverInfo={serverInfo}
            kernelSnapshot={kernelSnapshot}
            kernelState={kernelState}
          />
        </div>

        {/* Dock system - floating capsules and session rail */}
        <DockSystem />

        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          items={commandPaletteItems}
          placeholder="Search apps, sessions..."
        />

        {/* Toast notifications */}
        <ToastContainer />

        {/* Sync settings modal */}
        <SyncSettingsModal
          isOpen={isSyncSettingsOpen}
          projectRoot={activeProjectRoot}
          onClose={() => setIsSyncSettingsOpen(false)}
          onSettingsSaved={() => {
            // Refresh sync state after settings change
            cyntraSync.sync();
          }}
        />
      </DockProvider>
    </ThemeProvider>
  );
}
