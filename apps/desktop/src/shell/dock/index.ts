/**
 * Dock System - Desktop floating window system
 *
 * Provides floating capsule windows for:
 * - Job/run output
 * - Kernel events feed
 * - Artifact preview
 * - Workcell/issue inspector
 * - Terminal sessions
 */

export { DockSystem, default } from "./DockSystem";
export { DockProvider, useDock, useCapsule, useCapsulesByKind } from "./DockContext";
export { Capsule, CapsuleTab } from "./Capsule";
export { SessionRail } from "./SessionRail";
export type {
  CapsuleKind,
  CapsuleViewMode,
  DockCapsuleState,
  CapsuleTabState,
  SessionItem,
  ShelfMode,
  ShelfState,
  CapsuleContentProps,
} from "./types";
