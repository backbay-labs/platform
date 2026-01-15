export { CockpitProvider, useCockpits, useModeCockpits } from "./CockpitContext";
export { BUILT_IN_COCKPITS, getBuiltInCockpits, getDefaultBuiltInCockpitId } from "./builtins";
export { CockpitSwitcher } from "./components/CockpitSwitcher";
export { CockpitManager } from "./components/CockpitManager";
export { TabCustomizer } from "./components/TabCustomizer";
export { registerAppStateMigration } from "./stateMigrations";
export type {
  CockpitId,
  CockpitNodeType,
  CockpitAppRef,
  CockpitWorkspaceLayout,
  CockpitResourceGraph,
  CockpitResourceBindings,
  CockpitTunnel,
  CockpitSyncPolicy,
  CockpitManifest,
  CockpitEffective,
  CockpitStorageDataV1,
  CockpitStorageDataV2,
  CockpitRuntimeState,
} from "./types";
