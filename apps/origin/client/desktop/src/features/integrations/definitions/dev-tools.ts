/**
 * Developer Tools Integration Definitions
 */

import type { IntegrationDefinition } from '../types';

export const githubIntegration: IntegrationDefinition = {
  id: 'github',
  name: 'GitHub',
  description: 'Repositories, issues, actions, and PRs',
  category: 'dev_tools',
  icon: 'GH',
  color: '#181717',
  website: 'https://github.com',
  docsUrl: 'https://docs.github.com',
  authMethods: ['oauth', 'token'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'token',
      label: 'Personal Access Token',
      type: 'password',
      placeholder: 'ghp_...',
      description: 'For API access without OAuth',
    },
    {
      key: 'defaultOrg',
      label: 'Default Organization',
      type: 'text',
      description: 'Org slug for team repositories',
    },
  ],
  oauth: {
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scopes: ['repo', 'read:user', 'read:org', 'workflow'],
    pkce: false,
  },
  capabilities: ['version_control'],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'token', envVar: 'GITHUB_TOKEN' }],
};

export const gitlabIntegration: IntegrationDefinition = {
  id: 'gitlab',
  name: 'GitLab',
  description: 'Git hosting with built-in CI/CD',
  category: 'dev_tools',
  icon: 'GL',
  color: '#FC6D26',
  website: 'https://gitlab.com',
  docsUrl: 'https://docs.gitlab.com',
  authMethods: ['oauth', 'token'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'token',
      label: 'Personal Access Token',
      type: 'password',
      placeholder: 'glpat-...',
    },
    {
      key: 'instanceUrl',
      label: 'Instance URL',
      type: 'text',
      default: 'https://gitlab.com',
      description: 'For self-hosted GitLab',
    },
  ],
  oauth: {
    authUrl: 'https://gitlab.com/oauth/authorize',
    tokenUrl: 'https://gitlab.com/oauth/token',
    scopes: ['api', 'read_user', 'read_repository'],
    pkce: true,
  },
  capabilities: ['version_control'],
  features: { healthCheck: true },
  envVars: [{ key: 'token', envVar: 'GITLAB_TOKEN' }],
};

export const linearIntegration: IntegrationDefinition = {
  id: 'linear',
  name: 'Linear',
  description: 'Issue tracking and project management',
  category: 'dev_tools',
  icon: 'LN',
  color: '#5E6AD2',
  website: 'https://linear.app',
  docsUrl: 'https://developers.linear.app',
  authMethods: ['oauth', 'api_key'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'lin_api_...',
      description: 'Personal API key for CLI access',
    },
    {
      key: 'defaultTeam',
      label: 'Default Team',
      type: 'text',
      description: 'Team key (e.g., CYN)',
    },
  ],
  oauth: {
    authUrl: 'https://linear.app/oauth/authorize',
    tokenUrl: 'https://api.linear.app/oauth/token',
    scopes: ['read', 'write', 'issues:create'],
    pkce: true,
  },
  capabilities: ['project_mgmt'],
  features: { healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'LINEAR_API_KEY' }],
};

export const notionIntegration: IntegrationDefinition = {
  id: 'notion',
  name: 'Notion',
  description: 'Docs, databases, and knowledge base',
  category: 'dev_tools',
  icon: 'NT',
  color: '#000000',
  website: 'https://notion.so',
  docsUrl: 'https://developers.notion.com',
  authMethods: ['oauth', 'token'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'token',
      label: 'Integration Token',
      type: 'password',
      placeholder: 'secret_...',
      description: 'Internal integration token',
    },
  ],
  oauth: {
    authUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    scopes: [],
    pkce: false,
  },
  capabilities: ['project_mgmt'],
  features: { healthCheck: true },
  envVars: [{ key: 'token', envVar: 'NOTION_TOKEN' }],
};

export const jiraIntegration: IntegrationDefinition = {
  id: 'jira',
  name: 'Jira',
  description: 'Enterprise project management',
  category: 'dev_tools',
  icon: 'JR',
  color: '#0052CC',
  website: 'https://atlassian.com/jira',
  docsUrl: 'https://developer.atlassian.com/cloud/jira',
  authMethods: ['oauth', 'api_key'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'email',
      label: 'Email',
      type: 'text',
      required: true,
    },
    {
      key: 'apiToken',
      label: 'API Token',
      type: 'password',
      required: true,
    },
    {
      key: 'domain',
      label: 'Jira Domain',
      type: 'text',
      placeholder: 'yourcompany.atlassian.net',
      required: true,
    },
  ],
  oauth: {
    authUrl: 'https://auth.atlassian.com/authorize',
    tokenUrl: 'https://auth.atlassian.com/oauth/token',
    scopes: ['read:jira-work', 'write:jira-work', 'read:jira-user'],
    pkce: true,
  },
  capabilities: ['project_mgmt'],
  features: { healthCheck: true },
  envVars: [
    { key: 'email', envVar: 'JIRA_EMAIL' },
    { key: 'apiToken', envVar: 'JIRA_API_TOKEN' },
    { key: 'domain', envVar: 'JIRA_DOMAIN' },
  ],
};

export const slackIntegration: IntegrationDefinition = {
  id: 'slack',
  name: 'Slack',
  description: 'Team messaging and notifications',
  category: 'dev_tools',
  icon: 'SK',
  color: '#4A154B',
  website: 'https://slack.com',
  docsUrl: 'https://api.slack.com/docs',
  authMethods: ['oauth'],
  primaryAuthMethod: 'oauth',
  configFields: [
    {
      key: 'webhookUrl',
      label: 'Webhook URL',
      type: 'password',
      placeholder: 'https://hooks.slack.com/services/...',
      description: 'For incoming notifications',
    },
    {
      key: 'defaultChannel',
      label: 'Default Channel',
      type: 'text',
      placeholder: '#general',
    },
  ],
  oauth: {
    authUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    scopes: ['chat:write', 'channels:read', 'users:read'],
    pkce: false,
  },
  capabilities: ['communication'],
  features: { healthCheck: true },
  envVars: [{ key: 'webhookUrl', envVar: 'SLACK_WEBHOOK_URL' }],
};

export const discordIntegration: IntegrationDefinition = {
  id: 'discord',
  name: 'Discord',
  description: 'Community and team communication',
  category: 'dev_tools',
  icon: 'DC',
  color: '#5865F2',
  website: 'https://discord.com',
  docsUrl: 'https://discord.com/developers/docs',
  authMethods: ['token'],
  primaryAuthMethod: 'token',
  configFields: [
    {
      key: 'botToken',
      label: 'Bot Token',
      type: 'password',
      description: 'Discord bot token',
    },
    {
      key: 'webhookUrl',
      label: 'Webhook URL',
      type: 'password',
      placeholder: 'https://discord.com/api/webhooks/...',
      description: 'For channel notifications',
    },
    {
      key: 'guildId',
      label: 'Server (Guild) ID',
      type: 'text',
    },
  ],
  capabilities: ['communication'],
  features: { healthCheck: true },
  envVars: [
    { key: 'botToken', envVar: 'DISCORD_BOT_TOKEN' },
    { key: 'webhookUrl', envVar: 'DISCORD_WEBHOOK_URL' },
  ],
};

export const firecrawlIntegration: IntegrationDefinition = {
  id: 'firecrawl',
  name: 'Firecrawl',
  description: 'Web scraping and crawling API',
  category: 'dev_tools',
  icon: 'FC',
  color: '#FF6B35',
  website: 'https://firecrawl.dev',
  docsUrl: 'https://docs.firecrawl.dev',
  authMethods: ['api_key'],
  primaryAuthMethod: 'api_key',
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      placeholder: 'fc-...',
      required: true,
    },
  ],
  capabilities: [],
  features: { usageTracking: true, healthCheck: true },
  envVars: [{ key: 'apiKey', envVar: 'FIRECRAWL_API_KEY' }],
};

export const devTools: IntegrationDefinition[] = [
  githubIntegration,
  gitlabIntegration,
  linearIntegration,
  notionIntegration,
  jiraIntegration,
  slackIntegration,
  discordIntegration,
  firecrawlIntegration,
];
