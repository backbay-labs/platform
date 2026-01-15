/**
 * Mission system setup for apps/web
 * Initializes the mission runtime and registers app-integrated tools
 */

import { registerAppTools } from "./tools/registerTools";

// Track initialization
let isSetupComplete = false;

/**
 * Initialize the mission system for apps/web
 * Call this once at app startup (e.g., in layout or provider)
 */
export async function initMissionSystem(): Promise<void> {
  if (isSetupComplete) return;

  try {
    // Dynamically import to handle build order
    const ui = await import("@oos/ui");
    
    // Call setupMissionSystem if it exists (may not be exported until @oos/ui is rebuilt)
    if (typeof ui.setupMissionSystem === "function") {
      ui.setupMissionSystem();
    } else {
      console.warn("[initMissionSystem] setupMissionSystem not found in @oos/ui - rebuild packages/ui");
    }

    // Register app-specific tool overrides (lazy imports to avoid Rivet init issues)
    await registerAppTools();
  } catch (error) {
    console.warn("[initMissionSystem] Failed to setup mission system:", error);
  }

  isSetupComplete = true;
}

/**
 * Check if the mission system is initialized
 */
export function isMissionSystemReady(): boolean {
  return isSetupComplete;
}

