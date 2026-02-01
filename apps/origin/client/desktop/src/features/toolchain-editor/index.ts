/**
 * Toolchain Editor Feature
 *
 * Main entry point for the toolchain editor feature.
 * Provides unified configuration for execution providers, custom toolchains,
 * MCP servers, and ChatGPT integration.
 */

// Main view
export { ToolchainEditorView } from './components';

// Individual tabs (for custom layouts)
export {
  IntegrationsTab,
  LiteLLMTab,
  ProvidersTab,
  ToolchainsTab,
  MCPServersTab,
  ChatGPTBridgeTab,
} from './components';

// Types
export type {
  // Capabilities
  ExecutionCapabilities,
  // Providers
  ProviderCategory,
  ProviderPhase,
  CostModel,
  ConfigField,
  ExecutionProviderDefinition,
  ProviderStatus,
  ProviderStats,
  ProviderMatch,
  HealthCheckResult,
  // Manifest
  ToolchainManifest,
  TaskSpec,
  RuntimeConfig,
  GateSpec,
  ContextSpec,
  // Custom Toolchains
  LLMProvider,
  CustomToolchain,
  ToolchainRouting,
  ToolchainTemplate,
  // MCP
  MCPTransport,
  MCPAuthType,
  MCPServerStatus,
  MCPServerSource,
  MCPServerConfig,
  MCPAuth,
  MCPCapabilities,
  MCPToolDefinition,
  MCPResourceDefinition,
  MCPPromptDefinition,
  MCPServerPreset,
  MCPTestResult,
  // ChatGPT
  ChatGPTBridgeConfig,
  ChatGPTApp,
  ExportedToolchain,
  ChatGPTSyncPreferences,
  ChatGPTConnection,
  // UI State
  ToolchainEditorTab,
  ToolchainEditorState,
  // Storage
  ToolchainEditorStorage,
} from './types';

// Type constants
export { DEFAULT_CAPABILITIES, TAB_LABELS, TAB_ICONS, DEFAULT_STORAGE } from './types';

// Definitions
export {
  // Providers
  allProviders,
  providerRegistry,
  providersByPhase,
  providersByCategory,
  getProvider,
  getProvidersByPhase,
  PROVIDER_CATEGORY_LABELS,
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
  // MCP Presets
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
  // Templates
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
  // LiteLLM
  type LiteLLMModel,
  type LiteLLMProvider,
  allLiteLLMProviders,
  litellmProviderRegistry,
  getLiteLLMProvider,
  allLiteLLMModels,
  litellmModelRegistry,
  getLiteLLMModel,
  getModelsForProvider,
  estimateCost,
  modelsByCapability,
  recommendedModels,
  // Individual LLM providers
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
} from './definitions';

// Storage
export { toolchainStorage, useToolchainStorage } from './storage';
