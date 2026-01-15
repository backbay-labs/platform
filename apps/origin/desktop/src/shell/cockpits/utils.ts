import type { AppId } from "../plugins/types";
import type { ShellMode } from "../modes/types";
import type {
  CockpitAppRef,
  CockpitEffective,
  CockpitId,
  CockpitManifest,
  CockpitNodeType,
  CockpitResourceBindings,
  CockpitResourceGraph,
  CockpitRuntimeState,
  CockpitSyncPolicy,
  CockpitTunnel,
} from "./types";

export function generateCockpitId(): CockpitId {
  return `cpt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nodeTypeForMode(mode: ShellMode): CockpitNodeType {
  switch (mode) {
    case "dashboard":
      return "command";
    case "workshop":
      return "creation";
    case "library":
      return "intelligence";
    default:
      return "command";
  }
}

export function defaultSyncPolicy(): CockpitSyncPolicy {
  return {
    scope: "private",
    autoShare: false,
    autoPull: false,
    autoPush: false,
    conflictStrategy: "prompt",
  };
}

export function createDefaultResourceGraph(mode: ShellMode): {
  resources: CockpitResourceGraph;
  bindings: CockpitResourceBindings;
  tunnels: CockpitTunnel[];
} {
  const kernelId = `kernel_${mode}_default`;
  const poolId = `pool_${mode}_default`;
  return {
    resources: {
      nodes: [
        {
          id: kernelId,
          kind: "kernel",
          label: "Default Kernel",
          description: "Project-scoped kernel operations",
          config: {},
        },
        {
          id: poolId,
          kind: "workcellPool",
          label: "Default Workcells",
          description: "Default workcell pool",
          config: { root: ".workcells" },
        },
      ],
      edges: [{ from: kernelId, to: poolId, type: "uses", label: "spawns" }],
    },
    bindings: {
      activeKernelId: kernelId,
      activeWorkcellPoolId: poolId,
      defaultKnowledgeBaseId: null,
      defaultSkillNetworkId: null,
    },
    tunnels: [],
  };
}

export function normalizeApps(apps: CockpitAppRef[], availableApps: AppId[]): CockpitAppRef[] {
  const byApp = new Map<AppId, CockpitAppRef>();
  for (const app of apps) {
    if (!app?.appId) continue;
    byApp.set(app.appId, { ...app });
  }

  const allowedSet = new Set(availableApps);
  const extras = [...byApp.keys()].filter((appId) => !allowedSet.has(appId));

  const union = [...availableApps, ...extras];
  const merged: CockpitAppRef[] = union.map((appId, index) => {
    const existing = byApp.get(appId);
    return {
      appId,
      enabled: existing?.enabled ?? true,
      order: typeof existing?.order === "number" ? existing.order : index,
      role: existing?.role,
    };
  });

  merged.sort((a, b) => a.order - b.order || a.appId.localeCompare(b.appId));
  merged.forEach((a, i) => {
    a.order = i;
  });

  if (!merged.some((a) => a.enabled) && merged.length > 0) {
    merged[0].enabled = true;
  }

  return merged;
}

export function getEnabledAppIds(apps: CockpitAppRef[]): AppId[] {
  return [...apps]
    .filter((a) => a.enabled)
    .sort((a, b) => a.order - b.order)
    .map((a) => a.appId);
}

export function cloneManifest(manifest: CockpitManifest): CockpitManifest {
  return {
    ...manifest,
    apps: manifest.apps.map((a) => ({ ...a })),
    layout: { ...manifest.layout },
    resources: {
      nodes: manifest.resources.nodes.map((n) => ({ ...n })),
      edges: manifest.resources.edges.map((e) => ({ ...e })),
    },
    bindings: { ...manifest.bindings },
    tunnels: manifest.tunnels.map((t) => ({ ...t, config: t.config ? { ...t.config } : undefined })),
    sync: { ...manifest.sync },
  };
}

export function ensureRuntimeState(
  stateById: Record<CockpitId, CockpitRuntimeState>,
  cockpitId: CockpitId
): CockpitRuntimeState {
  const existing = stateById[cockpitId];
  if (
    existing &&
    typeof existing === "object" &&
    existing.schemaVersion === 1 &&
    existing.appStates &&
    typeof existing.appStates === "object"
  ) {
    return existing;
  }
  return { schemaVersion: 1, appStates: {} };
}

function stableResourceGraphKey(graph: CockpitResourceGraph): unknown {
  const nodes = [...graph.nodes].sort((a, b) => a.id.localeCompare(b.id));
  const edges = [...graph.edges].sort(
    (a, b) =>
      a.from.localeCompare(b.from) ||
      a.to.localeCompare(b.to) ||
      a.type.localeCompare(b.type) ||
      (a.label ?? "").localeCompare(b.label ?? "")
  );
  return { nodes, edges };
}

export function isSameCockpitManifest(a: CockpitManifest | null, b: CockpitManifest | null): boolean {
  if (!a || !b) return false;
  if (a.id !== b.id) return false;

  const ka = JSON.stringify({
    id: a.id,
    mode: a.mode,
    nodeType: a.nodeType,
    name: a.name,
    icon: a.icon ?? null,
    apps: [...a.apps]
      .sort((x, y) => x.order - y.order || x.appId.localeCompare(y.appId))
      .map((app) => ({
        appId: app.appId,
        enabled: app.enabled,
        order: app.order,
        role: app.role ?? null,
      })),
    layout: a.layout,
    resources: stableResourceGraphKey(a.resources),
    bindings: a.bindings,
    tunnels: [...a.tunnels].sort((x, y) => x.id.localeCompare(y.id)),
    sync: a.sync,
  });

  const kb = JSON.stringify({
    id: b.id,
    mode: b.mode,
    nodeType: b.nodeType,
    name: b.name,
    icon: b.icon ?? null,
    apps: [...b.apps]
      .sort((x, y) => x.order - y.order || x.appId.localeCompare(y.appId))
      .map((app) => ({
        appId: app.appId,
        enabled: app.enabled,
        order: app.order,
        role: app.role ?? null,
      })),
    layout: b.layout,
    resources: stableResourceGraphKey(b.resources),
    bindings: b.bindings,
    tunnels: [...b.tunnels].sort((x, y) => x.id.localeCompare(y.id)),
    sync: b.sync,
  });

  return ka === kb;
}

export function getCockpitHomeAppId(effective: CockpitEffective | null): AppId | null {
  if (!effective) return null;
  const enabled = getEnabledAppIds(effective.apps);
  if (enabled.length === 0) return null;

  const home =
    effective.layout.kind === "stack" ? effective.layout.homeAppId : null;

  if (home && enabled.includes(home)) return home;
  return enabled[0] ?? null;
}

export function createUserCockpitFromManifest(params: {
  base: CockpitManifest;
  mode: ShellMode;
  name: string;
  icon?: string;
  now?: number;
}): CockpitManifest {
  const now = params.now ?? Date.now();
  return {
    ...cloneManifest(params.base),
    id: generateCockpitId(),
    mode: params.mode,
    nodeType: nodeTypeForMode(params.mode),
    name: params.name,
    icon: params.icon ?? params.base.icon,
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
  };
}
