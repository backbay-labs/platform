/**
 * LiteLLM Model Definitions
 *
 * Comprehensive registry of LLM providers and models supported via LiteLLM.
 * See: https://docs.litellm.ai/docs/providers
 */

export interface LiteLLMModel {
  id: string; // LiteLLM format: "provider/model" or just "model"
  name: string;
  provider: string;
  contextWindow: number;
  maxOutputTokens?: number;
  inputCostPer1k: number; // USD per 1K input tokens
  outputCostPer1k: number; // USD per 1K output tokens
  supportsFunctions: boolean;
  supportsVision: boolean;
  supportsStreaming: boolean;
}

export interface LiteLLMProvider {
  id: string;
  name: string;
  description: string;
  icon: string;
  authType: 'api_key' | 'oauth' | 'none';
  envVar?: string;
  docsUrl: string;
  models: LiteLLMModel[];
}

// =============================================================================
// Anthropic Models
// =============================================================================

const anthropicModels: LiteLLMModel[] = [
  {
    id: 'claude-opus-4-5-20251101',
    name: 'Claude Opus 4.5',
    provider: 'anthropic',
    contextWindow: 200000,
    maxOutputTokens: 32000,
    inputCostPer1k: 0.015,
    outputCostPer1k: 0.075,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'claude-sonnet-4-20250514',
    name: 'Claude Sonnet 4',
    provider: 'anthropic',
    contextWindow: 200000,
    maxOutputTokens: 16000,
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.015,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'claude-3-5-haiku-20241022',
    name: 'Claude 3.5 Haiku',
    provider: 'anthropic',
    contextWindow: 200000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.0008,
    outputCostPer1k: 0.004,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
];

export const anthropicProvider: LiteLLMProvider = {
  id: 'anthropic',
  name: 'Anthropic',
  description: 'Claude models - best for complex reasoning and coding',
  icon: '🧠',
  authType: 'api_key',
  envVar: 'ANTHROPIC_API_KEY',
  docsUrl: 'https://docs.anthropic.com',
  models: anthropicModels,
};

// =============================================================================
// OpenAI Models
// =============================================================================

const openaiModels: LiteLLMModel[] = [
  {
    id: 'gpt-4o',
    name: 'GPT-4o',
    provider: 'openai',
    contextWindow: 128000,
    maxOutputTokens: 16384,
    inputCostPer1k: 0.0025,
    outputCostPer1k: 0.01,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'gpt-4o-mini',
    name: 'GPT-4o Mini',
    provider: 'openai',
    contextWindow: 128000,
    maxOutputTokens: 16384,
    inputCostPer1k: 0.00015,
    outputCostPer1k: 0.0006,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'o1',
    name: 'O1',
    provider: 'openai',
    contextWindow: 200000,
    maxOutputTokens: 100000,
    inputCostPer1k: 0.015,
    outputCostPer1k: 0.06,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'o1-mini',
    name: 'O1 Mini',
    provider: 'openai',
    contextWindow: 128000,
    maxOutputTokens: 65536,
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.012,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'o3-mini',
    name: 'O3 Mini',
    provider: 'openai',
    contextWindow: 200000,
    maxOutputTokens: 100000,
    inputCostPer1k: 0.00115,
    outputCostPer1k: 0.0044,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
];

export const openaiProvider: LiteLLMProvider = {
  id: 'openai',
  name: 'OpenAI',
  description: 'GPT and O-series models',
  icon: '🤖',
  authType: 'api_key',
  envVar: 'OPENAI_API_KEY',
  docsUrl: 'https://platform.openai.com/docs',
  models: openaiModels,
};

// =============================================================================
// Google Models
// =============================================================================

const googleModels: LiteLLMModel[] = [
  {
    id: 'gemini/gemini-2.0-flash',
    name: 'Gemini 2.0 Flash',
    provider: 'google',
    contextWindow: 1000000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.000075,
    outputCostPer1k: 0.0003,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'gemini/gemini-1.5-pro',
    name: 'Gemini 1.5 Pro',
    provider: 'google',
    contextWindow: 2000000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.00125,
    outputCostPer1k: 0.005,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'gemini/gemini-1.5-flash',
    name: 'Gemini 1.5 Flash',
    provider: 'google',
    contextWindow: 1000000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.000075,
    outputCostPer1k: 0.0003,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
];

export const googleProvider: LiteLLMProvider = {
  id: 'google',
  name: 'Google AI',
  description: 'Gemini models with massive context windows',
  icon: '🔷',
  authType: 'api_key',
  envVar: 'GEMINI_API_KEY',
  docsUrl: 'https://ai.google.dev/docs',
  models: googleModels,
};

// =============================================================================
// Mistral Models
// =============================================================================

const mistralModels: LiteLLMModel[] = [
  {
    id: 'mistral/mistral-large-latest',
    name: 'Mistral Large',
    provider: 'mistral',
    contextWindow: 128000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.002,
    outputCostPer1k: 0.006,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'mistral/codestral-latest',
    name: 'Codestral',
    provider: 'mistral',
    contextWindow: 32000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.0003,
    outputCostPer1k: 0.0009,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'mistral/mistral-small-latest',
    name: 'Mistral Small',
    provider: 'mistral',
    contextWindow: 32000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.0002,
    outputCostPer1k: 0.0006,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
];

export const mistralProvider: LiteLLMProvider = {
  id: 'mistral',
  name: 'Mistral AI',
  description: 'European AI models, great for code',
  icon: '🌀',
  authType: 'api_key',
  envVar: 'MISTRAL_API_KEY',
  docsUrl: 'https://docs.mistral.ai',
  models: mistralModels,
};

// =============================================================================
// Groq Models (Fast Inference)
// =============================================================================

const groqModels: LiteLLMModel[] = [
  {
    id: 'groq/llama-3.3-70b-versatile',
    name: 'Llama 3.3 70B',
    provider: 'groq',
    contextWindow: 128000,
    maxOutputTokens: 32768,
    inputCostPer1k: 0.00059,
    outputCostPer1k: 0.00079,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'groq/llama-3.1-8b-instant',
    name: 'Llama 3.1 8B Instant',
    provider: 'groq',
    contextWindow: 128000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.00005,
    outputCostPer1k: 0.00008,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'groq/mixtral-8x7b-32768',
    name: 'Mixtral 8x7B',
    provider: 'groq',
    contextWindow: 32768,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.00024,
    outputCostPer1k: 0.00024,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
];

export const groqProvider: LiteLLMProvider = {
  id: 'groq',
  name: 'Groq',
  description: 'Ultra-fast inference on LPU hardware',
  icon: '⚡',
  authType: 'api_key',
  envVar: 'GROQ_API_KEY',
  docsUrl: 'https://console.groq.com/docs',
  models: groqModels,
};

// =============================================================================
// Together AI Models
// =============================================================================

const togetherModels: LiteLLMModel[] = [
  {
    id: 'together_ai/meta-llama/Llama-3.3-70B-Instruct-Turbo',
    name: 'Llama 3.3 70B Turbo',
    provider: 'together',
    contextWindow: 128000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.00088,
    outputCostPer1k: 0.00088,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'together_ai/deepseek-ai/DeepSeek-R1',
    name: 'DeepSeek R1',
    provider: 'together',
    contextWindow: 128000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.007,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'together_ai/Qwen/Qwen2.5-Coder-32B-Instruct',
    name: 'Qwen 2.5 Coder 32B',
    provider: 'together',
    contextWindow: 32768,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.0008,
    outputCostPer1k: 0.0008,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
];

export const togetherProvider: LiteLLMProvider = {
  id: 'together',
  name: 'Together AI',
  description: 'Open-source models at scale',
  icon: '🤝',
  authType: 'api_key',
  envVar: 'TOGETHER_API_KEY',
  docsUrl: 'https://docs.together.ai',
  models: togetherModels,
};

// =============================================================================
// DeepSeek Models
// =============================================================================

const deepseekModels: LiteLLMModel[] = [
  {
    id: 'deepseek/deepseek-chat',
    name: 'DeepSeek Chat',
    provider: 'deepseek',
    contextWindow: 64000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.00014,
    outputCostPer1k: 0.00028,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'deepseek/deepseek-reasoner',
    name: 'DeepSeek Reasoner (R1)',
    provider: 'deepseek',
    contextWindow: 64000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.00055,
    outputCostPer1k: 0.00219,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
];

export const deepseekProvider: LiteLLMProvider = {
  id: 'deepseek',
  name: 'DeepSeek',
  description: 'Cost-effective reasoning models',
  icon: '🔍',
  authType: 'api_key',
  envVar: 'DEEPSEEK_API_KEY',
  docsUrl: 'https://platform.deepseek.com/docs',
  models: deepseekModels,
};

// =============================================================================
// Azure OpenAI
// =============================================================================

const azureModels: LiteLLMModel[] = [
  {
    id: 'azure/gpt-4o',
    name: 'Azure GPT-4o',
    provider: 'azure',
    contextWindow: 128000,
    maxOutputTokens: 16384,
    inputCostPer1k: 0.0025,
    outputCostPer1k: 0.01,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'azure/gpt-4-turbo',
    name: 'Azure GPT-4 Turbo',
    provider: 'azure',
    contextWindow: 128000,
    maxOutputTokens: 4096,
    inputCostPer1k: 0.01,
    outputCostPer1k: 0.03,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
];

export const azureProvider: LiteLLMProvider = {
  id: 'azure',
  name: 'Azure OpenAI',
  description: 'Enterprise-grade OpenAI models',
  icon: '☁️',
  authType: 'api_key',
  envVar: 'AZURE_API_KEY',
  docsUrl: 'https://learn.microsoft.com/azure/ai-services/openai/',
  models: azureModels,
};

// =============================================================================
// AWS Bedrock
// =============================================================================

const bedrockModels: LiteLLMModel[] = [
  {
    id: 'bedrock/anthropic.claude-3-5-sonnet-20241022-v2:0',
    name: 'Claude 3.5 Sonnet (Bedrock)',
    provider: 'bedrock',
    contextWindow: 200000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.015,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
  {
    id: 'bedrock/amazon.nova-pro-v1:0',
    name: 'Amazon Nova Pro',
    provider: 'bedrock',
    contextWindow: 300000,
    maxOutputTokens: 5000,
    inputCostPer1k: 0.0008,
    outputCostPer1k: 0.0032,
    supportsFunctions: true,
    supportsVision: true,
    supportsStreaming: true,
  },
];

export const bedrockProvider: LiteLLMProvider = {
  id: 'bedrock',
  name: 'AWS Bedrock',
  description: 'Multiple models via AWS',
  icon: '🟠',
  authType: 'api_key',
  envVar: 'AWS_ACCESS_KEY_ID',
  docsUrl: 'https://docs.aws.amazon.com/bedrock/',
  models: bedrockModels,
};

// =============================================================================
// Local / Ollama
// =============================================================================

const ollamaModels: LiteLLMModel[] = [
  {
    id: 'ollama/llama3.3',
    name: 'Llama 3.3 (Local)',
    provider: 'ollama',
    contextWindow: 128000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0,
    outputCostPer1k: 0,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'ollama/codellama',
    name: 'Code Llama (Local)',
    provider: 'ollama',
    contextWindow: 16384,
    maxOutputTokens: 4096,
    inputCostPer1k: 0,
    outputCostPer1k: 0,
    supportsFunctions: false,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'ollama/qwen2.5-coder',
    name: 'Qwen 2.5 Coder (Local)',
    provider: 'ollama',
    contextWindow: 32768,
    maxOutputTokens: 8192,
    inputCostPer1k: 0,
    outputCostPer1k: 0,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
  {
    id: 'ollama/deepseek-r1',
    name: 'DeepSeek R1 (Local)',
    provider: 'ollama',
    contextWindow: 64000,
    maxOutputTokens: 8192,
    inputCostPer1k: 0,
    outputCostPer1k: 0,
    supportsFunctions: true,
    supportsVision: false,
    supportsStreaming: true,
  },
];

export const ollamaProvider: LiteLLMProvider = {
  id: 'ollama',
  name: 'Ollama (Local)',
  description: 'Run models locally with Ollama',
  icon: '🏠',
  authType: 'none',
  docsUrl: 'https://ollama.ai',
  models: ollamaModels,
};

// =============================================================================
// Registry
// =============================================================================

export const allLiteLLMProviders: LiteLLMProvider[] = [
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
];

export const litellmProviderRegistry = new Map<string, LiteLLMProvider>(
  allLiteLLMProviders.map((p) => [p.id, p])
);

export const allLiteLLMModels: LiteLLMModel[] = allLiteLLMProviders.flatMap((p) => p.models);

export const litellmModelRegistry = new Map<string, LiteLLMModel>(
  allLiteLLMModels.map((m) => [m.id, m])
);

export function getLiteLLMProvider(id: string): LiteLLMProvider | undefined {
  return litellmProviderRegistry.get(id);
}

export function getLiteLLMModel(id: string): LiteLLMModel | undefined {
  return litellmModelRegistry.get(id);
}

export function getModelsForProvider(providerId: string): LiteLLMModel[] {
  const provider = litellmProviderRegistry.get(providerId);
  return provider?.models ?? [];
}

export function estimateCost(
  modelId: string,
  inputTokens: number,
  outputTokens: number
): number {
  const model = litellmModelRegistry.get(modelId);
  if (!model) return 0;
  return (
    (inputTokens / 1000) * model.inputCostPer1k +
    (outputTokens / 1000) * model.outputCostPer1k
  );
}

// Group models by capability
export const modelsByCapability = {
  vision: allLiteLLMModels.filter((m) => m.supportsVision),
  functions: allLiteLLMModels.filter((m) => m.supportsFunctions),
  longContext: allLiteLLMModels.filter((m) => m.contextWindow >= 100000),
  budget: allLiteLLMModels.filter((m) => m.inputCostPer1k < 0.001),
  local: allLiteLLMModels.filter((m) => m.provider === 'ollama'),
};

// Recommended models for different use cases
export const recommendedModels = {
  coding: ['claude-opus-4-5-20251101', 'deepseek/deepseek-reasoner', 'mistral/codestral-latest'],
  research: ['claude-opus-4-5-20251101', 'gpt-4o', 'gemini/gemini-1.5-pro'],
  fast: ['groq/llama-3.3-70b-versatile', 'gpt-4o-mini', 'gemini/gemini-2.0-flash'],
  budget: ['deepseek/deepseek-chat', 'groq/llama-3.1-8b-instant', 'gpt-4o-mini'],
  local: ['ollama/deepseek-r1', 'ollama/qwen2.5-coder', 'ollama/llama3.3'],
};
