/**
 * Integration Actions Types
 *
 * Defines the action system for making integrations actionable.
 */

export type ActionCategory = 'chat' | 'deploy' | 'storage' | 'issues' | 'code' | 'compute' | 'query';

export interface IntegrationAction {
  id: string;
  integrationId: string;
  label: string;
  description: string;
  icon: string;
  category: ActionCategory;
  /** Whether this action opens a panel/modal */
  hasPanel?: boolean;
  /** Keyboard shortcut */
  shortcut?: string;
  /** Action handler - returns true if successful */
  execute?: (context: ActionContext) => Promise<boolean>;
}

export interface ActionContext {
  /** Current project ID if any */
  projectId?: string;
  /** Selected file paths */
  selectedFiles?: string[];
  /** Current view/route */
  currentView?: string;
  /** Get credential from secure storage */
  getCredential: (integrationId: string, key: string) => Promise<string | null>;
  /** Show toast notification */
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
  /** Open a panel */
  openPanel: (panelId: string, props?: Record<string, unknown>) => void;
}

// Chat-specific types
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  model?: string;
  tokenCount?: number;
  cost?: number;
}

export interface ChatSession {
  id: string;
  integrationId: string;
  model: string;
  messages: ChatMessage[];
  createdAt: string;
  totalTokens: number;
  totalCost: number;
}

// Storage-specific types
export interface UploadTarget {
  integrationId: string;
  bucket: string;
  path?: string;
}

// Deployment-specific types
export interface DeploymentConfig {
  integrationId: string;
  projectPath: string;
  environment?: 'production' | 'preview' | 'development';
}

export interface DeploymentStatus {
  id: string;
  status: 'queued' | 'building' | 'deploying' | 'ready' | 'error';
  url?: string;
  error?: string;
  startedAt: string;
  completedAt?: string;
}

// Issue-specific types
export interface CreateIssueInput {
  title: string;
  description?: string;
  labels?: string[];
  assignee?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
}

export interface IssueResult {
  id: string;
  url: string;
  number?: number;
}

// Compute-specific types
export interface ComputeInstance {
  id: string;
  integrationId: string;
  name: string;
  status: 'starting' | 'running' | 'stopping' | 'stopped';
  gpu?: string;
  cost?: number;
  uptime?: number;
}
