'use client';

/**
 * Data Edge
 *
 * Custom edge component that shows data type and flow animation.
 */

import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from '@xyflow/react';
import styled from 'styled-components';
import { getPortColor, type PortType } from '../validation/portTypes';

// =============================================================================
// Data Type Labels
// =============================================================================

const DATA_TYPE_LABELS: Record<PortType, string> = {
  price: 'OHLC',
  volume: 'VOL',
  news: 'NEWS',
  signal: 'SIG',
  data: 'DATA',
  processed: 'PROC',
  filtered: 'FILT',
  trigger: 'TRIG',
  any: '•••',
};

// =============================================================================
// Types
// =============================================================================

export interface DataEdgeData {
  dataType?: PortType;
  animated?: boolean;
  label?: string;
  flowRate?: number; // 0-1, for animation speed
}

// =============================================================================
// Styled Components
// =============================================================================

const EdgeLabel = styled.div<{ $color: string }>`
  position: absolute;
  pointer-events: all;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  font-size: 8px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 2px 4px;
  background: rgba(10, 10, 10, 0.9);
  border: 1px solid ${({ $color }) => $color};
  border-radius: 2px;
  color: ${({ $color }) => $color};
  transform: translate(-50%, -50%);
  white-space: nowrap;
`;

// =============================================================================
// Component
// =============================================================================

function DataEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
}: EdgeProps) {
  const edgeData = data as DataEdgeData | undefined;
  const dataType = edgeData?.dataType ?? 'data';
  const color = getPortColor(dataType);
  const animated = edgeData?.animated ?? true;
  const flowRate = edgeData?.flowRate ?? 0.5;

  // Calculate bezier path
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  // Animation keyframes for flowing dots
  const animationDuration = 2 / (flowRate + 0.1); // seconds

  return (
    <>
      {/* Background edge (for hover area) */}
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: 'transparent',
          strokeWidth: 20,
        }}
      />

      {/* Main edge */}
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: selected ? '#ffd700' : color,
          strokeWidth: selected ? 3 : 2,
          strokeOpacity: selected ? 1 : 0.7,
        }}
      />

      {/* Animated flow indicator */}
      {animated && (
        <circle r="3" fill={color}>
          <animateMotion
            dur={`${animationDuration}s`}
            repeatCount="indefinite"
            path={edgePath}
          />
        </circle>
      )}

      {/* Edge label (data type indicator) */}
      <EdgeLabelRenderer>
        <EdgeLabel
          $color={color}
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
          }}
        >
          {edgeData?.label || DATA_TYPE_LABELS[dataType] || dataType.toUpperCase()}
        </EdgeLabel>
      </EdgeLabelRenderer>
    </>
  );
}

export const DataEdge = memo(DataEdgeComponent);
