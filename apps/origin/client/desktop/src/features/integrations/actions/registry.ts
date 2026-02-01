/**
 * Integration Actions Registry
 *
 * Defines available actions for each integration.
 */

import type { IntegrationAction } from './types';

// =============================================================================
// AI Provider Actions
// =============================================================================

const anthropicActions: IntegrationAction[] = [
  {
    id: 'anthropic-chat',
    integrationId: 'anthropic',
    label: 'Chat with Claude',
    description: 'Open inline chat with Claude',
    icon: 'CH',
    category: 'chat',
    hasPanel: true,
    shortcut: 'Ctrl+Shift+C',
  },
  {
    id: 'anthropic-playground',
    integrationId: 'anthropic',
    label: 'API Playground',
    description: 'Test prompts and parameters',
    icon: 'PG',
    category: 'chat',
    hasPanel: true,
  },
];

const openaiActions: IntegrationAction[] = [
  {
    id: 'openai-chat',
    integrationId: 'openai',
    label: 'Chat with GPT',
    description: 'Open inline chat with GPT models',
    icon: 'CH',
    category: 'chat',
    hasPanel: true,
  },
  {
    id: 'openai-playground',
    integrationId: 'openai',
    label: 'API Playground',
    description: 'Test prompts and parameters',
    icon: 'PG',
    category: 'chat',
    hasPanel: true,
  },
];

// =============================================================================
// Cloud Infrastructure Actions
// =============================================================================

const supabaseActions: IntegrationAction[] = [
  {
    id: 'supabase-upload',
    integrationId: 'supabase',
    label: 'Upload File',
    description: 'Quick upload to Supabase storage',
    icon: 'UP',
    category: 'storage',
    hasPanel: true,
  },
  {
    id: 'supabase-browse',
    integrationId: 'supabase',
    label: 'Browse Storage',
    description: 'View and manage stored files',
    icon: 'BR',
    category: 'storage',
    hasPanel: true,
  },
  {
    id: 'supabase-query',
    integrationId: 'supabase',
    label: 'Run Query',
    description: 'Execute SQL query',
    icon: 'QR',
    category: 'query',
    hasPanel: true,
  },
];

const vercelActions: IntegrationAction[] = [
  {
    id: 'vercel-deploy',
    integrationId: 'vercel',
    label: 'Deploy',
    description: 'Deploy current project to Vercel',
    icon: 'DP',
    category: 'deploy',
  },
  {
    id: 'vercel-status',
    integrationId: 'vercel',
    label: 'Deployment Status',
    description: 'View recent deployments',
    icon: 'ST',
    category: 'deploy',
    hasPanel: true,
  },
];

const runpodActions: IntegrationAction[] = [
  {
    id: 'runpod-launch',
    integrationId: 'runpod',
    label: 'Launch Pod',
    description: 'Start a new GPU pod',
    icon: 'LN',
    category: 'compute',
    hasPanel: true,
  },
  {
    id: 'runpod-manage',
    integrationId: 'runpod',
    label: 'Manage Pods',
    description: 'View and control running pods',
    icon: 'MG',
    category: 'compute',
    hasPanel: true,
  },
];

// =============================================================================
// Dev Tools Actions
// =============================================================================

const githubActions: IntegrationAction[] = [
  {
    id: 'github-browse',
    integrationId: 'github',
    label: 'Browse Repos',
    description: 'View your repositories',
    icon: 'BR',
    category: 'code',
    hasPanel: true,
  },
  {
    id: 'github-create-issue',
    integrationId: 'github',
    label: 'Create Issue',
    description: 'Create a new GitHub issue',
    icon: 'IS',
    category: 'issues',
    hasPanel: true,
  },
  {
    id: 'github-create-pr',
    integrationId: 'github',
    label: 'Create PR',
    description: 'Create a pull request',
    icon: 'PR',
    category: 'code',
    hasPanel: true,
  },
];

const linearActions: IntegrationAction[] = [
  {
    id: 'linear-create-issue',
    integrationId: 'linear',
    label: 'Create Issue',
    description: 'Create a new Linear issue',
    icon: 'IS',
    category: 'issues',
    hasPanel: true,
    shortcut: 'Ctrl+Shift+I',
  },
  {
    id: 'linear-view-backlog',
    integrationId: 'linear',
    label: 'View Backlog',
    description: 'Browse your Linear backlog',
    icon: 'BL',
    category: 'issues',
    hasPanel: true,
  },
];

const slackActions: IntegrationAction[] = [
  {
    id: 'slack-send',
    integrationId: 'slack',
    label: 'Send Message',
    description: 'Send a message to Slack',
    icon: 'MS',
    category: 'chat',
    hasPanel: true,
  },
];

// =============================================================================
// 3D Generation Actions
// =============================================================================

const meshyActions: IntegrationAction[] = [
  {
    id: 'meshy-generate',
    integrationId: 'meshy',
    label: 'Generate 3D',
    description: 'Create 3D model from text',
    icon: 'GN',
    category: 'compute',
    hasPanel: true,
  },
  {
    id: 'meshy-tasks',
    integrationId: 'meshy',
    label: 'View Tasks',
    description: 'Manage generation tasks',
    icon: 'TK',
    category: 'compute',
    hasPanel: true,
  },
];

const huggingfaceActions: IntegrationAction[] = [
  {
    id: 'huggingface-inference',
    integrationId: 'huggingface',
    label: 'Run Inference',
    description: 'Run model inference',
    icon: 'IF',
    category: 'compute',
    hasPanel: true,
  },
  {
    id: 'huggingface-browse',
    integrationId: 'huggingface',
    label: 'Browse Models',
    description: 'Search HuggingFace Hub',
    icon: 'BR',
    category: 'compute',
    hasPanel: true,
  },
];

// =============================================================================
// Registry
// =============================================================================

const allActions: IntegrationAction[] = [
  ...anthropicActions,
  ...openaiActions,
  ...supabaseActions,
  ...vercelActions,
  ...runpodActions,
  ...githubActions,
  ...linearActions,
  ...slackActions,
  ...meshyActions,
  ...huggingfaceActions,
];

/**
 * Get all actions for an integration
 */
export function getActionsForIntegration(integrationId: string): IntegrationAction[] {
  return allActions.filter((a) => a.integrationId === integrationId);
}

/**
 * Get all actions by category
 */
export function getActionsByCategory(category: string): IntegrationAction[] {
  return allActions.filter((a) => a.category === category);
}

/**
 * Get a specific action by ID
 */
export function getAction(actionId: string): IntegrationAction | undefined {
  return allActions.find((a) => a.id === actionId);
}

/**
 * Get all registered actions
 */
export function getAllActions(): IntegrationAction[] {
  return [...allActions];
}

/**
 * Get actions that have keyboard shortcuts
 */
export function getActionsWithShortcuts(): IntegrationAction[] {
  return allActions.filter((a) => a.shortcut);
}

export const actionRegistry = {
  getActionsForIntegration,
  getActionsByCategory,
  getAction,
  getAllActions,
  getActionsWithShortcuts,
};
