/**
 * ChatGPT Bridge Tab
 *
 * Integration with OpenAI's ChatGPT Apps SDK.
 * Import ChatGPT apps as MCP servers, export toolchains to ChatGPT.
 */

import { useState } from 'react';
import type {
  ChatGPTBridgeConfig,
  ChatGPTApp,
  ExportedToolchain,
  ChatGPTConnection,
} from '../types';

interface ConnectionStatusProps {
  connection: ChatGPTConnection;
  onConnect: () => void;
  onDisconnect: () => void;
}

function ConnectionStatus({ connection, onConnect, onDisconnect }: ConnectionStatusProps) {
  return (
    <div className="chatgpt-connection">
      {connection.connected ? (
        <>
          <div className="chatgpt-connection__info">
            <span className="connection-dot connection-dot--connected" />
            <span>Connected as {connection.email}</span>
          </div>
          <button className="btn btn--secondary btn--sm" onClick={onDisconnect}>
            Disconnect
          </button>
        </>
      ) : (
        <>
          <div className="chatgpt-connection__info">
            <span className="connection-dot connection-dot--disconnected" />
            <span>Not connected to ChatGPT</span>
          </div>
          <button className="btn btn--primary" onClick={onConnect}>
            Connect with OpenAI
          </button>
        </>
      )}
      {connection.error && <p className="chatgpt-connection__error">{connection.error}</p>}
    </div>
  );
}

interface ImportedAppCardProps {
  app: ChatGPTApp;
  onSync: (id: string) => void;
  onRemove: (id: string) => void;
}

function ImportedAppCard({ app, onSync, onRemove }: ImportedAppCardProps) {
  return (
    <div className="imported-app-card">
      <div className="imported-app-card__header">
        <h4 className="imported-app-card__name">{app.name}</h4>
        <span className="imported-app-card__tools">{app.tools.length} tools</span>
      </div>
      <p className="imported-app-card__description">{app.description}</p>
      <code className="imported-app-card__endpoint">{app.mcpEndpoint}</code>
      <div className="imported-app-card__meta">
        <span>Imported: {new Date(app.importedAt).toLocaleDateString()}</span>
        <span>Synced: {new Date(app.lastSynced).toLocaleDateString()}</span>
      </div>
      <div className="imported-app-card__actions">
        <button className="btn btn--secondary btn--sm" onClick={() => onSync(app.id)}>
          Sync
        </button>
        <button className="btn btn--danger btn--sm" onClick={() => onRemove(app.id)}>
          Remove
        </button>
      </div>
    </div>
  );
}

interface ExportedToolchainCardProps {
  exported: ExportedToolchain;
}

function ExportedToolchainCard({ exported }: ExportedToolchainCardProps) {
  const statusColors: Record<string, string> = {
    active: 'var(--color-success)',
    pending_review: 'var(--color-warning)',
    rejected: 'var(--color-error)',
  };

  return (
    <div className="exported-toolchain-card">
      <div className="exported-toolchain-card__header">
        <span className="exported-toolchain-card__id">{exported.toolchainId}</span>
        <span
          className="exported-toolchain-card__status"
          style={{ color: statusColors[exported.status] }}
        >
          {exported.status.replace('_', ' ')}
        </span>
      </div>
      <code className="exported-toolchain-card__url">{exported.mcpServerUrl}</code>
      <span className="exported-toolchain-card__date">
        Exported: {new Date(exported.exportedAt).toLocaleDateString()}
      </span>
    </div>
  );
}

export function ChatGPTBridgeTab() {
  const [connection, setConnection] = useState<ChatGPTConnection>({
    connected: false,
  });

  const [config, setConfig] = useState<ChatGPTBridgeConfig>({
    enabled: false,
    developerModeEnabled: false,
    connectedApps: [],
    exportedToolchains: [],
    syncPreferences: {
      autoImportApps: false,
      autoExportToolchains: false,
      syncConversationContext: false,
      shareMemoryGraph: false,
    },
  });

  const handleConnect = () => {
    // TODO: Implement OAuth flow with OpenAI
    // For now, simulate connection
    setConnection({
      connected: true,
      userId: 'user_123',
      email: 'user@example.com',
    });
    setConfig((prev) => ({ ...prev, enabled: true }));
  };

  const handleDisconnect = () => {
    setConnection({ connected: false });
    setConfig((prev) => ({ ...prev, enabled: false }));
  };

  const handleSyncApp = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      connectedApps: prev.connectedApps.map((app) =>
        app.id === id ? { ...app, lastSynced: new Date().toISOString() } : app
      ),
    }));
  };

  const handleRemoveApp = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      connectedApps: prev.connectedApps.filter((app) => app.id !== id),
    }));
  };

  const handlePreferenceChange = (key: keyof typeof config.syncPreferences, value: boolean) => {
    setConfig((prev) => ({
      ...prev,
      syncPreferences: {
        ...prev.syncPreferences,
        [key]: value,
      },
    }));
  };

  return (
    <div className="chatgpt-bridge-tab">
      <div className="chatgpt-bridge-tab__header">
        <div>
          <h3>ChatGPT Bridge</h3>
          <p className="chatgpt-bridge-tab__subtitle">
            Bridge your toolchains with ChatGPT using the OpenAI Apps SDK.
          </p>
        </div>
      </div>

      <ConnectionStatus
        connection={connection}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
      />

      {connection.connected && (
        <>
          <section className="chatgpt-bridge-tab__section">
            <h4>Sync Preferences</h4>
            <div className="preferences-grid">
              <label className="preference-item">
                <input
                  type="checkbox"
                  checked={config.syncPreferences.autoImportApps}
                  onChange={(e) => handlePreferenceChange('autoImportApps', e.target.checked)}
                />
                <div>
                  <span className="preference-label">Auto-import Apps</span>
                  <span className="preference-description">
                    Automatically import new ChatGPT apps as MCP servers
                  </span>
                </div>
              </label>

              <label className="preference-item">
                <input
                  type="checkbox"
                  checked={config.syncPreferences.autoExportToolchains}
                  onChange={(e) => handlePreferenceChange('autoExportToolchains', e.target.checked)}
                />
                <div>
                  <span className="preference-label">Auto-export Toolchains</span>
                  <span className="preference-description">
                    Expose your toolchains to ChatGPT automatically
                  </span>
                </div>
              </label>

              <label className="preference-item">
                <input
                  type="checkbox"
                  checked={config.syncPreferences.syncConversationContext}
                  onChange={(e) =>
                    handlePreferenceChange('syncConversationContext', e.target.checked)
                  }
                />
                <div>
                  <span className="preference-label">Sync Conversation Context</span>
                  <span className="preference-description">
                    Share conversation history between ChatGPT and Cyntra
                  </span>
                </div>
              </label>

              <label className="preference-item">
                <input
                  type="checkbox"
                  checked={config.syncPreferences.shareMemoryGraph}
                  onChange={(e) => handlePreferenceChange('shareMemoryGraph', e.target.checked)}
                />
                <div>
                  <span className="preference-label">Share Memory Graph</span>
                  <span className="preference-description">
                    Allow ChatGPT to access your knowledge graph
                  </span>
                </div>
              </label>
            </div>
          </section>

          <section className="chatgpt-bridge-tab__section">
            <div className="section-header">
              <h4>Imported Apps</h4>
              <button className="btn btn--secondary btn--sm">Import App</button>
            </div>
            {config.connectedApps.length === 0 ? (
              <p className="empty-state">No apps imported from ChatGPT yet.</p>
            ) : (
              <div className="imported-apps-grid">
                {config.connectedApps.map((app) => (
                  <ImportedAppCard
                    key={app.id}
                    app={app}
                    onSync={handleSyncApp}
                    onRemove={handleRemoveApp}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="chatgpt-bridge-tab__section">
            <div className="section-header">
              <h4>Exported Toolchains</h4>
              <button className="btn btn--secondary btn--sm">Export Toolchain</button>
            </div>
            {config.exportedToolchains.length === 0 ? (
              <p className="empty-state">No toolchains exported to ChatGPT yet.</p>
            ) : (
              <div className="exported-toolchains-list">
                {config.exportedToolchains.map((exported) => (
                  <ExportedToolchainCard key={exported.toolchainId} exported={exported} />
                ))}
              </div>
            )}
          </section>

          <section className="chatgpt-bridge-tab__section">
            <h4>Developer Mode</h4>
            <label className="preference-item">
              <input
                type="checkbox"
                checked={config.developerModeEnabled}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, developerModeEnabled: e.target.checked }))
                }
              />
              <div>
                <span className="preference-label">Enable Developer Mode</span>
                <span className="preference-description">
                  Access advanced features like custom OAuth flows and MCP server hosting
                </span>
              </div>
            </label>
          </section>
        </>
      )}
    </div>
  );
}
