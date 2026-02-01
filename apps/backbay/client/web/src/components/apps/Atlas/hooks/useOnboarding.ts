'use client';

/**
 * useOnboarding - Manages Atlas onboarding state and step progression
 */

import { useCallback, useEffect, useState } from 'react';

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  target?: string; // CSS selector for highlighting
  position?: 'top' | 'bottom' | 'left' | 'right';
}

const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Atlas',
    description: 'Your AI-powered trading intelligence terminal. Let me show you around.',
    position: 'bottom',
  },
  {
    id: 'command-bar',
    title: 'Command Bar',
    description: 'Type natural language queries here. Atlas understands context and anticipates your needs.',
    target: '[data-onboarding="command-bar"]',
    position: 'bottom',
  },
  {
    id: 'panels',
    title: 'Adaptive Panels',
    description: 'Drag, resize, and arrange panels. Press ? on any focused panel for keyboard shortcuts.',
    target: '[data-onboarding="panels"]',
    position: 'top',
  },
  {
    id: 'shortcuts',
    title: 'Keyboard Shortcuts',
    description: 'Press F1 anytime to see all shortcuts. F2 opens the command palette for quick actions.',
    position: 'bottom',
  },
  {
    id: 'layouts',
    title: 'Save Your Workspace',
    description: 'Save and restore panel layouts. Your preferences persist across sessions.',
    target: '[data-onboarding="layout-manager"]',
    position: 'left',
  },
];

const STORAGE_KEY = 'atlas-onboarding-completed';

interface UseOnboardingReturn {
  isActive: boolean;
  currentStep: number;
  steps: OnboardingStep[];
  currentStepData: OnboardingStep | null;
  startOnboarding: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipOnboarding: () => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
}

export function useOnboarding(): UseOnboardingReturn {
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [hasCompleted, setHasCompleted] = useState(true); // Default true to prevent flash

  // Check localStorage on mount
  useEffect(() => {
    const completed = localStorage.getItem(STORAGE_KEY);
    const shouldShow = completed !== 'true';
    setHasCompleted(!shouldShow);

    // Auto-start onboarding for new users
    if (shouldShow) {
      setIsActive(true);
    }
  }, []);

  const startOnboarding = useCallback(() => {
    setCurrentStep(0);
    setIsActive(true);
  }, []);

  const nextStep = useCallback(() => {
    if (currentStep < ONBOARDING_STEPS.length - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      // Last step - complete onboarding
      setIsActive(false);
      setHasCompleted(true);
      localStorage.setItem(STORAGE_KEY, 'true');
    }
  }, [currentStep]);

  const prevStep = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  }, [currentStep]);

  const skipOnboarding = useCallback(() => {
    setIsActive(false);
    setHasCompleted(true);
    localStorage.setItem(STORAGE_KEY, 'true');
  }, []);

  const completeOnboarding = useCallback(() => {
    setIsActive(false);
    setHasCompleted(true);
    localStorage.setItem(STORAGE_KEY, 'true');
  }, []);

  const resetOnboarding = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setHasCompleted(false);
    setCurrentStep(0);
    setIsActive(true);
  }, []);

  return {
    isActive,
    currentStep,
    steps: ONBOARDING_STEPS,
    currentStepData: isActive ? ONBOARDING_STEPS[currentStep] : null,
    startOnboarding,
    nextStep,
    prevStep,
    skipOnboarding,
    completeOnboarding,
    resetOnboarding,
  };
}

export default useOnboarding;
