/**
 * Mode System Exports
 */
export { ModeRail } from "./ModeRail";
export type { ModeRailProps } from "./ModeRail";

export { ContextDrawer } from "./ContextDrawer";
export type { ContextDrawerProps } from "./ContextDrawer";

export { useModeState } from "./useModeState";

export {
  isNewModeRailEnabled,
  enableNewModeRail,
  disableNewModeRail,
} from "./featureFlags";

export {
  getModes,
  getMode,
  getModeForApp,
  MODE_DEFINITIONS,
} from "./types";
export type { ShellMode, ModeDefinition } from "./types";
