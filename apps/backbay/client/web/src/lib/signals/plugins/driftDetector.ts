import type { LensPlugin } from '../../../types/primitives';

// Shows drift paths between related nodes
export const DRIFT_DETECTOR_SOURCE = `
exports.process = function(input) {
  const drifted = Object.entries(input.nodeSignals)
    .filter(([_, s]) => s.drift > 0.3);

  return {
    overlays: drifted.map(([nodeId]) => ({
      nodeId,
      annotation: '~',
    })),
    suggestions: drifted.map(([nodeId, signals]) => ({
      nodeId,
      reason: 'Drifted ' + Math.round(signals.drift * 100) + '% from plan',
    })),
    softActions: drifted.map(([nodeId]) => ({
      type: 'proposeSplit',
      targetId: nodeId,
      reason: 'Consider splitting to reduce scope',
    })),
  };
};
`;

export const driftDetectorPlugin: LensPlugin = {
  id: 'drift-detector',
  name: 'Drift Detector',
  description: 'Detects and highlights drifted nodes',
  source: DRIFT_DETECTOR_SOURCE,
};
