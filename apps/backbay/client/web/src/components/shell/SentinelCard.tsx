'use client';

import { AnimatePresence, motion } from 'motion/react';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import styled from 'styled-components';

import { useUiStore } from '@/state/uiStore';
import { MicSigil } from '@/components/sentinel/sigils/MicSigil';
import { TextSigil } from '@/components/sentinel/sigils/TextSigil';
import { SentinelCardActions } from './SentinelCardActions';

// =============================================================================
// Constants
// =============================================================================

const AUTO_DISMISS_MS = 4000;
const MIN_CARD_WIDTH = 200;
const MIN_CARD_HEIGHT = 120;

// =============================================================================
// Styled Components
// =============================================================================

const CardContainer = styled(motion.div)<{ $width: number; $height: number }>`
  position: fixed;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  min-width: ${MIN_CARD_WIDTH}px;
  min-height: ${MIN_CARD_HEIGHT}px;
  width: ${({ $width }) => Math.max($width, MIN_CARD_WIDTH)}px;
  max-width: 400px;

  /* Glass styling */
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 12px;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.4),
    inset 0 1px 0 rgba(212, 168, 75, 0.1);

  /* Prevent text selection during drag interactions */
  user-select: none;
`;

const InputSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
`;

const InputContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(212, 168, 75, 0.04);
  border: 1px solid rgba(212, 168, 75, 0.12);
  border-radius: 8px;
  transition: border-color 0.2s ease;

  &:focus-within {
    border-color: rgba(212, 168, 75, 0.35);
  }
`;

const Prompt = styled.span`
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 13px;
  color: rgba(212, 168, 75, 0.5);
`;

const CommandInput = styled.input`
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 13px;
  color: rgba(212, 168, 75, 0.95);
  caret-color: rgba(212, 168, 75, 0.95);

  &::placeholder {
    color: rgba(212, 168, 75, 0.25);
  }
`;

const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
`;

// =============================================================================
// Component
// =============================================================================

export function SentinelCard() {
  const sentinelCard = useUiStore((s) => s.sentinelCard);
  const hideSentinelCard = useUiStore((s) => s.hideSentinelCard);

  const [inputValue, setInputValue] = useState('');
  const [isTextInputActive, setIsTextInputActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const dismissTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Reset timer on any interaction
  const resetDismissTimer = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = setTimeout(() => {
      hideSentinelCard();
    }, AUTO_DISMISS_MS);
  }, [hideSentinelCard]);

  // Start dismiss timer when card appears
  useEffect(() => {
    if (sentinelCard) {
      setInputValue('');
      setIsTextInputActive(false);
      resetDismissTimer();
    }

    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, [sentinelCard, resetDismissTimer]);

  // Focus input when text mode is activated
  useEffect(() => {
    if (isTextInputActive && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isTextInputActive]);

  const handleInteraction = useCallback(() => {
    resetDismissTimer();
  }, [resetDismissTimer]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!inputValue.trim()) return;

      // TODO: Send message to Sentinel agent
      console.log('[SentinelCard] Submit:', inputValue);
      setInputValue('');
      hideSentinelCard();
    },
    [inputValue, hideSentinelCard]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      handleInteraction();
      if (e.key === 'Escape') {
        hideSentinelCard();
      }
    },
    [handleInteraction, hideSentinelCard]
  );

  const handleAction = useCallback(
    (actionId: string) => {
      console.log('[SentinelCard] Action:', actionId);

      switch (actionId) {
        case 'ask':
          setIsTextInputActive(true);
          break;
        case 'screenshot':
          // TODO: Capture screenshot of selected area
          hideSentinelCard();
          break;
        case 'note':
          // TODO: Open note/memo interface
          hideSentinelCard();
          break;
        case 'search':
          // TODO: Open search interface
          setIsTextInputActive(true);
          break;
        default:
          hideSentinelCard();
      }
    },
    [hideSentinelCard]
  );

  const toggleTextInput = useCallback(() => {
    setIsTextInputActive((prev) => !prev);
    handleInteraction();
  }, [handleInteraction]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
    handleInteraction();
  }, [handleInteraction]);

  if (!sentinelCard) return null;

  const { x, y, width, height } = sentinelCard;

  return (
    <AnimatePresence>
      {sentinelCard && (
        <CardContainer
          key="sentinel-card"
          $width={width}
          $height={height}
          style={{ left: x, top: y }}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onMouseEnter={handleInteraction}
          onMouseMove={handleInteraction}
          onClick={handleInteraction}
        >
          {/* Quick Actions */}
          <SentinelCardActions
            onAction={handleAction}
            onInteraction={handleInteraction}
          />

          {/* Text Input Section */}
          <InputSection>
            <AnimatePresence>
              {isTextInputActive && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <form onSubmit={handleSubmit}>
                    <InputContainer>
                      <Prompt>&gt;</Prompt>
                      <CommandInput
                        ref={inputRef}
                        type="text"
                        value={inputValue}
                        onChange={(e) => {
                          setInputValue(e.target.value);
                          handleInteraction();
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask anything..."
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </InputContainer>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Control Sigils */}
            <ControlsRow>
              <MicSigil
                isListening={!isMuted}
                isMuted={isMuted}
                onClick={toggleMute}
                size={24}
              />
              <TextSigil
                isActive={isTextInputActive}
                onClick={toggleTextInput}
                size={24}
              />
            </ControlsRow>
          </InputSection>
        </CardContainer>
      )}
    </AnimatePresence>
  );
}

export default SentinelCard;
