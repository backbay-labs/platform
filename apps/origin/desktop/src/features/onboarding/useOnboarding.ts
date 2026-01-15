/**
 * useOnboarding - Hook for managing onboarding state
 */

import { useState, useEffect, useCallback } from 'react';
import type { OnboardingConfig, OnboardingData } from './types';

const CONFIG_KEY = 'cyntra-onboarding-config';

interface UseOnboardingReturn {
  /** Whether to show the onboarding wizard */
  shouldShowOnboarding: boolean;
  /** Whether onboarding has been completed */
  hasCompletedOnboarding: boolean;
  /** Open the onboarding wizard */
  openOnboarding: () => void;
  /** Close the onboarding wizard */
  closeOnboarding: () => void;
  /** Mark onboarding as completed */
  completeOnboarding: (data: OnboardingData) => void;
  /** Reset onboarding (for testing) */
  resetOnboarding: () => void;
  /** Whether wizard is currently open */
  isOpen: boolean;
}

const DEFAULT_CONFIG: OnboardingConfig = {
  showOnStartup: true,
  hasCompletedOnboarding: false,
};

export function useOnboarding(): UseOnboardingReturn {
  const [config, setConfig] = useState<OnboardingConfig>(() => {
    try {
      const stored = localStorage.getItem(CONFIG_KEY);
      if (stored) return JSON.parse(stored);
    } catch {
      // Ignore parse errors
    }
    return DEFAULT_CONFIG;
  });

  const [isOpen, setIsOpen] = useState(false);

  // Save config to localStorage
  useEffect(() => {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  }, [config]);

  // Auto-open on first run
  useEffect(() => {
    if (config.showOnStartup && !config.hasCompletedOnboarding) {
      // Small delay to let the app render first
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [config.showOnStartup, config.hasCompletedOnboarding]);

  const openOnboarding = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closeOnboarding = useCallback(() => {
    setIsOpen(false);
    // Mark that we've shown it
    setConfig(prev => ({
      ...prev,
      lastShownAt: new Date().toISOString(),
    }));
  }, []);

  const completeOnboarding = useCallback((data: OnboardingData) => {
    setConfig({
      showOnStartup: false,
      hasCompletedOnboarding: true,
      lastShownAt: new Date().toISOString(),
    });
    setIsOpen(false);

    // Store the onboarding data
    localStorage.setItem('cyntra-onboarding-data', JSON.stringify(data));

    // Apply any settings from onboarding
    if (data.aiProviders?.anthropicApiKey) {
      localStorage.setItem('cyntra-anthropic-api-key', data.aiProviders.anthropicApiKey);
    }
    if (data.aiProviders?.openaiApiKey) {
      localStorage.setItem('cyntra-openai-api-key', data.aiProviders.openaiApiKey);
    }
    if (data.aiProviders?.preferredProvider) {
      localStorage.setItem('cyntra-preferred-ai-provider', data.aiProviders.preferredProvider);
    }
  }, []);

  const resetOnboarding = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
    localStorage.removeItem('cyntra-onboarding-progress');
    localStorage.removeItem('cyntra-onboarding-data');
    setIsOpen(true);
  }, []);

  return {
    shouldShowOnboarding: config.showOnStartup && !config.hasCompletedOnboarding,
    hasCompletedOnboarding: config.hasCompletedOnboarding,
    openOnboarding,
    closeOnboarding,
    completeOnboarding,
    resetOnboarding,
    isOpen,
  };
}
