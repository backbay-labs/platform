/**
 * Toolchain Editor - Type Definitions
 *
 * Types aligned with kernel/src/cyntra/providers/ and execution-everywhere.md
 */

// =============================================================================
// Execution Capabilities (mirrors kernel/src/cyntra/providers/capabilities.py)
// =============================================================================

export interface ExecutionCapabilities {
  gpu: boolean;
  gpuTypes: string[]; // ["A100", "H100", "T4"]
  dockerInDocker: boolean;
  networkEgress: boolean;
  persistentVolume: boolean;
  maxRuntimeMinutes: number | null;
  maxMemoryGb: number | null;
  maxCpuCores: number | null;
  secretsInjection: boolean;
  filesystemSnapshot: boolean;
  mcpSupport: boolean;
}

export const DEFAULT_CAPABILITIES: ExecutionCapabilities = {
  gpu: false,
  gpuTypes: [],
  dockerInDocker: false,
  networkEgress: true,
  persistentVolume: false,
  maxRuntimeMinutes: null,
  maxMemoryGb: null,
  maxCpuCores: null,
  secretsInjection: true,
  filesystemSnapshot: false,
  mcpSupport: false,
};

// =============================================================================
// Execution Providers
// =============================================================================

export type ProviderCategory = 'local' | 'sandbox' | 'serverless' | 'orchestrator' | 'agent';
export type ProviderPhase = 1 | 2 | 3;
export type CostModel = 'free' | 'per_second' | 'per_request' | 'self_hosted';

export interface ConfigField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'select' | 'number' | 'path' | 'toggle';
  placeholder?: string;
  description?: string;
  required?: boolean;
  default?: string | number | boolean;
  options?: { value: string; label: string }[];
  envVar?: string; // Environment variable to inject
  validation?: {
    pattern?: string;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
  };
}

export interface ExecutionProviderDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: ProviderCategory;
  phase: ProviderPhase;
  capabilities: Partial<ExecutionCapabilities>;
  configFields: ConfigField[];
  costModel: CostModel;
  docsUrl?: string;
}

export interface ProviderStatus {
  providerId: string;
  enabled: boolean;
  healthy: boolean;
  lastHealthCheck: string | null;
  error: string | null;
  config: Record<string, unknown>;
  stats: ProviderStats;
}

export interface ProviderStats {
  totalRuns: number;
  successRate: number;
  avgDurationMs: number;
  totalCostUsd: number;
}

export interface ProviderMatch {
  providerId: string;
  matches: boolean;
  missingCapabilities: string[];
  score: number;
}

export interface HealthCheckResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  details?: Record<string, unknown>;
}

// =============================================================================
// Toolchain Manifest (mirrors kernel/src/cyntra/manifests/schema.py)
// =============================================================================

export interface ToolchainManifest {
  schemaVersion: '2.0.0';
  manifestId: string;
  toolchain: string; // "claude", "codex", "openai", "mcp-only"
  providerHint?: string; // Force specific provider
  task: TaskSpec;
  requirements: Partial<ExecutionCapabilities>;
  runtime: RuntimeConfig;
  gates: GateSpec[];
  context?: ContextSpec;
}

export interface TaskSpec {
  issueId: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  repoUrl?: string;
  branch: string;
  contextFiles: string[];
  forbiddenPaths: string[];
  jobType: 'code' | 'fab-world' | 'data' | 'custom';
  entrypoint?: string;
}

export interface RuntimeConfig {
  model?: string;
  promptGenomeId?: string;
  sampling: {
    temperature: number;
    topP?: number;
  };
  timeout: string; // ISO 8601 duration: "PT30M"
  maxTokens?: number;
  maxRetries: number;
  envVars: Record<string, string>;
  secrets: string[];
  image?: string;
}

export interface GateSpec {
  name: string;
  command: string;
  blocking: boolean;
  timeout: string;
}

export interface ContextSpec {
  memoryContext?: Record<string, unknown>;
  strategy?: Record<string, unknown>;
  planner?: Record<string, unknown>;
  control?: Record<string, unknown>;
}

// =============================================================================
// Custom Toolchains
// =============================================================================

export type LLMProvider = 'anthropic' | 'openai' | 'local' | 'none';

export interface CustomToolchain {
  id: string;
  name: string;
  description: string;
  icon: string;
  version: string;

  // LLM configuration
  llmProvider: LLMProvider;
  model?: string;

  // Execution provider preference
  providerHint?: string;

  // Capability requirements
  requirements: Partial<ExecutionCapabilities>;

  // MCP servers to include
  mcpServers: string[];

  // Routing rules
  routing: ToolchainRouting;

  // Resource limits
  limits: {
    maxTokens: number;
    timeoutMinutes: number;
  };

  // Quality gates
  gates: GateSpec[];

  // Environment
  envVars: Record<string, string>;
  secretNames: string[];

  // Metadata
  createdAt: string;
  updatedAt: string;
  source: 'user' | 'template' | 'chatgpt-imported';
}

export interface ToolchainRouting {
  matchTags: string[];
  matchRiskLevels: string[];
  matchSizeLabels: string[];
  priority: number;
  fallbackChain: string[];
}

export interface ToolchainTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  toolchain: Partial<CustomToolchain>;
}

// =============================================================================
// MCP Servers
// =============================================================================

export type MCPTransport = 'stdio' | 'http' | 'sse';
export type MCPAuthType = 'none' | 'api_key' | 'oauth21' | 'bearer';
export type MCPServerStatus = 'connected' | 'disconnected' | 'error' | 'discovering';
export type MCPServerSource = 'user' | 'preset' | 'chatgpt-imported';

export interface MCPServerConfig {
  id: string;
  name: string;
  description: string;
  transport: MCPTransport;
  endpoint: string;
  auth?: MCPAuth;
  capabilities?: MCPCapabilities;
  config?: Record<string, unknown>;
  status: MCPServerStatus;
  lastHealthCheck?: string;
  error?: string;
  source: MCPServerSource;
}

export interface MCPAuth {
  type: MCPAuthType;
  apiKeyEnvVar?: string;
  authorizationServer?: string;
  clientId?: string;
  scopes?: string[];
}

export interface MCPCapabilities {
  tools: MCPToolDefinition[];
  resources: MCPResourceDefinition[];
  prompts: MCPPromptDefinition[];
}

export interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>; // JSON Schema
  _meta?: {
    'openai/outputTemplate'?: string;
    'openai/toolInvocation/invoking'?: string;
    'openai/toolInvocation/invoked'?: string;
  };
}

export interface MCPResourceDefinition {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface MCPPromptDefinition {
  name: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
}

export interface MCPServerPreset extends Omit<MCPServerConfig, 'status' | 'capabilities' | 'source'> {
  configFields?: ConfigField[];
}

export interface MCPTestResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  toolCount?: number;
  tools?: MCPToolDefinition[];
}

// =============================================================================
// ChatGPT Bridge
// =============================================================================

export interface ChatGPTBridgeConfig {
  enabled: boolean;
  apiKey?: string;
  developerModeEnabled: boolean;
  connectedApps: ChatGPTApp[];
  exportedToolchains: ExportedToolchain[];
  syncPreferences: ChatGPTSyncPreferences;
}

export interface ChatGPTApp {
  id: string;
  name: string;
  description: string;
  mcpEndpoint: string;
  tools: MCPToolDefinition[];
  importedAt: string;
  lastSynced: string;
}

export interface ExportedToolchain {
  toolchainId: string;
  chatgptAppId: string;
  mcpServerUrl: string;
  exportedAt: string;
  status: 'active' | 'pending_review' | 'rejected';
}

export interface ChatGPTSyncPreferences {
  autoImportApps: boolean;
  autoExportToolchains: boolean;
  syncConversationContext: boolean;
  shareMemoryGraph: boolean;
}

export interface ChatGPTConnection {
  connected: boolean;
  userId?: string;
  email?: string;
  error?: string;
}

// =============================================================================
// UI State
// =============================================================================

export type ToolchainEditorTab =
  | 'integrations'
  | 'llm'
  | 'providers'
  | 'toolchains'
  | 'mcp-servers'
  | 'chatgpt-bridge';

export const TAB_LABELS: Record<ToolchainEditorTab, string> = {
  integrations: 'Integrations',
  llm: 'LLM Models',
  providers: 'Providers',
  toolchains: 'Toolchains',
  'mcp-servers': 'MCP Servers',
  'chatgpt-bridge': 'ChatGPT',
};

export const TAB_ICONS: Record<ToolchainEditorTab, string> = {
  integrations: '🔌',
  llm: '🧠',
  providers: '⚡',
  toolchains: '🔧',
  'mcp-servers': '🔗',
  'chatgpt-bridge': '💬',
};

export interface ToolchainEditorState {
  activeTab: ToolchainEditorTab;
  searchQuery: string;
  filterCategory: string | null;
}

// =============================================================================
// Storage
// =============================================================================

export interface ToolchainEditorStorage {
  providers: Record<string, ProviderStatus>;
  customToolchains: Record<string, CustomToolchain>;
  mcpServers: Record<string, MCPServerConfig>;
  chatgptBridge: ChatGPTBridgeConfig;
  lastSync: string | null;
}

export const DEFAULT_STORAGE: ToolchainEditorStorage = {
  providers: {},
  customToolchains: {},
  mcpServers: {},
  chatgptBridge: {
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
  },
  lastSync: null,
};
