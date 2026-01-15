/**
 * LiteLLM Tab
 *
 * Unified LLM configuration via LiteLLM.
 * Supports 100+ providers with fallbacks, cost tracking, and load balancing.
 */

import { useState, useMemo } from 'react';
import type { LiteLLMModel, LiteLLMProvider } from '../definitions/litellm-models';
import {
  allLiteLLMProviders,
  allLiteLLMModels,
  recommendedModels,
  modelsByCapability,
  estimateCost,
} from '../definitions/litellm-models';

interface LiteLLMConfig {
  primaryModel: string;
  fallbackModels: string[];
  apiKeys: Record<string, string>;
  maxBudgetPerRun: number | null;
  enableCache: boolean;
  cacheTTLSeconds: number;
  timeout: number;
  maxRetries: number;
}

const DEFAULT_CONFIG: LiteLLMConfig = {
  primaryModel: 'claude-opus-4-5-20251101',
  fallbackModels: ['gpt-4o', 'gemini/gemini-1.5-pro'],
  apiKeys: {},
  maxBudgetPerRun: null,
  enableCache: true,
  cacheTTLSeconds: 3600,
  timeout: 120,
  maxRetries: 3,
};

interface ModelCardProps {
  model: LiteLLMModel;
  isSelected: boolean;
  isFallback: boolean;
  fallbackIndex?: number;
  onSelect: () => void;
  onAddFallback: () => void;
  onRemoveFallback: () => void;
}

function ModelCard({
  model,
  isSelected,
  isFallback,
  fallbackIndex,
  onSelect,
  onAddFallback,
  onRemoveFallback,
}: ModelCardProps) {
  const provider = allLiteLLMProviders.find((p) => p.id === model.provider);

  return (
    <div
      className={`model-card ${isSelected ? 'model-card--selected' : ''} ${isFallback ? 'model-card--fallback' : ''}`}
      onClick={onSelect}
    >
      <div className="model-card__header">
        <span className="model-card__icon">{provider?.icon || '🤖'}</span>
        <div className="model-card__info">
          <h4 className="model-card__name">{model.name}</h4>
          <span className="model-card__provider">{provider?.name}</span>
        </div>
        {isSelected && <span className="model-card__badge model-card__badge--primary">Primary</span>}
        {isFallback && (
          <span className="model-card__badge model-card__badge--fallback">
            Fallback #{(fallbackIndex ?? 0) + 1}
          </span>
        )}
      </div>

      <div className="model-card__specs">
        <div className="spec">
          <span className="spec__label">Context</span>
          <span className="spec__value">{(model.contextWindow / 1000).toFixed(0)}K</span>
        </div>
        <div className="spec">
          <span className="spec__label">Input</span>
          <span className="spec__value">${model.inputCostPer1k.toFixed(4)}/1K</span>
        </div>
        <div className="spec">
          <span className="spec__label">Output</span>
          <span className="spec__value">${model.outputCostPer1k.toFixed(4)}/1K</span>
        </div>
      </div>

      <div className="model-card__capabilities">
        {model.supportsVision && <span className="cap-badge cap-badge--vision">Vision</span>}
        {model.supportsFunctions && <span className="cap-badge cap-badge--functions">Tools</span>}
        {model.contextWindow >= 100000 && (
          <span className="cap-badge cap-badge--context">Long Context</span>
        )}
      </div>

      <div className="model-card__actions">
        {!isSelected && !isFallback && (
          <>
            <button className="btn btn--primary btn--sm" onClick={(e) => { e.stopPropagation(); onSelect(); }}>
              Set Primary
            </button>
            <button className="btn btn--secondary btn--sm" onClick={(e) => { e.stopPropagation(); onAddFallback(); }}>
              Add Fallback
            </button>
          </>
        )}
        {isFallback && (
          <button className="btn btn--danger btn--sm" onClick={(e) => { e.stopPropagation(); onRemoveFallback(); }}>
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

interface ProviderKeyInputProps {
  provider: LiteLLMProvider;
  value: string;
  onChange: (value: string) => void;
}

function ProviderKeyInput({ provider, value, onChange }: ProviderKeyInputProps) {
  const [showKey, setShowKey] = useState(false);

  if (provider.authType === 'none') return null;

  return (
    <div className="provider-key">
      <div className="provider-key__header">
        <span className="provider-key__icon">{provider.icon}</span>
        <span className="provider-key__name">{provider.name}</span>
        {provider.envVar && (
          <code className="provider-key__env">{provider.envVar}</code>
        )}
      </div>
      <div className="provider-key__input-wrapper">
        <input
          type={showKey ? 'text' : 'password'}
          className="provider-key__input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Enter ${provider.name} API key...`}
        />
        <button
          className="btn btn--ghost btn--sm"
          onClick={() => setShowKey(!showKey)}
        >
          {showKey ? '🙈' : '👁️'}
        </button>
      </div>
      <a href={provider.docsUrl} target="_blank" rel="noopener noreferrer" className="provider-key__docs">
        Get API key →
      </a>
    </div>
  );
}

interface CostEstimatorProps {
  modelId: string;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
}

function CostEstimator({ modelId, estimatedInputTokens, estimatedOutputTokens }: CostEstimatorProps) {
  const cost = estimateCost(modelId, estimatedInputTokens, estimatedOutputTokens);

  return (
    <div className="cost-estimator">
      <h4>Cost Estimate</h4>
      <div className="cost-estimator__breakdown">
        <div className="cost-row">
          <span>Input ({(estimatedInputTokens / 1000).toFixed(0)}K tokens)</span>
          <span>${(estimateCost(modelId, estimatedInputTokens, 0)).toFixed(4)}</span>
        </div>
        <div className="cost-row">
          <span>Output ({(estimatedOutputTokens / 1000).toFixed(0)}K tokens)</span>
          <span>${(estimateCost(modelId, 0, estimatedOutputTokens)).toFixed(4)}</span>
        </div>
        <div className="cost-row cost-row--total">
          <span>Total per run</span>
          <span>${cost.toFixed(4)}</span>
        </div>
      </div>
    </div>
  );
}

type FilterCategory = 'all' | 'recommended' | 'vision' | 'functions' | 'longContext' | 'budget' | 'local';

export function LiteLLMTab() {
  const [config, setConfig] = useState<LiteLLMConfig>(DEFAULT_CONFIG);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<FilterCategory>('all');
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null);

  // Filter models
  const filteredModels = useMemo(() => {
    let models = allLiteLLMModels;

    // Filter by provider
    if (selectedProvider) {
      models = models.filter((m) => m.provider === selectedProvider);
    }

    // Filter by category
    switch (filterCategory) {
      case 'recommended':
        models = models.filter((m) =>
          Object.values(recommendedModels).flat().includes(m.id)
        );
        break;
      case 'vision':
        models = modelsByCapability.vision;
        break;
      case 'functions':
        models = modelsByCapability.functions;
        break;
      case 'longContext':
        models = modelsByCapability.longContext;
        break;
      case 'budget':
        models = modelsByCapability.budget;
        break;
      case 'local':
        models = modelsByCapability.local;
        break;
    }

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      models = models.filter(
        (m) =>
          m.name.toLowerCase().includes(query) ||
          m.id.toLowerCase().includes(query) ||
          m.provider.toLowerCase().includes(query)
      );
    }

    return models;
  }, [searchQuery, filterCategory, selectedProvider]);

  // Get providers that need API keys
  const requiredProviders = useMemo(() => {
    const providers = new Set<string>();
    providers.add(allLiteLLMModels.find((m) => m.id === config.primaryModel)?.provider ?? '');
    config.fallbackModels.forEach((id) => {
      providers.add(allLiteLLMModels.find((m) => m.id === id)?.provider ?? '');
    });
    return allLiteLLMProviders.filter((p) => providers.has(p.id) && p.authType !== 'none');
  }, [config.primaryModel, config.fallbackModels]);

  const handleSetPrimary = (modelId: string) => {
    setConfig((prev) => ({
      ...prev,
      primaryModel: modelId,
      fallbackModels: prev.fallbackModels.filter((id) => id !== modelId),
    }));
  };

  const handleAddFallback = (modelId: string) => {
    if (config.fallbackModels.includes(modelId) || modelId === config.primaryModel) return;
    setConfig((prev) => ({
      ...prev,
      fallbackModels: [...prev.fallbackModels, modelId],
    }));
  };

  const handleRemoveFallback = (modelId: string) => {
    setConfig((prev) => ({
      ...prev,
      fallbackModels: prev.fallbackModels.filter((id) => id !== modelId),
    }));
  };

  const handleApiKeyChange = (providerId: string, value: string) => {
    setConfig((prev) => ({
      ...prev,
      apiKeys: { ...prev.apiKeys, [providerId]: value },
    }));
  };

  return (
    <div className="litellm-tab">
      <div className="litellm-tab__header">
        <div>
          <h3>LLM Configuration</h3>
          <p className="litellm-tab__subtitle">
            Unified access to 100+ LLM providers via LiteLLM. Configure primary model, fallbacks, and
            cost controls.
          </p>
        </div>
      </div>

      {/* Current Selection Summary */}
      <div className="litellm-tab__selection">
        <div className="selection-summary">
          <div className="selection-item selection-item--primary">
            <span className="selection-label">Primary</span>
            <span className="selection-value">{config.primaryModel}</span>
          </div>
          {config.fallbackModels.length > 0 && (
            <div className="selection-item selection-item--fallbacks">
              <span className="selection-label">Fallbacks</span>
              <span className="selection-value">{config.fallbackModels.join(' → ')}</span>
            </div>
          )}
        </div>
        <CostEstimator
          modelId={config.primaryModel}
          estimatedInputTokens={50000}
          estimatedOutputTokens={10000}
        />
      </div>

      {/* API Keys Section */}
      {requiredProviders.length > 0 && (
        <section className="litellm-tab__section">
          <h4>API Keys</h4>
          <div className="api-keys-grid">
            {requiredProviders.map((provider) => (
              <ProviderKeyInput
                key={provider.id}
                provider={provider}
                value={config.apiKeys[provider.id] || ''}
                onChange={(value) => handleApiKeyChange(provider.id, value)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Model Browser */}
      <section className="litellm-tab__section">
        <div className="section-header">
          <h4>Model Browser</h4>
          <div className="model-search">
            <input
              type="search"
              placeholder="Search models..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Provider Pills */}
        <div className="provider-pills">
          <button
            className={`pill ${selectedProvider === null ? 'pill--active' : ''}`}
            onClick={() => setSelectedProvider(null)}
          >
            All Providers
          </button>
          {allLiteLLMProviders.map((provider) => (
            <button
              key={provider.id}
              className={`pill ${selectedProvider === provider.id ? 'pill--active' : ''}`}
              onClick={() => setSelectedProvider(provider.id)}
            >
              {provider.icon} {provider.name}
            </button>
          ))}
        </div>

        {/* Category Filters */}
        <div className="category-filters">
          {(['all', 'recommended', 'vision', 'longContext', 'budget', 'local'] as FilterCategory[]).map(
            (cat) => (
              <button
                key={cat}
                className={`filter-btn ${filterCategory === cat ? 'filter-btn--active' : ''}`}
                onClick={() => setFilterCategory(cat)}
              >
                {cat === 'all' && 'All'}
                {cat === 'recommended' && '⭐ Recommended'}
                {cat === 'vision' && '👁️ Vision'}
                {cat === 'longContext' && '📚 Long Context'}
                {cat === 'budget' && '💰 Budget'}
                {cat === 'local' && '🏠 Local'}
              </button>
            )
          )}
        </div>

        {/* Model Grid */}
        <div className="models-grid">
          {filteredModels.map((model) => (
            <ModelCard
              key={model.id}
              model={model}
              isSelected={config.primaryModel === model.id}
              isFallback={config.fallbackModels.includes(model.id)}
              fallbackIndex={config.fallbackModels.indexOf(model.id)}
              onSelect={() => handleSetPrimary(model.id)}
              onAddFallback={() => handleAddFallback(model.id)}
              onRemoveFallback={() => handleRemoveFallback(model.id)}
            />
          ))}
        </div>
      </section>

      {/* Advanced Settings */}
      <section className="litellm-tab__section">
        <h4>Advanced Settings</h4>
        <div className="settings-grid">
          <div className="setting-item">
            <label>Max Budget per Run (USD)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={config.maxBudgetPerRun ?? ''}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxBudgetPerRun: e.target.value ? parseFloat(e.target.value) : null,
                }))
              }
              placeholder="No limit"
            />
          </div>

          <div className="setting-item">
            <label>Timeout (seconds)</label>
            <input
              type="number"
              min="10"
              max="600"
              value={config.timeout}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, timeout: parseInt(e.target.value) || 120 }))
              }
            />
          </div>

          <div className="setting-item">
            <label>Max Retries</label>
            <input
              type="number"
              min="0"
              max="10"
              value={config.maxRetries}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, maxRetries: parseInt(e.target.value) || 3 }))
              }
            />
          </div>

          <div className="setting-item setting-item--toggle">
            <label>
              <input
                type="checkbox"
                checked={config.enableCache}
                onChange={(e) => setConfig((prev) => ({ ...prev, enableCache: e.target.checked }))}
              />
              Enable Response Cache
            </label>
          </div>

          {config.enableCache && (
            <div className="setting-item">
              <label>Cache TTL (seconds)</label>
              <input
                type="number"
                min="60"
                max="86400"
                value={config.cacheTTLSeconds}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    cacheTTLSeconds: parseInt(e.target.value) || 3600,
                  }))
                }
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
