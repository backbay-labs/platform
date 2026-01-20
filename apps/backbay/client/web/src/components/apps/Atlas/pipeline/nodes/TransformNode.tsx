'use client';

/**
 * Transform Node
 *
 * Represents a data transformation in the pipeline (filter, threshold, combine, etc.)
 * Icon: △ (triangle)
 * Color: White
 */

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import styled from 'styled-components';
import { getPortColor, type PortType } from '../validation/portTypes';

// =============================================================================
// Types
// =============================================================================

export type TransformType =
  | 'threshold'  // Value > threshold
  | 'filter'     // Filter by condition
  | 'combine'    // Combine multiple inputs
  | 'delta'      // Calculate delta between two values
  | 'delay'      // Delay signal
  | 'debounce'   // Debounce rapid signals
  | 'custom';    // Custom expression

export interface TransformNodeData {
  label: string;
  type: 'transform';
  transformType?: TransformType;
  config?: {
    threshold?: number;
    operator?: '>' | '<' | '>=' | '<=' | '==' | '!=';
    expression?: string;
    delay?: number;
  };
  status?: 'idle' | 'passing' | 'blocking' | 'error';
  lastValue?: number | string;
  portType?: PortType;
}

// =============================================================================
// Styled Components
// =============================================================================

const NodeContainer = styled.div<{ $status?: string }>`
  min-width: 140px;
  background: linear-gradient(135deg, #1a1a1a 0%, #0a0a0a 100%);
  border: 1px solid #ffffff;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  box-shadow: 0 0 12px rgba(255, 255, 255, 0.1);

  ${({ $status }) =>
    $status === 'passing' &&
    `
    border-color: #2ecc71;
    box-shadow: 0 0 12px rgba(46, 204, 113, 0.3);
  `}

  ${({ $status }) =>
    $status === 'blocking' &&
    `
    border-color: #ff6b6b;
    box-shadow: 0 0 8px rgba(255, 107, 107, 0.2);
  `}

  ${({ $status }) =>
    $status === 'error' &&
    `
    border-color: #ff6b6b;
    box-shadow: 0 0 12px rgba(255, 107, 107, 0.3);
  `}
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
`;

const Icon = styled.span`
  font-size: 12px;
  color: #ffffff;
`;

const Label = styled.span`
  font-size: 10px;
  font-weight: 600;
  color: #ffffff;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const TypeBadge = styled.span`
  margin-left: auto;
  font-size: 8px;
  padding: 2px 4px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 2px;
  color: #ffffff;
  text-transform: uppercase;
`;

const Body = styled.div`
  padding: 8px 10px;
`;

const Condition = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: #fafafa;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
`;

const LastValue = styled.div`
  font-size: 9px;
  color: #888;
  margin-top: 4px;
`;

const StatusRow = styled.div<{ $status?: string }>`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  font-size: 8px;
  text-transform: uppercase;
  color: ${({ $status }) => {
    switch ($status) {
      case 'passing':
        return '#2ecc71';
      case 'blocking':
        return '#ff6b6b';
      case 'error':
        return '#ff6b6b';
      default:
        return '#666';
    }
  }};
`;

const InputHandle = styled(Handle)`
  width: 10px;
  height: 10px;
  background: #888;
  border: 2px solid #0a0a0a;
  border-radius: 50%;

  &:hover {
    background: #fff;
    transform: scale(1.2);
  }
`;

const OutputHandle = styled(Handle)`
  width: 10px;
  height: 10px;
  background: #ffffff;
  border: 2px solid #0a0a0a;
  border-radius: 50%;

  &:hover {
    background: #ffd700;
    transform: scale(1.2);
  }
`;

// =============================================================================
// Helper Functions
// =============================================================================

function formatCondition(data: TransformNodeData): string {
  const { transformType, config } = data;

  switch (transformType) {
    case 'threshold':
      return `value ${config?.operator || '>'} ${config?.threshold ?? '?'}`;
    case 'filter':
      return config?.expression || 'condition';
    case 'combine':
      return 'combine inputs';
    case 'delta':
      return 'Δ(A, B)';
    case 'delay':
      return `delay ${config?.delay || 0}ms`;
    case 'debounce':
      return `debounce ${config?.delay || 0}ms`;
    case 'custom':
      return config?.expression || 'custom';
    default:
      return 'transform';
  }
}

// =============================================================================
// Component
// =============================================================================

function TransformNodeComponent({ data, selected }: NodeProps) {
  const nodeData = data as unknown as TransformNodeData;
  const {
    label,
    transformType,
    status,
    lastValue,
    portType,
  } = nodeData;

  const condition = formatCondition(nodeData);

  return (
    <NodeContainer $status={status}>
      {/* Input handle */}
      <InputHandle
        type="target"
        position={Position.Left}
        id="input"
      />

      <Header>
        <Icon>△</Icon>
        <Label>{label || 'Transform'}</Label>
        {transformType && <TypeBadge>{transformType}</TypeBadge>}
      </Header>
      <Body>
        <Condition>{condition}</Condition>

        {lastValue !== undefined && (
          <LastValue>Last: {lastValue}</LastValue>
        )}

        {status && status !== 'idle' && (
          <StatusRow $status={status}>
            {status === 'passing' && '✓ Passing'}
            {status === 'blocking' && '✕ Blocking'}
            {status === 'error' && '⚠ Error'}
          </StatusRow>
        )}
      </Body>

      {/* Output handles */}
      <OutputHandle
        type="source"
        position={Position.Right}
        id="output"
        style={{ top: '35%', background: getPortColor('filtered') }}
      />
      <OutputHandle
        type="source"
        position={Position.Right}
        id="pass"
        style={{ top: '55%', background: '#2ecc71' }}
        title="Pass"
      />
      <OutputHandle
        type="source"
        position={Position.Right}
        id="fail"
        style={{ top: '75%', background: '#ff6b6b' }}
        title="Fail"
      />
    </NodeContainer>
  );
}

export const TransformNode = memo(TransformNodeComponent);
