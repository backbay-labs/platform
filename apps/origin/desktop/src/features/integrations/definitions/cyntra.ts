/**
 * Cyntra Ecosystem Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const cyntraCloudIntegration: IntegrationDefinition = {
  id: 'cyntra_cloud',
  name: 'Cyntra Cloud',
  description: 'Cloud sync, remote runs, and collaboration',
  category: 'cyntra',
  icon: 'CC',
  color: '#8B5CF6',
  website: 'https://cyntra.dev',
  docsUrl: 'https://docs.cyntra.dev',
  authMethods: ['oauth', 'api_key'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      description: 'For CLI and automation',
    },
    {
      key: 'syncEnabled',
      label: 'Auto-sync Projects',
      type: 'toggle',
      default: true,
    },
    {
      key: 'remoteRunsEnabled',
      label: 'Enable Remote Runs',
      type: 'toggle',
      default: false,
      description: 'Run kernel tasks in the cloud',
    },
  ],
  oauth: {
    authUrl: 'https://auth.cyntra.dev/oauth/authorize',
    tokenUrl: 'https://auth.cyntra.dev/oauth/token',
    scopes: ['projects:read', 'projects:write', 'runs:execute'],
    pkce: true,
  },
  capabilities: ['storage', 'gpu_compute'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'CYNTRA_API_KEY' }],
};

export const cyntraBffIntegration: IntegrationDefinition = {
  id: 'cyntra_bff',
  name: 'Cyntra BFF',
  description: 'Backend-for-frontend API connection',
  category: 'cyntra',
  icon: 'BF',
  color: '#6366F1',
  website: 'https://cyntra.dev',
  authMethods: ['none'],
  primaryAuthMethod: 'none',
  configFields: [
    {
      key: 'url',
      label: 'BFF URL',
      type: 'text',
      default: 'http://localhost:3000/api/v1',
      description: 'URL of the BFF API',
    },
    {
      key: 'timeout',
      label: 'Request Timeout (ms)',
      type: 'number',
      default: 30000,
      validation: { min: 1000, max: 120000 },
    },
  ],
  capabilities: [],
  features: { healthCheck: true },
  envVars: [{ key: 'url', envVar: 'BFF_URL' }],
};

export const cyntraKernelIntegration: IntegrationDefinition = {
  id: 'cyntra_kernel',
  name: 'Cyntra Kernel',
  description: 'Local kernel process status',
  category: 'cyntra',
  icon: 'CK',
  color: '#10B981',
  website: 'https://cyntra.dev',
  authMethods: ['none'],
  primaryAuthMethod: 'none',
  configFields: [
    {
      key: 'autoStart',
      label: 'Auto-start Kernel',
      type: 'toggle',
      default: false,
      description: 'Start kernel when app launches',
    },
    {
      key: 'watchMode',
      label: 'Watch Mode',
      type: 'toggle',
      default: false,
      description: 'Run kernel in continuous watch mode',
    },
    {
      key: 'pythonPath',
      label: 'Python Path',
      type: 'path',
      placeholder: 'Auto-detected',
      description: 'Path to Python interpreter',
    },
  ],
  capabilities: [],
  features: { healthCheck: true },
  envVars: [{ key: 'pythonPath', envVar: 'PYTHON_PATH' }],
};

export const cyntraIntegrations: IntegrationDefinition[] = [
  cyntraCloudIntegration,
  cyntraBffIntegration,
  cyntraKernelIntegration,
];
