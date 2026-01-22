/**
 * Sentinel Components - Draggable sentinel system for Realm
 *
 * This module provides the drag-and-drop dispatch system for sentinels:
 * - DraggableSentinel: HTML overlay orb that follows cursor during drag
 * - GlyphSentinel: 3D animated sentinel for travel to monuments
 * - useSentinelDrag: Hook for managing drag state and monument detection
 */

// Components
export { DraggableSentinel } from "./DraggableSentinel";
export type { DraggableSentinelProps } from "./DraggableSentinel";

export { GlyphSentinel, ReturningSentinel } from "./GlyphSentinel";
export type { GlyphSentinelProps, ReturningSentinelProps } from "./GlyphSentinel";

// Hooks
export {
  useSentinelDrag,
  useSentinelDragSimple,
} from "./useSentinelDrag";
export type {
  SentinelDragState,
  UseSentinelDragOptions,
  UseSentinelDragReturn,
} from "./useSentinelDrag";
