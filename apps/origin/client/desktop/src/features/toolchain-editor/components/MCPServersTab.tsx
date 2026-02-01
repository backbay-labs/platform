/**
 * MCP Servers Tab
 *
 * Manage Model Context Protocol servers.
 * Add from presets or configure custom servers.
 */

import { useState } from 'react';
import type { MCPServerConfig, MCPServerPreset, MCPServerStatus } from '../types';
import { allPresets, presetsByCategory, PRESET_CATEGORY_LABELS } from '../definitions';

interface MCPServerCardProps {
  server: MCPServerConfig;
  onTest: (id: string) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
}

function MCPServerCard({ server, onTest, onEdit, onRemove }: MCPServerCardProps) {
  const statusColors: Record<MCPServerStatus, string> = {
    connected: 'var(--color-success)',
    disconnected: 'var(--color-muted)',
    error: 'var(--color-error)',
    discovering: 'var(--color-warning)',
  };

  return (
    <div className="mcp-server-card" data-status={server.status}>
      <div className="mcp-server-card__header">
        <div className="mcp-server-card__info">
          <h4 className="mcp-server-card__name">{server.name}</h4>
          <span className="mcp-server-card__transport">{server.transport}</span>
        </div>
        <span
          className="mcp-server-card__status"
          style={{ backgroundColor: statusColors[server.status] }}
        />
      </div>

      <p className="mcp-server-card__description">{server.description}</p>
      <code className="mcp-server-card__endpoint">{server.endpoint}</code>

      {server.capabilities && (
        <div className="mcp-server-card__capabilities">
          <span className="cap-count">{server.capabilities.tools.length} tools</span>
          <span className="cap-count">{server.capabilities.resources.length} resources</span>
          <span className="cap-count">{server.capabilities.prompts.length} prompts</span>
        </div>
      )}

      {server.error && <p className="mcp-server-card__error">{server.error}</p>}

      <div className="mcp-server-card__actions">
        <button className="btn btn--secondary btn--sm" onClick={() => onTest(server.id)}>
          Test
        </button>
        <button className="btn btn--secondary btn--sm" onClick={() => onEdit(server.id)}>
          Edit
        </button>
        <button className="btn btn--danger btn--sm" onClick={() => onRemove(server.id)}>
          Remove
        </button>
      </div>
    </div>
  );
}

interface PresetCardProps {
  preset: MCPServerPreset;
  onAdd: (preset: MCPServerPreset) => void;
  isAdded: boolean;
}

function PresetCard({ preset, onAdd, isAdded }: PresetCardProps) {
  return (
    <div className="preset-card" data-added={isAdded}>
      <div className="preset-card__header">
        <h4 className="preset-card__name">{preset.name}</h4>
        <span className="preset-card__transport">{preset.transport}</span>
      </div>
      <p className="preset-card__description">{preset.description}</p>
      <button
        className="btn btn--secondary btn--sm"
        onClick={() => onAdd(preset)}
        disabled={isAdded}
      >
        {isAdded ? 'Added' : 'Add'}
      </button>
    </div>
  );
}

export function MCPServersTab() {
  const [servers, setServers] = useState<Record<string, MCPServerConfig>>({});
  const [showPresets, setShowPresets] = useState(false);

  const handleAddFromPreset = (preset: MCPServerPreset) => {
    const newServer: MCPServerConfig = {
      id: `${preset.id}-${Date.now()}`,
      name: preset.name,
      description: preset.description,
      transport: preset.transport,
      endpoint: preset.endpoint,
      auth: preset.auth,
      status: 'disconnected',
      source: 'preset',
    };

    setServers((prev) => ({
      ...prev,
      [newServer.id]: newServer,
    }));
  };

  const handleTest = async (id: string) => {
    setServers((prev) => ({
      ...prev,
      [id]: { ...prev[id], status: 'discovering' },
    }));

    // TODO: Implement actual MCP connection test
    setTimeout(() => {
      setServers((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          status: 'connected',
          lastHealthCheck: new Date().toISOString(),
          capabilities: {
            tools: [],
            resources: [],
            prompts: [],
          },
        },
      }));
    }, 1500);
  };

  const handleEdit = (id: string) => {
    // TODO: Open edit modal
    console.log('Edit server:', id);
  };

  const handleRemove = (id: string) => {
    setServers((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const serverList = Object.values(servers);
  const addedPresetIds = new Set(serverList.map((s) => s.id.split('-')[0]));

  return (
    <div className="mcp-servers-tab">
      <div className="mcp-servers-tab__header">
        <div>
          <h3>MCP Servers</h3>
          <p className="mcp-servers-tab__subtitle">
            Model Context Protocol servers provide tools, resources, and prompts to your
            toolchains.
          </p>
        </div>
        <div className="mcp-servers-tab__actions">
          <button className="btn btn--secondary" onClick={() => setShowPresets(!showPresets)}>
            {showPresets ? 'Hide Presets' : 'Browse Presets'}
          </button>
          <button className="btn btn--primary">+ Add Custom</button>
        </div>
      </div>

      {showPresets && (
        <div className="mcp-servers-tab__presets">
          {Object.entries(presetsByCategory).map(([category, presets]) => (
            <div key={category} className="preset-category">
              <h4 className="preset-category__title">
                {PRESET_CATEGORY_LABELS[category] || category}
              </h4>
              <div className="preset-category__grid">
                {presets.map((preset) => (
                  <PresetCard
                    key={preset.id}
                    preset={preset}
                    onAdd={handleAddFromPreset}
                    isAdded={addedPresetIds.has(preset.id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {serverList.length === 0 ? (
        <div className="mcp-servers-tab__empty">
          <p>No MCP servers configured.</p>
          <button className="btn btn--secondary" onClick={() => setShowPresets(true)}>
            Browse presets to get started
          </button>
        </div>
      ) : (
        <div className="mcp-servers-tab__grid">
          {serverList.map((server) => (
            <MCPServerCard
              key={server.id}
              server={server}
              onTest={handleTest}
              onEdit={handleEdit}
              onRemove={handleRemove}
            />
          ))}
        </div>
      )}
    </div>
  );
}
