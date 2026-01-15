/**
 * AI/LLM Provider Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const anthropicIntegration: IntegrationDefinition = {
  id: 'anthropic',
  name: 'Anthropic Claude',
  description: 'Claude AI models for reasoning, coding, and analysis',
  category: 'ai_providers',
  icon: 'A',
  color: '#D97706',
  website: 'https://anthropic.com',
  docsUrl: 'https://docs.anthropic.com',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'sk-ant-api03-...',
      description: 'Get your API key from console.anthropic.com',
      required: true,
      validation: { pattern: '^sk-ant-' },
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'select',
      default: 'claude-sonnet-4-20250514',
      options: [
        { value: 'claude-opus-4-20250514', label: 'Claude Opus 4' },
        { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
        { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
        { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
      ],
    },
    {
      key: 'maxTokens',
      label: 'Max Output Tokens',
      type: 'number',
      default: 4096,
      validation: { min: 1, max: 200000 },
    },
  ],
  capabilities: ['llm', 'code_gen', 'code_edit'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'ANTHROPIC_API_KEY' }],
};

export const openaiIntegration: IntegrationDefinition = {
  id: 'openai',
  name: 'OpenAI',
  description: 'GPT-4, DALL-E, Whisper, and embeddings',
  category: 'ai_providers',
  icon: 'O',
  color: '#10A37F',
  website: 'https://openai.com',
  docsUrl: 'https://platform.openai.com/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'sk-...',
      description: 'Get your API key from platform.openai.com',
      required: true,
      validation: { pattern: '^sk-' },
    },
    {
      key: 'organization',
      label: 'Organization ID',
      type: 'text',
      placeholder: 'org-...',
      description: 'Optional organization ID',
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'select',
      default: 'gpt-4o',
      options: [
        { value: 'gpt-4o', label: 'GPT-4o' },
        { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
        { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
        { value: 'o1', label: 'o1' },
        { value: 'o1-mini', label: 'o1-mini' },
      ],
    },
  ],
  capabilities: ['llm', 'embeddings', 'image_gen', 'code_gen'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [
    { key: 'apiKey', envVar: 'OPENAI_API_KEY' },
    { key: 'organization', envVar: 'OPENAI_ORG_ID' },
  ],
};

export const googleAiIntegration: IntegrationDefinition = {
  id: 'google_ai',
  name: 'Google AI (Gemini)',
  description: 'Gemini Pro and Ultra models',
  category: 'ai_providers',
  icon: 'G',
  color: '#4285F4',
  website: 'https://ai.google.dev',
  docsUrl: 'https://ai.google.dev/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'AIza...',
      description: 'Get your API key from Google AI Studio',
      required: true,
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'select',
      default: 'gemini-1.5-pro',
      options: [
        { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
        { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
        { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' },
      ],
    },
  ],
  capabilities: ['llm', 'embeddings', 'image_gen'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'GOOGLE_AI_API_KEY' }],
};

export const mistralIntegration: IntegrationDefinition = {
  id: 'mistral',
  name: 'Mistral AI',
  description: 'Mistral and Mixtral models',
  category: 'ai_providers',
  icon: 'M',
  color: '#FF7000',
  website: 'https://mistral.ai',
  docsUrl: 'https://docs.mistral.ai',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'Your Mistral API key',
      required: true,
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'select',
      default: 'mistral-large-latest',
      options: [
        { value: 'mistral-large-latest', label: 'Mistral Large' },
        { value: 'mistral-medium-latest', label: 'Mistral Medium' },
        { value: 'mistral-small-latest', label: 'Mistral Small' },
        { value: 'codestral-latest', label: 'Codestral' },
      ],
    },
  ],
  capabilities: ['llm', 'embeddings', 'code_gen'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'MISTRAL_API_KEY' }],
};

export const groqIntegration: IntegrationDefinition = {
  id: 'groq',
  name: 'Groq',
  description: 'Ultra-fast LLM inference',
  category: 'ai_providers',
  icon: 'GQ',
  color: '#F55036',
  website: 'https://groq.com',
  docsUrl: 'https://console.groq.com/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'gsk_...',
      required: true,
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'select',
      default: 'llama-3.3-70b-versatile',
      options: [
        { value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B' },
        { value: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B' },
        { value: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B' },
      ],
    },
  ],
  capabilities: ['llm'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'GROQ_API_KEY' }],
};

export const togetherIntegration: IntegrationDefinition = {
  id: 'together',
  name: 'Together AI',
  description: 'Open-source model hosting',
  category: 'ai_providers',
  icon: 'T',
  color: '#0066FF',
  website: 'https://together.ai',
  docsUrl: 'https://docs.together.ai',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'text',
      default: 'meta-llama/Llama-3-70b-chat-hf',
      placeholder: 'model-name',
    },
  ],
  capabilities: ['llm', 'embeddings', 'image_gen'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'TOGETHER_API_KEY' }],
};

export const replicateIntegration: IntegrationDefinition = {
  id: 'replicate',
  name: 'Replicate',
  description: 'Run open-source models in the cloud',
  category: 'ai_providers',
  icon: 'R',
  color: '#000000',
  website: 'https://replicate.com',
  docsUrl: 'https://replicate.com/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Token',
      type: 'password',
      placeholder: 'r8_...',
      required: true,
    },
  ],
  capabilities: ['llm', 'image_gen', '3d_gen'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'REPLICATE_API_TOKEN' }],
};

export const cohereIntegration: IntegrationDefinition = {
  id: 'cohere',
  name: 'Cohere',
  description: 'Enterprise LLM, embeddings, and rerank',
  category: 'ai_providers',
  icon: 'CO',
  color: '#39594D',
  website: 'https://cohere.com',
  docsUrl: 'https://docs.cohere.com',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
    {
      key: 'defaultModel',
      label: 'Default Model',
      type: 'select',
      default: 'command-r-plus',
      options: [
        { value: 'command-r-plus', label: 'Command R+' },
        { value: 'command-r', label: 'Command R' },
        { value: 'command', label: 'Command' },
      ],
    },
  ],
  capabilities: ['llm', 'embeddings'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'COHERE_API_KEY' }],
};

export const huggingfaceIntegration: IntegrationDefinition = {
  id: 'huggingface',
  name: 'Hugging Face',
  description: 'Models, datasets, and inference endpoints',
  category: 'ai_providers',
  icon: 'HF',
  color: '#FFD21E',
  website: 'https://huggingface.co',
  docsUrl: 'https://huggingface.co/docs',
  authMethods: ['token'],
  primaryAuthMethod: 'token',
  configFields: [
    {
      key: 'token',
      label: 'Access Token',
      type: 'password',
      placeholder: 'hf_...',
      description: 'Get your token from huggingface.co/settings/tokens',
      required: true,
      validation: { pattern: '^hf_' },
    },
    {
      key: 'inferenceEndpoint',
      label: 'Inference Endpoint',
      type: 'text',
      placeholder: 'https://...',
      description: 'Optional dedicated inference endpoint URL',
    },
  ],
  capabilities: ['llm', 'embeddings', 'image_gen'],
  features: { healthCheck: true },
  envVars: [{ key: 'token', envVar: 'HUGGINGFACE_TOKEN' }],
};

export const aiProviders: IntegrationDefinition[] = [
  anthropicIntegration,
  openaiIntegration,
  googleAiIntegration,
  mistralIntegration,
  groqIntegration,
  togetherIntegration,
  replicateIntegration,
  cohereIntegration,
  huggingfaceIntegration,
];
