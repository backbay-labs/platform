// FORGE App Types

export type ModuleType = 'component' | 'service' | 'util' | 'hook' | 'script';

export type ForgeView = 'tokens' | 'components' | 'specs' | 'code';

// Design Tokens
export interface DesignTokens {
  colors: Record<string, string>;
  typography: Record<string, TypographyToken>;
  spacing: Record<string, string>;
  radii: Record<string, string>;
  shadows: Record<string, string>;
}

export interface TypographyToken {
  fontFamily: string;
  fontSize: string;
  fontWeight: number;
  lineHeight: string;
  letterSpacing?: string;
}

// Components
export interface PropDef {
  name: string;
  type: string;
  required: boolean;
  default?: string;
  description?: string;
}

export interface ComponentDef {
  id: string;
  name: string;
  description: string;
  category: string;
  props: PropDef[];
  variants: string[];
  preview_uri: string | null;
  code_module_id: string | null;
  status: 'draft' | 'review' | 'approved';
}

// Design System
export interface DesignSystem {
  tokens: DesignTokens;
  components: ComponentDef[];
}

// Spec Sheets
export interface APIContract {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  request_schema?: Record<string, unknown>;
  response_schema?: Record<string, unknown>;
  description: string;
}

export interface SpecSheet {
  id: string;
  name: string;
  status: 'draft' | 'review' | 'approved' | 'implemented';
  user_story: string;
  acceptance_criteria: string[];
  edge_cases: string[];
  api_contracts: APIContract[];
  analytics_events: string[];
  error_states: string[];
  created_at: string;
  updated_at: string;
}

// Code Modules
export interface CodeModule {
  id: string;
  name: string;
  type: ModuleType;
  language: string;
  artifact_id: string | null;
  spec_id: string | null;
  tests_artifact_id: string | null;
  status: 'generated' | 'reviewed' | 'approved';
  preview: string; // Code preview snippet
  created_at: string;
}

// Project
export interface ForgeProject {
  id: string;
  workspace_id: string;
  name: string;
  world_id: string;
  world_version: string;
  design_system: DesignSystem;
  specs: SpecSheet[];
  modules: CodeModule[];
  created_at: string;
  updated_at: string;
}

// Agent Runs
export interface AgentRun {
  id: string;
  agent_id: string;
  agent_name: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  prompt: string;
  toolchain: string;
  started_at: string;
  completed_at: string | null;
  output_preview: string | null;
  cost_usd: number;
  // For code generation - shows diff
  generated_code?: string;
  target_file?: string;
}

// Token category configuration
export const TOKEN_CATEGORIES = {
  colors: { label: 'Colors', icon: '🎨', description: 'Brand and UI colors' },
  typography: { label: 'Typography', icon: '📝', description: 'Font styles and sizes' },
  spacing: { label: 'Spacing', icon: '📏', description: 'Margins and padding' },
  radii: { label: 'Radii', icon: '◰', description: 'Border radius values' },
  shadows: { label: 'Shadows', icon: '🌓', description: 'Box shadow styles' },
} as const;

// Component categories
export const COMPONENT_CATEGORIES = [
  'Primitives',
  'Forms',
  'Navigation',
  'Layout',
  'Feedback',
  'Data Display',
  'Overlay',
  'Utility',
] as const;

// Module type configuration
export const MODULE_TYPE_CONFIG: Record<ModuleType, { icon: string; color: string; label: string }> = {
  component: { icon: '🧩', color: '#d4a84b', label: 'Component' },
  service: { icon: '⚙️', color: '#4a6fa5', label: 'Service' },
  util: { icon: '🔧', color: '#27ae60', label: 'Utility' },
  hook: { icon: '🪝', color: '#9b59b6', label: 'Hook' },
  script: { icon: '📜', color: '#e74c3c', label: 'Script' },
};

// Spec status configuration
export const SPEC_STATUS_CONFIG = {
  draft: { color: '#888888', label: 'Draft' },
  review: { color: '#d4a84b', label: 'In Review' },
  approved: { color: '#27ae60', label: 'Approved' },
  implemented: { color: '#4a6fa5', label: 'Implemented' },
} as const;
