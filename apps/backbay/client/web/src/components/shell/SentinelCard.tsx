'use client';

import { AnimatePresence, motion } from 'motion/react';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';

import { useUiStore } from '@/state/uiStore';
import { useProcessStore } from '@/state/processStore';
import { MicSigil } from '@/components/sentinel/sigils/MicSigil';
import { TextSigil } from '@/components/sentinel/sigils/TextSigil';
import { SentinelCardActions } from './SentinelCardActions';

// =============================================================================
// Constants
// =============================================================================

const AUTO_DISMISS_MS = 6000;
const MIN_CARD_WIDTH = 280;
const MIN_CARD_HEIGHT = 200;

// =============================================================================
// Styled Components
// =============================================================================

const CORNER_SIZE = 12;

const CardContainer = styled(motion.div)<{ $width: number; $height: number }>`
  position: fixed;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  min-width: ${MIN_CARD_WIDTH}px;
  min-height: ${MIN_CARD_HEIGHT}px;
  width: ${({ $width }) => Math.max($width, MIN_CARD_WIDTH)}px;
  max-width: 420px;
  z-index: 9999;
  pointer-events: auto;

  /* Glass styling - no visible border, just depth */
  background: linear-gradient(
    180deg,
    rgba(8, 8, 12, 0.92) 0%,
    rgba(4, 4, 8, 0.95) 100%
  );
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: none;
  border-radius: 4px;
  box-shadow:
    0 4px 24px rgba(0, 0, 0, 0.5),
    0 16px 48px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(212, 168, 75, 0.06);

  /* Corner accents - architectural blueprint style */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    border-radius: 4px;
    background:
      /* Top-left corner */
      linear-gradient(to right, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 0,
      /* Top-right corner */
      linear-gradient(to left, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 0,
      /* Bottom-left corner */
      linear-gradient(to right, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 100%,
      linear-gradient(to top, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 100%,
      /* Bottom-right corner */
      linear-gradient(to left, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 100%,
      linear-gradient(to top, rgba(212, 168, 75, 0.35) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 100%;
    background-repeat: no-repeat;
    background-size: ${CORNER_SIZE}px 1px, 1px ${CORNER_SIZE}px;
  }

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
  padding: 10px 14px;
  background: rgba(212, 168, 75, 0.03);
  border: none;
  border-radius: 4px;
  transition: all 0.2s ease;
  position: relative;

  /* Bottom accent line */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 14px;
    right: 14px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.15), transparent);
    transition: background 0.2s ease;
  }

  &:focus-within {
    background: rgba(212, 168, 75, 0.05);

    &::after {
      background: linear-gradient(90deg, transparent, rgba(212, 168, 75, 0.35), transparent);
    }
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
  gap: 14px;
  padding-top: 8px;
`;

// =============================================================================
// Speakeasies Section
// =============================================================================

const speakeasyPulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.7; }
`;

const SpeakeasiesSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  margin-top: 4px;
  position: relative;

  /* Subtle gradient divider instead of hard line */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 10%;
    right: 10%;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, 0.15) 30%,
      rgba(212, 168, 75, 0.15) 70%,
      transparent 100%
    );
  }
`;

const SpeakeasiesHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;
`;

const SpeakeasiesTitleWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: default;

  &:hover .speakeasy-actions {
    opacity: 1;
    transform: translateX(0);
  }
`;

const SpeakeasiesTitle = styled.button`
  font-family: 'Cormorant Garamond', serif;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: rgba(212, 168, 75, 0.3);
  text-transform: lowercase;
  font-style: italic;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  transition: color 0.2s ease;

  &:hover {
    color: rgba(212, 168, 75, 0.6);
  }
`;

const SpeakeasiesActions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: 0;
  transform: translateX(-4px);
  transition: all 0.2s ease;
`;

const SpeakeasiesActionButton = styled(motion.button)`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  background: transparent;
  border: none;
  cursor: pointer;
  color: rgba(212, 168, 75, 0.4);
  padding: 0;
  transition: color 0.15s ease;
  pointer-events: auto;
  z-index: 10;

  &:hover {
    color: rgba(212, 168, 75, 0.8);
  }

  svg {
    width: 10px;
    height: 10px;
    pointer-events: none;
  }
`;

const SpeakeasyList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  max-height: 72px;
  overflow-y: auto;
  padding-right: 4px;

  &::-webkit-scrollbar {
    width: 2px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.15);
    border-radius: 1px;
  }
`;

const SpeakeasyStation = styled(motion.button)<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 0;
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.15s ease;
  pointer-events: auto;
  z-index: 10;

  &:hover span {
    color: rgba(212, 168, 75, 0.95);
  }
`;

const StationSigil = styled.span<{ $active?: boolean }>`
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;

  svg {
    width: 100%;
    height: 100%;
    filter: ${({ $active }) =>
      $active ? 'drop-shadow(0 0 3px rgba(212, 168, 75, 0.5))' : 'none'};
    transition: filter 0.2s ease;
  }

  button:hover & svg {
    filter: drop-shadow(0 0 4px rgba(212, 168, 75, 0.6));
  }
`;

const StationName = styled.span<{ $active?: boolean }>`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: ${({ $active }) =>
    $active ? 'rgba(212, 168, 75, 0.8)' : 'rgba(212, 168, 75, 0.45)'};
  letter-spacing: 0.02em;
  transition: color 0.15s ease;
  white-space: nowrap;
`;

const StationCount = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 8px;
  color: rgba(212, 168, 75, 0.25);
  margin-left: -2px;
`;

// Speakeasy sigil types
type SpeakeasySigil = 'diamond' | 'eye' | 'wave' | 'crown' | 'spiral' | 'key' | 'star' | 'moon';

// Mock speakeasies data (will be replaced with real data from store)
interface Speakeasy {
  id: string;
  name: string;
  memberCount: number;
  isActive: boolean;
  sigil: SpeakeasySigil;
}

const mockSpeakeasies: Speakeasy[] = [
  { id: 'sp1', name: 'The Backroom', memberCount: 12, isActive: true, sigil: 'key' },
  { id: 'sp2', name: 'Night Owls', memberCount: 5, isActive: true, sigil: 'moon' },
  { id: 'sp3', name: 'Cathedral FM', memberCount: 34, isActive: true, sigil: 'wave' },
  { id: 'sp4', name: 'Traders Lounge', memberCount: 8, isActive: false, sigil: 'diamond' },
  { id: 'sp5', name: 'Art Colony', memberCount: 19, isActive: false, sigil: 'spiral' },
  { id: 'sp6', name: 'The Vault', memberCount: 3, isActive: false, sigil: 'crown' },
];

// Small artistic sigils for each speakeasy
const SpeakeasySigils: Record<SpeakeasySigil, React.FC<{ active?: boolean }>> = {
  diamond: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M5 1L9 5L5 9L1 5Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
        fill={active ? 'rgba(212, 168, 75, 0.15)' : 'none'}
      />
    </svg>
  ),
  eye: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <ellipse
        cx="5" cy="5" rx="4" ry="2.5"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
      />
      <circle
        cx="5" cy="5" r="1"
        fill={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
      />
    </svg>
  ),
  wave: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M1 5C2 3 3 3 4 5C5 7 6 7 7 5C8 3 9 3 9 5"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  ),
  crown: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M1 7L2 3L5 5L8 3L9 7H1Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
        fill={active ? 'rgba(212, 168, 75, 0.12)' : 'none'}
      />
    </svg>
  ),
  spiral: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M5 5C5 4 6 3 7 4C8 5 7 7 5 7C3 7 2 5 3 3C4 1 7 1 8 3"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  ),
  key: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <circle
        cx="3.5" cy="3.5" r="2"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
      />
      <path
        d="M5 5L8 8M7 8H8V7"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  ),
  star: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M5 1L6 4H9L6.5 6L7.5 9L5 7L2.5 9L3.5 6L1 4H4L5 1Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="0.8"
        fill={active ? 'rgba(212, 168, 75, 0.15)' : 'none'}
      />
    </svg>
  ),
  moon: ({ active }) => (
    <svg viewBox="0 0 10 10" fill="none">
      <path
        d="M7 2C4.5 2 3 4 3 5.5C3 7.5 5 9 7 8C5.5 8 4 6.5 4 5C4 3.5 5.5 2 7 2Z"
        stroke={active ? 'rgba(212, 168, 75, 0.9)' : 'rgba(212, 168, 75, 0.35)'}
        strokeWidth="1"
        fill={active ? 'rgba(212, 168, 75, 0.12)' : 'none'}
      />
    </svg>
  ),
};

// SVG icons for speakeasy actions
const PlusIcon = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M6 2v8M2 6h8" />
  </svg>
);

const SearchIcon = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
    <circle cx="5" cy="5" r="3.5" />
    <path d="M8 8l2.5 2.5" />
  </svg>
);

// =============================================================================
// Component
// =============================================================================

export function SentinelCard() {
  const sentinelCard = useUiStore((s) => s.sentinelCard);
  const hideSentinelCard = useUiStore((s) => s.hideSentinelCard);
  const openProcess = useProcessStore((s) => s.open);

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
      console.log('[SentinelCard] Auto-dismiss timer fired');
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
    console.log('[SentinelCard] handleInteraction called');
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
    (actionId: string, processId: string) => {
      console.log('[SentinelCard] Action:', actionId, 'Process:', processId);

      // Open the corresponding process
      if (processId) {
        const result = openProcess(processId, {});
        console.log('[SentinelCard] openProcess result:', result);
        hideSentinelCard();
      }
    },
    [hideSentinelCard, openProcess]
  );

  const handleSpeakeasyClick = useCallback(
    (e: React.MouseEvent, speakeasyId: string) => {
      e.stopPropagation();
      e.preventDefault();
      console.log('[SentinelCard] Speakeasy:', speakeasyId);
      // TODO: Open speakeasy view
      hideSentinelCard();
    },
    [hideSentinelCard]
  );

  const handleAddSpeakeasy = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    console.log('[SentinelCard] Add Speakeasy');
    const result = openProcess('speakeasydirectory', { createMode: true });
    console.log('[SentinelCard] openProcess result:', result);
    hideSentinelCard();
  }, [openProcess, hideSentinelCard]);

  const handleSearchSpeakeasies = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    console.log('[SentinelCard] Search Speakeasies');
    const result = openProcess('speakeasydirectory', { initialSearch: '' });
    console.log('[SentinelCard] openProcess result:', result);
    hideSentinelCard();
  }, [openProcess, hideSentinelCard]);

  const handleOpenDirectory = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    console.log('[SentinelCard] Open Speakeasy Directory');
    const result = openProcess('speakeasydirectory', {});
    console.log('[SentinelCard] openProcess result:', result);
    hideSentinelCard();
  }, [openProcess, hideSentinelCard]);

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
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Quick Actions */}
          <SentinelCardActions
            onAction={handleAction}
            onInteraction={handleInteraction}
          />

          {/* Speakeasies Section */}
          <SpeakeasiesSection>
            <SpeakeasiesHeader>
              <SpeakeasiesTitleWrapper>
                <SpeakeasiesTitle onClick={handleOpenDirectory}>speakeasies</SpeakeasiesTitle>
                <SpeakeasiesActions className="speakeasy-actions">
                  <SpeakeasiesActionButton
                    onClick={handleAddSpeakeasy}
                    whileHover={{ scale: 1.15 }}
                    whileTap={{ scale: 0.9 }}
                    title="Create speakeasy"
                  >
                    <PlusIcon />
                  </SpeakeasiesActionButton>
                  <SpeakeasiesActionButton
                    onClick={handleSearchSpeakeasies}
                    whileHover={{ scale: 1.15 }}
                    whileTap={{ scale: 0.9 }}
                    title="Search speakeasies"
                  >
                    <SearchIcon />
                  </SpeakeasiesActionButton>
                </SpeakeasiesActions>
              </SpeakeasiesTitleWrapper>
            </SpeakeasiesHeader>
            <SpeakeasyList>
              {mockSpeakeasies.map((speakeasy, index) => {
                const SigilIcon = SpeakeasySigils[speakeasy.sigil];
                return (
                  <SpeakeasyStation
                    key={speakeasy.id}
                    $active={speakeasy.isActive}
                    onClick={(e) => handleSpeakeasyClick(e, speakeasy.id)}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.1 + index * 0.03, duration: 0.15 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <StationSigil $active={speakeasy.isActive}>
                      <SigilIcon active={speakeasy.isActive} />
                    </StationSigil>
                    <StationName $active={speakeasy.isActive}>{speakeasy.name}</StationName>
                    {speakeasy.isActive && <StationCount>{speakeasy.memberCount}</StationCount>}
                  </SpeakeasyStation>
                );
              })}
            </SpeakeasyList>
          </SpeakeasiesSection>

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
