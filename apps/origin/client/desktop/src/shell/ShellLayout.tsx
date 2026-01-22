/**
 * ShellLayout - Main application layout with 2-tier sidebar
 *
 * Supports both legacy PrimaryRail (14 icons) and new ModeRail (3 modes)
 * controlled by feature flag for gradual rollout.
 */
import React, { Suspense, useCallback, useMemo, useEffect, useState, useRef } from "react";
import { Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import { onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { PrimaryRail } from "./components/PrimaryRail";
import { SessionDrawer } from "./components/SessionDrawer";
import { getPlugins, getPlugin } from "./plugins";
import { useSessions, useActiveApp, useSessionActions } from "./sessions";
import { sessionStore } from "./sessions/sessionStore";
import { useShellShortcuts } from "./keyboard";
import type { AppId } from "./plugins/types";
import { CommandPalette, ToastContainer } from "@/components/shared";
import { PcbAmbientLayer, RippleLayer } from "@/components/layout";
import { SyncSettingsModal } from "@/components/modals";
import { useServerInfo, useProjectSelector } from "@/context/ProjectContext";
import { useKernel } from "@/context/KernelContext";
import { toWorkcellInfo } from "@/types/kernel";
import { DockProvider, DockSystem } from "./dock";
import { ThemeProvider } from "@/theme";
import { useCyntraSync } from "@/hooks";
import { ModeRail, ContextDrawer, useModeState, isNewModeRailEnabled, getModeForApp, getModes } from "./modes";
import { ResizableDrawer } from "./components/ResizableDrawer";
import { OnboardingWizard, useOnboarding } from "@/features/onboarding";
import { useCockpits } from "./cockpits";
import { useRealm } from "@/features/realm/RealmContext";
import {
  RealmNavigator,
  useNavigatorState,
  type NavigatorMode,
  buildNavigatorEntities,
  searchNavigatorEntities,
  parseRcl,
  buildIntentPreview,
  type NavigatorSearchFilters,
  type NavigatorEntity,
  type IntentPreview,
} from "@/features/navigator";
import { useActivityFeed, useActivityPush } from "@/context";
import { startJob } from "@/services/runService";

export function ShellLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const forgeDeployEvent = "cyntra:forge:deploy";

  // Feature flag for new mode rail
  const useNewModeRail = useMemo(() => isNewModeRailEnabled(), []);

  const plugins = useMemo(() => getPlugins(), []);
  const routeAppId = useMemo(() => {
    const seg = location.pathname.split("/").filter(Boolean)[0];
    return seg ?? null;
  }, [location.pathname]);

  // Realm is a special full-canvas view without inner sidebar
  const isRealmRoute = location.pathname.startsWith("/realm");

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
  const { currentMode } = useModeState({
    activeAppId,
    onSelectApp: handleSelectApp,
  });

  const cockpits = useCockpits();
  const modeForActiveApp = useMemo(() => getModeForApp(activeAppId), [activeAppId]);

  const switchMode = useCallback(
    (modeId: Parameters<typeof cockpits.getHomeAppForMode>[0]) => {
      const preferred = cockpits.getHomeAppForMode(modeId);
      const fallback = preferred ?? getModes().find((m) => m.id === modeId)?.defaultApp;
      const target = fallback ?? "kernel";
      handleSelectApp(target);
    },
    [cockpits, handleSelectApp]
  );

  // Enforce cockpit app surface area: if the current app isn't enabled in the active cockpit,
  // automatically redirect to the cockpit's home app (mode-scoped).
  useEffect(() => {
    if (!useNewModeRail) return;
    if (!modeForActiveApp) return;

    const enabled = cockpits.getEnabledAppsForMode(modeForActiveApp);
    if (enabled.includes(activeAppId)) return;

    const target =
      cockpits.getHomeAppForMode(modeForActiveApp) ??
      enabled[0] ??
      getModes().find((m) => m.id === modeForActiveApp)?.defaultApp ??
      "kernel";

    if (target === activeAppId) return;
    handleSelectApp(target);
  }, [activeAppId, cockpits, handleSelectApp, modeForActiveApp, useNewModeRail]);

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
  const { snapshot: kernelSnapshot, kernelState, workcells: rawWorkcells } = useKernel();

  // Map KernelWorkcell[] to WorkcellInfo[] for UI components
  const workcells = useMemo(
    () => rawWorkcells?.map(toWorkcellInfo) ?? [],
    [rawWorkcells]
  );
  const {
    state: realmState,
    focusStructure,
    selectStructure,
    getSelectedStructure,
    crystallizeSnapshot,
    simulateGate,
  } = useRealm();
  const selectedStructure = getSelectedStructure();
  const { unreadCount } = useActivityFeed();
  const { pushEvent } = useActivityPush();
  const [navigatorMode, setNavigatorMode] = useState<NavigatorMode>("explore");
  const [omniboxValue, setOmniboxValue] = useState("");
  const omniboxRef = useRef<HTMLInputElement>(null);
  const [navigatorFilters, setNavigatorFilters] = useState<NavigatorSearchFilters>({});
  const [intentPreview, setIntentPreview] = useState<IntentPreview | null>(null);

  // Cloud sync
  const cyntraSync = useCyntraSync({ autoSync: true });

  // Onboarding
  const onboarding = useOnboarding();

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

  const focusNavigator = useCallback((seed?: string) => {
    if (seed !== undefined) {
      setOmniboxValue(seed);
    }
    requestAnimationFrame(() => {
      if (!omniboxRef.current) return;
      omniboxRef.current.focus();
      const length = omniboxRef.current.value.length;
      omniboxRef.current.setSelectionRange(length, length);
    });
  }, []);

  useShellShortcuts({
    onNewSession: handleNewSession,
    onOpenPalette: () => setIsCommandPaletteOpen(true),
    onFocusNavigator: focusNavigator,
    onSelectSessionByIndex: handleSelectSessionByIndex,
    onNextApp: handleNextApp,
    onPrevApp: handlePrevApp,
    // Quick number key navigation to dashboard views (1=kernel, 2=terminals, 3=runs, 4=projects)
    onSelectApp: handleSelectApp,
    // Mode switching shortcuts (when new mode rail enabled)
    onSwitchMode: useNewModeRail ? switchMode : undefined,
    // Kernel agent shortcut - dispatches event for handler inside DockProvider
    onOpenKernelAgent: () => {
      window.dispatchEvent(new CustomEvent("open-kernel-agent"));
    },
  });

  const clearSelection = useCallback(() => {
    selectStructure(null);
  }, [selectStructure]);

  const navigatorState = useNavigatorState({
    realm: realmState.realm,
    selectedStructure,
    focusStructure,
    clearSelection,
  });

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ address?: string }>).detail;
      if (!detail?.address) return;
      navigatorState.pushAddress(detail.address);
      if (!location.pathname.startsWith("/realm")) {
        navigate("/realm");
      }
    };
    window.addEventListener("cyntra:navigate", handler);
    return () => window.removeEventListener("cyntra:navigate", handler);
  }, [navigatorState, navigate, location.pathname]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listen<string>("cyntra://open", (event) => {
      if (!event.payload) return;
      window.dispatchEvent(
        new CustomEvent("cyntra:navigate", { detail: { address: event.payload } })
      );
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => null);
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    onOpenUrl((urls) => {
      urls
        .filter((url) => url.startsWith("cyntra://"))
        .forEach((url) => {
          window.dispatchEvent(
            new CustomEvent("cyntra:navigate", { detail: { address: url } })
          );
        });
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => null);
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const navigatorEntities = useMemo(
    () => buildNavigatorEntities({ realm: realmState.realm, kernelSnapshot }),
    [realmState.realm, kernelSnapshot]
  );

  const navigatorSearchState = useMemo(
    () => searchNavigatorEntities(navigatorEntities, omniboxValue, navigatorFilters),
    [navigatorEntities, omniboxValue, navigatorFilters]
  );

  const toggleFacetValue = useCallback(
    (facetId: "kind" | "scope", valueId: string) => {
      setNavigatorFilters((prev) => {
        if (facetId === "kind") {
          const kinds = new Set(prev.kinds ?? []);
          if (kinds.has(valueId as NavigatorEntity["kind"])) {
            kinds.delete(valueId as NavigatorEntity["kind"]);
          } else {
            kinds.add(valueId as NavigatorEntity["kind"]);
          }
          return { ...prev, kinds: Array.from(kinds) };
        }
        const scopes = new Set(prev.scopes ?? []);
        if (scopes.has(valueId as NavigatorEntity["scope"])) {
          scopes.delete(valueId as NavigatorEntity["scope"]);
        } else {
          scopes.add(valueId as NavigatorEntity["scope"]);
        }
        return { ...prev, scopes: Array.from(scopes) };
      });
    },
    []
  );

  const handleOmniboxSubmit = useCallback(
    (value: string) => {
      const trimmed = value.trim();
      if (trimmed.startsWith("/")) {
        const parsed = parseRcl(trimmed);
        if (!parsed) {
          setIntentPreview({
            intent: { verb: "unknown", args: {}, raw: trimmed },
            title: "Invalid command",
            summary: "Command parsing failed.",
            detailLines: [],
            canExecute: false,
            error: "Invalid command format.",
            actionLabel: "Execute",
          });
          return;
        }
        setIntentPreview(buildIntentPreview(parsed, { projectRoot: activeProjectRoot, realm: realmState.realm }));
        return;
      }

      setIntentPreview(null);
      const result = navigatorState.submitInput(value);
      if (result.type === "command") {
        setIsCommandPaletteOpen(true);
        return;
      }
      if (result.type === "search") {
        return;
      }
      if (result.type === "address") {
        setOmniboxValue("");
      }
    },
    [activeProjectRoot, navigatorState, realmState.realm]
  );

  const resolveGateConfig = useCallback((gate?: string) => {
    if (!gate) return null;
    if (gate.includes("/") || gate.endsWith(".yaml")) return gate;
    return `fab/gates/${gate}_v001.yaml`;
  }, []);

  const handleConfirmIntent = useCallback(async () => {
    if (!intentPreview) return;
    const { intent } = intentPreview;
    if (!intentPreview.canExecute) return;

    const resolveTarget = () => {
      if (typeof intent.args.address === "string") return intent.args.address;
      if (typeof intent.args.to === "string") return intent.args.to;
      const tokens: string[] = [];
      if (intent.target) {
        tokens.push(intent.target);
      }
      const extra = intent.args._;
      if (Array.isArray(extra)) {
        tokens.push(...extra.map((value) => String(value)));
      } else if (extra !== undefined) {
        tokens.push(String(extra));
      }
      if (tokens.length === 0) return undefined;
      return tokens.join(" ").trim();
    };

    const resolveSnapshotName = () => {
      if (typeof intent.args.name === "string") return intent.args.name;
      if (typeof intent.args.snapshot === "string") return intent.args.snapshot;
      const tokens: string[] = [];
      if (intent.target && intent.target !== "snapshot") {
        tokens.push(intent.target);
      }
      const extra = intent.args._;
      if (Array.isArray(extra)) {
        tokens.push(...extra.map((value) => String(value)));
      } else if (extra !== undefined) {
        tokens.push(String(extra));
      }
      if (tokens.length === 0) return undefined;
      return tokens.join(" ").trim();
    };

    const resolveDispatchCount = () => {
      const candidate = intent.args.count ?? intent.args.workcells ?? intent.target;
      if (candidate === undefined || candidate === null) return null;
      const value = typeof candidate === "number" ? candidate : Number(candidate);
      if (!Number.isFinite(value) || value <= 0) return null;
      return Math.floor(value);
    };

    const resolveDeployTarget = () => {
      if (typeof intent.args.target === "string") return intent.args.target;
      return "gallery";
    };

    const resolveDeployName = () => {
      if (typeof intent.args.name === "string") return intent.args.name;
      if (typeof intent.args.blueprint === "string") return intent.args.blueprint;
      const tokens: string[] = [];
      if (intent.target && intent.target !== "blueprint") {
        tokens.push(intent.target);
      }
      const extra = intent.args._;
      if (Array.isArray(extra)) {
        tokens.push(...extra.map((value) => String(value)));
      } else if (extra !== undefined) {
        tokens.push(String(extra));
      }
      if (tokens.length === 0) return undefined;
      return tokens.join(" ").trim();
    };

    const resolveDeployArtifact = () => {
      return typeof intent.args.artifact === "string" ? intent.args.artifact : undefined;
    };

    try {
      if (intent.verb === "run") {
        if (!activeProjectRoot) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "No active project selected." } : prev
          );
          return;
        }
        const issue =
          (intent.target?.startsWith("issue:") ? intent.target.slice(6) : undefined) ||
          (typeof intent.args.issue === "string" ? intent.args.issue : undefined);
        const command = issue ? `cyntra run --once --issue ${issue}` : "cyntra run --once";
        const job = await startJob({
          projectRoot: activeProjectRoot,
          command,
          label: issue ? `run-${issue}` : "kernel-run",
        });
        pushEvent({
          type: "job:started",
          title: "Kernel run started",
          subtitle: job.runId,
          entityId: job.runId,
          entityType: "run",
        });
      } else if (intent.verb === "verify") {
        if (!activeProjectRoot) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "No active project selected." } : prev
          );
          return;
        }
        const asset =
          (intent.target?.startsWith("asset:") ? intent.target.slice(6) : undefined) ||
          (typeof intent.args.asset === "string" ? intent.args.asset : undefined);
        const gateArg = typeof intent.args.gate === "string" ? intent.args.gate : undefined;
        if (!asset) {
          setIntentPreview((prev) =>
            prev
              ? {
                  ...prev,
                  canExecute: false,
                  error: "Missing asset path. Use /verify asset:PATH gate:NAME.",
                }
              : prev
          );
          return;
        }
        const gateConfig = resolveGateConfig(gateArg) || "fab/gates/interior_realism_v001.yaml";
        const command = `python -m cyntra.fab.gate --asset "${asset}" --config "${gateConfig}"`;
        const job = await startJob({
          projectRoot: activeProjectRoot,
          command,
          label: `verify-${asset.split("/").pop() || "asset"}`,
        });
        pushEvent({
          type: "job:started",
          title: "Verification started",
          subtitle: job.runId,
          entityId: job.runId,
          entityType: "run",
        });
      } else if (intent.verb === "dispatch") {
        if (!activeProjectRoot) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "No active project selected." } : prev
          );
          return;
        }
        const count = resolveDispatchCount();
        if (!count) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "Missing workcell count." } : prev
          );
          return;
        }
        const flags: string[] = [];
        if (intent.args.speculate === true) {
          flags.push("--speculate");
        }
        if (intent.args["dry-run"] === true) {
          flags.push("--dry-run");
        }
        const command = `cyntra run --once --max-concurrent ${count}${flags.length ? ` ${flags.join(" ")}` : ""}`;
        const job = await startJob({
          projectRoot: activeProjectRoot,
          command,
          label: `dispatch-${count}`,
        });
        pushEvent({
          type: "job:started",
          title: "Dispatch started",
          subtitle: job.runId,
          entityId: job.runId,
          entityType: "run",
        });
      } else if (intent.verb === "commit") {
        if (!realmState.realm) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "No realm loaded." } : prev
          );
          return;
        }
        const snapshotName = resolveSnapshotName() || `Snapshot ${new Date().toLocaleString()}`;
        const snapshot = crystallizeSnapshot(snapshotName);
        if (!snapshot) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "Snapshot failed." } : prev
          );
          return;
        }
      } else if (intent.verb === "simulate") {
        if (!realmState.realm) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "No realm loaded." } : prev
          );
          return;
        }
        const gate =
          (typeof intent.args.gate === "string" ? intent.args.gate : undefined) ||
          (typeof intent.target === "string" ? intent.target : undefined);
        simulateGate(gate);
      } else if (intent.verb === "deploy") {
        const name = resolveDeployName() || `Deployment ${new Date().toLocaleString()}`;
        const blueprint =
          typeof intent.args.blueprint === "string" ? intent.args.blueprint : undefined;
        const artifact = resolveDeployArtifact();
        const payload = {
          name,
          blueprint,
          artifactId: artifact,
          target: resolveDeployTarget(),
        };
        const shouldPersist = !location.pathname.startsWith("/forge");
        if (shouldPersist) {
          try {
            sessionStorage.setItem(forgeDeployEvent, JSON.stringify(payload));
          } catch {
            // Ignore storage failures
          }
        }
        window.dispatchEvent(new CustomEvent(forgeDeployEvent, { detail: payload }));
        if (shouldPersist) {
          navigate("/forge");
        }
      } else if (intent.verb === "goto") {
        const target = resolveTarget();
        if (!target) {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "Missing destination." } : prev
          );
          return;
        }
        const result = navigatorState.submitInput(target);
        if (result.type === "search") {
          setIntentPreview((prev) =>
            prev ? { ...prev, canExecute: false, error: "Destination not found." } : prev
          );
          return;
        }
        if (!location.pathname.startsWith("/realm")) {
          navigate("/realm");
        }
      } else if (intent.verb === "teleport" || intent.verb === "open") {
        if (intent.target) {
          navigatorState.submitInput(intent.target);
        }
      } else if (intent.verb === "pin") {
        pushEvent({
          type: "kernel:issue_updated",
          title: "Pinned destination",
          subtitle: intent.target || "selection",
        });
      }
      setIntentPreview(null);
      setOmniboxValue("");
    } catch (error) {
      setIntentPreview((prev) =>
        prev
          ? {
              ...prev,
              canExecute: false,
              error: error instanceof Error ? error.message : "Command failed",
            }
          : prev
      );
    }
  }, [
    activeProjectRoot,
    intentPreview,
    navigatorState,
    pushEvent,
    resolveGateConfig,
    crystallizeSnapshot,
    simulateGate,
    realmState.realm,
    navigate,
    location.pathname,
    forgeDeployEvent,
  ]);

  const handleCancelIntent = useCallback(() => {
    setIntentPreview(null);
  }, []);

  const handleOmniboxChange = useCallback(
    (nextValue: string) => {
      setOmniboxValue(nextValue);
      if (intentPreview && nextValue.trim() !== intentPreview.intent.raw) {
        setIntentPreview(null);
      }
    },
    [intentPreview]
  );

  return (
    <ThemeProvider>
      <DockProvider>
        <PcbAmbientLayer performance="medium" />
        <RippleLayer />

        <div className={`shell-app-layout${isRealmRoute ? " shell-app-layout--full-canvas" : ""}`}>
          <RealmNavigator
            value={omniboxValue}
            onChange={handleOmniboxChange}
            onSubmit={handleOmniboxSubmit}
            inputRef={omniboxRef}
            serverInfo={serverInfo}
            kernelSnapshot={kernelSnapshot}
            kernelState={kernelState}
            onSyncClick={handleSyncClick}
            onSyncSettingsClick={handleSyncSettingsClick}
            breadcrumbs={navigatorState.breadcrumbs}
            currentAddress={navigatorState.currentAddress}
            onNavigate={(address) => navigatorState.pushAddress(address)}
            canGoBack={navigatorState.canGoBack}
            canGoForward={navigatorState.canGoForward}
            onBack={navigatorState.goBack}
            onForward={navigatorState.goForward}
            mode={navigatorMode}
            onModeChange={setNavigatorMode}
            searchResults={navigatorSearchState.results}
            facets={navigatorSearchState.facets}
            activeFilters={navigatorFilters}
            onToggleFacet={toggleFacetValue}
            onSelectResult={(entity) => {
              navigatorState.pushAddress(entity.address);
              setOmniboxValue("");
              if (entity.kind === "structure" || entity.kind === "place") {
                return;
              }
              handleSelectApp("kernel");
            }}
            intentPreview={intentPreview}
            onConfirmIntent={handleConfirmIntent}
            onCancelIntent={handleCancelIntent}
          />

          {useNewModeRail ? (
            <>
              <ModeRail
                activeMode={currentMode}
                onSelectMode={switchMode}
                onAegisClick={() => navigate("/aegis")}
                aegisOpen={activeAppId === "aegis"}
                onSettingsClick={() => navigate("/integrations")}
                settingsOpen={activeAppId === "integrations"}
                workcells={workcells}
                onSelectWorkcell={(workcellId) => navigate(`/workcell/${workcellId}`)}
                onOpenWorkcellTerminal={(workcellId) => {
                  // Dispatch event to open terminal for this workcell
                  window.dispatchEvent(
                    new CustomEvent("open-workcell-terminal", { detail: { workcellId } })
                  );
                }}
                onHoverWorkcell={(workcellId) => {
                  // Dispatch event for Realm to highlight the workcell
                  window.dispatchEvent(
                    new CustomEvent("highlight-workcell", { detail: { workcellId } })
                  );
                }}
              />
              {/* Hide ContextDrawer for Realm, Integrations, Aegis, and Archive */}
              {!isRealmRoute && activeAppId !== "integrations" && activeAppId !== "aegis" && currentMode !== "library" && (
                <ResizableDrawer mode={currentMode}>
                  {({ collapsed }) => (
                    <ContextDrawer
                      mode={currentMode}
                      activeAppId={activeAppId}
                      onSelectApp={handleSelectApp}
                      sessions={sessions}
                      selectedSessionId={activeSessionId}
                      onSelectSession={handleSelectSession}
                      onNewSession={handleNewSession}
                      onTogglePin={handleTogglePin}
                      collapsed={collapsed}
                    />
                  )}
                </ResizableDrawer>
              )}
            </>
          ) : (
            <>
              <PrimaryRail plugins={plugins} activeAppId={activeAppId} onSelectApp={handleSelectApp} />
              {/* Hide SessionDrawer for Realm */}
              {!isRealmRoute && (
                <SessionDrawer
                  appId={activeAppId}
                  appName={activePlugin?.name}
                  sessions={sessions}
                  selectedSessionId={activeSessionId}
                  onSelectSession={handleSelectSession}
                  onNewSession={handleNewSession}
                  onTogglePin={handleTogglePin}
                />
              )}
            </>
          )}

          <main className="shell-main-viewport">
            <div className="shell-content">
              <Suspense fallback={<div className="shell-loading">Loading...</div>}>
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>

        {/* Dock system - floating capsules and session rail */}
        <DockSystem demoMode={false} />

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

        {/* Onboarding wizard */}
        <OnboardingWizard
          isOpen={onboarding.isOpen}
          onClose={onboarding.closeOnboarding}
          onComplete={onboarding.completeOnboarding}
        />
      </DockProvider>
    </ThemeProvider>
  );
}
