/**
 * Toolchains Tab
 *
 * Build and manage custom toolchains.
 * Users can create from templates or build custom configurations.
 */

import { useState } from 'react';
import type { CustomToolchain, ToolchainTemplate } from '../types';
import { allTemplates, createToolchainFromTemplate } from '../definitions';

interface ToolchainCardProps {
  toolchain: CustomToolchain;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
}

function ToolchainCard({ toolchain, onEdit, onDelete, onDuplicate }: ToolchainCardProps) {
  return (
    <div className="toolchain-card">
      <div className="toolchain-card__header">
        <span className="toolchain-card__icon">{toolchain.icon}</span>
        <div className="toolchain-card__info">
          <h4 className="toolchain-card__name">{toolchain.name}</h4>
          <span className="toolchain-card__version">v{toolchain.version}</span>
        </div>
        <span className={`toolchain-card__source source-badge--${toolchain.source}`}>
          {toolchain.source}
        </span>
      </div>

      <p className="toolchain-card__description">{toolchain.description}</p>

      <div className="toolchain-card__details">
        <div className="detail-row">
          <span className="detail-label">Provider</span>
          <span className="detail-value">{toolchain.providerHint || 'Auto'}</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">LLM</span>
          <span className="detail-value">
            {toolchain.llmProvider === 'none'
              ? 'None'
              : `${toolchain.llmProvider}/${toolchain.model || 'default'}`}
          </span>
        </div>
        <div className="detail-row">
          <span className="detail-label">MCP Servers</span>
          <span className="detail-value">{toolchain.mcpServers.length}</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">Gates</span>
          <span className="detail-value">{toolchain.gates.length}</span>
        </div>
      </div>

      <div className="toolchain-card__routing">
        {toolchain.routing.matchTags.slice(0, 3).map((tag) => (
          <span key={tag} className="routing-tag">
            {tag}
          </span>
        ))}
        {toolchain.routing.matchTags.length > 3 && (
          <span className="routing-tag routing-tag--more">
            +{toolchain.routing.matchTags.length - 3}
          </span>
        )}
      </div>

      <div className="toolchain-card__actions">
        <button className="btn btn--primary btn--sm" onClick={() => onEdit(toolchain.id)}>
          Edit
        </button>
        <button className="btn btn--secondary btn--sm" onClick={() => onDuplicate(toolchain.id)}>
          Duplicate
        </button>
        <button className="btn btn--danger btn--sm" onClick={() => onDelete(toolchain.id)}>
          Delete
        </button>
      </div>
    </div>
  );
}

interface TemplateCardProps {
  template: ToolchainTemplate;
  onUse: (template: ToolchainTemplate) => void;
}

function TemplateCard({ template, onUse }: TemplateCardProps) {
  return (
    <div className="template-card">
      <div className="template-card__header">
        <span className="template-card__icon">{template.icon}</span>
        <h4 className="template-card__name">{template.name}</h4>
      </div>
      <p className="template-card__description">{template.description}</p>
      <button className="btn btn--secondary btn--sm" onClick={() => onUse(template)}>
        Use Template
      </button>
    </div>
  );
}

export function ToolchainsTab() {
  const [toolchains, setToolchains] = useState<Record<string, CustomToolchain>>({});
  const [showTemplates, setShowTemplates] = useState(false);

  const handleCreateFromTemplate = (template: ToolchainTemplate) => {
    const newToolchain = createToolchainFromTemplate(template);
    setToolchains((prev) => ({
      ...prev,
      [newToolchain.id]: newToolchain,
    }));
    setShowTemplates(false);
  };

  const handleEdit = (id: string) => {
    // TODO: Open toolchain editor modal
    console.log('Edit toolchain:', id);
  };

  const handleDelete = (id: string) => {
    setToolchains((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleDuplicate = (id: string) => {
    const original = toolchains[id];
    if (!original) return;

    const duplicate: CustomToolchain = {
      ...original,
      id: `${original.id}-copy-${Date.now()}`,
      name: `${original.name} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setToolchains((prev) => ({
      ...prev,
      [duplicate.id]: duplicate,
    }));
  };

  const toolchainList = Object.values(toolchains);

  return (
    <div className="toolchains-tab">
      <div className="toolchains-tab__header">
        <div>
          <h3>Custom Toolchains</h3>
          <p className="toolchains-tab__subtitle">
            Build toolchains that combine LLMs, MCP servers, and quality gates.
          </p>
        </div>
        <button className="btn btn--primary" onClick={() => setShowTemplates(true)}>
          + New Toolchain
        </button>
      </div>

      {showTemplates && (
        <div className="toolchains-tab__templates">
          <div className="templates-header">
            <h4>Start from a Template</h4>
            <button className="btn btn--ghost btn--sm" onClick={() => setShowTemplates(false)}>
              Cancel
            </button>
          </div>
          <div className="templates-grid">
            {allTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                onUse={handleCreateFromTemplate}
              />
            ))}
          </div>
        </div>
      )}

      {toolchainList.length === 0 && !showTemplates ? (
        <div className="toolchains-tab__empty">
          <p>No custom toolchains yet.</p>
          <button className="btn btn--secondary" onClick={() => setShowTemplates(true)}>
            Create your first toolchain
          </button>
        </div>
      ) : (
        <div className="toolchains-tab__grid">
          {toolchainList.map((toolchain) => (
            <ToolchainCard
              key={toolchain.id}
              toolchain={toolchain}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onDuplicate={handleDuplicate}
            />
          ))}
        </div>
      )}
    </div>
  );
}
