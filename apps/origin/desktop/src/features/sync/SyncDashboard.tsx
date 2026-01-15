/**
 * Cloud Sync Dashboard
 *
 * Comprehensive view of cloud sync status, pending changes,
 * conflicts, and sync history.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useCyntraSync } from '@/hooks/useCyntraSync';
import { useSyncStore } from '@/state/syncStore';
import { syncService } from '@/services/syncService';
import type { SyncHistoryEntry, StorageUsage, SyncConflict, ConflictResolution } from './types';

// =============================================================================
// Constants
// =============================================================================

const SYNC_HISTORY_KEY = 'cyntra-sync-history';
const MAX_HISTORY = 50;

const STATE_LABELS: Record<string, { label: string; color: string }> = {
  idle: { label: 'Connected', color: 'var(--color-success)' },
  syncing: { label: 'Syncing...', color: 'var(--color-warning)' },
  error: { label: 'Error', color: 'var(--color-error)' },
  offline: { label: 'Offline', color: 'var(--color-text-muted)' },
};

// =============================================================================
// Main Component
// =============================================================================

export function SyncDashboard() {
  const sync = useCyntraSync({ autoSync: true });
  const store = useSyncStore();

  const [history, setHistory] = useState<SyncHistoryEntry[]>([]);
  const [storageUsage, setStorageUsage] = useState<StorageUsage[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [selectedConflict, setSelectedConflict] = useState<SyncConflict | null>(null);

  // Load history from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SYNC_HISTORY_KEY);
      if (stored) {
        setHistory(JSON.parse(stored));
      }
    } catch {
      // Ignore parse errors
    }
  }, []);

  // Save history to localStorage
  const addHistoryEntry = (entry: Omit<SyncHistoryEntry, 'id' | 'timestamp'>) => {
    const newEntry: SyncHistoryEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    setHistory(prev => {
      const updated = [newEntry, ...prev].slice(0, MAX_HISTORY);
      localStorage.setItem(SYNC_HISTORY_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Fetch storage usage
  const refreshStorageUsage = async () => {
    setIsRefreshing(true);
    try {
      const status = await syncService.getStorageStatus();
      // Mock storage usage for now - would come from BFF
      setStorageUsage(
        status.buckets.map(bucket => ({
          bucket,
          usedBytes: Math.random() * 100 * 1024 * 1024, // Mock
          fileCount: Math.floor(Math.random() * 100),
        }))
      );
    } catch (error) {
      console.error('Failed to fetch storage status:', error);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (sync.isLinked) {
      refreshStorageUsage();
    }
  }, [sync.isLinked]);

  // Pending changes breakdown
  const pendingBreakdown = useMemo(() => ({
    issues: store.pendingChanges.issues.length,
    worlds: store.pendingChanges.worlds.length,
    runs: store.pendingChanges.runs.length,
  }), [store.pendingChanges]);

  // Handle sync operations
  const handlePush = async () => {
    const success = await sync.push();
    addHistoryEntry({
      type: 'push',
      status: success ? 'success' : 'failed',
      details: {
        changesCount: sync.pendingCount,
        issuesCount: pendingBreakdown.issues,
        worldsCount: pendingBreakdown.worlds,
        runsCount: pendingBreakdown.runs,
      },
    });
  };

  const handlePull = async () => {
    const success = await sync.pull();
    addHistoryEntry({
      type: 'pull',
      status: success ? 'success' : 'failed',
      details: {},
    });
  };

  const handleSync = async () => {
    await sync.sync();
  };

  const handleResolveConflict = async (resolution: ConflictResolution) => {
    if (!selectedConflict) return;
    await sync.resolveConflict(selectedConflict.entityId, resolution);
    addHistoryEntry({
      type: 'conflict_resolved',
      status: 'success',
      details: {
        conflictsCount: 1,
      },
    });
    setSelectedConflict(null);
    setShowConflictModal(false);
  };

  const handleUnlink = () => {
    if (sync.cloudProject) {
      addHistoryEntry({
        type: 'unlink',
        status: 'success',
        details: {
          projectName: sync.cloudProject.name,
        },
      });
    }
    sync.unlinkProject();
  };

  // Format bytes
  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  // Format time ago
  const formatTimeAgo = (timestamp: string) => {
    const diff = Date.now() - new Date(timestamp).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const stateInfo = STATE_LABELS[store.state] || STATE_LABELS.offline;

  return (
    <div className="sync-dashboard">
      {/* Header */}
      <header className="sync-dashboard__header">
        <div className="sync-dashboard__title">
          <h1>Cloud Sync</h1>
          <span className="sync-dashboard__subtitle">
            Synchronize your projects with Cyntra Cloud
          </span>
        </div>

        <div className="sync-dashboard__actions">
          {sync.isLinked ? (
            <>
              <button
                className="sync-dashboard__btn"
                onClick={handleSync}
                disabled={sync.isSyncing}
              >
                {sync.isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>
              <button
                className="sync-dashboard__btn sync-dashboard__btn--secondary"
                onClick={handleUnlink}
              >
                Unlink
              </button>
            </>
          ) : (
            <button
              className="sync-dashboard__btn"
              onClick={() => setShowLinkModal(true)}
            >
              Link Project
            </button>
          )}
        </div>
      </header>

      {/* Connection Status */}
      <div className="sync-dashboard__status-card">
        <div className="sync-dashboard__status-header">
          <div
            className="sync-dashboard__status-dot"
            style={{ backgroundColor: sync.isLinked ? stateInfo.color : 'var(--color-text-muted)' }}
          />
          <span className="sync-dashboard__status-label">
            {sync.isLinked ? stateInfo.label : 'Not Connected'}
          </span>
        </div>

        {sync.isLinked && sync.cloudProject && (
          <div className="sync-dashboard__project-info">
            <div className="sync-dashboard__project-name">{sync.cloudProject.name}</div>
            <div className="sync-dashboard__project-meta">
              <span>v{store.localVersion}</span>
              <span>•</span>
              <span>{sync.cloudProject.memberCount} members</span>
              {sync.lastSyncedAt && (
                <>
                  <span>•</span>
                  <span>Last sync: {formatTimeAgo(sync.lastSyncedAt)}</span>
                </>
              )}
            </div>
          </div>
        )}

        {!sync.isLinked && (
          <div className="sync-dashboard__empty-state">
            <p>Link a cloud project to enable synchronization</p>
            <button
              className="sync-dashboard__btn"
              onClick={() => setShowLinkModal(true)}
            >
              Get Started
            </button>
          </div>
        )}
      </div>

      {/* Wallet Status */}
      <div className="sync-dashboard__wallet-card">
        <div className="sync-dashboard__wallet-header">
          <span className="sync-dashboard__wallet-icon">
            {sync.isWalletConnected ? '🔐' : '🔓'}
          </span>
          <span className="sync-dashboard__wallet-label">
            {sync.isWalletConnected ? 'Wallet Connected' : 'Wallet Not Connected'}
          </span>
        </div>
        {sync.walletAddress && (
          <div className="sync-dashboard__wallet-address">
            {sync.walletAddress.slice(0, 6)}...{sync.walletAddress.slice(-4)}
          </div>
        )}
      </div>

      {sync.isLinked && (
        <>
          {/* Summary Cards */}
          <div className="sync-dashboard__summary">
            <div className="sync-dashboard__card">
              <div className="sync-dashboard__card-value">{sync.pendingCount}</div>
              <div className="sync-dashboard__card-label">Pending Changes</div>
              {sync.pendingCount > 0 && (
                <div className="sync-dashboard__card-breakdown">
                  {pendingBreakdown.issues > 0 && <span>{pendingBreakdown.issues} issues</span>}
                  {pendingBreakdown.worlds > 0 && <span>{pendingBreakdown.worlds} worlds</span>}
                  {pendingBreakdown.runs > 0 && <span>{pendingBreakdown.runs} runs</span>}
                </div>
              )}
            </div>

            <div className={`sync-dashboard__card ${sync.hasConflicts ? 'sync-dashboard__card--warning' : ''}`}>
              <div className="sync-dashboard__card-value">{sync.conflicts.length}</div>
              <div className="sync-dashboard__card-label">Conflicts</div>
              {sync.hasConflicts && (
                <button
                  className="sync-dashboard__card-action"
                  onClick={() => setShowConflictModal(true)}
                >
                  Resolve
                </button>
              )}
            </div>

            <div className="sync-dashboard__card">
              <div className="sync-dashboard__card-value">
                {store.localVersion === store.remoteVersion ? 'Synced' : 'Behind'}
              </div>
              <div className="sync-dashboard__card-label">Sync Status</div>
              {store.localVersion !== store.remoteVersion && (
                <div className="sync-dashboard__card-sub">
                  Local v{store.localVersion} / Remote v{store.remoteVersion}
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="sync-dashboard__quick-actions">
            <button
              className="sync-dashboard__action-btn"
              onClick={handlePush}
              disabled={sync.isSyncing || !sync.hasPendingChanges}
            >
              <span className="sync-dashboard__action-icon">⬆</span>
              <span>Push Changes</span>
              {sync.hasPendingChanges && (
                <span className="sync-dashboard__action-badge">{sync.pendingCount}</span>
              )}
            </button>

            <button
              className="sync-dashboard__action-btn"
              onClick={handlePull}
              disabled={sync.isSyncing}
            >
              <span className="sync-dashboard__action-icon">⬇</span>
              <span>Pull Updates</span>
            </button>

            <button
              className="sync-dashboard__action-btn"
              onClick={refreshStorageUsage}
              disabled={isRefreshing}
            >
              <span className="sync-dashboard__action-icon">📊</span>
              <span>Refresh Storage</span>
            </button>

            <button
              className="sync-dashboard__action-btn"
              onClick={() => sync.toggleSync(!sync.syncEnabled)}
            >
              <span className="sync-dashboard__action-icon">
                {sync.syncEnabled ? '⏸' : '▶'}
              </span>
              <span>{sync.syncEnabled ? 'Pause Auto-Sync' : 'Enable Auto-Sync'}</span>
            </button>
          </div>

          {/* Storage Usage */}
          {storageUsage.length > 0 && (
            <div className="sync-dashboard__section">
              <h2>Storage Usage</h2>
              <div className="sync-dashboard__storage-grid">
                {storageUsage.map(bucket => (
                  <div key={bucket.bucket} className="sync-dashboard__storage-item">
                    <div className="sync-dashboard__storage-header">
                      <span className="sync-dashboard__storage-name">{bucket.bucket}</span>
                      <span className="sync-dashboard__storage-size">
                        {formatBytes(bucket.usedBytes)}
                      </span>
                    </div>
                    <div className="sync-dashboard__storage-bar">
                      <div
                        className="sync-dashboard__storage-fill"
                        style={{
                          width: bucket.totalBytes
                            ? `${(bucket.usedBytes / bucket.totalBytes) * 100}%`
                            : '30%',
                        }}
                      />
                    </div>
                    <div className="sync-dashboard__storage-meta">
                      {bucket.fileCount} files
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sync History */}
          <div className="sync-dashboard__section">
            <h2>Sync History</h2>
            {history.length === 0 ? (
              <div className="sync-dashboard__empty">No sync history yet</div>
            ) : (
              <div className="sync-dashboard__history">
                {history.slice(0, 10).map(entry => (
                  <div key={entry.id} className="sync-dashboard__history-item">
                    <div className="sync-dashboard__history-icon">
                      {entry.type === 'push' && '⬆'}
                      {entry.type === 'pull' && '⬇'}
                      {entry.type === 'conflict_resolved' && '✓'}
                      {entry.type === 'link' && '🔗'}
                      {entry.type === 'unlink' && '🔓'}
                    </div>
                    <div className="sync-dashboard__history-content">
                      <div className="sync-dashboard__history-title">
                        {entry.type === 'push' && `Pushed ${entry.details.changesCount || 0} changes`}
                        {entry.type === 'pull' && 'Pulled latest changes'}
                        {entry.type === 'conflict_resolved' && 'Resolved conflict'}
                        {entry.type === 'link' && `Linked to ${entry.details.projectName}`}
                        {entry.type === 'unlink' && `Unlinked from ${entry.details.projectName}`}
                      </div>
                      <div className="sync-dashboard__history-time">
                        {formatTimeAgo(entry.timestamp)}
                      </div>
                    </div>
                    <div
                      className={`sync-dashboard__history-status sync-dashboard__history-status--${entry.status}`}
                    >
                      {entry.status === 'success' ? '✓' : '✕'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Error Display */}
      {sync.error && (
        <div className="sync-dashboard__error">
          <span className="sync-dashboard__error-icon">⚠</span>
          <span>{sync.error}</span>
        </div>
      )}

      {/* Link Project Modal */}
      {showLinkModal && (
        <LinkProjectModal
          onLink={async (projectId) => {
            await sync.linkProject(projectId);
            addHistoryEntry({
              type: 'link',
              status: 'success',
              details: { projectName: projectId },
            });
            setShowLinkModal(false);
          }}
          onClose={() => setShowLinkModal(false)}
        />
      )}

      {/* Conflict Resolution Modal */}
      {showConflictModal && (
        <ConflictModal
          conflicts={sync.conflicts}
          selectedConflict={selectedConflict}
          onSelectConflict={setSelectedConflict}
          onResolve={handleResolveConflict}
          onClose={() => {
            setShowConflictModal(false);
            setSelectedConflict(null);
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// Link Project Modal
// =============================================================================

interface LinkProjectModalProps {
  onLink: (projectId: string) => Promise<void>;
  onClose: () => void;
}

function LinkProjectModal({ onLink, onClose }: LinkProjectModalProps) {
  const [projectId, setProjectId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId.trim()) return;

    setIsLoading(true);
    setError(null);
    try {
      await onLink(projectId.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to link project');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="sync-modal" onClick={e => e.stopPropagation()}>
        <div className="sync-modal__header">
          <h2>Link Cloud Project</h2>
          <button className="sync-modal__close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="sync-modal__content">
            <p className="sync-modal__description">
              Enter your Cyntra Cloud project ID to enable synchronization.
            </p>

            <div className="sync-modal__field">
              <label>Project ID</label>
              <input
                type="text"
                value={projectId}
                onChange={e => setProjectId(e.target.value)}
                placeholder="e.g., proj_abc123"
                autoFocus
              />
            </div>

            {error && <div className="sync-modal__error">{error}</div>}
          </div>

          <div className="sync-modal__footer">
            <button
              type="button"
              className="sync-modal__btn sync-modal__btn--secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sync-modal__btn sync-modal__btn--primary"
              disabled={isLoading || !projectId.trim()}
            >
              {isLoading ? 'Linking...' : 'Link Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =============================================================================
// Conflict Resolution Modal
// =============================================================================

interface ConflictModalProps {
  conflicts: SyncConflict[];
  selectedConflict: SyncConflict | null;
  onSelectConflict: (conflict: SyncConflict) => void;
  onResolve: (resolution: ConflictResolution) => Promise<void>;
  onClose: () => void;
}

function ConflictModal({
  conflicts,
  selectedConflict,
  onSelectConflict,
  onResolve,
  onClose,
}: ConflictModalProps) {
  const [isResolving, setIsResolving] = useState(false);

  const handleResolve = async (resolution: ConflictResolution) => {
    setIsResolving(true);
    try {
      await onResolve(resolution);
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="sync-modal sync-modal--wide" onClick={e => e.stopPropagation()}>
        <div className="sync-modal__header">
          <h2>Resolve Conflicts</h2>
          <button className="sync-modal__close" onClick={onClose}>×</button>
        </div>

        <div className="sync-modal__content">
          {conflicts.length === 0 ? (
            <p className="sync-modal__empty">No conflicts to resolve!</p>
          ) : (
            <div className="sync-conflict-list">
              {conflicts.map(conflict => (
                <div
                  key={conflict.entityId}
                  className={`sync-conflict-item ${
                    selectedConflict?.entityId === conflict.entityId
                      ? 'sync-conflict-item--selected'
                      : ''
                  }`}
                  onClick={() => onSelectConflict(conflict)}
                >
                  <div className="sync-conflict-item__type">{conflict.entityType}</div>
                  <div className="sync-conflict-item__id">{conflict.entityId}</div>
                  <div className="sync-conflict-item__versions">
                    <span>Local v{conflict.localVersion}</span>
                    <span>vs</span>
                    <span>Remote v{conflict.remoteVersion}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedConflict && (
            <div className="sync-conflict-resolution">
              <h3>Resolution Options</h3>
              <div className="sync-conflict-options">
                <button
                  className="sync-conflict-option"
                  onClick={() => handleResolve('local-wins')}
                  disabled={isResolving}
                >
                  <span className="sync-conflict-option__title">Keep Local</span>
                  <span className="sync-conflict-option__desc">
                    Overwrite remote with your local changes
                  </span>
                </button>
                <button
                  className="sync-conflict-option"
                  onClick={() => handleResolve('remote-wins')}
                  disabled={isResolving}
                >
                  <span className="sync-conflict-option__title">Keep Remote</span>
                  <span className="sync-conflict-option__desc">
                    Accept remote changes, discard local
                  </span>
                </button>
                <button
                  className="sync-conflict-option"
                  onClick={() => handleResolve('merge')}
                  disabled={isResolving}
                >
                  <span className="sync-conflict-option__title">Auto Merge</span>
                  <span className="sync-conflict-option__desc">
                    Try to automatically merge changes
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="sync-modal__footer">
          <button
            className="sync-modal__btn sync-modal__btn--secondary"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default SyncDashboard;
