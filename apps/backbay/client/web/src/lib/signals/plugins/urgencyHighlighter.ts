import type { LensPlugin } from '../../../types/primitives';

// Highlights top N most urgent nodes
export const URGENCY_HIGHLIGHTER_SOURCE = `
exports.process = function(input) {
  const sorted = Object.entries(input.nodeSignals)
    .sort((a, b) => b[1].urgency - a[1].urgency)
    .slice(0, 3);

  return {
    overlays: sorted.map(([nodeId, signals]) => ({
      nodeId,
      color: 'hsl(' + (50 - signals.urgency * 45) + ', 75%, 55%)',
      annotation: signals.urgency > 0.7 ? '!' : undefined,
    })),
    suggestions: sorted.map(([nodeId]) => ({
      nodeId,
      reason: 'High urgency - consider prioritizing',
    })),
  };
};
`;

export const urgencyHighlighterPlugin: LensPlugin = {
  id: 'urgency-highlighter',
  name: 'Urgency Highlighter',
  description: 'Highlights the top 3 most urgent nodes',
  source: URGENCY_HIGHLIGHTER_SOURCE,
};
