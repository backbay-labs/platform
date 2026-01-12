import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AppId } from "../plugins/types";
import type { ShellMode } from "../modes/types";
import { MODE_DEFINITIONS } from "../modes/types";
import { useActiveProject } from "@/context/ProjectContext";
import { BUILT_IN_COCKPITS, getBuiltInCockpits, getDefaultBuiltInCockpitId } from "./builtins";
import { createEmptyStorage, loadCockpitStorage, saveCockpitStorage } from "./persistence";
import type {
  CockpitEffective,
  CockpitId,
  CockpitManifest,
  CockpitProjectStorageDataV2,
  CockpitResourceBindings,
  CockpitResourceGraph,
  CockpitRuntimeState,
  CockpitSyncPolicy,
  CockpitStorageDataV2,
  CockpitTunnel,
} from "./types";
import {
  cloneManifest,
  createDefaultResourceGraph,
  createUserCockpitFromManifest,
  defaultSyncPolicy,
  ensureRuntimeState,
  getCockpitHomeAppId,
  getEnabledAppIds,
  generateCockpitId,
  isSameCockpitManifest,
  nodeTypeForMode,
  normalizeApps,
} from "./utils";
import { migrateAppState } from "./stateMigrations";

// =============================================================================
// Context
// =============================================================================

interface CockpitContextValue {
  // Layout
  getCockpits: (mode: ShellMode) => CockpitManifest[];
  getActiveCockpitId: (mode: ShellMode) => CockpitId;
  setActiveCockpit: (mode: ShellMode, cockpitId: CockpitId) => void;
  getActiveCockpitManifest: (mode: ShellMode) => CockpitManifest | null;
  getEffectiveCockpit: (mode: ShellMode) => CockpitEffective | null;
  getEnabledAppsForMode: (mode: ShellMode) => AppId[];
  getHomeAppForMode: (mode: ShellMode) => AppId | null;

  // Layout editing (draft)
  hasPendingChanges: (mode: ShellMode) => boolean;
  setAppEnabled: (mode: ShellMode, appId: AppId, enabled: boolean) => void;
  moveApp: (mode: ShellMode, appId: AppId, direction: "up" | "down") => void;
  setHomeApp: (mode: ShellMode, appId: AppId) => void;
  discardChanges: (mode: ShellMode) => void;
  saveChanges: (mode: ShellMode) => { ok: true } | { ok: false; reason: "builtin" | "missing" };
  saveAsNewCockpit: (mode: ShellMode, name: string, icon?: string) => CockpitManifest | null;

  // Cockpit management
  createCockpit: (mode: ShellMode, name: string, icon?: string) => CockpitManifest | null;
  renameCockpit: (cockpitId: CockpitId, name: string) => void;
  deleteCockpit: (cockpitId: CockpitId) => void;
  duplicateCockpit: (cockpitId: CockpitId) => CockpitManifest | null;

  // Resources + tunnels (draft)
  setResourceGraph: (mode: ShellMode, graph: CockpitResourceGraph) => void;
  setResourceBindings: (mode: ShellMode, bindings: CockpitResourceBindings) => void;
  setTunnels: (mode: ShellMode, tunnels: CockpitTunnel[]) => void;
  setSyncPolicy: (mode: ShellMode, sync: CockpitSyncPolicy) => void;
  upsertUserCockpit: (
    cockpit: CockpitManifest,
    options?: { overwrite?: boolean; setActive?: boolean }
  ) => CockpitManifest;

  // Runtime app state (persisted per cockpit)
  getAppState: (mode: ShellMode, appId: AppId, options?: { targetVersion?: number }) => unknown;
  setAppState: (mode: ShellMode, appId: AppId, state: unknown, stateVersion?: number) => void;
  resetCockpitState: (cockpitId: CockpitId) => void;
}

const CockpitContext = createContext<CockpitContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface CockpitProviderProps {
  children: ReactNode;
}

type DraftByMode = Partial<Record<ShellMode, CockpitManifest>>;

function emptyProjectStorage(): CockpitProjectStorageDataV2 {
  return { activeByMode: {}, userCockpits: [], stateByCockpitId: {} };
}

export function CockpitProvider({ children }: CockpitProviderProps) {
  const activeProject = useActiveProject();
  const projectKey = activeProject?.root ?? "default";

  const [storage, setStorage] = useState<CockpitStorageDataV2>(
    () => loadCockpitStorage() ?? createEmptyStorage()
  );
  const [draftByMode, setDraftByMode] = useState<DraftByMode>({});

  // Ensure project entry exists
  useEffect(() => {
    setStorage((prev) => {
      if (prev.projects[projectKey]) return prev;
      return {
        ...prev,
        projects: { ...prev.projects, [projectKey]: emptyProjectStorage() },
      };
    });
  }, [projectKey]);

  // Discard drafts when switching projects (project is the unit of cockpit scope)
  useEffect(() => {
    setDraftByMode({});
  }, [projectKey]);

  // Debounced persistence
  const saveTimer = useRef<number | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
    }
    saveTimer.current = window.setTimeout(() => {
      saveCockpitStorage(storage);
      saveTimer.current = null;
    }, 300);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [storage]);

  const projectStorage = useMemo<CockpitProjectStorageDataV2>(() => {
    return storage.projects[projectKey] ?? emptyProjectStorage();
  }, [projectKey, storage.projects]);

  const updateProjectStorage = useCallback(
    (updater: (prev: CockpitProjectStorageDataV2) => CockpitProjectStorageDataV2) => {
      setStorage((prev) => {
        const current = prev.projects[projectKey] ?? emptyProjectStorage();
        const nextProject = updater(current);
        return {
          ...prev,
          projects: { ...prev.projects, [projectKey]: nextProject },
        };
      });
    },
    [projectKey]
  );

  const getCockpitById = useCallback(
    (cockpitId: CockpitId): CockpitManifest | null => {
      const builtIn = BUILT_IN_COCKPITS.find((c) => c.id === cockpitId);
      if (builtIn) return builtIn;
      const user = projectStorage.userCockpits.find((c) => c.id === cockpitId);
      return user ?? null;
    },
    [projectStorage.userCockpits]
  );

  const getCockpits = useCallback(
    (mode: ShellMode): CockpitManifest[] => {
      const builtIns = getBuiltInCockpits(mode);
      const users = projectStorage.userCockpits
        .filter((c) => c.mode === mode)
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      return [...builtIns, ...users];
    },
    [projectStorage.userCockpits]
  );

  const getActiveCockpitId = useCallback(
    (mode: ShellMode): CockpitId => {
      const configured = projectStorage.activeByMode[mode];
      if (configured && getCockpitById(configured)) return configured;
      return getDefaultBuiltInCockpitId(mode);
    },
    [getCockpitById, projectStorage.activeByMode]
  );

  const getActiveCockpitManifest = useCallback(
    (mode: ShellMode): CockpitManifest | null => {
      const activeId = getActiveCockpitId(mode);
      return getCockpitById(activeId);
    },
    [getActiveCockpitId, getCockpitById]
  );

  const getAllowedAppsForMode = useCallback((mode: ShellMode): AppId[] => {
    return MODE_DEFINITIONS[mode].apps;
  }, []);

  const getDraftManifest = useCallback(
    (mode: ShellMode): CockpitManifest | null => {
      const base = getActiveCockpitManifest(mode);
      if (!base) return null;
      const draft = draftByMode[mode];
      if (!draft) return null;
      if (draft.id !== base.id) return null;
      return draft;
    },
    [draftByMode, getActiveCockpitManifest]
  );

  const normalizeManifestForMode = useCallback(
    (mode: ShellMode, manifest: CockpitManifest): CockpitManifest => {
      const allowedApps = getAllowedAppsForMode(mode);
      const apps = normalizeApps(manifest.apps, allowedApps);
      const enabled = getEnabledAppIds(apps);

      if (manifest.layout.kind === "stack") {
        const desiredHome = manifest.layout.homeAppId;
        const homeAppId =
          enabled.includes(desiredHome) ? desiredHome : (enabled[0] ?? desiredHome);
        return {
          ...manifest,
          apps,
          layout: { ...manifest.layout, homeAppId },
        };
      }

      return { ...manifest, apps };
    },
    [getAllowedAppsForMode]
  );

  const getEffectiveManifest = useCallback(
    (mode: ShellMode): CockpitManifest | null => {
      const base = getActiveCockpitManifest(mode);
      if (!base) return null;
      const draft = getDraftManifest(mode);
      const effective = draft ?? base;
      return normalizeManifestForMode(mode, effective);
    },
    [getActiveCockpitManifest, getDraftManifest, normalizeManifestForMode]
  );

  const ensureState = useCallback(
    (cockpitId: CockpitId): CockpitRuntimeState => {
      return ensureRuntimeState(projectStorage.stateByCockpitId, cockpitId);
    },
    [projectStorage.stateByCockpitId]
  );

  const getEffectiveCockpit = useCallback(
    (mode: ShellMode): CockpitEffective | null => {
      const manifest = getEffectiveManifest(mode);
      if (!manifest) return null;
      const state = ensureState(manifest.id);
      return { ...manifest, state };
    },
    [ensureState, getEffectiveManifest]
  );

  const hasPendingChanges = useCallback(
    (mode: ShellMode): boolean => {
      const base = getActiveCockpitManifest(mode);
      const draft = getDraftManifest(mode);
      if (!base || !draft) return false;
      return !isSameCockpitManifest(base, draft);
    },
    [getActiveCockpitManifest, getDraftManifest]
  );

  const discardChanges = useCallback((mode: ShellMode) => {
    setDraftByMode((prev) => {
      if (!prev[mode]) return prev;
      const next = { ...prev };
      delete next[mode];
      return next;
    });
  }, []);

  const setActiveCockpit = useCallback(
    (mode: ShellMode, cockpitId: CockpitId) => {
      setDraftByMode((prev) => {
        if (!prev[mode]) return prev;
        const next = { ...prev };
        delete next[mode];
        return next;
      });

      const now = Date.now();
      updateProjectStorage((prev) => {
        const nextStateById = { ...prev.stateByCockpitId };
        const st = ensureRuntimeState(nextStateById, cockpitId);
        nextStateById[cockpitId] = { ...st, lastUsedAt: now };
        return {
          ...prev,
          activeByMode: { ...prev.activeByMode, [mode]: cockpitId },
          stateByCockpitId: nextStateById,
        };
      });
    },
    [updateProjectStorage]
  );

  const updateDraft = useCallback(
    (mode: ShellMode, updater: (manifest: CockpitManifest, allowedApps: AppId[]) => CockpitManifest) => {
      const base = getActiveCockpitManifest(mode);
      if (!base) return;
      const allowedApps = getAllowedAppsForMode(mode);

      setDraftByMode((prev) => {
        const existing = prev[mode] && prev[mode]!.id === base.id ? prev[mode]! : cloneManifest(base);
        const next = updater(existing, allowedApps);
        return { ...prev, [mode]: normalizeManifestForMode(mode, next) };
      });
    },
    [getActiveCockpitManifest, getAllowedAppsForMode, normalizeManifestForMode]
  );

  const setAppEnabled = useCallback(
    (mode: ShellMode, appId: AppId, enabled: boolean) => {
      updateDraft(mode, (manifest, allowedApps) => {
        const apps = normalizeApps(manifest.apps, allowedApps);
        const enabledCount = apps.filter((a) => a.enabled).length;
        const nextApps = apps.map((a) =>
          a.appId === appId ? { ...a, enabled: enabledCount <= 1 ? true : enabled } : a
        );
        return { ...manifest, apps: nextApps };
      });
    },
    [updateDraft]
  );

  const moveApp = useCallback(
    (mode: ShellMode, appId: AppId, direction: "up" | "down") => {
      updateDraft(mode, (manifest, allowedApps) => {
        const ordered = [...normalizeApps(manifest.apps, allowedApps)].sort((a, b) => a.order - b.order);
        const idx = ordered.findIndex((a) => a.appId === appId);
        if (idx < 0) return manifest;
        const swapWith = direction === "up" ? idx - 1 : idx + 1;
        if (swapWith < 0 || swapWith >= ordered.length) return manifest;

        const next = [...ordered];
        const tmp = next[idx];
        next[idx] = next[swapWith];
        next[swapWith] = tmp;
        next.forEach((a, i) => (a.order = i));

        return { ...manifest, apps: next };
      });
    },
    [updateDraft]
  );

  const setHomeApp = useCallback(
    (mode: ShellMode, appId: AppId) => {
      updateDraft(mode, (manifest, allowedApps) => {
        const apps = normalizeApps(manifest.apps, allowedApps).map((a) =>
          a.appId === appId ? { ...a, enabled: true } : a
        );
        if (manifest.layout.kind === "stack") {
          return { ...manifest, apps, layout: { ...manifest.layout, homeAppId: appId } };
        }
        return { ...manifest, apps };
      });
    },
    [updateDraft]
  );

  const saveChanges = useCallback(
    (mode: ShellMode): { ok: true } | { ok: false; reason: "builtin" | "missing" } => {
      const base = getActiveCockpitManifest(mode);
      const draft = getDraftManifest(mode);
      if (!base || !draft) return { ok: false, reason: "missing" };
      if (base.isBuiltIn) return { ok: false, reason: "builtin" };

      const now = Date.now();
      updateProjectStorage((prev) => {
        return {
          ...prev,
          userCockpits: prev.userCockpits.map((c) =>
            c.id === base.id
              ? {
                  ...draft,
                  isBuiltIn: false,
                  nodeType: nodeTypeForMode(mode),
                  createdAt: c.createdAt ?? now,
                  updatedAt: now,
                }
              : c
          ),
        };
      });

      discardChanges(mode);
      return { ok: true };
    },
    [discardChanges, getActiveCockpitManifest, getDraftManifest, updateProjectStorage]
  );

  const saveAsNewCockpit = useCallback(
    (mode: ShellMode, name: string, icon?: string): CockpitManifest | null => {
      const base = getEffectiveManifest(mode);
      if (!base) return null;
      const created = createUserCockpitFromManifest({ base, mode, name, icon });

      updateProjectStorage((prev) => {
        return {
          ...prev,
          userCockpits: [...prev.userCockpits, created],
          activeByMode: { ...prev.activeByMode, [mode]: created.id },
        };
      });

      discardChanges(mode);
      return created;
    },
    [discardChanges, getEffectiveManifest, updateProjectStorage]
  );

  const createCockpit = useCallback(
    (mode: ShellMode, name: string, icon?: string): CockpitManifest | null => {
      const base =
        getEffectiveManifest(mode) ??
        (() => {
          const allowed = getAllowedAppsForMode(mode);
          const apps = normalizeApps(
            allowed.map((appId, index) => ({ appId, enabled: true, order: index })),
            allowed
          );
          const homeAppId = MODE_DEFINITIONS[mode].defaultApp;
          const { resources, bindings, tunnels } = createDefaultResourceGraph(mode);
          return {
            id: "template",
            mode,
            nodeType: nodeTypeForMode(mode),
            name: "Template",
            icon: "◇",
            isBuiltIn: false,
            apps,
            layout: { kind: "stack", homeAppId },
            resources,
            bindings,
            tunnels,
            sync: defaultSyncPolicy(),
          } satisfies CockpitManifest;
        })();

      const created = createUserCockpitFromManifest({ base, mode, name, icon });

      updateProjectStorage((prev) => ({
        ...prev,
        userCockpits: [...prev.userCockpits, created],
        activeByMode: { ...prev.activeByMode, [mode]: created.id },
      }));

      discardChanges(mode);
      return created;
    },
    [discardChanges, getAllowedAppsForMode, getEffectiveManifest, updateProjectStorage]
  );

  const renameCockpit = useCallback(
    (cockpitId: CockpitId, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const now = Date.now();
      updateProjectStorage((prev) => {
        if (!prev.userCockpits.some((c) => c.id === cockpitId)) return prev;
        return {
          ...prev,
          userCockpits: prev.userCockpits.map((c) =>
            c.id === cockpitId ? { ...c, name: trimmed, updatedAt: now } : c
          ),
        };
      });
    },
    [updateProjectStorage]
  );

  const deleteCockpit = useCallback(
    (cockpitId: CockpitId) => {
      const cockpit = getCockpitById(cockpitId);
      if (!cockpit || cockpit.isBuiltIn) return;

      updateProjectStorage((prev) => {
        const nextUser = prev.userCockpits.filter((c) => c.id !== cockpitId);
        const nextActive = { ...prev.activeByMode };

        for (const [mode, activeId] of Object.entries(nextActive)) {
          if (activeId === cockpitId) {
            nextActive[mode as ShellMode] = getDefaultBuiltInCockpitId(mode as ShellMode);
          }
        }

        const nextState = { ...prev.stateByCockpitId };
        delete nextState[cockpitId];

        return {
          ...prev,
          userCockpits: nextUser,
          activeByMode: nextActive,
          stateByCockpitId: nextState,
        };
      });

      discardChanges(cockpit.mode);
    },
    [discardChanges, getCockpitById, updateProjectStorage]
  );

  const duplicateCockpit = useCallback(
    (cockpitId: CockpitId): CockpitManifest | null => {
      const cockpit = getCockpitById(cockpitId);
      if (!cockpit) return null;
      const copyName = cockpit.name.startsWith("Copy of ") ? cockpit.name : `Copy of ${cockpit.name}`;
      const created = createUserCockpitFromManifest({
        base: cockpit,
        mode: cockpit.mode,
        name: copyName,
        icon: cockpit.icon,
      });

      updateProjectStorage((prev) => ({
        ...prev,
        userCockpits: [...prev.userCockpits, created],
      }));

      return created;
    },
    [getCockpitById, updateProjectStorage]
  );

  const getAppState = useCallback(
    (mode: ShellMode, appId: AppId, options?: { targetVersion?: number }): unknown => {
      const activeId = getActiveCockpitId(mode);
      const st = ensureState(activeId);
      const envelope = st.appStates[appId];
      if (!envelope) return undefined;

      const targetVersion = options?.targetVersion;
      if (typeof targetVersion === "number" && targetVersion !== envelope.version) {
        const migrated = migrateAppState(appId, envelope, targetVersion);
        if (migrated) return migrated.data;
      }

      return envelope.data;
    },
    [ensureState, getActiveCockpitId]
  );

  const setAppState = useCallback(
    (mode: ShellMode, appId: AppId, state: unknown, stateVersion: number = 1) => {
      const activeId = getActiveCockpitId(mode);
      const now = Date.now();
      updateProjectStorage((prev) => {
        const nextById = { ...prev.stateByCockpitId };
        const existing = ensureRuntimeState(nextById, activeId);
        nextById[activeId] = {
          ...existing,
          lastUsedAt: now,
          appStates: {
            ...existing.appStates,
            [appId]: { version: stateVersion, data: state },
          },
        };
        return { ...prev, stateByCockpitId: nextById };
      });
    },
    [getActiveCockpitId, updateProjectStorage]
  );

  const resetCockpitState = useCallback(
    (cockpitId: CockpitId) => {
      updateProjectStorage((prev) => {
        if (!prev.stateByCockpitId[cockpitId]) return prev;
        const next = { ...prev.stateByCockpitId };
        delete next[cockpitId];
        return { ...prev, stateByCockpitId: next };
      });
    },
    [updateProjectStorage]
  );

  const setResourceGraph = useCallback(
    (mode: ShellMode, graph: CockpitResourceGraph) => {
      updateDraft(mode, (manifest) => ({ ...manifest, resources: graph }));
    },
    [updateDraft]
  );

  const setResourceBindings = useCallback(
    (mode: ShellMode, bindings: CockpitResourceBindings) => {
      updateDraft(mode, (manifest) => ({ ...manifest, bindings }));
    },
    [updateDraft]
  );

  const setTunnels = useCallback(
    (mode: ShellMode, tunnels: CockpitTunnel[]) => {
      updateDraft(mode, (manifest) => ({ ...manifest, tunnels }));
    },
    [updateDraft]
  );

  const setSyncPolicy = useCallback(
    (mode: ShellMode, sync: CockpitSyncPolicy) => {
      updateDraft(mode, (manifest) => ({ ...manifest, sync }));
    },
    [updateDraft]
  );

  const upsertUserCockpit = useCallback(
    (cockpit: CockpitManifest, options?: { overwrite?: boolean; setActive?: boolean }): CockpitManifest => {
      const now = Date.now();
      let normalized = normalizeManifestForMode(cockpit.mode, {
        ...cockpit,
        isBuiltIn: false,
        nodeType: nodeTypeForMode(cockpit.mode),
        createdAt: cockpit.createdAt ?? now,
        updatedAt: now,
      });

      // Never allow collisions with shipped built-ins (import/merge must create a new ID).
      if (BUILT_IN_COCKPITS.some((c) => c.id === normalized.id)) {
        normalized = {
          ...normalized,
          id: generateCockpitId(),
          name: normalized.name.startsWith("Imported ") ? normalized.name : `Imported ${normalized.name}`,
        };
      }

      const overwrite = options?.overwrite ?? false;
      const setActive = options?.setActive ?? false;
      const exists = projectStorage.userCockpits.some((c) => c.id === normalized.id);

      const finalCockpit =
        exists && !overwrite
          ? {
              ...normalized,
              id: generateCockpitId(),
              name: normalized.name.startsWith("Copy of ") ? normalized.name : `Copy of ${normalized.name}`,
              createdAt: now,
              updatedAt: now,
            }
          : normalized;

      updateProjectStorage((prev) => {
        const nextUser = prev.userCockpits.some((c) => c.id === finalCockpit.id)
          ? prev.userCockpits.map((c) => (c.id === finalCockpit.id ? finalCockpit : c))
          : [...prev.userCockpits, finalCockpit];

        return {
          ...prev,
          userCockpits: nextUser,
          activeByMode: setActive
            ? { ...prev.activeByMode, [finalCockpit.mode]: finalCockpit.id }
            : prev.activeByMode,
        };
      });

      return finalCockpit;
    },
    [normalizeManifestForMode, projectStorage.userCockpits, updateProjectStorage]
  );

  const getEnabledAppsForMode = useCallback(
    (mode: ShellMode): AppId[] => {
      const effective = getEffectiveCockpit(mode);
      if (!effective) return MODE_DEFINITIONS[mode].apps;
      return getEnabledAppIds(effective.apps);
    },
    [getEffectiveCockpit]
  );

  const getHomeAppForMode = useCallback(
    (mode: ShellMode): AppId | null => {
      const effective = getEffectiveCockpit(mode);
      return getCockpitHomeAppId(effective);
    },
    [getEffectiveCockpit]
  );

  const value = useMemo<CockpitContextValue>(
    () => ({
      getCockpits,
      getActiveCockpitId,
      setActiveCockpit,
      getActiveCockpitManifest,
      getEffectiveCockpit,
      getEnabledAppsForMode,
      getHomeAppForMode,
      hasPendingChanges,
      setAppEnabled,
      moveApp,
      setHomeApp,
      discardChanges,
      saveChanges,
      saveAsNewCockpit,
      createCockpit,
      renameCockpit,
      deleteCockpit,
      duplicateCockpit,
      setResourceGraph,
      setResourceBindings,
      setTunnels,
      setSyncPolicy,
      upsertUserCockpit,
      getAppState,
      setAppState,
      resetCockpitState,
    }),
    [
      createCockpit,
      deleteCockpit,
      discardChanges,
      duplicateCockpit,
      getActiveCockpitId,
      getActiveCockpitManifest,
      getAppState,
      getCockpits,
      getEffectiveCockpit,
      getEnabledAppsForMode,
      getHomeAppForMode,
      hasPendingChanges,
      resetCockpitState,
      moveApp,
      renameCockpit,
      saveAsNewCockpit,
      saveChanges,
      setActiveCockpit,
      setAppEnabled,
      setAppState,
      setHomeApp,
      setResourceBindings,
      setResourceGraph,
      setSyncPolicy,
      setTunnels,
      upsertUserCockpit,
    ]
  );

  return <CockpitContext.Provider value={value}>{children}</CockpitContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useCockpits(): CockpitContextValue {
  const ctx = useContext(CockpitContext);
  if (!ctx) throw new Error("useCockpits must be used within CockpitProvider");
  return ctx;
}

export function useModeCockpits(mode: ShellMode) {
  const ctx = useCockpits();

  const cockpits = useMemo(() => ctx.getCockpits(mode), [ctx, mode]);
  const activeId = useMemo(() => ctx.getActiveCockpitId(mode), [ctx, mode]);
  const active = useMemo(() => ctx.getActiveCockpitManifest(mode), [ctx, mode]);
  const effective = useMemo(() => ctx.getEffectiveCockpit(mode), [ctx, mode]);
  const enabledApps = useMemo(() => ctx.getEnabledAppsForMode(mode), [ctx, mode]);
  const homeApp = useMemo(() => ctx.getHomeAppForMode(mode), [ctx, mode]);
  const hasPendingChanges = useMemo(() => ctx.hasPendingChanges(mode), [ctx, mode]);

  const selectCockpit = useCallback(
    (cockpitId: CockpitId) => ctx.setActiveCockpit(mode, cockpitId),
    [ctx, mode]
  );

  const setAppEnabled = useCallback(
    (appId: AppId, enabled: boolean) => ctx.setAppEnabled(mode, appId, enabled),
    [ctx, mode]
  );

  const moveApp = useCallback(
    (appId: AppId, direction: "up" | "down") => ctx.moveApp(mode, appId, direction),
    [ctx, mode]
  );

  const setHomeApp = useCallback((appId: AppId) => ctx.setHomeApp(mode, appId), [ctx, mode]);

  const discard = useCallback(() => ctx.discardChanges(mode), [ctx, mode]);
  const save = useCallback(() => ctx.saveChanges(mode), [ctx, mode]);
  const saveAsNew = useCallback(
    (name: string, icon?: string) => ctx.saveAsNewCockpit(mode, name, icon),
    [ctx, mode]
  );

  const create = useCallback(
    (name: string, icon?: string) => ctx.createCockpit(mode, name, icon),
    [ctx, mode]
  );

  const setAppState = useCallback(
    (appId: AppId, state: unknown, stateVersion?: number) =>
      ctx.setAppState(mode, appId, state, stateVersion),
    [ctx, mode]
  );

  const getAppState = useCallback(
    (appId: AppId, options?: { targetVersion?: number }) => ctx.getAppState(mode, appId, options),
    [ctx, mode]
  );

  const resetState = useCallback(() => ctx.resetCockpitState(activeId), [activeId, ctx]);

  return {
    mode,
    cockpits,
    activeId,
    active,
    effective,
    enabledApps,
    homeApp,
    hasPendingChanges,
    selectCockpit,
    setAppEnabled,
    moveApp,
    setHomeApp,
    discard,
    save,
    saveAsNew,
    create,
    renameCockpit: ctx.renameCockpit,
    deleteCockpit: ctx.deleteCockpit,
    duplicateCockpit: ctx.duplicateCockpit,
    setAppState,
    getAppState,
    resetState,
    setResourceGraph: (graph: CockpitResourceGraph) => ctx.setResourceGraph(mode, graph),
    setResourceBindings: (bindings: CockpitResourceBindings) => ctx.setResourceBindings(mode, bindings),
    setTunnels: (tunnels: CockpitTunnel[]) => ctx.setTunnels(mode, tunnels),
    setSyncPolicy: (sync: CockpitSyncPolicy) => ctx.setSyncPolicy(mode, sync),
  };
}
