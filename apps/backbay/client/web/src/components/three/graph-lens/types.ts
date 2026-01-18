import type { GlyphState } from '@/components/three/glyph/types';
import type { GraphNodeId, GraphSnapshot, LayoutMode } from '@/components/three/graph/types';

export type GraphLensMode =
  | 'overview'
  | 'shrinkToNow'
  | 'routePlanning'
  | 'attentionLeaks';

export interface GraphLensProps {
  graph: GraphSnapshot;
  mode: GraphLensMode;
  focusNodeId?: GraphNodeId;
  goalNodeId?: GraphNodeId;
  routeNodeIds?: GraphNodeId[];
  highImpactNodeIds?: GraphNodeId[];
  distractionNodeIds?: GraphNodeId[];
  layout?: LayoutMode;
  className?: string;
  onFocusChange?: (nodeId: GraphNodeId | null) => void;
  onModeChange?: (mode: GraphLensMode) => void;
  onPlanRequest?: (context: { focusNodeId: string; goalNodeId?: string }) => void;
  onLeaksRequest?: (distractionIds: string[]) => void;
  onNodeDoubleClick?: (nodeId: GraphNodeId) => void;
}

export interface GraphLensSceneProps
  extends Omit<GraphLensProps, 'className' | 'onPlanRequest' | 'onLeaksRequest'> {
  showHUD?: boolean;
}

export interface GraphLensModeConfig {
  glyphState: GlyphState;
  highlightedNodeIds: GraphNodeId[];
  focusedPath: GraphNodeId[];
  maxLabels: number;
  dimUnhighlighted: boolean;
}

export const GLYPH_DIALOGUES: Record<GraphLensMode, string> = {
  overview: 'The cathedral of your causes, all threads bound.',
  shrinkToNow: 'Here is the altar that matters now.',
  routePlanning: 'I weave the liturgy to your goal...',
  attentionLeaks: 'These tendrils tempt you from the vow.',
};

export function getModeConfig(
  mode: GraphLensMode,
  focusNodeId?: GraphNodeId,
  highImpactNodeIds: GraphNodeId[] = [],
  routeNodeIds: GraphNodeId[] = [],
  distractionNodeIds: GraphNodeId[] = []
): GraphLensModeConfig {
  switch (mode) {
    case 'overview':
      return {
        glyphState: 'idle',
        highlightedNodeIds: [],
        focusedPath: [],
        maxLabels: 40,
        dimUnhighlighted: false,
      };

    case 'shrinkToNow':
      return {
        glyphState: 'responding',
        highlightedNodeIds: [focusNodeId!, ...highImpactNodeIds].filter(Boolean),
        focusedPath: [],
        maxLabels: 0,
        dimUnhighlighted: true,
      };

    case 'routePlanning':
      return {
        glyphState: 'thinking',
        highlightedNodeIds: [],
        focusedPath: routeNodeIds,
        maxLabels: 0,
        dimUnhighlighted: true,
      };

    case 'attentionLeaks':
      return {
        glyphState: 'responding',
        highlightedNodeIds: distractionNodeIds,
        focusedPath: focusNodeId ? [focusNodeId] : [],
        maxLabels: 0,
        dimUnhighlighted: true,
      };
  }
}
