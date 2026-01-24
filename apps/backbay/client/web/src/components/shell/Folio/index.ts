/**
 * Folio - Intelligence Periodical System
 *
 * The briefing is a newspaper you turn.
 * Wallpaper = desk. Orb = editor. Arc = page cursor.
 */

// Main component
export { Folio, default } from './Folio';

// Context and hook
export { FolioProvider, useFolio } from './FolioContext';

// Sub-components
export { ArcDial } from './ArcDial';
export { LeftFolio } from './LeftFolio';
export { RightFolio } from './RightFolio';
export { HitZones, HitZonesDebug, useHitZones } from './HitZones';
export { StoryModule } from './StoryModule';

// Types
export type {
  Story,
  Section,
  Issue,
  StoryType,
  StoryAction,
  SectionId,
  TrustTier,
  SystemStatus,
  TimelineEvent,
  TimelineEventType,
  MarginContext,
  FolioState,
  HitZone,
} from './types';

// Constants
export { SECTION_ORDER, SECTION_LABELS, DEFAULT_HIT_ZONES } from './types';

// Animations
export {
  breathingGlow,
  scanline,
  urgentPulse,
  dotPulse,
  tickGlow,
  leftFolioPeelVariants,
  rightFolioPeelVariants,
  storyRevealVariants,
  staggerContainerVariants,
  arcSnapVariants,
  springConfig,
  gentleSpring,
} from './animations';
