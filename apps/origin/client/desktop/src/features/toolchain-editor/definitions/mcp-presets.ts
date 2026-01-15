/**
 * MCP Server Presets
 *
 * Pre-configured MCP servers users can one-click install.
 */

import type { MCPServerPreset, ConfigField } from '../types';

export const filesystemPreset: MCPServerPreset = {
  id: 'filesystem',
  name: 'Filesystem',
  description: 'Read/write files with path sandboxing',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-filesystem',
  auth: { type: 'none' },
  configFields: [
    {
      key: 'allowedPaths',
      label: 'Allowed Paths',
      type: 'text',
      description: 'Comma-separated list of paths the server can access',
      default: '.',
    },
  ],
};

export const githubPreset: MCPServerPreset = {
  id: 'github',
  name: 'GitHub',
  description: 'Repository management, issues, and PRs',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-github',
  auth: {
    type: 'bearer',
    apiKeyEnvVar: 'GITHUB_TOKEN',
  },
  configFields: [
    {
      key: 'token',
      label: 'GitHub Token',
      type: 'password',
      required: true,
      description: 'Personal access token or fine-grained token',
    },
  ],
};

export const postgresPreset: MCPServerPreset = {
  id: 'postgres',
  name: 'PostgreSQL',
  description: 'Database queries and schema inspection',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-postgres',
  auth: { type: 'none' },
  configFields: [
    {
      key: 'connectionString',
      label: 'Connection String',
      type: 'password',
      required: true,
      placeholder: 'postgresql://user:pass@host:5432/db',
    },
  ],
};

export const memoryPreset: MCPServerPreset = {
  id: 'memory',
  name: 'Memory',
  description: 'Persistent knowledge graph for context retention',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-memory',
  auth: { type: 'none' },
};

export const puppeteerPreset: MCPServerPreset = {
  id: 'puppeteer',
  name: 'Puppeteer',
  description: 'Browser automation and web scraping',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-puppeteer',
  auth: { type: 'none' },
  configFields: [
    {
      key: 'headless',
      label: 'Headless Mode',
      type: 'toggle',
      default: true,
      description: 'Run browser without visible window',
    },
  ],
};

export const firecrawlPreset: MCPServerPreset = {
  id: 'firecrawl',
  name: 'Firecrawl',
  description: 'Web scraping and search API',
  transport: 'http',
  endpoint: 'https://api.firecrawl.dev/mcp',
  auth: {
    type: 'api_key',
    apiKeyEnvVar: 'FIRECRAWL_API_KEY',
  },
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
  ],
};

export const slackPreset: MCPServerPreset = {
  id: 'slack',
  name: 'Slack',
  description: 'Send messages and manage channels',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-slack',
  auth: {
    type: 'bearer',
    apiKeyEnvVar: 'SLACK_BOT_TOKEN',
  },
  configFields: [
    {
      key: 'botToken',
      label: 'Bot Token',
      type: 'password',
      required: true,
      placeholder: 'xoxb-...',
    },
  ],
};

export const gitPreset: MCPServerPreset = {
  id: 'git',
  name: 'Git',
  description: 'Local git operations (status, diff, commit)',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-git',
  auth: { type: 'none' },
  configFields: [
    {
      key: 'repoPath',
      label: 'Repository Path',
      type: 'path',
      default: '.',
    },
  ],
};

export const sqlitePreset: MCPServerPreset = {
  id: 'sqlite',
  name: 'SQLite',
  description: 'Local SQLite database queries',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-sqlite',
  auth: { type: 'none' },
  configFields: [
    {
      key: 'dbPath',
      label: 'Database Path',
      type: 'path',
      required: true,
      placeholder: './data.db',
    },
  ],
};

export const braveSearchPreset: MCPServerPreset = {
  id: 'brave-search',
  name: 'Brave Search',
  description: 'Web search via Brave Search API',
  transport: 'stdio',
  endpoint: 'npx @modelcontextprotocol/server-brave-search',
  auth: {
    type: 'api_key',
    apiKeyEnvVar: 'BRAVE_API_KEY',
  },
  configFields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
    },
  ],
};

// =============================================================================
// Preset Registry
// =============================================================================

export const allPresets: MCPServerPreset[] = [
  filesystemPreset,
  githubPreset,
  gitPreset,
  postgresPreset,
  sqlitePreset,
  memoryPreset,
  puppeteerPreset,
  firecrawlPreset,
  braveSearchPreset,
  slackPreset,
];

export const presetRegistry = new Map<string, MCPServerPreset>(
  allPresets.map((p) => [p.id, p])
);

export function getPreset(id: string): MCPServerPreset | undefined {
  return presetRegistry.get(id);
}

export const presetsByCategory = {
  files: [filesystemPreset, gitPreset],
  database: [postgresPreset, sqlitePreset],
  web: [puppeteerPreset, firecrawlPreset, braveSearchPreset],
  services: [githubPreset, slackPreset],
  memory: [memoryPreset],
};

export const PRESET_CATEGORY_LABELS: Record<string, string> = {
  files: 'Files & Git',
  database: 'Database',
  web: 'Web & Search',
  services: 'Services',
  memory: 'Memory',
};
