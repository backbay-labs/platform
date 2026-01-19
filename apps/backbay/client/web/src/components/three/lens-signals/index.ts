/**
 * Lens Signal Components
 *
 * Signal-aware rendering utilities for 3D graph visualization.
 */

// Hooks
export {
  useSignalNode,
  createSignalMaterial,
  createGlowMaterial,
  type SignalNodeStyle,
  type UseSignalNodeOptions,
} from './useSignalNode';

export {
  useSignalEdge,
  createSignalLineMaterial,
  computeDashDistances,
  type SignalEdgeStyle,
  type UseSignalEdgeOptions,
} from './useSignalEdge';

// Components
export { SignalBadges, type SignalBadgesProps } from './SignalBadges';

// Plugin Management
export {
  PluginHost,
  type PluginHostProps,
  type PluginConfig,
} from './PluginHost';
