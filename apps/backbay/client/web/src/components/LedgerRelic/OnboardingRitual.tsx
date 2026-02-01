'use client';

import { useState, useCallback, useEffect } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import type { StallItemType, StallConfig } from '@/lib/ledger';
import { useLedgerActions } from '@/lib/ledger';

// =============================================================================
// Animations
// =============================================================================

const shimmer = keyframes`
  0% {
    background-position: -200% 0;
  }
  100% {
    background-position: 200% 0;
  }
`;

const checkPulse = keyframes`
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.1);
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Overlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9200;
`;

const Modal = styled(motion.div)`
  width: 420px;
  max-width: 90vw;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  overflow: hidden;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.6);
`;

const ModalHeader = styled.div`
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  text-align: center;
`;

const ModalTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
`;

const ModalSubtitle = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 6px 0 0;
`;

const ModalBody = styled.div`
  padding: 20px;
  min-height: 200px;
`;

const ModalFooter = styled.div`
  padding: 14px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const StepIndicator = styled.div`
  display: flex;
  gap: 6px;
`;

const StepDot = styled.div<{ $active: boolean; $completed: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $active, $completed, theme }) =>
    $completed
      ? theme.colors.gold
      : $active
        ? theme.colors.goldDim
        : theme.colors.borderMid};
  transition: all 0.2s ease;
`;

const ButtonGroup = styled.div`
  display: flex;
  gap: 8px;
`;

const Button = styled.button<{ $primary?: boolean; $disabled?: boolean }>`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  transition: all 0.15s ease;
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};

  ${({ $primary, theme }) =>
    $primary
      ? `
        background: ${theme.colors.gold};
        color: ${theme.colors.bgVoid};
        border: 1px solid ${theme.colors.gold};

        &:hover:not(:disabled) {
          filter: brightness(1.1);
        }
      `
      : `
        background: transparent;
        color: ${theme.colors.textDim};
        border: 1px solid ${theme.colors.borderMid};

        &:hover:not(:disabled) {
          color: ${theme.colors.textBright};
          border-color: ${theme.colors.textDim};
        }
      `}

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

// Step 1: Stall Name
const InputGroup = styled.div`
  margin-bottom: 16px;
`;

const InputLabel = styled.label`
  display: block;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 6px;
`;

const TextInput = styled.input`
  width: 100%;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBase};
  outline: none;
  transition: all 0.15s ease;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const HelpText = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 6px;
`;

// Step 2: Item Types
const ItemTypeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
`;

const ItemTypeButton = styled.button<{ $selected: boolean }>`
  padding: 12px;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.goldDim + '33' : theme.colors.bgBase};
  border: 1px solid
    ${({ $selected, theme }) => ($selected ? theme.colors.gold : theme.colors.borderSubtle)};
  border-radius: 2px;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const ItemTypeName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 2px;
`;

const ItemTypeDesc = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

// Step 3: Verification
const VerificationContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
`;

const VerificationStatus = styled.div<{ $verifying: boolean; $success: boolean }>`
  width: 64px;
  height: 64px;
  border-radius: 50%;
  border: 2px solid
    ${({ $success, theme }) => ($success ? theme.colors.gold : theme.colors.borderMid)};
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
  transition: all 0.3s ease;

  ${({ $verifying }) =>
    $verifying &&
    css`
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, 0.1) 50%,
      transparent 100%
    );
    background-size: 200% 100%;
    animation: ${shimmer} 1.5s linear infinite;
  `}

  ${({ $success }) =>
    $success &&
    css`
    animation: ${checkPulse} 0.4s ease;
  `}
`;

const VerificationIcon = styled.span<{ $success: boolean }>`
  font-size: 24px;
  color: ${({ $success, theme }) => ($success ? theme.colors.gold : theme.colors.textMuted)};
`;

const VerificationText = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.textDim};
`;

// =============================================================================
// Item Type Data
// =============================================================================

const ITEM_TYPES: Array<{ type: StallItemType; name: string; desc: string }> = [
  { type: 'blueprint', name: 'Blueprint', desc: 'Templates, configs, workflows' },
  { type: 'service', name: 'Service', desc: 'API endpoints, processing' },
  { type: 'run', name: 'Run', desc: 'Compute execution results' },
  { type: 'dataset', name: 'Dataset', desc: 'Training data, embeddings' },
  { type: 'agent', name: 'Agent', desc: 'AI agents, assistants' },
];

// =============================================================================
// Component
// =============================================================================

export interface OnboardingRitualProps {
  onComplete: () => void;
  onCancel: () => void;
}

type Step = 1 | 2 | 3;

export function OnboardingRitual({ onComplete, onCancel }: OnboardingRitualProps) {
  const actions = useLedgerActions();
  const [step, setStep] = useState<Step>(1);
  const [stallName, setStallName] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<Set<StallItemType>>(new Set());
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  // Handle ESC to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  // Toggle item type selection
  const toggleItemType = useCallback((type: StallItemType) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  // Can proceed to next step?
  const canProceed = useCallback((): boolean => {
    switch (step) {
      case 1:
        return stallName.trim().length >= 2;
      case 2:
        return selectedTypes.size > 0;
      case 3:
        return verified;
      default:
        return false;
    }
  }, [step, stallName, selectedTypes, verified]);

  // Handle next step
  const handleNext = useCallback(() => {
    if (step === 1 && canProceed()) {
      setStep(2);
    } else if (step === 2 && canProceed()) {
      setStep(3);
      // Start mock verification
      setVerifying(true);
      setTimeout(() => {
        setVerifying(false);
        setVerified(true);
      }, 2000);
    } else if (step === 3 && verified) {
      // Complete onboarding
      const config: StallConfig = {
        name: stallName.trim(),
        itemTypes: Array.from(selectedTypes),
        verified: true,
        createdAt: Date.now(),
      };
      actions.completeOnboarding(config);
      onComplete();
    }
  }, [step, stallName, selectedTypes, verified, actions, onComplete, canProceed]);

  // Handle back
  const handleBack = useCallback(() => {
    if (step > 1) {
      setStep((s) => (s - 1) as Step);
      if (step === 3) {
        setVerified(false);
        setVerifying(false);
      }
    }
  }, [step]);

  // Render step content
  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <InputGroup>
            <InputLabel htmlFor="stall-name">Name Your Stall</InputLabel>
            <TextInput
              id="stall-name"
              type="text"
              value={stallName}
              onChange={(e) => setStallName(e.target.value)}
              placeholder="Enter stall name..."
              autoFocus
              maxLength={32}
            />
            <HelpText>This name will appear on your seller profile and listings.</HelpText>
          </InputGroup>
        );

      case 2:
        return (
          <>
            <InputLabel>What Do You Sell?</InputLabel>
            <ItemTypeGrid>
              {ITEM_TYPES.map(({ type, name, desc }) => (
                <ItemTypeButton
                  key={type}
                  $selected={selectedTypes.has(type)}
                  onClick={() => toggleItemType(type)}
                  type="button"
                >
                  <ItemTypeName>{name}</ItemTypeName>
                  <ItemTypeDesc>{desc}</ItemTypeDesc>
                </ItemTypeButton>
              ))}
            </ItemTypeGrid>
            <HelpText style={{ marginTop: 12 }}>
              Select all that apply. You can change this later.
            </HelpText>
          </>
        );

      case 3:
        return (
          <VerificationContainer>
            <VerificationStatus $verifying={verifying} $success={verified}>
              <VerificationIcon $success={verified}>
                {verified ? '✓' : verifying ? '◇' : '○'}
              </VerificationIcon>
            </VerificationStatus>
            <VerificationText>
              {verifying
                ? 'Verifying seller credentials...'
                : verified
                  ? 'Verification complete. Your stall is ready.'
                  : 'Ready to verify'}
            </VerificationText>
          </VerificationContainer>
        );
    }
  };

  const stepTitles: Record<Step, string> = {
    1: 'Open Your Stall',
    2: 'Choose Your Trade',
    3: 'Baseline Verify',
  };

  return (
    <Overlay
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onCancel}
    >
      <Modal
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
      >
        <ModalHeader>
          <ModalTitle>{stepTitles[step]}</ModalTitle>
          <ModalSubtitle>Step {step} of 3</ModalSubtitle>
        </ModalHeader>

        <ModalBody>
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.15 }}
            >
              {renderStepContent()}
            </motion.div>
          </AnimatePresence>
        </ModalBody>

        <ModalFooter>
          <StepIndicator>
            <StepDot $active={step === 1} $completed={step > 1} />
            <StepDot $active={step === 2} $completed={step > 2} />
            <StepDot $active={step === 3} $completed={verified} />
          </StepIndicator>

          <ButtonGroup>
            {step > 1 && !verifying && (
              <Button onClick={handleBack} type="button">
                Back
              </Button>
            )}
            <Button
              $primary
              $disabled={!canProceed() || verifying}
              onClick={handleNext}
              disabled={!canProceed() || verifying}
              type="button"
            >
              {step === 3 ? (verified ? 'Complete' : 'Verifying...') : 'Next'}
            </Button>
          </ButtonGroup>
        </ModalFooter>
      </Modal>
    </Overlay>
  );
}
