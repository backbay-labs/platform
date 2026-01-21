/**
 * Mode System - 4-mode shell architecture
 *
 * Consolidates apps into 4 conceptual modes:
 * - Dashboard: Operations hub (kernel, terminals, runs, projects)
 * - Workshop: Creation studio (universe, stage, evolution, gameplay, workflows)
 * - Library: Archive vault (search, memory, artifacts)
 * - Syndicate: Marketplace exchange (marketplace)
 */
import type { SigilName } from "@/components/shared/sigils";
import type { AppId } from "../plugins/types";

export type ShellMode = "dashboard" | "workshop" | "library" | "syndicate";

export interface ModeDefinition {
  id: ShellMode;
  name: string;
  sigil: SigilName;
  shortcut: string; // e.g., "⌘1"
  description: string;
  /** Apps that belong to this mode */
  apps: AppId[];
  /** Default app to show when entering this mode */
  defaultApp: AppId;
}

export const MODE_DEFINITIONS: Record<ShellMode, ModeDefinition> = {
  dashboard: {
    id: "dashboard",
    name: "Nexus",
    sigil: "hexcore",
    shortcut: "⌘1",
    description: "Central command node - kernel status, runs, terminals",
    apps: ["kernel", "terminals", "runs", "projects", "workflows", "cost", "sync", "aegis"],
    defaultApp: "kernel",
  },
  workshop: {
    id: "workshop",
    name: "Forge",
    sigil: "helix",
    shortcut: "⌘2",
    description: "Creation crucible - builds, experiments, artifacts, deployments",
    apps: ["universe", "forge", "stage", "evolution", "gameplay", "playtest"],
    defaultApp: "forge",
  },
  library: {
    id: "library",
    name: "Archive",
    sigil: "neuron",
    shortcut: "⌘3",
    description: "Knowledge vault - archive, memory, search",
    apps: ["archive"],
    defaultApp: "archive",
  },
  syndicate: {
    id: "syndicate",
    name: "Syndicate",
    sigil: "syndicate",
    shortcut: "⌘4",
    description: "Exchange network - templates, companions, assets",
    apps: ["marketplace", "vault", "portfolio", "work-orders"],
    defaultApp: "marketplace",
  },
};

/**
 * Get the mode for a given app ID
 */
export function getModeForApp(appId: AppId): ShellMode | null {
  for (const [modeId, mode] of Object.entries(MODE_DEFINITIONS)) {
    if (mode.apps.includes(appId)) {
      return modeId as ShellMode;
    }
  }
  return null;
}

/**
 * Get all modes in display order
 */
export function getModes(): ModeDefinition[] {
  return [
    MODE_DEFINITIONS.dashboard,
    MODE_DEFINITIONS.workshop,
    MODE_DEFINITIONS.library,
    MODE_DEFINITIONS.syndicate,
  ];
}

/**
 * Get a specific mode definition
 */
export function getMode(modeId: ShellMode): ModeDefinition {
  return MODE_DEFINITIONS[modeId];
}
