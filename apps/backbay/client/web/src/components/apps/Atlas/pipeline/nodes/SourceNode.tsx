'use client';

/**
 * Source Node
 *
 * Represents a data source in the pipeline (price feed, news stream, etc.)
 * Icon: ◇ (diamond)
 * Color: Gold
 */

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import styled from 'styled-components';
import { getPortColor, type PortType } from '../validation/portTypes';

// =============================================================================
// Types
// =============================================================================

export interface SourceNodeData {
  label: string;
  type: 'source';
  sourceType?: 'price' | 'volume' | 'news' | 'signal' | 'custom';
  instrument?: string;
  config?: {
    interval?: string;
    filter?: string;
  };
  status?: 'idle' | 'running' | 'error' | 'connected';
  portType?: PortType;
}

// =============================================================================
// Styled Components
// =============================================================================

const NodeContainer = styled.div<{ $status?: string }>`
  min-width: 140px;
  background: linear-gradient(135deg, #1a1500 0%, #0a0a00 100%);
  border: 1px solid #ffd700;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  box-shadow: 0 0 12px rgba(255, 215, 0, 0.15);

  ${({ $status }) =>
    $status === 'running' &&
    `
    border-color: #2ecc71;
    box-shadow: 0 0 12px rgba(46, 204, 113, 0.3);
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
  border-bottom: 1px solid rgba(255, 215, 0, 0.2);
`;

const Icon = styled.span`
  font-size: 14px;
  color: #ffd700;
`;

const Label = styled.span`
  font-size: 10px;
  font-weight: 600;
  color: #ffd700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const TypeBadge = styled.span`
  margin-left: auto;
  font-size: 8px;
  padding: 2px 4px;
  background: rgba(255, 215, 0, 0.1);
  border: 1px solid rgba(255, 215, 0, 0.3);
  border-radius: 2px;
  color: #ffd700;
  text-transform: uppercase;
`;

const Body = styled.div`
  padding: 8px 10px;
`;

const Instrument = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: #fafafa;
  margin-bottom: 4px;
`;

const Config = styled.div`
  font-size: 9px;
  color: #888;
`;

const StatusDot = styled.span<{ $status?: string }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-right: 4px;
  background: ${({ $status }) => {
    switch ($status) {
      case 'running':
      case 'connected':
        return '#2ecc71';
      case 'error':
        return '#ff6b6b';
      default:
        return '#666';
    }
  }};

  ${({ $status }) =>
    ($status === 'running' || $status === 'connected') &&
    `
    animation: pulse 2s infinite;
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }
  `}
`;

const OutputHandle = styled(Handle)`
  width: 10px;
  height: 10px;
  background: #ffd700;
  border: 2px solid #0a0a0a;
  border-radius: 50%;

  &:hover {
    background: #fff;
    transform: scale(1.2);
  }
`;

// =============================================================================
// Component
// =============================================================================

function SourceNodeComponent({ data, selected }: NodeProps) {
  const nodeData = data as unknown as SourceNodeData;
  const { label, sourceType, instrument, config, status, portType } = nodeData;

  const portColor = getPortColor(portType || 'data');

  return (
    <NodeContainer $status={status}>
      <Header>
        <Icon>◇</Icon>
        <Label>{label || 'Source'}</Label>
        {sourceType && <TypeBadge>{sourceType}</TypeBadge>}
      </Header>
      <Body>
        {instrument && (
          <Instrument>
            <StatusDot $status={status} />
            {instrument}
          </Instrument>
        )}
        {config?.interval && (
          <Config>Interval: {config.interval}</Config>
        )}
        {!instrument && !config?.interval && (
          <Config style={{ color: '#666', fontStyle: 'italic' }}>
            Drag instrument here
          </Config>
        )}
      </Body>

      {/* Output handle */}
      <OutputHandle
        type="source"
        position={Position.Right}
        id="output"
        style={{ background: portColor }}
      />
    </NodeContainer>
  );
}

export const SourceNode = memo(SourceNodeComponent);
