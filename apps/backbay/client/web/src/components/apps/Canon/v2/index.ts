// Canon v2: The Skeleton Canvas
// Next-generation creative writing hub

// Main component
export { SkeletonCanvas } from './SkeletonCanvas';

// Sub-components
export { SeedPlanter } from './SeedPlanter';
export { EntityMargin } from './EntityMargin';
export { AmbientMargin } from './AmbientMargin';
export { WritingSurface } from './WritingSurface';
export { IntensityIndicator } from './IntensityIndicator';
export { ConsecratePanel } from './ConsecratePanel';

// Hooks
export { useIntensity } from './hooks/useIntensity';
export type { IntensityLevel, IntensitySignals, IntensityState } from './hooks/useIntensity';

// Types
export type {
  // Seed types
  Seed,
  SeedCore,
  SeedContext,
  SeedStructure,
  SeedVibe,
  Fragment,
  Reference,
  OutlineNode,
  SectionDef,
  PacingProfile,
  LineageEntry,
  License,
  Price,
  // Document types
  Document,
  DocumentType,
  // Agent types
  AgentRun,
  EmergentSpecialist,
  SpecialistDomain,
  // View types
  CanonView,
  CanonMode,
  // Re-exported v1 types
  Entity,
  Link,
  OutputFormat,
  EntityType,
  LinkType,
} from './types';
