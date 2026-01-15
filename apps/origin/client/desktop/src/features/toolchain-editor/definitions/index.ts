/**
 * Definitions Index
 *
 * Re-exports all definition modules.
 */

// Provider definitions
export {
  allProviders,
  providerRegistry,
  providersByPhase,
  providersByCategory,
  getProvider,
  getProvidersByPhase,
  CATEGORY_LABELS as PROVIDER_CATEGORY_LABELS,
  PHASE_LABELS,
  // Individual providers
  localProvider,
  e2bProvider,
  modalProvider,
  mcpProvider,
  rayProvider,
  dagsterProvider,
  airflowProvider,
  n8nProvider,
  devinProvider,
  chatgptProvider,
  runpodProvider,
} from './provider-definitions';

// MCP presets
export {
  allPresets,
  presetRegistry,
  presetsByCategory,
  getPreset,
  PRESET_CATEGORY_LABELS,
  // Individual presets
  filesystemPreset,
  githubPreset,
  gitPreset,
  postgresPreset,
  sqlitePreset,
  memoryPreset,
  puppeteerPreset,
  firecrawlPreset,
  braveSearchPreset,
  slackPreset,
} from './mcp-presets';

// Toolchain templates
export {
  allTemplates,
  templateRegistry,
  getTemplate,
  createToolchainFromTemplate,
  // Individual templates
  codeAssistantTemplate,
  researchAgentTemplate,
  sandboxEvalTemplate,
  gpuInferenceTemplate,
  fabPipelineTemplate,
  dataPipelineTemplate,
} from './toolchain-templates';

// LiteLLM models and providers
export {
  // Types
  type LiteLLMModel,
  type LiteLLMProvider,
  // Providers
  allLiteLLMProviders,
  litellmProviderRegistry,
  getLiteLLMProvider,
  // Individual providers
  anthropicProvider,
  openaiProvider,
  googleProvider,
  mistralProvider,
  groqProvider,
  togetherProvider,
  deepseekProvider,
  azureProvider,
  bedrockProvider,
  ollamaProvider,
  // Models
  allLiteLLMModels,
  litellmModelRegistry,
  getLiteLLMModel,
  getModelsForProvider,
  // Utilities
  estimateCost,
  modelsByCapability,
  recommendedModels,
} from './litellm-models';
