/**
 * Integrations Hub - Type Definitions
 *
 * Core types for the unified integrations system.
 */

// =============================================================================
// Categories
// =============================================================================

export type IntegrationCategory =
  | 'ai_providers'      // Claude, OpenAI, Gemini, etc.
  | 'coding_tools'      // Cursor, Devin, Copilot, etc.
  | '3d_generation'     // Meshy, RunPod, Blender, etc.
  | 'cloud_infra'       // AWS, Vercel, Supabase, etc.
  | 'dev_tools'         // GitHub, Linear, Notion, etc.
  | 'communication'     // Gmail, Slack, Discord, etc.
  | 'cyntra';           // Cyntra ecosystem

export const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  ai_providers: 'AI / LLM',
  coding_tools: 'Coding',
  '3d_generation': '3D & Assets',
  cloud_infra: 'Cloud',
  dev_tools: 'Dev Tools',
  communication: 'Communication',
  cyntra: 'Cyntra',
};

export const CATEGORY_ICONS: Record<IntegrationCategory, string> = {
  ai_providers: 'AI',
  coding_tools: 'CD',
  '3d_generation': '3D',
  cloud_infra: 'CL',
  dev_tools: 'DT',
  communication: 'CM',
  cyntra: 'CY',
};

// =============================================================================
// Authentication
// =============================================================================

export type AuthMethod = 'api_key' | 'oauth' | 'token' | 'local_path' | 'none';

export interface OAuthConfig {
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  pkce: boolean;
  clientId?: string; // Some are public, some need env var
}

export interface ConfigField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'select' | 'number' | 'path' | 'toggle';
  placeholder?: string;
  description?: string;
  required?: boolean;
  default?: string | number | boolean;
  options?: { value: string; label: string }[]; // For select type
  validation?: {
    pattern?: string;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
  };
}

// =============================================================================
// Integration Definition
// =============================================================================

export interface IntegrationDefinition {
  id: string;
  name: string;
  description: string;
  category: IntegrationCategory;
  icon: string; // URL or emoji
  color?: string; // Brand color for theming
  website?: string;
  docsUrl?: string;

  // Authentication
  authMethods: AuthMethod[];
  primaryAuthMethod: AuthMethod;
  configFields: ConfigField[];
  oauth?: OAuthConfig;

  // Capabilities this integration enables
  capabilities: IntegrationCapability[];

  // Feature flags
  features?: {
    usageTracking?: boolean;
    healthCheck?: boolean;
    multiAccount?: boolean;
  };

  // Environment variable mappings
  envVars?: {
    key: string;      // Config field key
    envVar: string;   // Environment variable name
  }[];
}

export type IntegrationCapability =
  | 'llm'              // Language model inference
  | 'embeddings'       // Text embeddings
  | 'image_gen'        // Image generation
  | '3d_gen'           // 3D model generation
  | 'code_gen'         // Code generation
  | 'code_edit'        // Code editing/completion
  | 'storage'          // File/object storage
  | 'database'         // Database access
  | 'auth'             // Authentication provider
  | 'deployment'       // App deployment
  | 'gpu_compute'      // GPU compute instances
  | 'rendering'        // 3D rendering
  | 'version_control'  // Git hosting
  | 'project_mgmt'     // Project management
  | 'communication'    // Email/chat
  | 'calendar';        // Calendar/scheduling

// =============================================================================
// Connection State
// =============================================================================

export type ConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'expired'
  | 'checking'
  | 'pending'; // OAuth in progress

export interface IntegrationConnection {
  integrationId: string;
  status: ConnectionStatus;
  statusMessage?: string;
  connectedAt?: string; // ISO date
  lastChecked?: string; // ISO date
  error?: string;

  // Configuration (non-sensitive)
  config?: Record<string, unknown>;

  // OAuth state
  hasRefreshToken?: boolean;
  tokenExpiresAt?: string;

  // Usage tracking
  usage?: UsageStats;
}

export interface UsageStats {
  current: number;
  limit: number;
  unit: string; // 'requests', 'tokens', 'dollars', 'GB', etc.
  period: 'hourly' | 'daily' | 'monthly' | 'unlimited';
  resetAt?: string; // ISO date
  percentage: number; // 0-100
}

// =============================================================================
// Connection Test Result
// =============================================================================

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  details?: Record<string, unknown>;
  usage?: UsageStats;
}

// =============================================================================
// Integration State (for context)
// =============================================================================

export interface IntegrationsState {
  connections: Record<string, IntegrationConnection>;
  loading: boolean;
  error: string | null;
  lastSync: string | null;
}

// =============================================================================
// Actions
// =============================================================================

export type IntegrationsAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_CONNECTION'; payload: IntegrationConnection }
  | { type: 'REMOVE_CONNECTION'; payload: string }
  | { type: 'SET_ALL_CONNECTIONS'; payload: Record<string, IntegrationConnection> }
  | { type: 'UPDATE_STATUS'; payload: { id: string; status: ConnectionStatus; error?: string } }
  | { type: 'UPDATE_USAGE'; payload: { id: string; usage: UsageStats } }
  | { type: 'SET_LAST_SYNC'; payload: string };

// =============================================================================
// Secure Storage Types
// =============================================================================

export interface StoredCredential {
  integrationId: string;
  key: string;
  encryptedValue: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecureStorageAPI {
  setCredential(integrationId: string, key: string, value: string): Promise<void>;
  getCredential(integrationId: string, key: string): Promise<string | null>;
  deleteCredential(integrationId: string, key: string): Promise<void>;
  deleteAllForIntegration(integrationId: string): Promise<void>;
  listIntegrations(): Promise<string[]>;
  hasCredential(integrationId: string, key: string): Promise<boolean>;
}
