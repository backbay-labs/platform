/**
 * Smart Onboarding Types
 */

export type OnboardingStep =
  | 'welcome'
  | 'workspace'
  | 'integrations'
  | 'ai-providers'
  | 'cloud-sync'
  | 'tour'
  | 'complete';

export interface OnboardingProgress {
  currentStep: OnboardingStep;
  completedSteps: OnboardingStep[];
  skippedSteps: OnboardingStep[];
  startedAt: string;
  completedAt?: string;
}

export interface OnboardingConfig {
  showOnStartup: boolean;
  hasCompletedOnboarding: boolean;
  lastShownAt?: string;
}

export interface WorkspaceSetup {
  name: string;
  path?: string;
  template?: 'blank' | 'game-dev' | 'asset-pipeline' | 'automation';
}

export interface IntegrationSetup {
  selectedIntegrations: string[];
}

export interface AIProviderSetup {
  anthropicApiKey?: string;
  openaiApiKey?: string;
  preferredProvider: 'anthropic' | 'openai' | 'auto';
}

export interface OnboardingData {
  workspace?: WorkspaceSetup;
  integrations?: IntegrationSetup;
  aiProviders?: AIProviderSetup;
  syncEnabled?: boolean;
}
