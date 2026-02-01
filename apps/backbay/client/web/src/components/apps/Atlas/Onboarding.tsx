'use client';

/**
 * Onboarding - 5-step tutorial for new Atlas users
 */

import { useEffect, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { useOnboarding } from './hooks/useOnboarding';
import { useFocusTrap } from './hooks/useFocusTrap';

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const slideUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

// Z-index constants for layering (above base modals at 1000)
const Z_INDEX = {
  ONBOARDING_SPOTLIGHT: 1099,
  ONBOARDING_OVERLAY: 1100,
  ONBOARDING_TOOLTIP: 1101,
} as const;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  z-index: ${Z_INDEX.ONBOARDING_OVERLAY};
  animation: ${fadeIn} 0.3s ease-out;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Tooltip = styled.div<{ $position: string }>`
  position: fixed;
  max-width: 320px;
  background: linear-gradient(135deg, #1a1a1a 0%, #0d0d0d 100%);
  border: 1px solid var(--gold, #d4a84b);
  border-radius: 8px;
  padding: 20px;
  z-index: ${Z_INDEX.ONBOARDING_TOOLTIP};
  animation: ${slideUp} 0.3s ease-out;
  box-shadow:
    0 0 0 1px rgba(212, 168, 75, 0.2),
    0 8px 32px rgba(0, 0, 0, 0.5);

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }

  &::before {
    content: '';
    position: absolute;
    width: 12px;
    height: 12px;
    background: #1a1a1a;
    border: 1px solid var(--gold, #d4a84b);
    transform: rotate(45deg);

    ${({ $position }) => {
      switch ($position) {
        case 'top':
          return `
            bottom: -7px;
            left: 50%;
            margin-left: -6px;
            border-top: none;
            border-left: none;
          `;
        case 'bottom':
          return `
            top: -7px;
            left: 50%;
            margin-left: -6px;
            border-bottom: none;
            border-right: none;
          `;
        case 'left':
          return `
            right: -7px;
            top: 50%;
            margin-top: -6px;
            border-bottom: none;
            border-left: none;
          `;
        case 'right':
          return `
            left: -7px;
            top: 50%;
            margin-top: -6px;
            border-top: none;
            border-right: none;
          `;
        default:
          return '';
      }
    }}
  }
`;

const StepIndicator = styled.div`
  display: flex;
  gap: 6px;
  margin-bottom: 16px;
`;

const StepDot = styled.div<{ $active: boolean; $completed: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $active, $completed }) =>
    $active ? 'var(--gold, #d4a84b)' :
    $completed ? 'rgba(212, 168, 75, 0.5)' :
    'rgba(255, 255, 255, 0.2)'};
  transition: background 0.2s;
`;

const Title = styled.h3`
  color: var(--gold, #d4a84b);
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 8px;
`;

const Description = styled.p`
  color: var(--text-secondary, #a0a0a0);
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  line-height: 1.6;
  margin: 0 0 16px;
`;

const Actions = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const Button = styled.button<{ $primary?: boolean }>`
  padding: 8px 16px;
  border-radius: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s;

  ${({ $primary }) => $primary ? `
    background: var(--gold, #d4a84b);
    border: none;
    color: #000;
    font-weight: 600;

    &:hover {
      background: #e5b95c;
    }
  ` : `
    background: transparent;
    border: 1px solid var(--border-color, #333);
    color: var(--text-secondary, #a0a0a0);

    &:hover {
      border-color: var(--gold, #d4a84b);
      color: var(--gold, #d4a84b);
    }
  `}
`;

const SkipButton = styled.button`
  background: transparent;
  border: none;
  color: var(--text-muted, #666);
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  cursor: pointer;

  &:hover {
    color: var(--text-secondary, #a0a0a0);
  }
`;

const Spotlight = styled.div`
  position: fixed;
  border-radius: 8px;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.7);
  z-index: ${Z_INDEX.ONBOARDING_SPOTLIGHT};
  pointer-events: none;
  transition: all 0.3s ease-out;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

interface OnboardingProps {
  className?: string;
}

export function Onboarding({ className }: OnboardingProps) {
  const {
    isActive,
    currentStep,
    steps,
    currentStepData,
    nextStep,
    prevStep,
    skipOnboarding,
  } = useOnboarding();

  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [spotlightRect, setSpotlightRect] = useState<DOMRect | null>(null);

  // Focus trap for modal accessibility - Escape skips the onboarding
  const { containerRef: tooltipRef } = useFocusTrap<HTMLDivElement>({
    isActive,
    onEscape: skipOnboarding,
    autoFocus: true,
    restoreFocus: true,
  });

  // Position tooltip and spotlight based on target element
  useEffect(() => {
    if (!currentStepData) return;

    const updatePosition = () => {
      const padding = 16;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      if (currentStepData.target) {
        const targetEl = document.querySelector(currentStepData.target);
        if (targetEl) {
          const rect = targetEl.getBoundingClientRect();
          setSpotlightRect(rect);

          // Position tooltip relative to target
          const tooltipWidth = 320;
          const tooltipHeight = 180;
          let x = 0, y = 0;

          switch (currentStepData.position) {
            case 'top':
              x = rect.left + rect.width / 2 - tooltipWidth / 2;
              y = rect.top - tooltipHeight - padding;
              break;
            case 'bottom':
              x = rect.left + rect.width / 2 - tooltipWidth / 2;
              y = rect.bottom + padding;
              break;
            case 'left':
              x = rect.left - tooltipWidth - padding;
              y = rect.top + rect.height / 2 - tooltipHeight / 2;
              break;
            case 'right':
              x = rect.right + padding;
              y = rect.top + rect.height / 2 - tooltipHeight / 2;
              break;
          }

          // Clamp to viewport
          x = Math.max(padding, Math.min(x, viewportWidth - tooltipWidth - padding));
          y = Math.max(padding, Math.min(y, viewportHeight - tooltipHeight - padding));

          setTooltipPos({ x, y });
          return;
        }
      }

      // Center tooltip if no target
      setSpotlightRect(null);
      setTooltipPos({
        x: viewportWidth / 2 - 160,
        y: viewportHeight / 2 - 90,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [currentStepData]);

  if (!isActive || !currentStepData) return null;

  return (
    <>
      <Overlay className={className} />
      {spotlightRect && (
        <Spotlight
          style={{
            left: spotlightRect.left - 8,
            top: spotlightRect.top - 8,
            width: spotlightRect.width + 16,
            height: spotlightRect.height + 16,
          }}
        />
      )}
      <Tooltip
        ref={tooltipRef}
        $position={currentStepData.position || 'bottom'}
        style={{ left: tooltipPos.x, top: tooltipPos.y }}
        role="dialog"
        aria-modal="true"
        aria-label={`Onboarding step ${currentStep + 1} of ${steps.length}`}
      >
        <StepIndicator>
          {steps.map((_, idx) => (
            <StepDot
              key={idx}
              $active={idx === currentStep}
              $completed={idx < currentStep}
            />
          ))}
        </StepIndicator>
        <Title>{currentStepData.title}</Title>
        <Description>{currentStepData.description}</Description>
        <Actions>
          <div>
            {currentStep > 0 && (
              <Button onClick={prevStep}>Back</Button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <SkipButton onClick={skipOnboarding}>Skip tour</SkipButton>
            <Button $primary onClick={nextStep}>
              {currentStep === steps.length - 1 ? 'Get Started' : 'Next'}
            </Button>
          </div>
        </Actions>
      </Tooltip>
    </>
  );
}

export default Onboarding;
