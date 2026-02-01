/**
 * Realm - Personal Creative Space
 *
 * Every user has a Realm that evolves based on their creative output.
 * Others can visit during collaborations, streams, or chat sessions.
 */

// Types
export type {
  PresenceStatus,
  RealmPresence,
  RealmInvite,
  StructureType,
  RealmStructure,
  RealmStats,
  RealmTheme,
  Realm,
  RealmViewMode,
  RealmCameraState,
  RealmUIState,
  RealmEvent,
} from "./types";

// Context
export { RealmProvider, useRealm } from "./RealmContext";

// Components
export { RealmView } from "./RealmView";
export { RealmOrb } from "./components/RealmOrb";
export { RealmHQOverlay } from "./RealmHQOverlay";
