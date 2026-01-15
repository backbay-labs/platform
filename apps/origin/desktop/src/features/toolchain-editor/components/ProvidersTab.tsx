/**
 * Providers Tab
 *
 * Manage execution providers (Local, E2B, Modal, etc.)
 * Displays provider cards with status, configuration, and health checks.
 */

import { useState } from 'react';
import type { ExecutionProviderDefinition, ProviderStatus } from '../types';
import {
  allProviders,
  providersByPhase,
  PHASE_LABELS,
  PROVIDER_CATEGORY_LABELS,
} from '../definitions';

interface ProviderCardProps {
  provider: ExecutionProviderDefinition;
  status?: ProviderStatus;
  onConfigure: (providerId: string) => void;
  onToggle: (providerId: string, enabled: boolean) => void;
}

function ProviderCard({ provider, status, onConfigure, onToggle }: ProviderCardProps) {
  const isEnabled = status?.enabled ?? false;
  const isHealthy = status?.healthy ?? false;

  return (
    <div className="provider-card" data-enabled={isEnabled} data-healthy={isHealthy}>
      <div className="provider-card__header">
        <span className="provider-card__icon">{provider.icon}</span>
        <div className="provider-card__info">
          <h4 className="provider-card__name">{provider.name}</h4>
          <span className="provider-card__category">
            {PROVIDER_CATEGORY_LABELS[provider.category]}
          </span>
        </div>
        <label className="provider-card__toggle">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => onToggle(provider.id, e.target.checked)}
          />
          <span className="toggle-slider" />
        </label>
      </div>

      <p className="provider-card__description">{provider.description}</p>

      <div className="provider-card__capabilities">
        {provider.capabilities.gpu && <span className="cap-badge cap-badge--gpu">GPU</span>}
        {provider.capabilities.mcpSupport && (
          <span className="cap-badge cap-badge--mcp">MCP</span>
        )}
        {provider.capabilities.networkEgress && (
          <span className="cap-badge cap-badge--network">Network</span>
        )}
        {provider.capabilities.persistentVolume && (
          <span className="cap-badge cap-badge--volume">Volume</span>
        )}
      </div>

      {status && (
        <div className="provider-card__status">
          <span className={`status-dot status-dot--${isHealthy ? 'healthy' : 'error'}`} />
          <span className="status-text">
            {isHealthy ? 'Connected' : status.error || 'Not configured'}
          </span>
        </div>
      )}

      <div className="provider-card__actions">
        <button
          className="btn btn--secondary btn--sm"
          onClick={() => onConfigure(provider.id)}
        >
          Configure
        </button>
        {provider.docsUrl && (
          <a
            href={provider.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--ghost btn--sm"
          >
            Docs
          </a>
        )}
      </div>
    </div>
  );
}

export function ProvidersTab() {
  const [providerStatuses, setProviderStatuses] = useState<Record<string, ProviderStatus>>({});
  const [selectedPhase, setSelectedPhase] = useState<1 | 2 | 3 | 'all'>('all');

  const handleConfigure = (providerId: string) => {
    // TODO: Open configuration modal
    console.log('Configure provider:', providerId);
  };

  const handleToggle = (providerId: string, enabled: boolean) => {
    setProviderStatuses((prev) => ({
      ...prev,
      [providerId]: {
        ...prev[providerId],
        providerId,
        enabled,
        healthy: prev[providerId]?.healthy ?? false,
        lastHealthCheck: null,
        error: null,
        config: prev[providerId]?.config ?? {},
        stats: prev[providerId]?.stats ?? {
          totalRuns: 0,
          successRate: 0,
          avgDurationMs: 0,
          totalCostUsd: 0,
        },
      },
    }));
  };

  const filteredProviders =
    selectedPhase === 'all' ? allProviders : providersByPhase[selectedPhase];

  return (
    <div className="providers-tab">
      <div className="providers-tab__header">
        <h3>Execution Providers</h3>
        <p className="providers-tab__subtitle">
          Configure where your toolchains execute. Providers are matched based on capability
          requirements.
        </p>
      </div>

      <div className="providers-tab__filters">
        <button
          className={`filter-btn ${selectedPhase === 'all' ? 'filter-btn--active' : ''}`}
          onClick={() => setSelectedPhase('all')}
        >
          All
        </button>
        {([1, 2, 3] as const).map((phase) => (
          <button
            key={phase}
            className={`filter-btn ${selectedPhase === phase ? 'filter-btn--active' : ''}`}
            onClick={() => setSelectedPhase(phase)}
          >
            {PHASE_LABELS[phase]}
          </button>
        ))}
      </div>

      <div className="providers-tab__grid">
        {filteredProviders.map((provider) => (
          <ProviderCard
            key={provider.id}
            provider={provider}
            status={providerStatuses[provider.id]}
            onConfigure={handleConfigure}
            onToggle={handleToggle}
          />
        ))}
      </div>
    </div>
  );
}
