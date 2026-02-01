'use client';

/**
 * Agent Node
 *
 * Represents a compute agent in the pipeline (sentiment analysis, validation, etc.)
 * Icon: ⚙ (gear)
 * Color: Cyan
 */

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import styled from 'styled-components';
import { getPortColor, type PortType } from '../validation/portTypes';

// =============================================================================
// Types
// =============================================================================

export interface AgentNodeData {
  label: string;
  type: 'agent';
  agentType?: string;
  provider?: string;
  cost?: number;
  costUnit?: string;
  quality?: number; // 0-5 rating
  config?: Record<string, unknown>;
  status?: 'idle' | 'running' | 'error' | 'processing';
  portType?: PortType;
}

// =============================================================================
// Styled Components
// =============================================================================

const NodeContainer = styled.div<{ $status?: string }>`
  min-width: 160px;
  background: linear-gradient(135deg, #001a1a 0%, #000a0a 100%);
  border: 1px solid #00bcd4;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  box-shadow: 0 0 12px rgba(0, 188, 212, 0.15);

  ${({ $status }) =>
    $status === 'running' &&
    `
    border-color: #2ecc71;
    box-shadow: 0 0 12px rgba(46, 204, 113, 0.3);
    animation: agentPulse 1.5s ease-in-out infinite;
    @keyframes agentPulse {
      0%, 100% { box-shadow: 0 0 12px rgba(0, 188, 212, 0.15); }
      50% { box-shadow: 0 0 20px rgba(0, 188, 212, 0.4); }
    }
  `}

  ${({ $status }) =>
    $status === 'processing' &&
    `
    border-color: #f39c12;
    box-shadow: 0 0 12px rgba(243, 156, 18, 0.3);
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
  border-bottom: 1px solid rgba(0, 188, 212, 0.2);
`;

const Icon = styled.span`
  font-size: 14px;
  color: #00bcd4;
`;

const Label = styled.span`
  font-size: 10px;
  font-weight: 600;
  color: #00bcd4;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const TypeBadge = styled.span`
  margin-left: auto;
  font-size: 8px;
  padding: 2px 4px;
  background: rgba(0, 188, 212, 0.1);
  border: 1px solid rgba(0, 188, 212, 0.3);
  border-radius: 2px;
  color: #00bcd4;
  text-transform: uppercase;
`;

const Body = styled.div`
  padding: 8px 10px;
`;

const AgentName = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: #fafafa;
  margin-bottom: 4px;
`;

const Provider = styled.div`
  font-size: 9px;
  color: #888;
  margin-bottom: 6px;
`;

const MetricsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Cost = styled.span`
  font-size: 10px;
  color: #ffd700;
  font-weight: 600;
`;

const Quality = styled.span`
  font-size: 10px;
  color: #888;
`;

const QualityDot = styled.span<{ $filled: boolean }>`
  display: inline-block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: ${({ $filled }) => ($filled ? '#00bcd4' : '#333')};
  margin-right: 2px;
`;

const StatusIndicator = styled.div<{ $status?: string }>`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  font-size: 8px;
  text-transform: uppercase;
  color: ${({ $status }) => {
    switch ($status) {
      case 'running':
        return '#2ecc71';
      case 'processing':
        return '#f39c12';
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
  background: #00bcd4;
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

function AgentNodeComponent({ data, selected }: NodeProps) {
  const nodeData = data as unknown as AgentNodeData;
  const {
    label,
    agentType,
    provider,
    cost,
    costUnit = '/hr',
    quality = 0,
    status,
    portType,
  } = nodeData;

  const outputColor = getPortColor(portType || 'processed');

  // Render quality dots (0-5 scale)
  const qualityDots = [];
  for (let i = 0; i < 5; i++) {
    qualityDots.push(<QualityDot key={i} $filled={i < quality} />);
  }

  return (
    <NodeContainer $status={status}>
      {/* Input handle */}
      <InputHandle
        type="target"
        position={Position.Left}
        id="input"
      />

      <Header>
        <Icon>⚙</Icon>
        <Label>{label || 'Agent'}</Label>
        {agentType && <TypeBadge>{agentType}</TypeBadge>}
      </Header>
      <Body>
        {agentType && <AgentName>{agentType}</AgentName>}
        {provider && <Provider>via {provider}</Provider>}

        <MetricsRow>
          {cost !== undefined && (
            <Cost>◈ {cost}{costUnit}</Cost>
          )}
          <Quality>{qualityDots}</Quality>
        </MetricsRow>

        {status && status !== 'idle' && (
          <StatusIndicator $status={status}>
            {status === 'running' && '● Running'}
            {status === 'processing' && '◐ Processing'}
            {status === 'error' && '✕ Error'}
          </StatusIndicator>
        )}
      </Body>

      {/* Output handles */}
      <OutputHandle
        type="source"
        position={Position.Right}
        id="processed"
        style={{ top: '40%', background: outputColor }}
      />
      <OutputHandle
        type="source"
        position={Position.Right}
        id="signal"
        style={{ top: '60%', background: getPortColor('signal') }}
      />
    </NodeContainer>
  );
}

export const AgentNode = memo(AgentNodeComponent);
