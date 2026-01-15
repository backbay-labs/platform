/**
 * Smart Onboarding Wizard
 *
 * Multi-step wizard to guide new users through initial setup.
 */

import React, { useState, useCallback, useEffect } from 'react';
import type {
  OnboardingStep,
  OnboardingProgress,
  WorkspaceSetup,
  AIProviderSetup,
  OnboardingData,
} from './types';

// =============================================================================
// Constants
// =============================================================================

const STORAGE_KEY = 'cyntra-onboarding-progress';
const CONFIG_KEY = 'cyntra-onboarding-config';

const STEPS: OnboardingStep[] = [
  'welcome',
  'workspace',
  'integrations',
  'ai-providers',
  'cloud-sync',
  'tour',
  'complete',
];

const STEP_INFO: Record<OnboardingStep, { title: string; description: string }> = {
  welcome: {
    title: 'Welcome to Cyntra',
    description: 'Your AI-powered mission control for game development',
  },
  workspace: {
    title: 'Setup Your Workspace',
    description: 'Configure your first project',
  },
  integrations: {
    title: 'Connect Integrations',
    description: 'Link your favorite tools and services',
  },
  'ai-providers': {
    title: 'AI Providers',
    description: 'Configure your AI model providers',
  },
  'cloud-sync': {
    title: 'Cloud Sync',
    description: 'Enable cloud synchronization',
  },
  tour: {
    title: 'Quick Tour',
    description: 'Learn the key features',
  },
  complete: {
    title: 'All Set!',
    description: 'You\'re ready to start building',
  },
};

// =============================================================================
// Main Component
// =============================================================================

interface OnboardingWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: (data: OnboardingData) => void;
}

export function OnboardingWizard({ isOpen, onClose, onComplete }: OnboardingWizardProps) {
  const [progress, setProgress] = useState<OnboardingProgress>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {
      // Ignore parse errors
    }
    return {
      currentStep: 'welcome',
      completedSteps: [],
      skippedSteps: [],
      startedAt: new Date().toISOString(),
    };
  });

  const [data, setData] = useState<OnboardingData>({});

  // Save progress to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  }, [progress]);

  const currentStepIndex = STEPS.indexOf(progress.currentStep);
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === STEPS.length - 1;

  const goToStep = useCallback((step: OnboardingStep) => {
    setProgress(prev => ({
      ...prev,
      currentStep: step,
    }));
  }, []);

  const nextStep = useCallback(() => {
    const nextIndex = currentStepIndex + 1;
    if (nextIndex < STEPS.length) {
      setProgress(prev => ({
        ...prev,
        currentStep: STEPS[nextIndex],
        completedSteps: [...new Set([...prev.completedSteps, progress.currentStep])],
      }));
    }
  }, [currentStepIndex, progress.currentStep]);

  const prevStep = useCallback(() => {
    const prevIndex = currentStepIndex - 1;
    if (prevIndex >= 0) {
      goToStep(STEPS[prevIndex]);
    }
  }, [currentStepIndex, goToStep]);

  const skipStep = useCallback(() => {
    setProgress(prev => ({
      ...prev,
      skippedSteps: [...new Set([...prev.skippedSteps, progress.currentStep])],
    }));
    nextStep();
  }, [nextStep, progress.currentStep]);

  const handleComplete = useCallback(() => {
    setProgress(prev => ({
      ...prev,
      completedAt: new Date().toISOString(),
    }));

    // Mark onboarding as complete
    localStorage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        showOnStartup: false,
        hasCompletedOnboarding: true,
        lastShownAt: new Date().toISOString(),
      })
    );

    onComplete(data);
  }, [data, onComplete]);

  const updateData = useCallback(<K extends keyof OnboardingData>(
    key: K,
    value: OnboardingData[K]
  ) => {
    setData(prev => ({ ...prev, [key]: value }));
  }, []);

  if (!isOpen) return null;

  const stepInfo = STEP_INFO[progress.currentStep];

  return (
    <div className="onboarding-overlay">
      <div className="onboarding-wizard">
        {/* Progress Bar */}
        <div className="onboarding-progress">
          {STEPS.map((step, idx) => (
            <div
              key={step}
              className={`onboarding-progress__step ${
                progress.completedSteps.includes(step)
                  ? 'onboarding-progress__step--completed'
                  : progress.currentStep === step
                    ? 'onboarding-progress__step--active'
                    : ''
              }`}
              onClick={() => {
                if (progress.completedSteps.includes(step) || idx <= currentStepIndex) {
                  goToStep(step);
                }
              }}
            >
              <div className="onboarding-progress__dot">
                {progress.completedSteps.includes(step) ? '✓' : idx + 1}
              </div>
              <span className="onboarding-progress__label">{STEP_INFO[step].title}</span>
            </div>
          ))}
        </div>

        {/* Step Content */}
        <div className="onboarding-content">
          <div className="onboarding-header">
            <h1>{stepInfo.title}</h1>
            <p>{stepInfo.description}</p>
          </div>

          <div className="onboarding-body">
            {progress.currentStep === 'welcome' && (
              <WelcomeStep />
            )}
            {progress.currentStep === 'workspace' && (
              <WorkspaceStep
                value={data.workspace}
                onChange={(value) => updateData('workspace', value)}
              />
            )}
            {progress.currentStep === 'integrations' && (
              <IntegrationsStep
                value={data.integrations}
                onChange={(value) => updateData('integrations', value)}
              />
            )}
            {progress.currentStep === 'ai-providers' && (
              <AIProvidersStep
                value={data.aiProviders}
                onChange={(value) => updateData('aiProviders', value)}
              />
            )}
            {progress.currentStep === 'cloud-sync' && (
              <CloudSyncStep
                value={data.syncEnabled}
                onChange={(value) => updateData('syncEnabled', value)}
              />
            )}
            {progress.currentStep === 'tour' && (
              <TourStep />
            )}
            {progress.currentStep === 'complete' && (
              <CompleteStep data={data} />
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="onboarding-footer">
          <div className="onboarding-footer__left">
            {!isFirstStep && !isLastStep && (
              <button
                className="onboarding-btn onboarding-btn--ghost"
                onClick={prevStep}
              >
                Back
              </button>
            )}
          </div>

          <div className="onboarding-footer__right">
            {!isFirstStep && !isLastStep && (
              <button
                className="onboarding-btn onboarding-btn--ghost"
                onClick={skipStep}
              >
                Skip
              </button>
            )}

            {isLastStep ? (
              <button
                className="onboarding-btn onboarding-btn--primary"
                onClick={handleComplete}
              >
                Get Started
              </button>
            ) : (
              <button
                className="onboarding-btn onboarding-btn--primary"
                onClick={nextStep}
              >
                {isFirstStep ? 'Begin Setup' : 'Continue'}
              </button>
            )}
          </div>
        </div>

        {/* Close Button */}
        <button
          className="onboarding-close"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Step Components
// =============================================================================

function WelcomeStep() {
  return (
    <div className="onboarding-step onboarding-step--welcome">
      <div className="onboarding-welcome__hero">
        <div className="onboarding-welcome__logo">
          <span className="onboarding-welcome__logo-icon">◆</span>
          <span className="onboarding-welcome__logo-text">CYNTRA</span>
        </div>
      </div>

      <div className="onboarding-welcome__features">
        <div className="onboarding-welcome__feature">
          <span className="onboarding-welcome__feature-icon">🎮</span>
          <h3>Build Worlds</h3>
          <p>Create and manage 3D game worlds with AI-powered automation</p>
        </div>
        <div className="onboarding-welcome__feature">
          <span className="onboarding-welcome__feature-icon">🤖</span>
          <h3>AI Agents</h3>
          <p>Dispatch autonomous agents to handle complex development tasks</p>
        </div>
        <div className="onboarding-welcome__feature">
          <span className="onboarding-welcome__feature-icon">🔄</span>
          <h3>Cloud Sync</h3>
          <p>Synchronize your projects and collaborate with your team</p>
        </div>
      </div>
    </div>
  );
}

interface WorkspaceStepProps {
  value?: WorkspaceSetup;
  onChange: (value: WorkspaceSetup) => void;
}

function WorkspaceStep({ value, onChange }: WorkspaceStepProps) {
  const [name, setName] = useState(value?.name || '');
  const [template, setTemplate] = useState<WorkspaceSetup['template']>(value?.template || 'blank');

  useEffect(() => {
    onChange({ name, template });
  }, [name, template, onChange]);

  const templates = [
    { id: 'blank', name: 'Blank Project', icon: '📄', desc: 'Start from scratch' },
    { id: 'game-dev', name: 'Game Development', icon: '🎮', desc: 'Full game pipeline setup' },
    { id: 'asset-pipeline', name: 'Asset Pipeline', icon: '🎨', desc: 'Focus on 3D assets' },
    { id: 'automation', name: 'Automation', icon: '🤖', desc: 'Task automation focus' },
  ];

  return (
    <div className="onboarding-step onboarding-step--workspace">
      <div className="onboarding-field">
        <label>Project Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My Awesome Game"
          autoFocus
        />
      </div>

      <div className="onboarding-field">
        <label>Choose a Template</label>
        <div className="onboarding-templates">
          {templates.map((t) => (
            <button
              key={t.id}
              className={`onboarding-template ${template === t.id ? 'onboarding-template--selected' : ''}`}
              onClick={() => setTemplate(t.id as WorkspaceSetup['template'])}
            >
              <span className="onboarding-template__icon">{t.icon}</span>
              <span className="onboarding-template__name">{t.name}</span>
              <span className="onboarding-template__desc">{t.desc}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface IntegrationsStepProps {
  value?: { selectedIntegrations: string[] };
  onChange: (value: { selectedIntegrations: string[] }) => void;
}

function IntegrationsStep({ value, onChange }: IntegrationsStepProps) {
  const [selected, setSelected] = useState<Set<string>>(
    new Set(value?.selectedIntegrations || [])
  );

  useEffect(() => {
    onChange({ selectedIntegrations: Array.from(selected) });
  }, [selected, onChange]);

  const integrations = [
    { id: 'github', name: 'GitHub', icon: '🐙', popular: true },
    { id: 'discord', name: 'Discord', icon: '💬', popular: true },
    { id: 'slack', name: 'Slack', icon: '💬', popular: true },
    { id: 'linear', name: 'Linear', icon: '📋', popular: true },
    { id: 'notion', name: 'Notion', icon: '📝', popular: false },
    { id: 'figma', name: 'Figma', icon: '🎨', popular: false },
    { id: 'vercel', name: 'Vercel', icon: '▲', popular: false },
    { id: 'supabase', name: 'Supabase', icon: '⚡', popular: false },
  ];

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="onboarding-step onboarding-step--integrations">
      <p className="onboarding-hint">
        Select the integrations you&apos;d like to set up. You can always add more later.
      </p>

      <div className="onboarding-integrations-grid">
        {integrations.map((integration) => (
          <button
            key={integration.id}
            className={`onboarding-integration ${
              selected.has(integration.id) ? 'onboarding-integration--selected' : ''
            }`}
            onClick={() => toggle(integration.id)}
          >
            <span className="onboarding-integration__icon">{integration.icon}</span>
            <span className="onboarding-integration__name">{integration.name}</span>
            {integration.popular && (
              <span className="onboarding-integration__badge">Popular</span>
            )}
            {selected.has(integration.id) && (
              <span className="onboarding-integration__check">✓</span>
            )}
          </button>
        ))}
      </div>

      <p className="onboarding-note">
        {selected.size} integration{selected.size !== 1 ? 's' : ''} selected
      </p>
    </div>
  );
}

interface AIProvidersStepProps {
  value?: AIProviderSetup;
  onChange: (value: AIProviderSetup) => void;
}

function AIProvidersStep({ value, onChange }: AIProvidersStepProps) {
  const [anthropicKey, setAnthropicKey] = useState(value?.anthropicApiKey || '');
  const [openaiKey, setOpenaiKey] = useState(value?.openaiApiKey || '');
  const [preferred, setPreferred] = useState<AIProviderSetup['preferredProvider']>(
    value?.preferredProvider || 'auto'
  );

  useEffect(() => {
    onChange({
      anthropicApiKey: anthropicKey || undefined,
      openaiApiKey: openaiKey || undefined,
      preferredProvider: preferred,
    });
  }, [anthropicKey, openaiKey, preferred, onChange]);

  return (
    <div className="onboarding-step onboarding-step--ai-providers">
      <p className="onboarding-hint">
        Add your API keys to enable AI features. Keys are stored securely on your device.
      </p>

      <div className="onboarding-providers">
        <div className="onboarding-provider">
          <div className="onboarding-provider__header">
            <span className="onboarding-provider__logo" style={{ color: '#d97706' }}>◆</span>
            <span className="onboarding-provider__name">Anthropic</span>
            {anthropicKey && <span className="onboarding-provider__status">✓</span>}
          </div>
          <input
            type="password"
            value={anthropicKey}
            onChange={(e) => setAnthropicKey(e.target.value)}
            placeholder="sk-ant-..."
          />
        </div>

        <div className="onboarding-provider">
          <div className="onboarding-provider__header">
            <span className="onboarding-provider__logo" style={{ color: '#10b981' }}>◯</span>
            <span className="onboarding-provider__name">OpenAI</span>
            {openaiKey && <span className="onboarding-provider__status">✓</span>}
          </div>
          <input
            type="password"
            value={openaiKey}
            onChange={(e) => setOpenaiKey(e.target.value)}
            placeholder="sk-..."
          />
        </div>
      </div>

      <div className="onboarding-field">
        <label>Preferred Provider</label>
        <div className="onboarding-radio-group">
          <label className={`onboarding-radio ${preferred === 'auto' ? 'onboarding-radio--selected' : ''}`}>
            <input
              type="radio"
              checked={preferred === 'auto'}
              onChange={() => setPreferred('auto')}
            />
            <span>Auto (Best available)</span>
          </label>
          <label className={`onboarding-radio ${preferred === 'anthropic' ? 'onboarding-radio--selected' : ''}`}>
            <input
              type="radio"
              checked={preferred === 'anthropic'}
              onChange={() => setPreferred('anthropic')}
            />
            <span>Anthropic (Claude)</span>
          </label>
          <label className={`onboarding-radio ${preferred === 'openai' ? 'onboarding-radio--selected' : ''}`}>
            <input
              type="radio"
              checked={preferred === 'openai'}
              onChange={() => setPreferred('openai')}
            />
            <span>OpenAI (GPT)</span>
          </label>
        </div>
      </div>
    </div>
  );
}

interface CloudSyncStepProps {
  value?: boolean;
  onChange: (value: boolean) => void;
}

function CloudSyncStep({ value, onChange }: CloudSyncStepProps) {
  const [enabled, setEnabled] = useState(value ?? false);

  useEffect(() => {
    onChange(enabled);
  }, [enabled, onChange]);

  return (
    <div className="onboarding-step onboarding-step--cloud-sync">
      <div className="onboarding-sync-hero">
        <div className="onboarding-sync-icon">☁️</div>
        <h3>Cyntra Cloud</h3>
        <p>
          Sync your projects, collaborate with your team, and access your work from anywhere.
        </p>
      </div>

      <div className="onboarding-sync-toggle">
        <button
          className={`onboarding-toggle ${enabled ? 'onboarding-toggle--active' : ''}`}
          onClick={() => setEnabled(!enabled)}
        >
          <span className="onboarding-toggle__track">
            <span className="onboarding-toggle__thumb" />
          </span>
          <span className="onboarding-toggle__label">
            {enabled ? 'Cloud Sync Enabled' : 'Enable Cloud Sync'}
          </span>
        </button>
      </div>

      {enabled && (
        <div className="onboarding-sync-features">
          <div className="onboarding-sync-feature">
            <span>✓</span> Real-time project synchronization
          </div>
          <div className="onboarding-sync-feature">
            <span>✓</span> Team collaboration
          </div>
          <div className="onboarding-sync-feature">
            <span>✓</span> Version history and rollback
          </div>
          <div className="onboarding-sync-feature">
            <span>✓</span> Secure cloud storage for assets
          </div>
        </div>
      )}

      <p className="onboarding-note">
        {enabled
          ? "You'll be prompted to sign in after setup."
          : 'You can enable cloud sync later in settings.'}
      </p>
    </div>
  );
}

function TourStep() {
  const features = [
    {
      icon: '🌐',
      title: 'Universe',
      desc: 'Your central hub for worlds and projects',
      shortcut: '⌘1',
    },
    {
      icon: '📊',
      title: 'Kernel',
      desc: 'Monitor AI agents and task execution',
      shortcut: '⌘2',
    },
    {
      icon: '🔍',
      title: 'Search',
      desc: 'Find anything with ⌘K',
      shortcut: '⌘K',
    },
    {
      icon: '⚙️',
      title: 'Integrations',
      desc: 'Connect your tools and services',
      shortcut: '⌘,',
    },
  ];

  return (
    <div className="onboarding-step onboarding-step--tour">
      <p className="onboarding-hint">
        Here&apos;s a quick overview of the key areas in Cyntra.
      </p>

      <div className="onboarding-tour-grid">
        {features.map((feature) => (
          <div key={feature.title} className="onboarding-tour-item">
            <span className="onboarding-tour-item__icon">{feature.icon}</span>
            <div className="onboarding-tour-item__content">
              <h4>{feature.title}</h4>
              <p>{feature.desc}</p>
            </div>
            <span className="onboarding-tour-item__shortcut">{feature.shortcut}</span>
          </div>
        ))}
      </div>

      <div className="onboarding-tip">
        <span className="onboarding-tip__icon">💡</span>
        <span>
          Press <kbd>⌘K</kbd> anytime to open the command palette and quickly navigate or run actions.
        </span>
      </div>
    </div>
  );
}

interface CompleteStepProps {
  data: OnboardingData;
}

function CompleteStep({ data }: CompleteStepProps) {
  const setupItems = [
    { done: !!data.workspace?.name, label: 'Workspace configured' },
    {
      done: (data.integrations?.selectedIntegrations?.length || 0) > 0,
      label: `${data.integrations?.selectedIntegrations?.length || 0} integrations selected`,
    },
    {
      done: !!data.aiProviders?.anthropicApiKey || !!data.aiProviders?.openaiApiKey,
      label: 'AI providers configured',
    },
    { done: data.syncEnabled, label: 'Cloud sync enabled' },
  ];

  return (
    <div className="onboarding-step onboarding-step--complete">
      <div className="onboarding-complete-hero">
        <span className="onboarding-complete-icon">🎉</span>
        <h2>You&apos;re All Set!</h2>
        <p>Your Cyntra workspace is ready to go.</p>
      </div>

      <div className="onboarding-complete-summary">
        <h4>Setup Summary</h4>
        <div className="onboarding-complete-items">
          {setupItems.map((item, idx) => (
            <div
              key={idx}
              className={`onboarding-complete-item ${
                item.done ? 'onboarding-complete-item--done' : ''
              }`}
            >
              <span className="onboarding-complete-item__icon">
                {item.done ? '✓' : '○'}
              </span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default OnboardingWizard;
