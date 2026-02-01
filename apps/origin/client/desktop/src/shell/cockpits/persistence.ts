import type {
  CockpitManifest,
  CockpitProjectStorageDataV2,
  CockpitRuntimeState,
  CockpitRuntimeStateV1,
  CockpitStorageDataV1,
  CockpitStorageDataV2,
} from "./types";
import type { AppId } from "../plugins/types";
import { MODE_DEFINITIONS } from "../modes/types";
import {
  createDefaultResourceGraph,
  defaultSyncPolicy,
  getEnabledAppIds,
  nodeTypeForMode,
  normalizeApps,
} from "./utils";

const STORAGE_KEY = "cyntra:cockpits";
const DATA_VERSION = 2 as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toRuntimeStateV2(v1: CockpitRuntimeStateV1 | undefined): CockpitRuntimeState {
  const appStates: CockpitRuntimeState["appStates"] = {};
  const rawStates = v1?.appStates ?? {};
  for (const [appId, data] of Object.entries(rawStates)) {
    appStates[appId] = { version: 1, data };
  }
  return {
    schemaVersion: 1,
    appStates,
    lastUsedAt: v1?.lastUsedAt,
  };
}

function toManifestV2(params: {
  layoutV1: CockpitStorageDataV1["userCockpits"][number];
}): CockpitManifest {
  const mode = params.layoutV1.mode;
  const allowedApps = MODE_DEFINITIONS[mode]?.apps ?? [];

  const tabById = new Map<AppId, { visible: boolean; order: number }>();
  for (const tab of params.layoutV1.tabs ?? []) {
    tabById.set(tab.appId, { visible: tab.visible, order: tab.order });
  }

  const apps = normalizeApps(
    allowedApps.map((appId, index) => {
      const tab = tabById.get(appId);
      return {
        appId,
        enabled: tab?.visible ?? true,
        order: typeof tab?.order === "number" ? tab.order : index,
      };
    }),
    allowedApps
  );

  const enabled = getEnabledAppIds(apps);
  const preferredHome = MODE_DEFINITIONS[mode]?.defaultApp ?? enabled[0];
  const homeAppId = (preferredHome && enabled.includes(preferredHome) ? preferredHome : enabled[0]) ?? "kernel";

  const { resources, bindings, tunnels } = createDefaultResourceGraph(mode);

  return {
    id: params.layoutV1.id,
    mode,
    nodeType: nodeTypeForMode(mode),
    name: params.layoutV1.name,
    icon: params.layoutV1.icon,
    isBuiltIn: false,
    apps,
    layout: { kind: "stack", homeAppId },
    resources,
    bindings,
    tunnels,
    sync: defaultSyncPolicy(),
    createdAt: params.layoutV1.createdAt,
    updatedAt: params.layoutV1.updatedAt,
  };
}

function migrateV1ToV2(v1: CockpitStorageDataV1): CockpitStorageDataV2 {
  const projectKey = "default";

  const userCockpits: CockpitManifest[] = v1.userCockpits.map((layoutV1) => toManifestV2({ layoutV1 }));

  const stateByCockpitId: Record<string, CockpitRuntimeState> = {};
  for (const [cockpitId, stateV1] of Object.entries(v1.stateByCockpitId ?? {})) {
    stateByCockpitId[cockpitId] = toRuntimeStateV2(stateV1);
  }

  const project: CockpitProjectStorageDataV2 = {
    activeByMode: v1.activeByMode ?? {},
    userCockpits,
    stateByCockpitId,
  };

  return { version: 2, projects: { [projectKey]: project } };
}

export function loadCockpitStorage(): CockpitStorageDataV2 | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as unknown;
    if (!isRecord(data)) return null;

    const version = (data as { version?: unknown }).version;
    if (version === 1) {
      const v1 = data as unknown as CockpitStorageDataV1;
      if (!Array.isArray(v1.userCockpits)) return null;
      if (!isRecord(v1.stateByCockpitId)) return null;
      return migrateV1ToV2(v1);
    }

    if (version !== DATA_VERSION) return null;

    const typed = data as unknown as CockpitStorageDataV2;
    if (!isRecord(typed.projects)) return null;
    return typed;
  } catch {
    return null;
  }
}

export function saveCockpitStorage(data: CockpitStorageDataV2): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota/write errors (non-fatal)
  }
}

export function createEmptyStorage(): CockpitStorageDataV2 {
  return {
    version: DATA_VERSION,
    projects: {
      default: {
        activeByMode: {},
        userCockpits: [],
        stateByCockpitId: {},
      },
    },
  };
}
