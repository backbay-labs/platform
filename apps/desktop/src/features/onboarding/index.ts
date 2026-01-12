/**
 * Smart Onboarding Module
 *
 * Guided first-run wizard for new users.
 */

// Types
export type {
  OnboardingStep,
  OnboardingProgress,
  OnboardingConfig,
  WorkspaceSetup,
  IntegrationSetup,
  AIProviderSetup,
  OnboardingData,
} from './types';

// Components
export { OnboardingWizard } from './OnboardingWizard';

// Hooks
export { useOnboarding } from './useOnboarding';
