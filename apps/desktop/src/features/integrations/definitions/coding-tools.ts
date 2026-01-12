/**
 * AI Coding Tools Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const cursorIntegration: IntegrationDefinition = {
  id: 'cursor',
  name: 'Cursor',
  description: 'AI-first code editor with cloud sync',
  category: 'coding_tools',
  icon: 'CU',
  color: '#000000',
  website: 'https://cursor.com',
  docsUrl: 'https://docs.cursor.com',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'syncEnabled',
      label: 'Enable Cloud Sync',
      type: 'toggle',
      default: true,
      description: 'Sync settings and history with Cursor Cloud',
    },
  ],
  oauth: {
    authUrl: 'https://cursor.com/oauth/authorize',
    tokenUrl: 'https://cursor.com/oauth/token',
    scopes: ['read', 'write'],
    pkce: true,
  },
  capabilities: ['code_gen', 'code_edit'],
  features: { healthCheck: true },
};

export const devinIntegration: IntegrationDefinition = {
  id: 'devin',
  name: 'Devin',
  description: 'Autonomous AI software engineer',
  category: 'coding_tools',
  icon: 'DV',
  color: '#6366F1',
  website: 'https://devin.ai',
  docsUrl: 'https://docs.devin.ai',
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
      key: 'workspaceId',
      label: 'Workspace ID',
      type: 'text',
      description: 'Optional workspace for team collaboration',
    },
  ],
  capabilities: ['code_gen', 'code_edit'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'DEVIN_API_KEY' }],
};

export const copilotIntegration: IntegrationDefinition = {
  id: 'copilot',
  name: 'GitHub Copilot',
  description: 'AI pair programmer from GitHub',
  category: 'coding_tools',
  icon: 'CP',
  color: '#000000',
  website: 'https://github.com/features/copilot',
  docsUrl: 'https://docs.github.com/copilot',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'enabled',
      label: 'Enable Copilot',
      type: 'toggle',
      default: true,
    },
  ],
  oauth: {
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scopes: ['copilot'],
    pkce: false,
  },
  capabilities: ['code_gen', 'code_edit'],
  features: { healthCheck: true },
};

export const codeiumIntegration: IntegrationDefinition = {
  id: 'codeium',
  name: 'Codeium',
  description: 'Free AI code completion',
  category: 'coding_tools',
  icon: 'CD',
  color: '#09B6A2',
  website: 'https://codeium.com',
  docsUrl: 'https://codeium.com/docs',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
  ],
  capabilities: ['code_gen', 'code_edit'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'CODEIUM_API_KEY' }],
};

export const windsurfIntegration: IntegrationDefinition = {
  id: 'windsurf',
  name: 'Windsurf',
  description: 'Agentic IDE with Cascade',
  category: 'coding_tools',
  icon: 'WS',
  color: '#2563EB',
  website: 'https://codeium.com/windsurf',
  docsUrl: 'https://docs.codeium.com/windsurf',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'cascadeEnabled',
      label: 'Enable Cascade',
      type: 'toggle',
      default: true,
    },
  ],
  oauth: {
    authUrl: 'https://codeium.com/oauth/authorize',
    tokenUrl: 'https://codeium.com/oauth/token',
    scopes: ['cascade'],
    pkce: true,
  },
  capabilities: ['code_gen', 'code_edit'],
  features: { healthCheck: true },
};

export const tabnineIntegration: IntegrationDefinition = {
  id: 'tabnine',
  name: 'Tabnine',
  description: 'AI code assistant with privacy focus',
  category: 'coding_tools',
  icon: 'TN',
  color: '#6B5CE7',
  website: 'https://tabnine.com',
  docsUrl: 'https://docs.tabnine.com',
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
      key: 'teamId',
      label: 'Team ID',
      type: 'text',
      description: 'For Tabnine Enterprise',
    },
  ],
  capabilities: ['code_gen', 'code_edit'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'TABNINE_API_KEY' }],
};

export const codingTools: IntegrationDefinition[] = [
  cursorIntegration,
  devinIntegration,
  copilotIntegration,
  codeiumIntegration,
  windsurfIntegration,
  tabnineIntegration,
];
