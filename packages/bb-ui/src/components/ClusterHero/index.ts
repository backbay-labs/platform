// Types
export type {
  ClusterId,
  ClusterConfig,
  AtmosphereConfig,
  ButtonConfig,
  ClusterHeroProps,
} from './types';

// Config
export { CLUSTER_CONFIGS, getClusterConfig } from './config';

// Sub-components
export { ClusterAtmosphere, type ClusterAtmosphereProps } from './ClusterAtmosphere';
export { GradientVeil, type GradientVeilProps } from './GradientVeil';
export { HeroContent, type HeroContentProps } from './HeroContent';
export { ScrollIndicator, type ScrollIndicatorProps } from './ScrollIndicator';
export { VideoBackground, type VideoBackgroundProps } from './VideoBackground';

// Hooks
export {
  useVideoPreload,
  type UseVideoPreloadOptions,
  type UseVideoPreloadResult,
} from './useVideoPreload';

// Section components
export {
  FeatureCardsSection,
  ClusterStatsSection,
  CTASection,
  ClusterHeroPage,
  type ClusterHeroPageProps,
} from './ClusterHeroPage';

// Main component
export { ClusterHero } from './ClusterHero';
export { default } from './ClusterHero';
