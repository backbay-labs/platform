/**
 * Quick Actions Panel
 *
 * Slide-over panel showing actionable integrations.
 * Accessible from status bar or keyboard shortcut.
 */

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useIntegrations } from '../context';
import { getIntegration } from '../definitions';
import { getActionsForIntegration } from './registry';
import type { IntegrationAction, ActionCategory } from './types';
import { InlineChatWidget } from './InlineChatWidget';
import { FileUploadDropzone } from './FileUploadDropzone';

interface QuickActionsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type ActivePanel =
  | { type: 'chat'; integrationId: 'anthropic' | 'openai' }
  | { type: 'upload'; integrationId: string }
  | null;

const CATEGORY_ORDER: ActionCategory[] = [
  'chat',
  'deploy',
  'storage',
  'issues',
  'code',
  'compute',
  'query',
];

const CATEGORY_INFO: Record<ActionCategory, { label: string; icon: string }> = {
  chat: { label: 'Chat', icon: 'CH' },
  deploy: { label: 'Deploy', icon: 'DP' },
  storage: { label: 'Storage', icon: 'ST' },
  issues: { label: 'Issues', icon: 'IS' },
  code: { label: 'Code', icon: 'CD' },
  compute: { label: 'Compute', icon: 'CP' },
  query: { label: 'Query', icon: 'QR' },
};

export function QuickActionsPanel({ isOpen, onClose }: QuickActionsPanelProps) {
  const { getConnectedIntegrations } = useIntegrations();
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ActionCategory | 'all'>('all');

  // Get connected integrations with their actions
  const connectedWithActions = useMemo(() => {
    const connected = getConnectedIntegrations();
    return connected
      .map((conn) => ({
        connection: conn,
        definition: getIntegration(conn.integrationId),
        actions: getActionsForIntegration(conn.integrationId),
      }))
      .filter((item) => item.actions.length > 0);
  }, [getConnectedIntegrations]);

  // All available actions from connected integrations
  const availableActions = useMemo(() => {
    return connectedWithActions.flatMap((item) =>
      item.actions.map((action) => ({
        action,
        definition: item.definition,
        connection: item.connection,
      }))
    );
  }, [connectedWithActions]);

  // Filter actions by search and category
  const filteredActions = useMemo(() => {
    let actions = availableActions;

    if (selectedCategory !== 'all') {
      actions = actions.filter((a) => a.action.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      actions = actions.filter(
        (a) =>
          a.action.label.toLowerCase().includes(query) ||
          a.action.description.toLowerCase().includes(query) ||
          a.definition?.name.toLowerCase().includes(query)
      );
    }

    return actions;
  }, [availableActions, selectedCategory, searchQuery]);

  // Group by category
  const groupedActions = useMemo(() => {
    const groups: Record<ActionCategory, typeof filteredActions> = {
      chat: [],
      deploy: [],
      storage: [],
      issues: [],
      code: [],
      compute: [],
      query: [],
    };

    filteredActions.forEach((item) => {
      groups[item.action.category].push(item);
    });

    return groups;
  }, [filteredActions]);

  // Handle action execution
  const executeAction = useCallback((action: IntegrationAction) => {
    // Handle chat actions
    if (action.id === 'anthropic-chat' || action.id === 'openai-chat') {
      setActivePanel({
        type: 'chat',
        integrationId: action.integrationId as 'anthropic' | 'openai',
      });
      return;
    }

    // Handle upload actions
    if (action.id === 'supabase-upload') {
      setActivePanel({
        type: 'upload',
        integrationId: action.integrationId,
      });
      return;
    }

    // For other actions, show a "coming soon" toast or handle directly
    console.log('Execute action:', action.id);
  }, []);

  // Close panel on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePanel) {
          setActivePanel(null);
        } else {
          onClose();
        }
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, activePanel, onClose]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="quick-actions-backdrop" onClick={onClose} />

      {/* Panel */}
      <div className="quick-actions-panel">
        <div className="quick-actions-panel__header">
          <h2>Quick Actions</h2>
          <button className="quick-actions-panel__close" onClick={onClose}>
            ×
          </button>
        </div>

        {/* Search */}
        <div className="quick-actions-panel__search">
          <input
            type="text"
            placeholder="Search actions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
        </div>

        {/* Category tabs */}
        <div className="quick-actions-panel__tabs">
          <button
            className={`quick-actions-panel__tab ${selectedCategory === 'all' ? 'quick-actions-panel__tab--active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            All
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const hasActions = groupedActions[cat].length > 0;
            if (!hasActions && selectedCategory === 'all') return null;
            return (
              <button
                key={cat}
                className={`quick-actions-panel__tab ${selectedCategory === cat ? 'quick-actions-panel__tab--active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
                disabled={!hasActions}
              >
                {CATEGORY_INFO[cat].icon} {CATEGORY_INFO[cat].label}
              </button>
            );
          })}
        </div>

        {/* Actions content */}
        <div className="quick-actions-panel__content">
          {activePanel ? (
            <div className="quick-actions-panel__sub-panel">
              {activePanel.type === 'chat' && (
                <InlineChatWidget
                  integrationId={activePanel.integrationId}
                  onClose={() => setActivePanel(null)}
                />
              )}
              {activePanel.type === 'upload' && (
                <FileUploadDropzone
                  integrationId={activePanel.integrationId}
                  onClose={() => setActivePanel(null)}
                />
              )}
            </div>
          ) : (
            <>
              {connectedWithActions.length === 0 ? (
                <div className="quick-actions-panel__empty">
                  <span className="quick-actions-panel__empty-icon">--</span>
                  <p>No integrations connected yet</p>
                  <p className="quick-actions-panel__empty-hint">
                    Connect integrations to enable quick actions
                  </p>
                </div>
              ) : filteredActions.length === 0 ? (
                <div className="quick-actions-panel__empty">
                  <span className="quick-actions-panel__empty-icon">--</span>
                  <p>No actions match your search</p>
                </div>
              ) : selectedCategory === 'all' ? (
                // Show grouped by category
                CATEGORY_ORDER.map((cat) => {
                  const actions = groupedActions[cat];
                  if (actions.length === 0) return null;
                  return (
                    <div key={cat} className="quick-actions-panel__group">
                      <h3 className="quick-actions-panel__group-title">
                        {CATEGORY_INFO[cat].icon} {CATEGORY_INFO[cat].label}
                      </h3>
                      <div className="quick-actions-panel__grid">
                        {actions.map(({ action, definition }) => (
                          <ActionButton
                            key={action.id}
                            action={action}
                            integrationName={definition?.name || ''}
                            integrationIcon={definition?.icon || ''}
                            onClick={() => executeAction(action)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })
              ) : (
                // Show flat list for selected category
                <div className="quick-actions-panel__grid">
                  {filteredActions.map(({ action, definition }) => (
                    <ActionButton
                      key={action.id}
                      action={action}
                      integrationName={definition?.name || ''}
                      integrationIcon={definition?.icon || ''}
                      onClick={() => executeAction(action)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="quick-actions-panel__footer">
          <span className="quick-actions-panel__hint">
            Press <kbd>Esc</kbd> to close
          </span>
          <span className="quick-actions-panel__count">
            {filteredActions.length} action{filteredActions.length !== 1 ? 's' : ''} available
          </span>
        </div>
      </div>
    </>
  );
}

// =============================================================================
// Action Button Component
// =============================================================================

interface ActionButtonProps {
  action: IntegrationAction;
  integrationName: string;
  integrationIcon: string;
  onClick: () => void;
}

function ActionButton({
  action,
  integrationName,
  integrationIcon,
  onClick,
}: ActionButtonProps) {
  return (
    <button className="action-button" onClick={onClick}>
      <div className="action-button__icon">
        <span className="action-button__action-icon">{action.icon}</span>
        <span className="action-button__integration-icon">{integrationIcon}</span>
      </div>
      <div className="action-button__content">
        <span className="action-button__label">{action.label}</span>
        <span className="action-button__meta">{integrationName}</span>
        <span className="action-button__description">{action.description}</span>
      </div>
      {action.shortcut && (
        <kbd className="action-button__shortcut">{action.shortcut}</kbd>
      )}
    </button>
  );
}

export default QuickActionsPanel;
