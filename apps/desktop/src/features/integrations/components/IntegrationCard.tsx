/**
 * Integration Card Component
 *
 * Displays a single integration with status, usage, and actions.
 */

import React from 'react';
import type { IntegrationDefinition, IntegrationConnection, ConnectionStatus } from '../types';
import { CATEGORY_ICONS } from '../types';

interface IntegrationCardProps {
  definition: IntegrationDefinition;
  connection?: IntegrationConnection;
  onConnect: () => void;
  onConfigure: () => void;
  onDisconnect: () => void;
  onTest: () => void;
  compact?: boolean;
}

const STATUS_COLORS: Record<ConnectionStatus, string> = {
  connected: 'var(--signal-success)',
  disconnected: 'var(--text-tertiary)',
  error: 'var(--signal-error)',
  expired: 'var(--signal-warning)',
  checking: 'var(--signal-active)',
  pending: 'var(--signal-active)',
};

const STATUS_LABELS: Record<ConnectionStatus, string> = {
  connected: 'Connected',
  disconnected: 'Not connected',
  error: 'Error',
  expired: 'Expired',
  checking: 'Checking...',
  pending: 'Connecting...',
};

export function IntegrationCard({
  definition,
  connection,
  onConnect,
  onConfigure,
  onDisconnect,
  onTest,
  compact = false,
}: IntegrationCardProps) {
  const status: ConnectionStatus = connection?.status || 'disconnected';
  const isConnected = status === 'connected';

  const statusColor = STATUS_COLORS[status];
  const statusLabel = STATUS_LABELS[status];

  return (
    <div
      className="integration-card"
      data-connected={isConnected}
      data-compact={compact}
      style={{
        '--integration-color': definition.color || 'var(--color-accent)',
      } as React.CSSProperties}
    >
      <div className="integration-card__header">
        <div className="integration-card__icon">
          {definition.icon}
        </div>
        <div className="integration-card__title">
          <h3>{definition.name}</h3>
          <span className="integration-card__category">
            {CATEGORY_ICONS[definition.category]}
          </span>
        </div>
        <div
          className="integration-card__status"
          style={{ '--status-color': statusColor } as React.CSSProperties}
          title={connection?.error || statusLabel}
        >
          <span className="integration-card__status-dot" />
          {!compact && <span className="integration-card__status-label">{statusLabel}</span>}
        </div>
      </div>

      {!compact && (
        <p className="integration-card__description">{definition.description}</p>
      )}

      {!compact && connection?.usage && (
        <div className="integration-card__usage">
          <div className="integration-card__usage-bar">
            <div
              className="integration-card__usage-fill"
              style={{ width: `${connection.usage.percentage}%` }}
            />
          </div>
          <span className="integration-card__usage-text">
            {connection.usage.current.toLocaleString()} / {connection.usage.limit.toLocaleString()} {connection.usage.unit}
          </span>
        </div>
      )}

      {!compact && connection?.config && Object.keys(connection.config).length > 0 && (
        <div className="integration-card__config">
          {Object.entries(connection.config).slice(0, 2).map(([key, value]) => (
            <span key={key} className="integration-card__config-item">
              {key}: {String(value).slice(0, 20)}
            </span>
          ))}
        </div>
      )}

      <div className="integration-card__actions">
        {isConnected ? (
          <>
            <button
              className="integration-card__btn integration-card__btn--secondary"
              onClick={onTest}
              title="Test connection"
            >
              Test
            </button>
            <button
              className="integration-card__btn integration-card__btn--primary"
              onClick={onConfigure}
            >
              Configure
            </button>
            <button
              className="integration-card__btn integration-card__btn--ghost"
              onClick={onDisconnect}
              title="Disconnect"
            >
              ×
            </button>
          </>
        ) : (
          <button
            className="integration-card__btn integration-card__btn--connect"
            onClick={onConnect}
          >
            Connect
          </button>
        )}
      </div>
    </div>
  );
}

export function IntegrationCardSkeleton() {
  return (
    <div className="integration-card integration-card--skeleton">
      <div className="integration-card__header">
        <div className="skeleton skeleton--icon" />
        <div className="skeleton skeleton--title" />
      </div>
      <div className="skeleton skeleton--description" />
      <div className="skeleton skeleton--actions" />
    </div>
  );
}
