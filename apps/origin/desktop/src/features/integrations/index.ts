/**
 * Integrations Feature Module
 *
 * Unified hub for managing external service connections.
 */

// Types
export type {
  IntegrationCategory,
  AuthMethod,
  OAuthConfig,
  ConfigField,
  IntegrationDefinition,
  IntegrationCapability,
  ConnectionStatus,
  IntegrationConnection,
  UsageStats,
  ConnectionTestResult,
  IntegrationsState,
  SecureStorageAPI,
} from './types';

export { CATEGORY_LABELS, CATEGORY_ICONS } from './types';

// Storage
export {
  secureStorage,
  getSecureStorage,
  loadConnections,
  saveConnections,
  updateConnection,
  removeConnection,
} from './secureStorage';

// Definitions
export {
  allIntegrations,
  integrationRegistry,
  integrationsByCategory,
  getIntegration,
  getIntegrationsByCategory,
  getIntegrationsByCapability,
  searchIntegrations,
  integrationCount,
  categoryOrder,
} from './definitions';

// Individual integration exports
export {
  anthropicIntegration,
  openaiIntegration,
  supabaseIntegration,
  githubIntegration,
  runpodIntegration,
  meshyIntegration,
  vercelIntegration,
  linearIntegration,
  blenderIntegration,
  huggingfaceIntegration,
} from './definitions';

// Context & Hooks
export {
  IntegrationsProvider,
  useIntegrations,
  useIntegration,
  useIntegrationStatus,
  useConnectedCount,
  useIntegrationsByCategory,
} from './context';

// Components
export {
  IntegrationCard,
  IntegrationCardSkeleton,
  IntegrationModal,
  IntegrationsView,
  IntegrationsStatusIndicator,
} from './components';

// Connection Testing
export {
  testIntegrationConnection,
  connectionTesters,
  testAnthropic,
  testOpenAI,
  testSupabase,
  testGitHub,
  testRunPod,
  testMeshy,
  testHuggingFace,
} from './connectionTesters';

// Actions
export type {
  ActionCategory,
  IntegrationAction,
  ActionContext,
  ChatMessage,
  ChatSession,
} from './actions';

export {
  QuickActionsPanel,
  InlineChatWidget,
  FileUploadDropzone,
  getActionsForIntegration,
  getActionsByCategory,
  getAction,
  getAllActions,
  actionRegistry,
} from './actions';
