# Toolchain Editor Page - Refactoring Plan

## Executive Summary

Refactor the existing Settings & Integrations page into a unified **Toolchain Editor** that serves as the UI layer for the **Execution Everywhere** architecture. This enables users to:

1. Manage existing integrations (current functionality)
2. Configure **Execution Providers** (Local, E2B, Modal, MCP, Ray, Dagster...)
3. Build custom toolchains that generate portable **ToolchainManifest** specs
4. Seamlessly bridge with ChatGPT workflows via OpenAI's Apps SDK

This positions Cyntra as a "toolchain orchestration hub" where the UI configures the kernel's provider registry.

---

## Alignment with Execution Everywhere

This plan is the **frontend complement** to `docs/architecture/execution-everywhere.md`:

| Layer | Document | Responsibility |
|-------|----------|----------------|
| Backend | execution-everywhere.md | `ExecutionProvider` interface, routing, ledger events |
| Frontend | This plan | UI for configuring providers, manifests, MCP servers |

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Desktop App: Toolchain Editor (this plan)                              │
│  ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐ │
│  │Integrations│ │ Execution │ │  Custom   │ │    MCP    │ │  ChatGPT  │ │
│  │   Tab     │ │ Providers │ │ Toolchains│ │  Servers  │ │  Bridge   │ │
│  └─────┬─────┘ └─────┬─────┘ └─────┬─────┘ └─────┬─────┘ └─────┬─────┘ │
└────────┼─────────────┼─────────────┼─────────────┼─────────────┼───────┘
         │             │             │             │             │
         ▼             ▼             ▼             ▼             ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Kernel: Execution Everywhere (execution-everywhere.md)                 │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                    ExecutionProvider Registry                    │   │
│  │  ┌───────┐ ┌───────┐ ┌───────┐ ┌───────┐ ┌───────┐ ┌─────────┐ │   │
│  │  │ Local │ │  E2B  │ │ Modal │ │  MCP  │ │  Ray  │ │ ChatGPT │ │   │
│  │  └───────┘ └───────┘ └───────┘ └───────┘ └───────┘ └─────────┘ │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                    │                                    │
│  ┌─────────────────────────────────▼───────────────────────────────┐   │
│  │                         Router Engine                            │   │
│  │            (capability matching, fallback, cost estimation)      │   │
│  └─────────────────────────────────┬───────────────────────────────┘   │
│                                    │                                    │
│  ┌─────────────────────────────────▼───────────────────────────────┐   │
│  │                         Ledger Writer                            │   │
│  │                  (JSONL, ClickHouse, WebSocket)                  │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Restructure UI Architecture

### 1.1 Create New Feature Structure

**New directory:** `apps/desktop/src/features/toolchain-editor/`

```
toolchain-editor/
├── components/
│   ├── ToolchainEditorView.tsx        # Main container with tabs
│   ├── IntegrationsTab.tsx            # Migrated from integrations
│   ├── ExecutionProvidersTab.tsx      # NEW: Configure E2B, Modal, Ray...
│   ├── CustomToolchainsTab.tsx        # Build custom toolchains → manifests
│   ├── MCPServersTab.tsx              # Manage MCP servers
│   ├── ChatGPTBridgeTab.tsx           # ChatGPT integration
│   ├── ProviderCard.tsx               # Visual card for providers
│   ├── ToolchainCard.tsx              # Visual card for toolchains
│   ├── ToolchainModal.tsx             # Edit/create modal
│   ├── ManifestPreview.tsx            # Show generated YAML manifest
│   ├── CapabilitySelector.tsx         # Select required capabilities
│   ├── RoutingRuleBuilder.tsx         # Visual routing rule editor
│   ├── MCPServerForm.tsx              # MCP server configuration
│   └── index.ts
├── definitions/
│   ├── provider-definitions.ts        # ExecutionProvider UI definitions
│   ├── toolchain-templates.ts         # Pre-built manifest templates
│   ├── mcp-presets.ts                 # Common MCP server configs
│   └── index.ts
├── context/
│   ├── ToolchainContext.tsx           # State management
│   ├── ProviderRegistryContext.tsx    # Provider status/health
│   ├── MCPRegistryContext.tsx         # MCP server registry
│   └── ChatGPTBridgeContext.tsx       # ChatGPT connection state
├── hooks/
│   ├── useToolchain.ts                # Single toolchain operations
│   ├── useProvider.ts                 # Provider health/status
│   ├── useMCPServer.ts                # MCP server management
│   ├── useChatGPTBridge.ts            # ChatGPT sync operations
│   ├── useManifestGenerator.ts        # Generate ToolchainManifest
│   └── useCapabilityMatcher.ts        # Match requirements to providers
├── types.ts                           # Type definitions (aligned with kernel)
├── manifest-generator.ts              # Generate YAML manifests
├── storage.ts                         # Persistence layer
├── ipc.ts                             # Tauri IPC calls
└── index.ts
```

### 1.2 New Tab Navigation

```typescript
type ToolchainEditorTab =
  | 'integrations'        // Existing functionality (API keys, etc.)
  | 'providers'           // NEW: Execution providers (E2B, Modal, Ray...)
  | 'toolchains'          // Custom toolchain builder → manifests
  | 'mcp-servers'         // MCP server management
  | 'chatgpt-bridge';     // ChatGPT workflow sync

interface ToolchainEditorState {
  activeTab: ToolchainEditorTab;
  searchQuery: string;
  filterCategory: string | null;
}
```

### 1.3 Migrate Existing Integrations

- Keep all 40+ integrations definitions from `definitions/*.ts`
- Wrap existing `IntegrationsView` as `IntegrationsTab`
- Preserve secure storage, connection testers, context providers
- Add "Use as Provider" action for AI provider integrations

---

## Phase 2: Execution Providers Tab (NEW)

This tab exposes the `ExecutionProvider` registry from execution-everywhere.md.

### 2.1 Provider Definitions (UI)

```typescript
// Mirrors kernel/src/cyntra/providers/capabilities.py
interface ExecutionCapabilities {
  gpu: boolean;
  gpuTypes: string[];  // ["A100", "H100"]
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

interface ExecutionProviderDefinition {
  id: string;  // "local", "e2b", "modal", "ray", "dagster", "chatgpt"
  name: string;
  description: string;
  icon: string;
  category: 'local' | 'sandbox' | 'serverless' | 'orchestrator' | 'agent';

  // Capabilities this provider offers
  capabilities: ExecutionCapabilities;

  // Configuration fields
  configFields: ConfigField[];

  // Cost model
  costModel: 'free' | 'per_second' | 'per_request' | 'self_hosted';

  // Documentation
  docsUrl: string;

  // Phase (from execution-everywhere roadmap)
  phase: 1 | 2 | 3;
}
```

### 2.2 Provider Registry UI

```typescript
// Provider definitions aligned with execution-everywhere.md
const providerDefinitions: ExecutionProviderDefinition[] = [
  // Phase 1: MVP
  {
    id: 'local',
    name: 'Local Workcell',
    description: 'Git worktree execution on local machine',
    category: 'local',
    capabilities: {
      gpu: false,  // Host GPU if available
      networkEgress: true,
      persistentVolume: true,
      secretsInjection: true,
      maxRuntimeMinutes: null,  // Unlimited
    },
    configFields: [
      { key: 'workcellsPath', type: 'path', label: 'Workcells Directory' },
      { key: 'archivesPath', type: 'path', label: 'Archives Directory' },
    ],
    costModel: 'free',
    phase: 1,
  },
  {
    id: 'e2b',
    name: 'E2B Sandbox',
    description: 'Isolated VM sandbox for untrusted code execution',
    category: 'sandbox',
    capabilities: {
      gpu: false,
      networkEgress: true,
      filesystemSnapshot: true,
      maxRuntimeMinutes: 1440,  // 24hr Pro
      secretsInjection: true,
    },
    configFields: [
      { key: 'apiKey', type: 'password', label: 'API Key', envVar: 'E2B_API_KEY' },
      { key: 'defaultTemplate', type: 'select', label: 'Default Template', options: ['base', 'python', 'node'] },
    ],
    costModel: 'per_second',
    docsUrl: 'https://e2b.dev/docs',
    phase: 1,
  },
  {
    id: 'modal',
    name: 'Modal Serverless',
    description: 'Serverless GPU/CPU functions with auto-scaling',
    category: 'serverless',
    capabilities: {
      gpu: true,
      gpuTypes: ['A100', 'H100', 'T4'],
      networkEgress: true,
      persistentVolume: true,
      secretsInjection: true,
      maxRuntimeMinutes: 60,
    },
    configFields: [
      { key: 'tokenId', type: 'text', label: 'Token ID', envVar: 'MODAL_TOKEN_ID' },
      { key: 'tokenSecret', type: 'password', label: 'Token Secret', envVar: 'MODAL_TOKEN_SECRET' },
      { key: 'defaultGpu', type: 'select', label: 'Default GPU', options: ['none', 'T4', 'A100', 'H100'] },
    ],
    costModel: 'per_second',
    docsUrl: 'https://modal.com/docs',
    phase: 1,
  },
  {
    id: 'mcp',
    name: 'MCP Tool Servers',
    description: 'Model Context Protocol tool server integration',
    category: 'agent',
    capabilities: {
      mcpSupport: true,
      networkEgress: true,
    },
    configFields: [],  // Configured in MCP Servers tab
    costModel: 'per_request',
    docsUrl: 'https://modelcontextprotocol.io',
    phase: 1,
  },

  // Phase 2: Orchestrators
  {
    id: 'ray',
    name: 'Ray Cluster',
    description: 'Distributed compute with Jobs API',
    category: 'orchestrator',
    capabilities: {
      gpu: true,
      gpuTypes: ['varies'],
      persistentVolume: true,
      maxCpuCores: null,  // Cluster-dependent
    },
    configFields: [
      { key: 'dashboardUrl', type: 'text', label: 'Ray Dashboard URL' },
      { key: 'authToken', type: 'password', label: 'Auth Token' },
    ],
    costModel: 'self_hosted',
    docsUrl: 'https://docs.ray.io',
    phase: 2,
  },
  {
    id: 'dagster',
    name: 'Dagster',
    description: 'Data orchestrator with sensors and assets',
    category: 'orchestrator',
    capabilities: {
      persistentVolume: true,
    },
    configFields: [
      { key: 'graphqlUrl', type: 'text', label: 'GraphQL Endpoint' },
      { key: 'authToken', type: 'password', label: 'Auth Token' },
    ],
    costModel: 'self_hosted',
    docsUrl: 'https://docs.dagster.io',
    phase: 2,
  },
  {
    id: 'airflow',
    name: 'Apache Airflow',
    description: 'DAG orchestrator with REST API v2',
    category: 'orchestrator',
    configFields: [
      { key: 'apiUrl', type: 'text', label: 'API URL' },
      { key: 'authToken', type: 'password', label: 'API Token' },
    ],
    costModel: 'self_hosted',
    phase: 2,
  },

  // Phase 3: Agents
  {
    id: 'devin',
    name: 'Devin',
    description: 'Autonomous AI engineer for complex tasks',
    category: 'agent',
    capabilities: {
      gpu: true,
      networkEgress: true,
      maxRuntimeMinutes: 480,  // 8hr sessions
    },
    configFields: [
      { key: 'apiKey', type: 'password', label: 'API Key', envVar: 'DEVIN_API_KEY' },
    ],
    costModel: 'per_request',
    docsUrl: 'https://devin.ai/agents101',
    phase: 3,
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT Apps',
    description: 'OpenAI Apps SDK integration',
    category: 'agent',
    capabilities: {
      mcpSupport: true,
      networkEgress: true,
    },
    configFields: [
      { key: 'apiKey', type: 'password', label: 'OpenAI API Key', envVar: 'OPENAI_API_KEY' },
    ],
    costModel: 'per_request',
    docsUrl: 'https://developers.openai.com/apps-sdk',
    phase: 3,
  },
];
```

### 2.3 Provider Status Dashboard

```typescript
interface ProviderStatus {
  providerId: string;
  enabled: boolean;
  healthy: boolean;
  lastHealthCheck: string | null;
  error: string | null;

  // Usage stats (from ledger)
  stats: {
    totalRuns: number;
    successRate: number;
    avgDurationMs: number;
    totalCostUsd: number;
  };
}
```

### 2.4 Provider Configuration UI

```
┌─────────────────────────────────────────────────────────────────┐
│  Execution Providers                                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Phase 1 (Active)                                               │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌────────────┐ │
│  │ ✓ Local     │ │ ✓ E2B       │ │ ○ Modal     │ │ ✓ MCP      │ │
│  │ Workcell    │ │ Sandbox     │ │ Serverless  │ │ Tools      │ │
│  │             │ │             │ │             │ │            │ │
│  │ [Configure] │ │ [Configure] │ │ [Enable]    │ │ [→ Tab]    │ │
│  └─────────────┘ └─────────────┘ └─────────────┘ └────────────┘ │
│                                                                  │
│  Phase 2 (Orchestrators)                                        │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐               │
│  │ ○ Ray       │ │ ○ Dagster   │ │ ○ Airflow   │               │
│  │ Cluster     │ │ Pipelines   │ │ DAGs        │               │
│  │ Coming Soon │ │ Coming Soon │ │ Coming Soon │               │
│  └─────────────┘ └─────────────┘ └─────────────┘               │
│                                                                  │
│  Phase 3 (Agents)                                               │
│  ┌─────────────┐ ┌─────────────┐                               │
│  │ ○ Devin     │ │ ○ ChatGPT   │                               │
│  │ AI Engineer │ │ Apps        │                               │
│  │ Coming Soon │ │ [→ Bridge]  │                               │
│  └─────────────┘ └─────────────┘                               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 3: Custom Toolchain Builder → Manifest Generator

The key change: Custom toolchains now generate **ToolchainManifest** YAML that the kernel's router can execute on any provider.

### 3.1 Aligned Type Definitions

```typescript
// Mirrors kernel/src/cyntra/manifests/schema.py from execution-everywhere.md

interface ToolchainManifest {
  schemaVersion: '2.0.0';
  manifestId: string;

  // What toolchain to use
  toolchain: string;  // "claude", "codex", "crush", or custom

  // Force specific provider (optional)
  providerHint?: string;  // "e2b", "modal", "local"

  // Task definition
  task: TaskSpec;

  // Capability requirements (for routing)
  requirements: ExecutionCapabilities;

  // Runtime configuration
  runtime: RuntimeConfig;

  // Quality gates
  gates: GateSpec[];

  // Context injection
  context?: ContextSpec;
}

interface TaskSpec {
  issueId: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];

  // Code context
  repoUrl?: string;
  branch: string;
  contextFiles: string[];
  forbiddenPaths: string[];

  // Job type
  jobType: 'code' | 'fab-world' | 'data' | 'custom';
  entrypoint?: string;
}

interface RuntimeConfig {
  model?: string;
  promptGenomeId?: string;
  sampling: {
    temperature: number;
    topP?: number;
  };
  timeout: string;  // ISO 8601 duration: "PT30M"
  maxTokens?: number;
  maxRetries: number;
  envVars: Record<string, string>;
  secrets: string[];  // Secret names to inject
  image?: string;
}

interface GateSpec {
  name: string;
  command: string;
  blocking: boolean;
  timeout: string;
}

interface ContextSpec {
  memoryContext?: Record<string, unknown>;
  strategy?: Record<string, unknown>;
  planner?: Record<string, unknown>;
  control?: Record<string, unknown>;
}
```

### 3.2 UI Form → Manifest Mapping

```typescript
// User-friendly form that generates ToolchainManifest
interface ToolchainBuilderForm {
  // Basic info
  name: string;
  description: string;
  icon: string;

  // LLM Provider selection
  llmProvider: 'anthropic' | 'openai' | 'local' | 'none';
  model?: string;

  // Execution provider preference
  preferredProvider?: string;  // Maps to providerHint

  // Capability requirements (shown as checkboxes)
  requireGpu: boolean;
  requireGpuType?: string;
  requirePersistentVolume: boolean;
  requireNetworkEgress: boolean;
  requireMcp: boolean;

  // MCP servers to include
  mcpServers: string[];

  // Routing rules
  routing: {
    matchTags: string[];
    matchRiskLevels: string[];
    matchSizeLabels: string[];
    priority: number;
    fallbackChain: string[];
  };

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
}

// Generate manifest from form
function generateManifest(form: ToolchainBuilderForm, task: TaskSpec): ToolchainManifest {
  return {
    schemaVersion: '2.0.0',
    manifestId: crypto.randomUUID(),
    toolchain: form.llmProvider === 'none' ? 'mcp-only' : form.llmProvider,
    providerHint: form.preferredProvider,
    task,
    requirements: {
      gpu: form.requireGpu,
      gpuTypes: form.requireGpuType ? [form.requireGpuType] : [],
      persistentVolume: form.requirePersistentVolume,
      networkEgress: form.requireNetworkEgress,
      mcpSupport: form.requireMcp || form.mcpServers.length > 0,
    },
    runtime: {
      model: form.model,
      sampling: { temperature: 0.7 },
      timeout: `PT${form.limits.timeoutMinutes}M`,
      maxTokens: form.limits.maxTokens,
      maxRetries: 3,
      envVars: form.envVars,
      secrets: form.secretNames,
    },
    gates: form.gates,
  };
}
```

### 3.3 Manifest Preview Component

```tsx
// ManifestPreview.tsx - Shows generated YAML
function ManifestPreview({ form }: { form: ToolchainBuilderForm }) {
  const manifest = useMemo(() => generateManifest(form, mockTask), [form]);
  const yaml = useMemo(() => YAML.stringify(manifest), [manifest]);

  return (
    <div className="manifest-preview">
      <h3>Generated Manifest</h3>
      <pre><code className="language-yaml">{yaml}</code></pre>
      <div className="actions">
        <button onClick={() => copyToClipboard(yaml)}>Copy YAML</button>
        <button onClick={() => downloadFile('manifest.yaml', yaml)}>Download</button>
      </div>
    </div>
  );
}
```

### 3.4 Capability-Based Provider Matching

```tsx
// CapabilityMatcher.tsx - Shows which providers can run this toolchain
function CapabilityMatcher({ requirements }: { requirements: ExecutionCapabilities }) {
  const { providers } = useProviderRegistry();

  const matches = useMemo(() => {
    return providers
      .filter(p => p.enabled)
      .map(p => ({
        provider: p,
        matches: matchesRequirements(p.capabilities, requirements),
        missingCapabilities: getMissingCapabilities(p.capabilities, requirements),
      }))
      .sort((a, b) => (b.matches ? 1 : 0) - (a.matches ? 1 : 0));
  }, [providers, requirements]);

  return (
    <div className="capability-matcher">
      <h4>Compatible Providers</h4>
      {matches.map(({ provider, matches, missingCapabilities }) => (
        <div key={provider.id} className={matches ? 'compatible' : 'incompatible'}>
          <span>{provider.name}</span>
          {matches ? (
            <span className="badge success">✓ Compatible</span>
          ) : (
            <span className="badge warning">
              Missing: {missingCapabilities.join(', ')}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
```

### 3.5 Toolchain Templates (Manifests)

Pre-built manifest templates users can customize:

```typescript
const toolchainTemplates: Partial<ToolchainManifest>[] = [
  {
    toolchain: 'claude',
    providerHint: 'local',
    requirements: {
      networkEgress: true,
      mcpSupport: true,
    },
    runtime: {
      model: 'claude-opus-4-5-20251101',
      timeout: 'PT30M',
      maxTokens: 100000,
    },
    gates: [
      { name: 'pytest', command: 'pytest -v', blocking: true, timeout: 'PT5M' },
      { name: 'mypy', command: 'mypy .', blocking: true, timeout: 'PT5M' },
    ],
    // Template metadata
    _template: {
      id: 'code-assistant',
      name: 'Code Assistant',
      description: 'Full-stack development with Claude + quality gates',
      icon: '💻',
    },
  },
  {
    toolchain: 'openai',
    providerHint: 'modal',
    requirements: {
      gpu: true,
      gpuTypes: ['A100'],
      networkEgress: true,
    },
    runtime: {
      model: 'gpt-4o',
      timeout: 'PT60M',
    },
    _template: {
      id: 'gpu-inference',
      name: 'GPU Inference Pipeline',
      description: 'Run ML inference on Modal with GPU',
      icon: '🚀',
    },
  },
  {
    toolchain: 'claude',
    providerHint: 'e2b',
    requirements: {
      filesystemSnapshot: true,
      networkEgress: true,
    },
    runtime: {
      timeout: 'PT15M',
    },
    _template: {
      id: 'sandbox-eval',
      name: 'Sandboxed Evaluation',
      description: 'Run untrusted code in E2B sandbox',
      icon: '🔒',
    },
  },
  {
    toolchain: 'mcp-only',
    requirements: {
      mcpSupport: true,
    },
    runtime: {
      timeout: 'PT120M',
    },
    _template: {
      id: 'fab-pipeline',
      name: '3D Asset Pipeline',
      description: 'Deterministic 3D generation with Blender + Godot MCP',
      icon: '🎨',
    },
  },
];
```

---

## Phase 4: MCP Server Registry

### 4.1 MCP Server Definition

Aligned with `MCPToolServerProvider` from execution-everywhere.md:

```typescript
interface MCPServerConfig {
  id: string;
  name: string;
  description: string;

  // Transport (matches kernel)
  transport: 'stdio' | 'http' | 'sse';
  endpoint: string;

  // OAuth 2.1 auth (per MCP spec)
  auth?: {
    type: 'none' | 'api_key' | 'oauth21' | 'bearer';
    // For api_key
    apiKeyEnvVar?: string;
    // For oauth21
    authorizationServer?: string;
    clientId?: string;
    scopes?: string[];
  };

  // Discovered capabilities (from MCP handshake)
  capabilities?: {
    tools: MCPToolDefinition[];
    resources: MCPResourceDefinition[];
    prompts: MCPPromptDefinition[];
  };

  // Health status
  status: 'connected' | 'disconnected' | 'error' | 'discovering';
  lastHealthCheck?: string;
  error?: string;

  // Source
  source: 'user' | 'preset' | 'chatgpt-imported';
}

interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  // OpenAI Apps SDK metadata
  _meta?: {
    'openai/outputTemplate'?: string;
    'openai/toolInvocation/invoking'?: string;
    'openai/toolInvocation/invoked'?: string;
  };
}
```

### 4.2 MCP Server Presets

```typescript
const mcpPresets: Partial<MCPServerConfig>[] = [
  {
    id: 'filesystem',
    name: 'Filesystem',
    description: 'Read/write files with sandboxing',
    transport: 'stdio',
    endpoint: 'npx @modelcontextprotocol/server-filesystem',
    auth: { type: 'none' },
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Repository management, issues, PRs',
    transport: 'stdio',
    endpoint: 'npx @modelcontextprotocol/server-github',
    auth: { type: 'bearer', apiKeyEnvVar: 'GITHUB_TOKEN' },
  },
  {
    id: 'postgres',
    name: 'PostgreSQL',
    description: 'Database queries and schema inspection',
    transport: 'stdio',
    endpoint: 'npx @modelcontextprotocol/server-postgres',
    auth: { type: 'none' },  // Connection string in config
  },
  {
    id: 'memory',
    name: 'Memory',
    description: 'Persistent knowledge graph',
    transport: 'stdio',
    endpoint: 'npx @modelcontextprotocol/server-memory',
  },
  {
    id: 'puppeteer',
    name: 'Puppeteer',
    description: 'Browser automation and scraping',
    transport: 'stdio',
    endpoint: 'npx @modelcontextprotocol/server-puppeteer',
  },
  {
    id: 'firecrawl',
    name: 'Firecrawl',
    description: 'Web scraping and search API',
    transport: 'http',
    endpoint: 'https://api.firecrawl.dev/mcp',
    auth: { type: 'api_key', apiKeyEnvVar: 'FIRECRAWL_API_KEY' },
  },
];
```

### 4.3 MCP Server Management UI

```
┌─────────────────────────────────────────────────────────────────┐
│  MCP Servers                                      [+ Add Server] │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Connected (3)                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ ✓ Filesystem        stdio    12 tools    [Test] [Config] │  │
│  │ ✓ GitHub            stdio     8 tools    [Test] [Config] │  │
│  │ ✓ Firecrawl         http      5 tools    [Test] [Config] │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
│  Available Presets                                              │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ ○ PostgreSQL        Database queries           [Install] │  │
│  │ ○ Memory            Knowledge graph            [Install] │  │
│  │ ○ Puppeteer         Browser automation         [Install] │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
│  Custom Server                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ Transport: [stdio ▼]                                      │  │
│  │ Endpoint:  [npx @your/mcp-server                    ]    │  │
│  │                                        [Discover Tools]   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 5: ChatGPT Bridge (as Provider)

ChatGPT integration is now a **provider** that implements the `ExecutionProvider` interface, plus additional bridge features.

### 5.1 ChatGPT as Execution Provider

```typescript
// ChatGPT apps are MCP servers, so they integrate naturally
interface ChatGPTProviderConfig {
  // Provider basics
  enabled: boolean;
  apiKey: string;

  // Apps SDK integration
  developerModeEnabled: boolean;
  connectedApps: ChatGPTApp[];

  // Export capability
  exportedToolchains: ExportedToolchain[];
}

interface ChatGPTApp {
  id: string;
  name: string;
  description: string;

  // Apps are MCP servers
  mcpEndpoint: string;
  tools: MCPToolDefinition[];

  // Import metadata
  importedAt: string;
  lastSynced: string;
}

interface ExportedToolchain {
  toolchainId: string;
  chatgptAppId: string;
  mcpServerUrl: string;  // Where Cyntra exposes the toolchain
  exportedAt: string;
  status: 'active' | 'pending_review' | 'rejected';
}
```

### 5.2 Bi-directional Integration

**Import from ChatGPT:**
1. User connects OpenAI account
2. List connected ChatGPT apps
3. Import app as MCP server in Cyntra
4. App tools become available to all toolchains

**Export to ChatGPT:**
1. User selects Cyntra toolchain to export
2. Generate MCP server manifest
3. Deploy Cyntra as ChatGPT app via Apps SDK
4. Toolchain accessible from ChatGPT conversations

**Context Sync:**
- Share conversation history
- Continue ChatGPT conversations in Cyntra
- Memory/knowledge graph sync

### 5.3 ChatGPT Bridge UI

```
┌─────────────────────────────────────────────────────────────────┐
│  ChatGPT Bridge                              [Connect Account]  │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Account: connor@example.com           Status: ✓ Connected      │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  📥 Import Apps as MCP Servers                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ ✓ Spotify         5 tools    Imported 2d ago   [Refresh] │  │
│  │ ✓ Canva           8 tools    Imported 1w ago   [Refresh] │  │
│  │ ○ Zapier          12 tools   Not imported      [Import]  │  │
│  │ ○ Notion          6 tools    Not imported      [Import]  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
│  📤 Export Toolchains to ChatGPT                                │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ ○ Code Assistant     Not exported            [Export]    │  │
│  │ ✓ Research Agent     Active                  [Manage]    │  │
│  │ ○ Fab Pipeline       Not exported            [Export]    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
│  🔄 Sync Settings                                               │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ [✓] Auto-import new ChatGPT apps                         │  │
│  │ [ ] Auto-export new toolchains                           │  │
│  │ [ ] Sync conversation context                            │  │
│  │ [ ] Share memory/knowledge graph                         │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 6: Kernel Integration

### 6.1 Config Schema (Unified)

The UI generates this config, consumed by execution-everywhere's provider registry:

```yaml
# .cyntra/config.yaml
version: "2.0.0"

# ============================================
# EXECUTION PROVIDERS (from execution-everywhere.md)
# ============================================
providers:
  local:
    enabled: true
    workcells_path: .cyntra/workcells
    archives_path: .cyntra/archives

  e2b:
    enabled: true
    api_key: ${E2B_API_KEY}
    default_template: base

  modal:
    enabled: false
    token_id: ${MODAL_TOKEN_ID}
    token_secret: ${MODAL_TOKEN_SECRET}
    default_gpu: none

  mcp:
    enabled: true
    servers:
      - filesystem
      - github
      - firecrawl

  ray:
    enabled: false
    dashboard_url: ""

  chatgpt:
    enabled: true
    api_key: ${OPENAI_API_KEY}
    imported_apps:
      - spotify
      - canva

# ============================================
# MCP SERVER REGISTRY
# ============================================
mcp_servers:
  filesystem:
    transport: stdio
    endpoint: npx @modelcontextprotocol/server-filesystem
    config:
      allowed_paths:
        - ${PROJECT_ROOT}

  github:
    transport: stdio
    endpoint: npx @modelcontextprotocol/server-github
    auth:
      type: bearer
      token_env: GITHUB_TOKEN

  firecrawl:
    transport: http
    endpoint: https://api.firecrawl.dev/mcp
    auth:
      type: api_key
      key_env: FIRECRAWL_API_KEY

# ============================================
# CUSTOM TOOLCHAINS (generate ToolchainManifest)
# ============================================
custom_toolchains:
  code-assistant:
    toolchain: claude
    provider_hint: local
    requirements:
      network_egress: true
      mcp_support: true
    runtime:
      model: claude-opus-4-5-20251101
      timeout: PT30M
      max_tokens: 100000
    gates:
      - name: pytest
        command: pytest -v
        blocking: true
      - name: mypy
        command: mypy .
        blocking: true
    routing:
      match:
        tags_any: [code, feature, bug]
      priority: 10
      fallbacks: [codex, opencode]

  research-agent:
    toolchain: openai
    provider_hint: modal
    requirements:
      gpu: true
      network_egress: true
      mcp_support: true
    runtime:
      model: gpt-4o
      timeout: PT60M
    mcp_servers:
      - firecrawl
      - memory
    routing:
      match:
        tags_any: [research, web]
      priority: 5

# ============================================
# ROUTING (from execution-everywhere.md)
# ============================================
routing:
  rules:
    # Custom toolchains have highest priority
    - match: { tags_any: [code, feature, bug] }
      use: [code-assistant]

    - match: { tags_any: [research, web] }
      use: [research-agent]

    # Fallback to built-in adapters
    - match: { dk_risk: [critical] }
      speculate: true
      parallelism: 3
      use: [codex, claude, crush]

    - match: {}
      use: [claude]

# ============================================
# LEDGER (from execution-everywhere.md)
# ============================================
ledger:
  sinks:
    - type: jsonl
      path: .cyntra/logs/events.jsonl
    - type: websocket
      channel: runs
```

### 6.2 Tauri Commands

```rust
// apps/desktop/src-tauri/src/commands/toolchain.rs

// Provider management
#[tauri::command]
async fn list_providers() -> Result<Vec<ProviderStatus>, Error>;

#[tauri::command]
async fn configure_provider(id: String, config: Value) -> Result<(), Error>;

#[tauri::command]
async fn test_provider(id: String) -> Result<HealthCheckResult, Error>;

#[tauri::command]
async fn get_provider_stats(id: String) -> Result<ProviderStats, Error>;

// Toolchain management (generates manifests)
#[tauri::command]
async fn list_custom_toolchains() -> Result<Vec<CustomToolchain>, Error>;

#[tauri::command]
async fn save_custom_toolchain(toolchain: CustomToolchain) -> Result<(), Error>;

#[tauri::command]
async fn delete_custom_toolchain(id: String) -> Result<(), Error>;

#[tauri::command]
async fn preview_manifest(toolchain: CustomToolchain) -> Result<String, Error>;  // Returns YAML

// MCP operations
#[tauri::command]
async fn list_mcp_servers() -> Result<Vec<MCPServerConfig>, Error>;

#[tauri::command]
async fn add_mcp_server(config: MCPServerConfig) -> Result<(), Error>;

#[tauri::command]
async fn discover_mcp_tools(server_id: String) -> Result<Vec<MCPToolDefinition>, Error>;

#[tauri::command]
async fn test_mcp_server(server_id: String) -> Result<MCPTestResult, Error>;

// ChatGPT bridge
#[tauri::command]
async fn connect_chatgpt(api_key: String) -> Result<ChatGPTConnection, Error>;

#[tauri::command]
async fn list_chatgpt_apps() -> Result<Vec<ChatGPTApp>, Error>;

#[tauri::command]
async fn import_chatgpt_app(app_id: String) -> Result<MCPServerConfig, Error>;

#[tauri::command]
async fn export_toolchain_to_chatgpt(toolchain_id: String) -> Result<ExportResult, Error>;

// Capability matching
#[tauri::command]
async fn match_providers_for_requirements(
    requirements: ExecutionCapabilities
) -> Result<Vec<ProviderMatch>, Error>;
```

### 6.3 IPC Layer

```typescript
// apps/desktop/src/features/toolchain-editor/ipc.ts

export const toolchainIPC = {
  // Providers
  listProviders: () => invoke<ProviderStatus[]>('list_providers'),
  configureProvider: (id: string, config: unknown) => invoke('configure_provider', { id, config }),
  testProvider: (id: string) => invoke<HealthCheckResult>('test_provider', { id }),
  getProviderStats: (id: string) => invoke<ProviderStats>('get_provider_stats', { id }),

  // Toolchains
  listCustomToolchains: () => invoke<CustomToolchain[]>('list_custom_toolchains'),
  saveCustomToolchain: (t: CustomToolchain) => invoke('save_custom_toolchain', { toolchain: t }),
  deleteCustomToolchain: (id: string) => invoke('delete_custom_toolchain', { id }),
  previewManifest: (t: CustomToolchain) => invoke<string>('preview_manifest', { toolchain: t }),

  // MCP
  listMCPServers: () => invoke<MCPServerConfig[]>('list_mcp_servers'),
  addMCPServer: (config: MCPServerConfig) => invoke('add_mcp_server', { config }),
  discoverMCPTools: (serverId: string) => invoke<MCPToolDefinition[]>('discover_mcp_tools', { serverId }),
  testMCPServer: (serverId: string) => invoke<MCPTestResult>('test_mcp_server', { serverId }),

  // ChatGPT
  connectChatGPT: (apiKey: string) => invoke<ChatGPTConnection>('connect_chatgpt', { apiKey }),
  listChatGPTApps: () => invoke<ChatGPTApp[]>('list_chatgpt_apps'),
  importChatGPTApp: (appId: string) => invoke<MCPServerConfig>('import_chatgpt_app', { appId }),
  exportToolchainToChatGPT: (id: string) => invoke<ExportResult>('export_toolchain_to_chatgpt', { id }),

  // Capability matching
  matchProvidersForRequirements: (req: ExecutionCapabilities) =>
    invoke<ProviderMatch[]>('match_providers_for_requirements', { requirements: req }),
};
```

---

## Phase 7: Implementation Order

### Sprint 1: Foundation
1. Create new `toolchain-editor` feature directory
2. Migrate existing integrations to `IntegrationsTab`
3. Set up tab navigation in `ToolchainEditorView`
4. Define TypeScript types aligned with execution-everywhere
5. Create storage layer

### Sprint 2: Execution Providers Tab
1. Build `ExecutionProvidersTab` UI
2. Implement provider definitions
3. Add provider configuration modals
4. Create health check / status dashboard
5. Wire up provider IPC commands

### Sprint 3: MCP Registry
1. Build `MCPServersTab` UI
2. Implement MCP server presets
3. Add tool discovery flow
4. Create MCP connection tester
5. Integrate with kernel's MCPToolServerProvider

### Sprint 4: Custom Toolchain Builder
1. Build `CustomToolchainsTab` UI
2. Create `ToolchainModal` with form
3. Implement `ManifestPreview` component
4. Add `CapabilityMatcher` component
5. Create toolchain templates

### Sprint 5: ChatGPT Bridge
1. Build `ChatGPTBridgeTab` UI
2. Implement OpenAI Apps SDK integration
3. Add app import flow (ChatGPT → MCP server)
4. Add toolchain export flow (Cyntra → ChatGPT app)
5. Implement context sync

### Sprint 6: Kernel Integration
1. Update config schema to v2.0.0
2. Ensure providers config feeds kernel registry
3. Wire manifest generator to kernel dispatcher
4. Add ledger event streaming to UI
5. End-to-end testing

---

## Key Files to Create/Modify

### New Files
```
apps/desktop/src/features/toolchain-editor/
├── components/ToolchainEditorView.tsx
├── components/ExecutionProvidersTab.tsx      # NEW
├── components/ProviderCard.tsx               # NEW
├── components/ProviderConfigModal.tsx        # NEW
├── components/CustomToolchainsTab.tsx
├── components/ManifestPreview.tsx            # NEW
├── components/CapabilitySelector.tsx         # NEW
├── components/CapabilityMatcher.tsx          # NEW
├── components/MCPServersTab.tsx
├── components/ChatGPTBridgeTab.tsx
├── components/ToolchainCard.tsx
├── components/ToolchainModal.tsx
├── components/RoutingRuleBuilder.tsx
├── context/ProviderRegistryContext.tsx       # NEW
├── context/ToolchainContext.tsx
├── context/MCPRegistryContext.tsx
├── context/ChatGPTBridgeContext.tsx
├── hooks/useProvider.ts                      # NEW
├── hooks/useCapabilityMatcher.ts             # NEW
├── hooks/useManifestGenerator.ts             # NEW
├── hooks/useToolchain.ts
├── hooks/useMCPServer.ts
├── hooks/useChatGPTBridge.ts
├── definitions/provider-definitions.ts       # NEW
├── definitions/toolchain-templates.ts
├── definitions/mcp-presets.ts
├── manifest-generator.ts                     # NEW
├── types.ts
├── storage.ts
├── ipc.ts
└── index.ts

apps/desktop/src-tauri/src/commands/toolchain.rs
apps/desktop/src-tauri/src/commands/providers.rs  # NEW
```

### Modified Files
```
apps/desktop/src/shell/plugins/registry.tsx   # Add toolchain-editor route
apps/desktop/src/shell/ShellApp.tsx           # Add context providers
.cyntra/config.yaml                           # Schema v2.0.0
```

### Kernel Files (from execution-everywhere.md)
```
kernel/src/cyntra/providers/                  # ExecutionProvider implementations
kernel/src/cyntra/manifests/                  # ToolchainManifest schema
kernel/src/cyntra/ledger/                     # Ledger event system
```

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| OpenAI API changes | Abstract behind interface, monitor changelog |
| MCP spec evolution | Pin to 2025-11-25 spec version |
| Provider unavailability | Fallback routing in kernel, health checks in UI |
| Credential security | Use existing secure storage, never log secrets |
| Complex UI state | React Query for server state, Zustand for UI |
| Config schema migration | Version field, migration scripts, backward compat |

---

## Success Metrics

1. **Provider adoption**: 60%+ users enable at least 2 providers
2. **Custom toolchains**: 50%+ users create at least one custom toolchain
3. **Manifest portability**: Same toolchain runs on 2+ providers without changes
4. **ChatGPT bridge**: 30%+ users connect ChatGPT account
5. **MCP servers**: Average 3+ MCP servers per project

---

## References

- **Internal**: `docs/architecture/execution-everywhere.md` - Kernel provider architecture
- [OpenAI Apps SDK Documentation](https://developers.openai.com/apps-sdk/)
- [OpenAI Apps SDK Quickstart](https://developers.openai.com/apps-sdk/quickstart/)
- [Model Context Protocol Specification 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- Current codebase: `apps/desktop/src/features/integrations/`
- Kernel adapters: `kernel/src/cyntra/adapters/`
