import type { AppId } from "../plugins/types";
import { MODE_DEFINITIONS, type ShellMode } from "../modes/types";
import type { CockpitManifest } from "./types";
import { createDefaultResourceGraph, defaultSyncPolicy, nodeTypeForMode, normalizeApps } from "./utils";

function id(mode: ShellMode, name: string): string {
  return `cpt_builtin_${mode}_${name}`;
}

function buildApps(mode: ShellMode, enabledAppIds?: AppId[]) {
  const available = MODE_DEFINITIONS[mode].apps;
  const enabledSet = new Set(
    (enabledAppIds ?? available).filter((appId) => available.includes(appId))
  );
  return normalizeApps(
    available.map((appId, index) => ({
      appId,
      order: index,
      enabled: enabledSet.has(appId),
    })),
    available
  );
}

export const BUILT_IN_COCKPITS: CockpitManifest[] = [
  // Dashboard
  {
    id: id("dashboard", "default"),
    mode: "dashboard",
    nodeType: nodeTypeForMode("dashboard"),
    name: "Default",
    icon: "◇",
    isBuiltIn: true,
    apps: buildApps("dashboard"),
    layout: { kind: "stack", homeAppId: "kernel" },
    ...createDefaultResourceGraph("dashboard"),
    sync: defaultSyncPolicy(),
  },
  {
    id: id("dashboard", "ops"),
    mode: "dashboard",
    nodeType: nodeTypeForMode("dashboard"),
    name: "Ops Focus",
    icon: "◉",
    isBuiltIn: true,
    apps: buildApps("dashboard", ["kernel", "terminals", "runs", "projects"]),
    layout: { kind: "stack", homeAppId: "kernel" },
    ...createDefaultResourceGraph("dashboard"),
    sync: defaultSyncPolicy(),
  },

  // Workshop
  {
    id: id("workshop", "default"),
    mode: "workshop",
    nodeType: nodeTypeForMode("workshop"),
    name: "Default",
    icon: "◈",
    isBuiltIn: true,
    apps: buildApps("workshop"),
    layout: { kind: "stack", homeAppId: "forge" },
    ...createDefaultResourceGraph("workshop"),
    sync: defaultSyncPolicy(),
  },
  {
    id: id("workshop", "build"),
    mode: "workshop",
    nodeType: nodeTypeForMode("workshop"),
    name: "Builder",
    icon: "⟡",
    isBuiltIn: true,
    apps: buildApps("workshop", ["forge", "universe", "stage", "evolution"]),
    layout: { kind: "stack", homeAppId: "forge" },
    ...createDefaultResourceGraph("workshop"),
    sync: defaultSyncPolicy(),
  },

  // Library
  {
    id: id("library", "default"),
    mode: "library",
    nodeType: nodeTypeForMode("library"),
    name: "Default",
    icon: "⬡",
    isBuiltIn: true,
    apps: buildApps("library"),
    layout: { kind: "stack", homeAppId: "gallery" },
    ...createDefaultResourceGraph("library"),
    sync: defaultSyncPolicy(),
  },
  {
    id: id("library", "search"),
    mode: "library",
    nodeType: nodeTypeForMode("library"),
    name: "Vault",
    icon: "⬡",
    isBuiltIn: true,
    apps: buildApps("library"),
    layout: { kind: "stack", homeAppId: "search" },
    ...createDefaultResourceGraph("library"),
    sync: defaultSyncPolicy(),
  },
];

export function getBuiltInCockpits(mode: ShellMode): CockpitManifest[] {
  return BUILT_IN_COCKPITS.filter((c) => c.mode === mode);
}

export function getDefaultBuiltInCockpitId(mode: ShellMode): string {
  const first = getBuiltInCockpits(mode)[0];
  return first?.id ?? id(mode, "default");
}
