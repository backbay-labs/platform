// FORGE App Stub Data for Development

import type {
  ForgeProject,
  DesignSystem,
  DesignTokens,
  ComponentDef,
  SpecSheet,
  CodeModule,
  AgentRun,
} from './types';

const sampleTokens: DesignTokens = {
  colors: {
    'primary': '#6366f1',
    'primary-dark': '#4f46e5',
    'primary-light': '#818cf8',
    'secondary': '#ec4899',
    'secondary-dark': '#db2777',
    'secondary-light': '#f472b6',
    'success': '#22c55e',
    'warning': '#f59e0b',
    'error': '#ef4444',
    'bg-base': '#0a0a0a',
    'bg-surface': '#111111',
    'bg-raised': '#1a1a1a',
    'text-primary': '#ffffff',
    'text-secondary': '#a1a1aa',
    'text-muted': '#71717a',
    'border-subtle': '#27272a',
    'border-default': '#3f3f46',
  },
  typography: {
    'heading-1': {
      fontFamily: "'Inter', sans-serif",
      fontSize: '2.5rem',
      fontWeight: 700,
      lineHeight: '1.2',
      letterSpacing: '-0.02em',
    },
    'heading-2': {
      fontFamily: "'Inter', sans-serif",
      fontSize: '2rem',
      fontWeight: 600,
      lineHeight: '1.3',
      letterSpacing: '-0.01em',
    },
    'heading-3': {
      fontFamily: "'Inter', sans-serif",
      fontSize: '1.5rem',
      fontWeight: 600,
      lineHeight: '1.4',
    },
    'body': {
      fontFamily: "'Inter', sans-serif",
      fontSize: '1rem',
      fontWeight: 400,
      lineHeight: '1.6',
    },
    'body-small': {
      fontFamily: "'Inter', sans-serif",
      fontSize: '0.875rem',
      fontWeight: 400,
      lineHeight: '1.5',
    },
    'caption': {
      fontFamily: "'Inter', sans-serif",
      fontSize: '0.75rem',
      fontWeight: 500,
      lineHeight: '1.4',
      letterSpacing: '0.02em',
    },
    'mono': {
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: '0.875rem',
      fontWeight: 400,
      lineHeight: '1.6',
    },
  },
  spacing: {
    'xs': '0.25rem',
    'sm': '0.5rem',
    'md': '1rem',
    'lg': '1.5rem',
    'xl': '2rem',
    '2xl': '3rem',
    '3xl': '4rem',
  },
  radii: {
    'none': '0',
    'sm': '0.25rem',
    'md': '0.5rem',
    'lg': '0.75rem',
    'xl': '1rem',
    'full': '9999px',
  },
  shadows: {
    'sm': '0 1px 2px rgba(0, 0, 0, 0.05)',
    'md': '0 4px 6px rgba(0, 0, 0, 0.1)',
    'lg': '0 10px 15px rgba(0, 0, 0, 0.15)',
    'xl': '0 20px 25px rgba(0, 0, 0, 0.2)',
    'glow-primary': '0 0 20px rgba(99, 102, 241, 0.3)',
    'glow-secondary': '0 0 20px rgba(236, 72, 153, 0.3)',
  },
};

const sampleComponents: ComponentDef[] = [
  {
    id: 'comp-001',
    name: 'Button',
    description: 'Primary action button with multiple variants and states',
    category: 'Primitives',
    props: [
      { name: 'variant', type: "'primary' | 'secondary' | 'ghost'", required: false, default: "'primary'" },
      { name: 'size', type: "'sm' | 'md' | 'lg'", required: false, default: "'md'" },
      { name: 'disabled', type: 'boolean', required: false, default: 'false' },
      { name: 'loading', type: 'boolean', required: false, default: 'false' },
      { name: 'children', type: 'ReactNode', required: true },
      { name: 'onClick', type: '() => void', required: false },
    ],
    variants: ['primary', 'secondary', 'ghost', 'danger'],
    preview_uri: null,
    code_module_id: 'mod-001',
    status: 'approved',
  },
  {
    id: 'comp-002',
    name: 'Input',
    description: 'Text input field with label and validation states',
    category: 'Forms',
    props: [
      { name: 'label', type: 'string', required: false },
      { name: 'placeholder', type: 'string', required: false },
      { name: 'value', type: 'string', required: true },
      { name: 'onChange', type: '(value: string) => void', required: true },
      { name: 'error', type: 'string', required: false },
      { name: 'disabled', type: 'boolean', required: false, default: 'false' },
    ],
    variants: ['default', 'filled', 'outlined'],
    preview_uri: null,
    code_module_id: 'mod-002',
    status: 'approved',
  },
  {
    id: 'comp-003',
    name: 'Card',
    description: 'Container component with optional header, body, and footer',
    category: 'Layout',
    props: [
      { name: 'title', type: 'string', required: false },
      { name: 'subtitle', type: 'string', required: false },
      { name: 'children', type: 'ReactNode', required: true },
      { name: 'footer', type: 'ReactNode', required: false },
      { name: 'padding', type: "'none' | 'sm' | 'md' | 'lg'", required: false, default: "'md'" },
    ],
    variants: ['default', 'elevated', 'outlined'],
    preview_uri: null,
    code_module_id: null,
    status: 'review',
  },
  {
    id: 'comp-004',
    name: 'Modal',
    description: 'Dialog overlay for focused user interactions',
    category: 'Overlay',
    props: [
      { name: 'isOpen', type: 'boolean', required: true },
      { name: 'onClose', type: '() => void', required: true },
      { name: 'title', type: 'string', required: false },
      { name: 'children', type: 'ReactNode', required: true },
      { name: 'size', type: "'sm' | 'md' | 'lg' | 'full'", required: false, default: "'md'" },
    ],
    variants: ['default', 'sheet', 'fullscreen'],
    preview_uri: null,
    code_module_id: null,
    status: 'draft',
  },
  {
    id: 'comp-005',
    name: 'Toast',
    description: 'Notification toast for feedback messages',
    category: 'Feedback',
    props: [
      { name: 'message', type: 'string', required: true },
      { name: 'type', type: "'info' | 'success' | 'warning' | 'error'", required: false, default: "'info'" },
      { name: 'duration', type: 'number', required: false, default: '3000' },
      { name: 'onDismiss', type: '() => void', required: false },
    ],
    variants: ['info', 'success', 'warning', 'error'],
    preview_uri: null,
    code_module_id: null,
    status: 'draft',
  },
];

const sampleSpecs: SpecSheet[] = [
  {
    id: 'spec-001',
    name: 'User Authentication Flow',
    status: 'approved',
    user_story: 'As a user, I want to sign in with email/password or social providers so that I can access my account securely.',
    acceptance_criteria: [
      'Email/password login with validation',
      'Google OAuth integration',
      'GitHub OAuth integration',
      'Remember me functionality',
      'Password reset flow',
      'Session management with refresh tokens',
    ],
    edge_cases: [
      'Invalid credentials - show clear error message',
      'Rate limiting after 5 failed attempts',
      'Network failure - retry with exponential backoff',
      'OAuth popup blocked - show fallback',
      'Session expired - redirect to login',
    ],
    api_contracts: [
      {
        method: 'POST',
        path: '/api/auth/login',
        request_schema: { email: 'string', password: 'string', remember: 'boolean' },
        response_schema: { user: 'User', token: 'string', refreshToken: 'string' },
        description: 'Authenticate user with email/password',
      },
      {
        method: 'POST',
        path: '/api/auth/refresh',
        request_schema: { refreshToken: 'string' },
        response_schema: { token: 'string', refreshToken: 'string' },
        description: 'Refresh authentication tokens',
      },
    ],
    analytics_events: [
      'auth.login.started',
      'auth.login.success',
      'auth.login.failed',
      'auth.logout',
      'auth.session.expired',
    ],
    error_states: [
      'Invalid credentials',
      'Account locked',
      'Network error',
      'Server error',
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
  {
    id: 'spec-002',
    name: 'Dashboard Overview',
    status: 'review',
    user_story: 'As a user, I want to see a dashboard with key metrics and recent activity so that I can quickly understand my account status.',
    acceptance_criteria: [
      'Display key metrics cards',
      'Show recent activity feed',
      'Quick action buttons',
      'Data refresh on interval',
      'Loading states for all sections',
    ],
    edge_cases: [
      'No data - show empty state',
      'Partial data load failure - show available data with error indicator',
      'Large data sets - paginate activity feed',
    ],
    api_contracts: [
      {
        method: 'GET',
        path: '/api/dashboard/metrics',
        response_schema: { metrics: 'Metric[]' },
        description: 'Get dashboard metrics',
      },
      {
        method: 'GET',
        path: '/api/dashboard/activity',
        response_schema: { activities: 'Activity[]', hasMore: 'boolean' },
        description: 'Get recent activity feed',
      },
    ],
    analytics_events: [
      'dashboard.viewed',
      'dashboard.metric.clicked',
      'dashboard.activity.expanded',
    ],
    error_states: [
      'Failed to load metrics',
      'Failed to load activity',
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'spec-003',
    name: 'Settings Page',
    status: 'draft',
    user_story: 'As a user, I want to manage my account settings including profile, notifications, and security preferences.',
    acceptance_criteria: [
      'Profile information editing',
      'Avatar upload',
      'Notification preferences',
      'Security settings (2FA, sessions)',
      'Theme preferences',
    ],
    edge_cases: [
      'Avatar upload too large - show size limit',
      'Unsaved changes - prompt before navigation',
    ],
    api_contracts: [],
    analytics_events: [
      'settings.viewed',
      'settings.profile.updated',
      'settings.notifications.updated',
    ],
    error_states: [
      'Failed to save changes',
      'Upload failed',
    ],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
];

const sampleModules: CodeModule[] = [
  {
    id: 'mod-001',
    name: 'Button.tsx',
    type: 'component',
    language: 'typescript',
    artifact_id: null,
    spec_id: null,
    tests_artifact_id: null,
    status: 'approved',
    preview: `import styled from 'styled-components';

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
}

export function Button({
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  children,
  onClick
}: ButtonProps) {
  return (
    <StyledButton
      $variant={variant}
      $size={size}
      disabled={disabled || loading}
      onClick={onClick}
    >
      {loading ? <Spinner /> : children}
    </StyledButton>
  );
}`,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(),
  },
  {
    id: 'mod-002',
    name: 'Input.tsx',
    type: 'component',
    language: 'typescript',
    artifact_id: null,
    spec_id: null,
    tests_artifact_id: null,
    status: 'approved',
    preview: `import styled from 'styled-components';

interface InputProps {
  label?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

export function Input({
  label,
  placeholder,
  value,
  onChange,
  error,
  disabled
}: InputProps) {
  return (
    <InputWrapper>
      {label && <Label>{label}</Label>}
      <StyledInput
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        $hasError={!!error}
      />
      {error && <ErrorText>{error}</ErrorText>}
    </InputWrapper>
  );
}`,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  },
  {
    id: 'mod-003',
    name: 'useAuth.ts',
    type: 'hook',
    language: 'typescript',
    artifact_id: null,
    spec_id: 'spec-001',
    tests_artifact_id: null,
    status: 'reviewed',
    preview: `import { create } from 'zustand';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    set({ user: response.user, isAuthenticated: true });
  },
  logout: () => set({ user: null, isAuthenticated: false }),
}));`,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  },
];

export const sampleProjects: ForgeProject[] = [
  {
    id: 'proj-forge-001',
    workspace_id: 'ws-demo-001',
    name: 'Acme Design System',
    world_id: 'world-forge-proj-forge-001',
    world_version: '2.0.0',
    design_system: {
      tokens: sampleTokens,
      components: sampleComponents,
    },
    specs: sampleSpecs,
    modules: sampleModules,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'proj-forge-002',
    workspace_id: 'ws-demo-001',
    name: 'New Project',
    world_id: 'world-forge-proj-forge-002',
    world_version: '0.1.0',
    design_system: {
      tokens: {
        colors: {},
        typography: {},
        spacing: {},
        radii: {},
        shadows: {},
      },
      components: [],
    },
    specs: [],
    modules: [],
    created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
  },
];

export const sampleRuns: AgentRun[] = [
  {
    id: 'run-f001',
    agent_id: 'forge-scaffold-v1',
    agent_name: 'Forge Scaffold Agent',
    status: 'completed',
    prompt: 'Generate a Card component with header, body, and footer sections',
    toolchain: 'forge-scaffold',
    started_at: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
    completed_at: new Date(Date.now() - 1000 * 60 * 17).toISOString(),
    output_preview: 'Generated Card.tsx with styled-components...',
    cost_usd: 0.38,
    generated_code: `import styled from 'styled-components';

interface CardProps {
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const CardContainer = styled.div\`
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radii-lg);
  overflow: hidden;
\`;

export function Card({ title, children, footer }: CardProps) {
  return (
    <CardContainer>
      {title && <CardHeader>{title}</CardHeader>}
      <CardBody>{children}</CardBody>
      {footer && <CardFooter>{footer}</CardFooter>}
    </CardContainer>
  );
}`,
    target_file: 'src/components/Card.tsx',
  },
  {
    id: 'run-f002',
    agent_id: 'forge-design-v1',
    agent_name: 'Forge Design Agent',
    status: 'completed',
    prompt: 'Add dark theme color tokens based on the existing primary palette',
    toolchain: 'forge-design',
    started_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    completed_at: new Date(Date.now() - 1000 * 60 * 57).toISOString(),
    output_preview: 'Added 8 new color tokens for dark theme...',
    cost_usd: 0.22,
  },
];

// Available agents for Forge
export const forgeAgents = [
  {
    id: 'forge-scaffold-v1',
    name: 'Forge Scaffold Agent',
    description: 'Generates code scaffolds from specs or component definitions. Creates boilerplate with proper types.',
    price_usd: 0.40,
    tasks: ['scaffold', 'generate', 'boilerplate'],
  },
  {
    id: 'forge-design-v1',
    name: 'Forge Design Agent',
    description: 'Creates and refines design tokens. Suggests color harmonies, typography scales.',
    price_usd: 0.25,
    tasks: ['tokens', 'colors', 'typography'],
  },
  {
    id: 'forge-refactor-v1',
    name: 'Forge Refactor Agent',
    description: 'Safe refactoring with diff preview. Extracts components, renames, restructures.',
    price_usd: 0.35,
    tasks: ['refactor', 'extract', 'rename'],
  },
  {
    id: 'forge-test-v1',
    name: 'Forge Test Agent',
    description: 'Generates test plans and test code. Covers edge cases from specs.',
    price_usd: 0.30,
    tasks: ['test', 'coverage', 'edge-cases'],
  },
];
