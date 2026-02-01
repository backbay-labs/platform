import type { LensPlugin } from '../../../types/primitives';

// Warns about high-cost nodes
export const COST_MONITOR_SOURCE = `
exports.process = function(input) {
  const expensive = Object.entries(input.nodeSignals)
    .filter(([_, s]) => s.cost > 0.5);

  return {
    overlays: expensive.map(([nodeId, signals]) => ({
      nodeId,
      label: '$' + Math.round(signals.cost * 100),
    })),
    suggestions: expensive.map(([nodeId]) => ({
      nodeId,
      reason: 'High cost - review before running',
    })),
  };
};
`;

export const costMonitorPlugin: LensPlugin = {
  id: 'cost-monitor',
  name: 'Cost Monitor',
  description: 'Warns about high-cost nodes',
  source: COST_MONITOR_SOURCE,
};
