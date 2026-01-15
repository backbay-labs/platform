/**
 * Register app-integrated mission tools
 * Overrides the stub tools from @oos/ui with real implementations
 */

import { registerTool, type MissionTool } from "@oos/ui";

// Track registration
let isRegistered = false;

/**
 * Register all app-integrated mission tools
 * Call this after setupMissionSystem() to override stub tools
 * 
 * Tools are imported lazily to avoid triggering Rivet client initialization
 * at module load time (which can fail if env vars aren't set).
 */
export async function registerAppTools(): Promise<void> {
  if (isRegistered) return;

  try {
    // Lazy import tools to avoid triggering Rivet initialization at module load
    const [{ AppCommsTool }, { AppMediaTool }, { AppGlyphWorkspaceTool }] =
      await Promise.all([
      import("./CommsTool"),
      import("./MediaTool"),
      import("./GlyphWorkspaceTool"),
    ]);

    // Register app-integrated tools (overrides @oos/ui stubs)
    const appTools: MissionTool[] = [
      AppCommsTool,
      AppMediaTool, // New media tool for pod missions
      AppGlyphWorkspaceTool,
    ];

    for (const tool of appTools) {
      registerTool(tool);
    }

    console.log("[registerAppTools] Registered app-integrated tools:", appTools.map(t => t.id));
  } catch (error) {
    console.warn("[registerAppTools] Failed to register tools:", error);
  }

  isRegistered = true;
}

/**
 * Check if app tools are registered
 */
export function areAppToolsRegistered(): boolean {
  return isRegistered;
}

/**
 * Reset registration state (for testing only)
 * @internal
 */
export function _resetRegistration(): void {
  isRegistered = false;
}
