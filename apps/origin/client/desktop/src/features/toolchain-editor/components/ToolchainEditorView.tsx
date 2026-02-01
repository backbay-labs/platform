/**
 * Toolchain Editor View
 *
 * Main container with 6-tab navigation:
 * - Integrations: API keys and service connections
 * - LLM Models: Unified LLM configuration via LiteLLM
 * - Providers: Execution environments (Local, E2B, Modal, etc.)
 * - Toolchains: Custom toolchain configurations
 * - MCP Servers: Model Context Protocol servers
 * - ChatGPT Bridge: OpenAI Apps SDK integration
 */

import { useState } from 'react';
import type { ToolchainEditorTab } from '../types';
import { TAB_LABELS, TAB_ICONS } from '../types';
import { IntegrationsTab } from './IntegrationsTab';
import { LiteLLMTab } from './LiteLLMTab';
import { ProvidersTab } from './ProvidersTab';
import { ToolchainsTab } from './ToolchainsTab';
import { MCPServersTab } from './MCPServersTab';
import { ChatGPTBridgeTab } from './ChatGPTBridgeTab';
import './ToolchainEditorView.css';

const TABS: ToolchainEditorTab[] = [
  'integrations',
  'llm',
  'providers',
  'toolchains',
  'mcp-servers',
  'chatgpt-bridge',
];

interface TabButtonProps {
  tab: ToolchainEditorTab;
  isActive: boolean;
  onClick: () => void;
}

function TabButton({ tab, isActive, onClick }: TabButtonProps) {
  return (
    <button
      className={`toolchain-editor__tab ${isActive ? 'toolchain-editor__tab--active' : ''}`}
      onClick={onClick}
      role="tab"
      aria-selected={isActive}
      aria-controls={`panel-${tab}`}
    >
      <span className="toolchain-editor__tab-icon">{TAB_ICONS[tab]}</span>
      <span className="toolchain-editor__tab-label">{TAB_LABELS[tab]}</span>
    </button>
  );
}

export function ToolchainEditorView() {
  const [activeTab, setActiveTab] = useState<ToolchainEditorTab>('integrations');
  const [searchQuery, setSearchQuery] = useState('');

  const renderTabContent = () => {
    switch (activeTab) {
      case 'integrations':
        return <IntegrationsTab />;
      case 'llm':
        return <LiteLLMTab />;
      case 'providers':
        return <ProvidersTab />;
      case 'toolchains':
        return <ToolchainsTab />;
      case 'mcp-servers':
        return <MCPServersTab />;
      case 'chatgpt-bridge':
        return <ChatGPTBridgeTab />;
      default:
        return null;
    }
  };

  return (
    <div className="toolchain-editor">
      <header className="toolchain-editor__header">
        <div className="toolchain-editor__title-row">
          <h2 className="toolchain-editor__title">Toolchain Editor</h2>
          <div className="toolchain-editor__search">
            <input
              type="search"
              placeholder="Search configurations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="toolchain-editor__search-input"
            />
          </div>
        </div>

        <nav className="toolchain-editor__tabs" role="tablist">
          {TABS.map((tab) => (
            <TabButton
              key={tab}
              tab={tab}
              isActive={activeTab === tab}
              onClick={() => setActiveTab(tab)}
            />
          ))}
        </nav>
      </header>

      <main className="toolchain-editor__content" role="tabpanel" id={`panel-${activeTab}`}>
        {renderTabContent()}
      </main>
    </div>
  );
}
