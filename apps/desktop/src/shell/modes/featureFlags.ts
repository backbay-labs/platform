/**
 * Feature Flags for Shell Redesign
 *
 * Controls gradual rollout of the 3-mode architecture.
 * Set via localStorage for development/testing.
 */

const FEATURE_FLAG_KEY = "cyntra:shell:useNewModeRail";

/**
 * Check if the new mode rail is enabled
 *
 * Reads from localStorage, defaults to false for gradual rollout.
 * In development, can be toggled via console:
 *   localStorage.setItem('cyntra:shell:useNewModeRail', 'true')
 */
export function isNewModeRailEnabled(): boolean {
  if (typeof window === "undefined") return false;

  try {
    const stored = localStorage.getItem(FEATURE_FLAG_KEY);
    return stored === "true";
  } catch {
    return false;
  }
}

/**
 * Enable the new mode rail (for development/testing)
 */
export function enableNewModeRail(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(FEATURE_FLAG_KEY, "true");
  console.log("[Shell] New mode rail enabled. Refresh to apply.");
}

/**
 * Disable the new mode rail (rollback)
 */
export function disableNewModeRail(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(FEATURE_FLAG_KEY, "false");
  console.log("[Shell] New mode rail disabled. Refresh to apply.");
}

// Expose to window for easy console access during development
if (typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>).__cyntraShell = {
    enableNewModeRail,
    disableNewModeRail,
    isNewModeRailEnabled,
  };
}
