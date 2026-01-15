/**
 * Integration Actions Module
 *
 * Makes integrations actionable with quick commands.
 */

// Types
export type {
  ActionCategory,
  IntegrationAction,
  ActionContext,
  ChatMessage,
  ChatSession,
  UploadTarget,
  DeploymentConfig,
  DeploymentStatus,
  CreateIssueInput,
  IssueResult,
  ComputeInstance,
} from './types';

// Registry
export {
  getActionsForIntegration,
  getActionsByCategory,
  getAction,
  getAllActions,
  getActionsWithShortcuts,
  actionRegistry,
} from './registry';

// Components
export { QuickActionsPanel } from './QuickActionsPanel';
export { InlineChatWidget } from './InlineChatWidget';
export { FileUploadDropzone } from './FileUploadDropzone';
