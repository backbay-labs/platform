/**
 * Toolchain Templates
 *
 * Pre-built toolchain configurations users can customize.
 */

import type { ToolchainTemplate, CustomToolchain, GateSpec } from '../types';

const defaultGates: GateSpec[] = [
  { name: 'pytest', command: 'pytest -v', blocking: true, timeout: 'PT5M' },
  { name: 'mypy', command: 'mypy .', blocking: true, timeout: 'PT5M' },
  { name: 'ruff', command: 'ruff check .', blocking: false, timeout: 'PT2M' },
];

export const codeAssistantTemplate: ToolchainTemplate = {
  id: 'code-assistant',
  name: 'Code Assistant',
  description: 'Full-stack development with Claude + quality gates',
  icon: '💻',
  toolchain: {
    llmProvider: 'anthropic',
    model: 'claude-opus-4-5-20251101',
    providerHint: 'local',
    requirements: {
      networkEgress: true,
      mcpSupport: true,
    },
    mcpServers: ['filesystem', 'git'],
    routing: {
      matchTags: ['code', 'feature', 'bug', 'refactor'],
      matchRiskLevels: ['low', 'medium'],
      matchSizeLabels: ['XS', 'S', 'M'],
      priority: 10,
      fallbackChain: ['codex', 'opencode'],
    },
    limits: {
      maxTokens: 100000,
      timeoutMinutes: 30,
    },
    gates: defaultGates,
    envVars: {},
    secretNames: [],
  },
};

export const researchAgentTemplate: ToolchainTemplate = {
  id: 'research-agent',
  name: 'Research Agent',
  description: 'Web research with Firecrawl + summarization',
  icon: '🔍',
  toolchain: {
    llmProvider: 'openai',
    model: 'gpt-4o',
    providerHint: 'modal',
    requirements: {
      networkEgress: true,
      mcpSupport: true,
    },
    mcpServers: ['firecrawl', 'memory'],
    routing: {
      matchTags: ['research', 'web', 'docs'],
      matchRiskLevels: ['low'],
      matchSizeLabels: ['S', 'M'],
      priority: 5,
      fallbackChain: ['claude'],
    },
    limits: {
      maxTokens: 50000,
      timeoutMinutes: 60,
    },
    gates: [],
    envVars: {},
    secretNames: ['FIRECRAWL_API_KEY'],
  },
};

export const sandboxEvalTemplate: ToolchainTemplate = {
  id: 'sandbox-eval',
  name: 'Sandboxed Evaluation',
  description: 'Run untrusted code in E2B sandbox',
  icon: '🔒',
  toolchain: {
    llmProvider: 'anthropic',
    model: 'claude-sonnet-4-20250514',
    providerHint: 'e2b',
    requirements: {
      filesystemSnapshot: true,
      networkEgress: true,
    },
    mcpServers: [],
    routing: {
      matchTags: ['eval', 'test', 'sandbox'],
      matchRiskLevels: ['high', 'critical'],
      matchSizeLabels: ['S', 'M', 'L'],
      priority: 15,
      fallbackChain: [],
    },
    limits: {
      maxTokens: 50000,
      timeoutMinutes: 15,
    },
    gates: [
      { name: 'security-scan', command: 'bandit -r .', blocking: true, timeout: 'PT2M' },
    ],
    envVars: {},
    secretNames: ['E2B_API_KEY'],
  },
};

export const gpuInferenceTemplate: ToolchainTemplate = {
  id: 'gpu-inference',
  name: 'GPU Inference Pipeline',
  description: 'Run ML inference on Modal with GPU',
  icon: '🚀',
  toolchain: {
    llmProvider: 'openai',
    model: 'gpt-4o',
    providerHint: 'modal',
    requirements: {
      gpu: true,
      gpuTypes: ['A100'],
      networkEgress: true,
    },
    mcpServers: [],
    routing: {
      matchTags: ['ml', 'inference', 'gpu'],
      matchRiskLevels: ['low', 'medium'],
      matchSizeLabels: ['M', 'L', 'XL'],
      priority: 8,
      fallbackChain: ['runpod'],
    },
    limits: {
      maxTokens: 100000,
      timeoutMinutes: 60,
    },
    gates: [],
    envVars: {},
    secretNames: ['MODAL_TOKEN_ID', 'MODAL_TOKEN_SECRET'],
  },
};

export const fabPipelineTemplate: ToolchainTemplate = {
  id: 'fab-pipeline',
  name: '3D Asset Pipeline',
  description: 'Deterministic 3D generation with Blender + Godot MCP',
  icon: '🎨',
  toolchain: {
    llmProvider: 'none',
    providerHint: 'local',
    requirements: {
      mcpSupport: true,
      persistentVolume: true,
    },
    mcpServers: ['blender', 'godot', 'fab-critics'],
    routing: {
      matchTags: ['3d', 'asset', 'fab', 'blender', 'godot'],
      matchRiskLevels: ['low'],
      matchSizeLabels: ['M', 'L'],
      priority: 12,
      fallbackChain: [],
    },
    limits: {
      maxTokens: 0,
      timeoutMinutes: 120,
    },
    gates: [
      { name: 'fab-realism', command: 'fab-gate --config realism', blocking: true, timeout: 'PT10M' },
      { name: 'godot-validate', command: 'fab-godot --validate', blocking: true, timeout: 'PT5M' },
    ],
    envVars: {},
    secretNames: [],
  },
};

export const dataPipelineTemplate: ToolchainTemplate = {
  id: 'data-pipeline',
  name: 'Data Pipeline',
  description: 'ETL workflows with database + orchestrator',
  icon: '📊',
  toolchain: {
    llmProvider: 'anthropic',
    model: 'claude-sonnet-4-20250514',
    providerHint: undefined, // Let router decide
    requirements: {
      persistentVolume: true,
      networkEgress: true,
      mcpSupport: true,
    },
    mcpServers: ['postgres', 'sqlite'],
    routing: {
      matchTags: ['data', 'etl', 'pipeline', 'sql'],
      matchRiskLevels: ['low', 'medium'],
      matchSizeLabels: ['M', 'L'],
      priority: 7,
      fallbackChain: ['dagster', 'airflow'],
    },
    limits: {
      maxTokens: 50000,
      timeoutMinutes: 45,
    },
    gates: [
      { name: 'sql-lint', command: 'sqlfluff lint .', blocking: false, timeout: 'PT2M' },
    ],
    envVars: {},
    secretNames: [],
  },
};

// =============================================================================
// Template Registry
// =============================================================================

export const allTemplates: ToolchainTemplate[] = [
  codeAssistantTemplate,
  researchAgentTemplate,
  sandboxEvalTemplate,
  gpuInferenceTemplate,
  fabPipelineTemplate,
  dataPipelineTemplate,
];

export const templateRegistry = new Map<string, ToolchainTemplate>(
  allTemplates.map((t) => [t.id, t])
);

export function getTemplate(id: string): ToolchainTemplate | undefined {
  return templateRegistry.get(id);
}

export function createToolchainFromTemplate(
  template: ToolchainTemplate,
  overrides?: Partial<CustomToolchain>
): CustomToolchain {
  const now = new Date().toISOString();
  return {
    id: `${template.id}-${Date.now()}`,
    name: template.name,
    description: template.description,
    icon: template.icon,
    version: '1.0.0',
    source: 'template',
    createdAt: now,
    updatedAt: now,
    // Defaults
    llmProvider: 'anthropic',
    mcpServers: [],
    routing: {
      matchTags: [],
      matchRiskLevels: [],
      matchSizeLabels: [],
      priority: 5,
      fallbackChain: [],
    },
    limits: {
      maxTokens: 50000,
      timeoutMinutes: 30,
    },
    gates: [],
    envVars: {},
    secretNames: [],
    requirements: {},
    // Apply template
    ...template.toolchain,
    // Apply overrides
    ...overrides,
  };
}
