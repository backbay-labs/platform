/**
 * Integrations View
 *
 * Main dashboard for managing all integrations.
 */

import React, { useState, useMemo, useCallback } from 'react';
import type { IntegrationDefinition, IntegrationCategory } from '../types';
import { CATEGORY_LABELS, CATEGORY_ICONS } from '../types';
import { useIntegrations } from '../context';
import {
  allIntegrations,
  categoryOrder,
  searchIntegrations,
  getIntegrationsByCategory,
} from '../definitions';
import { IntegrationCard, IntegrationCardSkeleton } from './IntegrationCard';
import { IntegrationModal } from './IntegrationModal';

type FilterMode = 'all' | IntegrationCategory;

export function IntegrationsView() {
  const { state, testConnection, disconnect } = useIntegrations();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIntegration, setSelectedIntegration] = useState<IntegrationDefinition | null>(
    null
  );
  const [modalMode, setModalMode] = useState<'connect' | 'configure'>('connect');

  // Filter and search integrations
  const filteredIntegrations = useMemo(() => {
    let results = allIntegrations;

    // Apply category filter
    if (filter !== 'all') {
      results = getIntegrationsByCategory(filter);
    }

    // Apply search
    if (searchQuery.trim()) {
      const searchResults = searchIntegrations(searchQuery);
      results = results.filter((def) => searchResults.includes(def));
    }

    return results;
  }, [filter, searchQuery]);

  // Separate connected and available
  const { connected, available } = useMemo(() => {
    const conn: IntegrationDefinition[] = [];
    const avail: IntegrationDefinition[] = [];

    for (const def of filteredIntegrations) {
      if (state.connections[def.id]?.status === 'connected') {
        conn.push(def);
      } else {
        avail.push(def);
      }
    }

    return { connected: conn, available: avail };
  }, [filteredIntegrations, state.connections]);

  const handleConnect = useCallback((def: IntegrationDefinition) => {
    setSelectedIntegration(def);
    setModalMode('connect');
  }, []);

  const handleConfigure = useCallback((def: IntegrationDefinition) => {
    setSelectedIntegration(def);
    setModalMode('configure');
  }, []);

  const handleDisconnect = useCallback(
    async (def: IntegrationDefinition) => {
      if (confirm(`Disconnect from ${def.name}?`)) {
        await disconnect(def.id);
      }
    },
    [disconnect]
  );

  const handleTest = useCallback(
    async (def: IntegrationDefinition) => {
      await testConnection(def.id);
    },
    [testConnection]
  );

  const handleCloseModal = useCallback(() => {
    setSelectedIntegration(null);
  }, []);

  if (state.loading) {
    return (
      <div className="integrations-view">
        <div className="integrations-view__header">
          <h1>⚡ Integrations</h1>
        </div>
        <div className="integrations-view__grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <IntegrationCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="integrations-view">
      <div className="integrations-view__header">
        <div className="integrations-view__title">
          <h1>⚡ Integrations</h1>
          <span className="integrations-view__count">
            {Object.keys(state.connections).filter(
              (id) => state.connections[id].status === 'connected'
            ).length}{' '}
            connected
          </span>
        </div>
        <div className="integrations-view__search">
          <input
            type="text"
            placeholder="Search integrations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="integrations-view__search-input"
          />
          {searchQuery && (
            <button
              className="integrations-view__search-clear"
              onClick={() => setSearchQuery('')}
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="integrations-view__tabs">
        <button
          className={`integrations-view__tab ${filter === 'all' ? 'integrations-view__tab--active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        {categoryOrder.map((cat) => (
          <button
            key={cat}
            className={`integrations-view__tab ${filter === cat ? 'integrations-view__tab--active' : ''}`}
            onClick={() => setFilter(cat)}
          >
            {CATEGORY_ICONS[cat]} {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      <div className="integrations-view__content">
        {connected.length > 0 && (
          <section className="integrations-view__section">
            <h2 className="integrations-view__section-title">
              Connected ({connected.length})
            </h2>
            <div className="integrations-view__grid">
              {connected.map((def) => (
                <IntegrationCard
                  key={def.id}
                  definition={def}
                  connection={state.connections[def.id]}
                  onConnect={() => handleConnect(def)}
                  onConfigure={() => handleConfigure(def)}
                  onDisconnect={() => handleDisconnect(def)}
                  onTest={() => handleTest(def)}
                />
              ))}
            </div>
          </section>
        )}

        {available.length > 0 && (
          <section className="integrations-view__section">
            <h2 className="integrations-view__section-title">
              Available ({available.length})
            </h2>
            <div className="integrations-view__grid">
              {available.map((def) => (
                <IntegrationCard
                  key={def.id}
                  definition={def}
                  connection={state.connections[def.id]}
                  onConnect={() => handleConnect(def)}
                  onConfigure={() => handleConfigure(def)}
                  onDisconnect={() => handleDisconnect(def)}
                  onTest={() => handleTest(def)}
                />
              ))}
            </div>
          </section>
        )}

        {filteredIntegrations.length === 0 && (
          <div className="integrations-view__empty">
            <p>No integrations found</p>
            {searchQuery && (
              <button onClick={() => setSearchQuery('')}>Clear search</button>
            )}
          </div>
        )}
      </div>

      {selectedIntegration && (
        <IntegrationModal
          definition={selectedIntegration}
          isOpen={true}
          onClose={handleCloseModal}
          mode={modalMode}
        />
      )}
    </div>
  );
}
