/**
 * Integrations Status Indicator
 *
 * Compact status display for the status bar with expandable popover.
 */

import React, { useState, useRef, useEffect } from 'react';
import { useIntegrations, useConnectedCount } from '../context';
import { getIntegration } from '../definitions';

export function IntegrationsStatusIndicator() {
  const { state, refreshAllStatuses } = useIntegrations();
  const connectedCount = useConnectedCount();
  const [isOpen, setIsOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close popover on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshAllStatuses();
    setIsRefreshing(false);
  };

  // Determine overall status
  const connections = Object.values(state.connections);
  const hasErrors = connections.some((c) => c.status === 'error');
  const hasExpired = connections.some((c) => c.status === 'expired');

  let statusColor = 'var(--color-success)';
  let statusIcon = '●';

  if (hasErrors) {
    statusColor = 'var(--color-error)';
    statusIcon = '!';
  } else if (hasExpired) {
    statusColor = 'var(--color-warning)';
    statusIcon = '⚠';
  } else if (connectedCount === 0) {
    statusColor = 'var(--color-muted)';
    statusIcon = '○';
  }

  return (
    <div className="integrations-status">
      <button
        ref={buttonRef}
        className="integrations-status__trigger"
        onClick={() => setIsOpen(!isOpen)}
        title={`${connectedCount} integrations connected`}
        style={{ '--status-color': statusColor } as React.CSSProperties}
      >
        <span className="integrations-status__icon">{statusIcon}</span>
        <span className="integrations-status__count">{connectedCount}</span>
        <span className="integrations-status__label">integrations</span>
      </button>

      {isOpen && (
        <div ref={popoverRef} className="integrations-status__popover">
          <div className="integrations-status__popover-header">
            <h3>Integrations</h3>
            <button
              className="integrations-status__refresh"
              onClick={handleRefresh}
              disabled={isRefreshing}
              title="Refresh all"
            >
              {isRefreshing ? '↻' : '⟳'}
            </button>
          </div>

          <div className="integrations-status__list">
            {connections.length === 0 ? (
              <p className="integrations-status__empty">No integrations connected</p>
            ) : (
              connections.map((conn) => {
                const def = getIntegration(conn.integrationId);
                if (!def) return null;

                const statusColors: Record<string, string> = {
                  connected: 'var(--color-success)',
                  disconnected: 'var(--color-muted)',
                  error: 'var(--color-error)',
                  expired: 'var(--color-warning)',
                  checking: 'var(--color-info)',
                  pending: 'var(--color-info)',
                };

                return (
                  <div key={conn.integrationId} className="integrations-status__item">
                    <span className="integrations-status__item-icon">{def.icon}</span>
                    <span className="integrations-status__item-name">{def.name}</span>
                    <span
                      className="integrations-status__item-status"
                      style={{ color: statusColors[conn.status] }}
                      title={conn.error || conn.status}
                    >
                      {conn.status === 'connected' && '✓'}
                      {conn.status === 'error' && '✗'}
                      {conn.status === 'expired' && '⚠'}
                      {conn.status === 'checking' && '...'}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="integrations-status__footer">
            <a href="#/integrations" className="integrations-status__manage">
              Manage All →
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
