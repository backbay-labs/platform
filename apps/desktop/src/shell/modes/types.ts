/**
 * Mode System - 3-mode shell architecture
 *
 * Consolidates 14 apps into 3 conceptual modes:
 * - Dashboard: Operations hub (kernel, terminals, runs, projects)
 * - Workshop: Creation studio (universe, stage, evolution, gameplay, workflows)
 * - Library: Asset browser (gallery, memory, search, viewer, immersa)
 */
import type { SigilName } from "@/components/shared/sigils";
import type { AppId } from "../plugins/types";

export type ShellMode = "dashboard" | "workshop" | "library";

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
    name: "Dashboard",
    sigil: "hexcore",
    shortcut: "⌘1",
    description: "Operations hub - kernel status, runs, terminals",
    apps: ["kernel", "terminals", "runs", "projects"],
    defaultApp: "kernel",
  },
  workshop: {
    id: "workshop",
    name: "Workshop",
    sigil: "cosmograph",
    shortcut: "⌘2",
    description: "Creation studio - build worlds, stages, and gameplay",
    apps: ["universe", "stage", "evolution", "gameplay", "workflows"],
    defaultApp: "universe",
  },
  library: {
    id: "library",
    name: "Library",
    sigil: "aperture",
    shortcut: "⌘3",
    description: "Asset browser - gallery, memory vault, search",
    apps: ["gallery", "memory", "search", "viewer", "immersa"],
    defaultApp: "gallery",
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
  return [MODE_DEFINITIONS.dashboard, MODE_DEFINITIONS.workshop, MODE_DEFINITIONS.library];
}

/**
 * Get a specific mode definition
 */
export function getMode(modeId: ShellMode): ModeDefinition {
  return MODE_DEFINITIONS[modeId];
}
