'use client';

/**
 * Sink Node
 *
 * Represents a pipeline output (alert, order staging, signal publishing, etc.)
 * Icon: ▽ (inverted triangle)
 * Color: Green
 */

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import styled from 'styled-components';

// =============================================================================
// Types
// =============================================================================

export type SinkType =
  | 'alert'     // Send to Alerts panel
  | 'order'     // Stage an order
  | 'publish'   // Publish signal to marketplace
  | 'log'       // Log to Signals panel
  | 'webhook'   // Call external webhook
  | 'custom';   // Custom action

export interface SinkNodeData {
  label: string;
  type: 'sink';
  sinkType?: SinkType;
  config?: {
    action?: string;
    template?: string;
    destination?: string;
    orderType?: 'market' | 'limit';
    side?: 'buy' | 'sell';
    instrument?: string;
    quantity?: number;
  };
  status?: 'idle' | 'triggered' | 'executing' | 'success' | 'error';
  lastTriggered?: number;
  triggerCount?: number;
}

// =============================================================================
// Styled Components
// =============================================================================

const NodeContainer = styled.div<{ $status?: string }>`
  min-width: 140px;
  background: linear-gradient(135deg, #001a0d 0%, #000a05 100%);
  border: 1px solid #2ecc71;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.fonts?.mono || "'JetBrains Mono', monospace"};
  box-shadow: 0 0 12px rgba(46, 204, 113, 0.15);

  ${({ $status }) =>
    $status === 'triggered' &&
    `
    border-color: #f39c12;
    box-shadow: 0 0 16px rgba(243, 156, 18, 0.4);
    animation: triggerPulse 0.5s ease-out;
    @keyframes triggerPulse {
      0% { transform: scale(1.05); }
      100% { transform: scale(1); }
    }
  `}

  ${({ $status }) =>
    $status === 'executing' &&
    `
    border-color: #3498db;
    box-shadow: 0 0 12px rgba(52, 152, 219, 0.3);
  `}

  ${({ $status }) =>
    $status === 'success' &&
    `
    border-color: #2ecc71;
    box-shadow: 0 0 16px rgba(46, 204, 113, 0.4);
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
  border-bottom: 1px solid rgba(46, 204, 113, 0.2);
`;

const Icon = styled.span`
  font-size: 12px;
  color: #2ecc71;
`;

const Label = styled.span`
  font-size: 10px;
  font-weight: 600;
  color: #2ecc71;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const TypeBadge = styled.span`
  margin-left: auto;
  font-size: 8px;
  padding: 2px 4px;
  background: rgba(46, 204, 113, 0.1);
  border: 1px solid rgba(46, 204, 113, 0.3);
  border-radius: 2px;
  color: #2ecc71;
  text-transform: uppercase;
`;

const Body = styled.div`
  padding: 8px 10px;
`;

const Action = styled.div`
  font-size: 11px;
  font-weight: 700;
  color: #fafafa;
  margin-bottom: 4px;
`;

const Details = styled.div`
  font-size: 9px;
  color: #888;
`;

const OrderPreview = styled.div<{ $side?: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding: 4px 6px;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 3px;
  font-size: 10px;

  color: ${({ $side }) => ($side === 'buy' ? '#2ecc71' : '#ff6b6b')};
`;

const StatusRow = styled.div<{ $status?: string }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 8px;
  text-transform: uppercase;
  color: ${({ $status }) => {
    switch ($status) {
      case 'triggered':
        return '#f39c12';
      case 'executing':
        return '#3498db';
      case 'success':
        return '#2ecc71';
      case 'error':
        return '#ff6b6b';
      default:
        return '#666';
    }
  }};
`;

const TriggerCount = styled.span`
  font-size: 9px;
  color: #666;
`;

const InputHandle = styled(Handle)`
  width: 10px;
  height: 10px;
  background: #888;
  border: 2px solid #0a0a0a;
  border-radius: 50%;

  &:hover {
    background: #2ecc71;
    transform: scale(1.2);
  }
`;

// =============================================================================
// Helper Functions
// =============================================================================

function getActionLabel(data: SinkNodeData): string {
  const { sinkType, config } = data;

  switch (sinkType) {
    case 'alert':
      return 'Send Alert';
    case 'order':
      if (config?.side && config?.instrument) {
        return `${config.side.toUpperCase()} ${config.instrument}`;
      }
      return 'Stage Order';
    case 'publish':
      return 'Publish Signal';
    case 'log':
      return 'Log to Panel';
    case 'webhook':
      return 'Call Webhook';
    case 'custom':
      return config?.action || 'Custom Action';
    default:
      return 'Output';
  }
}

function getSinkIcon(sinkType?: SinkType): string {
  switch (sinkType) {
    case 'alert':
      return '⚠';
    case 'order':
      return '◈';
    case 'publish':
      return '◉';
    case 'log':
      return '▤';
    case 'webhook':
      return '⚡';
    default:
      return '▽';
  }
}

// =============================================================================
// Component
// =============================================================================

function SinkNodeComponent({ data, selected }: NodeProps) {
  const nodeData = data as unknown as SinkNodeData;
  const {
    label,
    sinkType,
    config,
    status,
    lastTriggered,
    triggerCount = 0,
  } = nodeData;

  const actionLabel = getActionLabel(nodeData);
  const icon = getSinkIcon(sinkType);

  const lastTriggeredText = lastTriggered
    ? new Date(lastTriggered).toLocaleTimeString()
    : null;

  return (
    <NodeContainer $status={status}>
      {/* Input handles */}
      <InputHandle
        type="target"
        position={Position.Left}
        id="input"
        style={{ top: '40%' }}
      />
      <InputHandle
        type="target"
        position={Position.Left}
        id="trigger"
        style={{ top: '60%', background: '#2ecc71' }}
        title="Trigger"
      />

      <Header>
        <Icon>{icon}</Icon>
        <Label>{label || 'Sink'}</Label>
        {sinkType && <TypeBadge>{sinkType}</TypeBadge>}
      </Header>
      <Body>
        <Action>{actionLabel}</Action>

        {config?.destination && (
          <Details>→ {config.destination}</Details>
        )}

        {sinkType === 'order' && config?.instrument && (
          <OrderPreview $side={config.side}>
            <span>{config.side?.toUpperCase()}</span>
            <span>{config.instrument}</span>
            {config.quantity && <span>×{config.quantity}</span>}
            {config.orderType && (
              <span style={{ color: '#666' }}>@ {config.orderType}</span>
            )}
          </OrderPreview>
        )}

        {(status && status !== 'idle') || triggerCount > 0 ? (
          <StatusRow $status={status}>
            <span>
              {status === 'triggered' && '● Triggered'}
              {status === 'executing' && '◐ Executing'}
              {status === 'success' && '✓ Success'}
              {status === 'error' && '✕ Error'}
              {status === 'idle' && triggerCount > 0 && '○ Ready'}
            </span>
            {triggerCount > 0 && (
              <TriggerCount>×{triggerCount}</TriggerCount>
            )}
          </StatusRow>
        ) : (
          <StatusRow $status="idle">
            <span>○ Waiting for trigger</span>
          </StatusRow>
        )}
      </Body>

      {/* No output handles - sinks are terminal nodes */}
    </NodeContainer>
  );
}

export const SinkNode = memo(SinkNodeComponent);
