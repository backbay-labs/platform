'use client';

/**
 * Walkthrough
 *
 * Guided onboarding overlay for the Lens + Console demo.
 * Introduces users to progressive disclosure via 5 interactive steps.
 *
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { useState, useCallback, useEffect, useMemo } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';

// =============================================================================
// localStorage
// =============================================================================

const STORAGE_KEY = 'lens-demo-walkthrough-completed';

// =============================================================================
// Types
// =============================================================================

export interface WalkthroughProps {
  onComplete: () => void;
  onSkip: () => void;
}

interface WalkthroughStep {
  id: number;
  title: string;
  content: string;
  hint: string;
  spotlightSelector?: string;
  spotlightPosition?: 'top' | 'center' | 'bottom';
}

// =============================================================================
// Step Data
// =============================================================================

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 1,
    title: 'The Lens',
    content:
      'This is the Lens. Glowing nodes need attention — brightness indicates urgency.',
    hint: 'Red = failed, Gold = stale, Pulsing = running',
    spotlightPosition: 'center',
  },
  {
    id: 2,
    title: 'Hover to Reveal',
    content:
      'Hover over any node to see why it glows. This is L1 — the first disclosure layer.',
    hint: 'Try hovering a bright node to see its signal summary',
    spotlightPosition: 'center',
  },
  {
    id: 3,
    title: 'Click to Focus',
    content:
      'Click a node to enter L2 focus mode. The console shows suggested actions.',
    hint: 'The subgraph around your selection becomes prominent',
    spotlightPosition: 'bottom',
  },
  {
    id: 4,
    title: 'Press Enter to Act',
    content:
      'Press Enter to execute the suggested action. This is L3 — the command layer.',
    hint: 'Actions: rerun, split, merge, link, archive',
    spotlightPosition: 'bottom',
  },
  {
    id: 5,
    title: 'Press Escape to Zoom Out',
    content:
      'Press Escape to return to L0 overview. The system returns to ambient monitoring.',
    hint: 'You can always zoom out to see the full graph',
    spotlightPosition: 'center',
  },
];

// =============================================================================
// Animations
// =============================================================================

const fadeIn = keyframes`
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
`;

const pulseGlow = keyframes`
  0%, 100% {
    box-shadow: 0 0 30px rgba(212, 168, 75, 0.3),
                0 0 60px rgba(212, 168, 75, 0.15),
                inset 0 0 20px rgba(212, 168, 75, 0.05);
  }
  50% {
    box-shadow: 0 0 40px rgba(212, 168, 75, 0.5),
                0 0 80px rgba(212, 168, 75, 0.25),
                inset 0 0 30px rgba(212, 168, 75, 0.1);
  }
`;

const shimmer = keyframes`
  0% {
    background-position: -200% center;
  }
  100% {
    background-position: 200% center;
  }
`;

const typewriter = keyframes`
  from {
    max-width: 0;
  }
  to {
    max-width: 100%;
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Overlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
`;

const SpotlightMask = styled.div<{ $position: 'top' | 'center' | 'bottom' }>`
  position: absolute;
  inset: 0;
  pointer-events: none;

  /* Radial gradient spotlight */
  background: radial-gradient(
    ellipse 60% 40% at 50%
      ${({ $position }) =>
        $position === 'top' ? '30%' : $position === 'bottom' ? '55%' : '45%'},
    transparent 0%,
    transparent 45%,
    rgba(0, 0, 0, 0.75) 70%,
    rgba(0, 0, 0, 0.9) 100%
  );
`;

const SpotlightRing = styled.div<{ $position: 'top' | 'center' | 'bottom' }>`
  position: absolute;
  left: 50%;
  top: ${({ $position }) =>
    $position === 'top' ? '30%' : $position === 'bottom' ? '55%' : '45%'};
  transform: translate(-50%, -50%);
  width: 420px;
  height: 320px;
  border: 2px solid rgba(212, 168, 75, 0.4);
  border-radius: 24px;
  pointer-events: none;
  animation: ${pulseGlow} 3s ease-in-out infinite;
`;

const Card = styled(motion.div)<{ $position: 'top' | 'center' | 'bottom' }>`
  position: absolute;
  left: 50%;
  transform: translateX(-50%);

  ${({ $position }) => {
    switch ($position) {
      case 'top':
        return css`
          bottom: 12%;
        `;
      case 'bottom':
        return css`
          top: 12%;
        `;
      default:
        return css`
          bottom: 10%;
        `;
    }
  }}

  width: 440px;
  max-width: 90vw;
  background: linear-gradient(
    165deg,
    rgba(10, 10, 10, 0.98) 0%,
    rgba(6, 6, 8, 0.98) 100%
  );
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 12px;
  overflow: hidden;
  box-shadow:
    0 24px 64px rgba(0, 0, 0, 0.7),
    0 0 1px rgba(212, 168, 75, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.03);
`;

const CardHeader = styled.div`
  padding: 20px 24px 16px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.15);
  background: linear-gradient(
    180deg,
    rgba(212, 168, 75, 0.08) 0%,
    transparent 100%
  );
`;

const StepCounter = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 8px;
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
`;

const CardBody = styled.div`
  padding: 20px 24px;
`;

const Content = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0 0 16px;
`;

const Hint = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: rgba(212, 168, 75, 0.08);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 6px;
`;

const HintIcon = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
`;

const HintText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  letter-spacing: 0.02em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const CardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-top: 1px solid rgba(255, 255, 255, 0.04);
  background: rgba(0, 0, 0, 0.3);
`;

const ProgressDots = styled.div`
  display: flex;
  gap: 8px;
`;

const Dot = styled.button<{ $active: boolean; $completed: boolean }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid
    ${({ $active, $completed, theme }) =>
      $completed
        ? theme.colors.gold
        : $active
          ? theme.colors.goldDim
          : theme.colors.borderMid};
  background: ${({ $active, $completed, theme }) =>
    $completed
      ? theme.colors.gold
      : $active
        ? theme.colors.goldGlow
        : 'transparent'};
  cursor: pointer;
  transition: all 0.2s ease;
  padding: 0;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    transform: scale(1.15);
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const ButtonGroup = styled.div`
  display: flex;
  gap: 10px;
`;

const Button = styled.button<{ $primary?: boolean }>`
  padding: 10px 18px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s ease;

  ${({ $primary, theme }) =>
    $primary
      ? css`
          background: linear-gradient(
            165deg,
            ${theme.colors.gold} 0%,
            ${theme.colors.goldDim} 100%
          );
          color: ${theme.colors.bgVoid};
          border: 1px solid ${theme.colors.gold};
          font-weight: ${theme.fontWeights.semibold};

          &:hover {
            filter: brightness(1.1);
            transform: translateY(-1px);
          }

          &:active {
            transform: translateY(0);
          }
        `
      : css`
          background: transparent;
          color: ${theme.colors.textDim};
          border: 1px solid ${theme.colors.borderMid};

          &:hover {
            color: ${theme.colors.textBase};
            border-color: ${theme.colors.textDim};
          }
        `}

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const KeyHint = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.7;
`;

const KeyBadge = styled.kbd`
  display: inline-block;
  padding: 2px 5px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
`;

// Floating button for re-showing walkthrough
const ShowWalkthroughButton = styled.button`
  position: fixed;
  bottom: 24px;
  right: 24px;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: rgba(10, 10, 10, 0.9);
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 6px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.2s ease;
  z-index: 100;
  backdrop-filter: blur(8px);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

// =============================================================================
// Hook: useWalkthrough
// =============================================================================

export function useWalkthrough() {
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [hasCompleted, setHasCompleted] = useState(false);

  // Check localStorage on mount
  useEffect(() => {
    const completed = localStorage.getItem(STORAGE_KEY);
    if (completed === 'true') {
      setHasCompleted(true);
    } else {
      // First visit - show walkthrough automatically
      setShowWalkthrough(true);
    }
  }, []);

  const markCompleted = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setHasCompleted(true);
    setShowWalkthrough(false);
  }, []);

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setHasCompleted(false);
    setShowWalkthrough(true);
  }, []);

  return {
    showWalkthrough,
    setShowWalkthrough,
    hasCompleted,
    markCompleted,
    reset,
  };
}

// =============================================================================
// Component: Walkthrough
// =============================================================================

export function Walkthrough({ onComplete, onSkip }: WalkthroughProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const step = WALKTHROUGH_STEPS[currentStep];
  const isLastStep = currentStep === WALKTHROUGH_STEPS.length - 1;
  const isFirstStep = currentStep === 0;

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
        if (isLastStep) {
          onComplete();
        } else {
          setCurrentStep((prev) => prev + 1);
        }
      } else if (e.key === 'ArrowLeft' && !isFirstStep) {
        setCurrentStep((prev) => prev - 1);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isLastStep, isFirstStep, onComplete, onSkip]);

  const handleNext = useCallback(() => {
    if (isLastStep) {
      onComplete();
    } else {
      setCurrentStep((prev) => prev + 1);
    }
  }, [isLastStep, onComplete]);

  const handlePrev = useCallback(() => {
    if (!isFirstStep) {
      setCurrentStep((prev) => prev - 1);
    }
  }, [isFirstStep]);

  const handleDotClick = useCallback((index: number) => {
    setCurrentStep(index);
  }, []);

  const spotlightPosition = step.spotlightPosition ?? 'center';

  return (
    <Overlay
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <SpotlightMask $position={spotlightPosition} />
      <SpotlightRing $position={spotlightPosition} />

      <AnimatePresence mode="wait">
        <Card
          key={step.id}
          $position={spotlightPosition}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          <CardHeader>
            <StepCounter>
              Step {step.id} of {WALKTHROUGH_STEPS.length}
            </StepCounter>
            <Title>{step.title}</Title>
          </CardHeader>

          <CardBody>
            <Content>{step.content}</Content>
            <Hint>
              <HintIcon>TIP</HintIcon>
              <HintText>{step.hint}</HintText>
            </Hint>
          </CardBody>

          <CardFooter>
            <ProgressDots>
              {WALKTHROUGH_STEPS.map((s, index) => (
                <Dot
                  key={s.id}
                  $active={index === currentStep}
                  $completed={index < currentStep}
                  onClick={() => handleDotClick(index)}
                  aria-label={`Go to step ${index + 1}`}
                />
              ))}
            </ProgressDots>

            <ButtonGroup>
              {!isFirstStep && (
                <Button onClick={handlePrev} type="button">
                  Back
                </Button>
              )}
              <Button onClick={onSkip} type="button">
                Skip
              </Button>
              <Button $primary onClick={handleNext} type="button">
                {isLastStep ? 'Complete' : 'Next'}
                <KeyHint>
                  <KeyBadge>Enter</KeyBadge>
                </KeyHint>
              </Button>
            </ButtonGroup>
          </CardFooter>
        </Card>
      </AnimatePresence>
    </Overlay>
  );
}

// =============================================================================
// Component: WalkthroughTrigger (Show walkthrough button)
// =============================================================================

export interface WalkthroughTriggerProps {
  onClick: () => void;
}

export function WalkthroughTrigger({ onClick }: WalkthroughTriggerProps) {
  return (
    <ShowWalkthroughButton onClick={onClick} type="button">
      Show Walkthrough
    </ShowWalkthroughButton>
  );
}

export default Walkthrough;
