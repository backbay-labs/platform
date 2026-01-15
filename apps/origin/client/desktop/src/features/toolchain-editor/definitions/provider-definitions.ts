/**
 * Execution Provider Definitions
 *
 * UI definitions for all execution providers from execution-everywhere.md
 */

import type { ExecutionProviderDefinition } from '../types';

// =============================================================================
// Phase 1: MVP Providers
// =============================================================================

export const localProvider: ExecutionProviderDefinition = {
  id: 'local',
  name: 'Local Workcell',
  description: 'Git worktree execution on local machine',
  icon: '💻',
  category: 'local',
  phase: 1,
  capabilities: {
    gpu: false, // Host GPU if available
    networkEgress: true,
    persistentVolume: true,
    secretsInjection: true,
    maxRuntimeMinutes: null, // Unlimited
  },
  configFields: [
    {
      key: 'workcellsPath',
      label: 'Workcells Directory',
      type: 'path',
      default: '.cyntra/workcells',
      description: 'Directory for git worktree sandboxes',
    },
    {
      key: 'archivesPath',
      label: 'Archives Directory',
      type: 'path',
      default: '.cyntra/archives',
      description: 'Directory for archived workcell logs',
    },
  ],
  costModel: 'free',
  docsUrl: 'https://github.com/anthropics/claude-code',
};

export const e2bProvider: ExecutionProviderDefinition = {
  id: 'e2b',
  name: 'E2B Sandbox',
  description: 'Isolated VM sandbox for untrusted code execution',
  icon: '🔒',
  category: 'sandbox',
  phase: 1,
  capabilities: {
    gpu: false,
    networkEgress: true,
    filesystemSnapshot: true,
    maxRuntimeMinutes: 1440, // 24hr Pro
    secretsInjection: true,
  },
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      envVar: 'E2B_API_KEY',
      validation: { minLength: 10 },
    },
    {
      key: 'defaultTemplate',
      label: 'Default Template',
      type: 'select',
      default: 'base',
      options: [
        { value: 'base', label: 'Base' },
        { value: 'python', label: 'Python' },
        { value: 'node', label: 'Node.js' },
      ],
    },
  ],
  costModel: 'per_second',
  docsUrl: 'https://e2b.dev/docs',
};

export const modalProvider: ExecutionProviderDefinition = {
  id: 'modal',
  name: 'Modal Serverless',
  description: 'Serverless GPU/CPU functions with auto-scaling',
  icon: '🚀',
  category: 'serverless',
  phase: 1,
  capabilities: {
    gpu: true,
    gpuTypes: ['A100', 'H100', 'T4', 'L4'],
    networkEgress: true,
    persistentVolume: true,
    secretsInjection: true,
    maxRuntimeMinutes: 60,
  },
  configFields: [
    {
      key: 'tokenId',
      label: 'Token ID',
      type: 'text',
      required: true,
      envVar: 'MODAL_TOKEN_ID',
    },
    {
      key: 'tokenSecret',
      label: 'Token Secret',
      type: 'password',
      required: true,
      envVar: 'MODAL_TOKEN_SECRET',
    },
    {
      key: 'defaultGpu',
      label: 'Default GPU',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'None (CPU only)' },
        { value: 'T4', label: 'T4' },
        { value: 'L4', label: 'L4' },
        { value: 'A100', label: 'A100' },
        { value: 'H100', label: 'H100' },
      ],
    },
  ],
  costModel: 'per_second',
  docsUrl: 'https://modal.com/docs',
};

export const mcpProvider: ExecutionProviderDefinition = {
  id: 'mcp',
  name: 'MCP Tool Servers',
  description: 'Model Context Protocol tool server integration',
  icon: '🔗',
  category: 'agent',
  phase: 1,
  capabilities: {
    mcpSupport: true,
    networkEgress: true,
  },
  configFields: [], // Configured in MCP Servers tab
  costModel: 'per_request',
  docsUrl: 'https://modelcontextprotocol.io',
};

// =============================================================================
// Phase 2: Orchestrators
// =============================================================================

export const rayProvider: ExecutionProviderDefinition = {
  id: 'ray',
  name: 'Ray Cluster',
  description: 'Distributed compute with Jobs API',
  icon: '☀️',
  category: 'orchestrator',
  phase: 2,
  capabilities: {
    gpu: true,
    gpuTypes: ['varies'],
    persistentVolume: true,
    maxCpuCores: null, // Cluster-dependent
  },
  configFields: [
    {
      key: 'dashboardUrl',
      label: 'Ray Dashboard URL',
      type: 'text',
      placeholder: 'http://localhost:8265',
    },
    {
      key: 'authToken',
      label: 'Auth Token',
      type: 'password',
    },
  ],
  costModel: 'self_hosted',
  docsUrl: 'https://docs.ray.io',
};

export const dagsterProvider: ExecutionProviderDefinition = {
  id: 'dagster',
  name: 'Dagster',
  description: 'Data orchestrator with sensors and assets',
  icon: '📊',
  category: 'orchestrator',
  phase: 2,
  capabilities: {
    persistentVolume: true,
  },
  configFields: [
    {
      key: 'graphqlUrl',
      label: 'GraphQL Endpoint',
      type: 'text',
      placeholder: 'https://dagster.example.com/graphql',
    },
    {
      key: 'authToken',
      label: 'Auth Token',
      type: 'password',
    },
  ],
  costModel: 'self_hosted',
  docsUrl: 'https://docs.dagster.io',
};

export const airflowProvider: ExecutionProviderDefinition = {
  id: 'airflow',
  name: 'Apache Airflow',
  description: 'DAG orchestrator with REST API v2',
  icon: '🌪️',
  category: 'orchestrator',
  phase: 2,
  capabilities: {
    persistentVolume: true,
  },
  configFields: [
    {
      key: 'apiUrl',
      label: 'API URL',
      type: 'text',
      placeholder: 'https://airflow.example.com/api/v1',
    },
    {
      key: 'authToken',
      label: 'API Token',
      type: 'password',
    },
  ],
  costModel: 'self_hosted',
  docsUrl: 'https://airflow.apache.org/docs',
};

export const n8nProvider: ExecutionProviderDefinition = {
  id: 'n8n',
  name: 'n8n',
  description: 'Workflow automation with 400+ integrations',
  icon: '🔄',
  category: 'orchestrator',
  phase: 2,
  capabilities: {
    networkEgress: true,
  },
  configFields: [
    {
      key: 'webhookUrl',
      label: 'Webhook Base URL',
      type: 'text',
      placeholder: 'https://n8n.example.com/webhook',
    },
    {
      key: 'authHeader',
      label: 'Auth Header Value',
      type: 'password',
      description: 'Value for Authorization header',
    },
  ],
  costModel: 'self_hosted',
  docsUrl: 'https://docs.n8n.io',
};

// =============================================================================
// Phase 3: Agents
// =============================================================================

export const devinProvider: ExecutionProviderDefinition = {
  id: 'devin',
  name: 'Devin',
  description: 'Autonomous AI engineer for complex tasks',
  icon: '🤖',
  category: 'agent',
  phase: 3,
  capabilities: {
    gpu: true,
    networkEgress: true,
    maxRuntimeMinutes: 480, // 8hr sessions
  },
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      envVar: 'DEVIN_API_KEY',
    },
  ],
  costModel: 'per_request',
  docsUrl: 'https://devin.ai/agents101',
};

export const chatgptProvider: ExecutionProviderDefinition = {
  id: 'chatgpt',
  name: 'ChatGPT Apps',
  description: 'OpenAI Apps SDK integration',
  icon: '💬',
  category: 'agent',
  phase: 3,
  capabilities: {
    mcpSupport: true,
    networkEgress: true,
  },
  configFields: [
    {
      key: 'apiKey',
      label: 'OpenAI API Key',
      type: 'password',
      required: true,
      envVar: 'OPENAI_API_KEY',
    },
  ],
  costModel: 'per_request',
  docsUrl: 'https://developers.openai.com/apps-sdk',
};

export const runpodProvider: ExecutionProviderDefinition = {
  id: 'runpod',
  name: 'RunPod',
  description: 'GPU cloud for training and inference',
  icon: '🎮',
  category: 'serverless',
  phase: 2,
  capabilities: {
    gpu: true,
    gpuTypes: ['A100', 'H100', 'A40', '3090', '4090'],
    persistentVolume: true,
    networkEgress: true,
  },
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      envVar: 'RUNPOD_API_KEY',
    },
  ],
  costModel: 'per_second',
  docsUrl: 'https://docs.runpod.io',
};

// =============================================================================
// Provider Registry
// =============================================================================

export const allProviders: ExecutionProviderDefinition[] = [
  // Phase 1
  localProvider,
  e2bProvider,
  modalProvider,
  mcpProvider,
  // Phase 2
  rayProvider,
  dagsterProvider,
  airflowProvider,
  n8nProvider,
  runpodProvider,
  // Phase 3
  devinProvider,
  chatgptProvider,
];

export const providerRegistry = new Map<string, ExecutionProviderDefinition>(
  allProviders.map((p) => [p.id, p])
);

export const providersByPhase = {
  1: allProviders.filter((p) => p.phase === 1),
  2: allProviders.filter((p) => p.phase === 2),
  3: allProviders.filter((p) => p.phase === 3),
};

export const providersByCategory = {
  local: allProviders.filter((p) => p.category === 'local'),
  sandbox: allProviders.filter((p) => p.category === 'sandbox'),
  serverless: allProviders.filter((p) => p.category === 'serverless'),
  orchestrator: allProviders.filter((p) => p.category === 'orchestrator'),
  agent: allProviders.filter((p) => p.category === 'agent'),
};

export function getProvider(id: string): ExecutionProviderDefinition | undefined {
  return providerRegistry.get(id);
}

export function getProvidersByPhase(phase: 1 | 2 | 3): ExecutionProviderDefinition[] {
  return providersByPhase[phase];
}

export const CATEGORY_LABELS: Record<string, string> = {
  local: 'Local',
  sandbox: 'Sandbox',
  serverless: 'Serverless',
  orchestrator: 'Orchestrator',
  agent: 'Agent',
};

export const PHASE_LABELS: Record<number, string> = {
  1: 'Phase 1 (Active)',
  2: 'Phase 2 (Orchestrators)',
  3: 'Phase 3 (Agents)',
};
