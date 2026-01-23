'use client';

import { AnimatePresence, motion } from 'motion/react';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import styled from 'styled-components';

import { useSentinelStore } from '@/state/sentinelStore';

import { MicSigil } from './sigils/MicSigil';
import { TextSigil } from './sigils/TextSigil';

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const ORB_SIZE = 120;  // Match SentinelOrb SUMMONED_SIZE
const CAPTION_OFFSET = 24;  // Gap between orb and captions

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const ConversationContainer = styled(motion.div)<{ $orbY: number }>`
  position: fixed;
  top: ${({ $orbY }) => $orbY + ORB_SIZE / 2 + CAPTION_OFFSET}px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  width: 100%;
  max-width: 600px;
  padding: 0 24px;
  pointer-events: auto;
  will-change: top;
`;

const CaptionsZone = styled.div`
  min-height: 80px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
`;

const CaptionLine = styled(motion.p)`
  font-family: 'Cormorant Garamond', 'Times New Roman', serif;
  font-size: 20px;
  font-weight: 400;
  letter-spacing: 0.05em;
  color: rgba(212, 168, 75, 0.95);
  text-align: center;
  margin: 0;
  line-height: 1.5;
  text-shadow: 0 0 12px rgba(212, 168, 75, 0.6);

  @media (prefers-reduced-motion: reduce) {
    text-shadow: 0 0 8px rgba(212, 168, 75, 0.4);
  }
`;

const Word = styled(motion.span)`
  display: inline-block;
  margin-right: 0.3em;

  &:last-child {
    margin-right: 0;
  }
`;

const CommandLineContainer = styled(motion.div)`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 400px;
`;

const Prompt = styled.span`
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 16px;
  color: rgba(212, 168, 75, 0.7);
`;

const CommandInput = styled.input`
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 16px;
  color: rgba(212, 168, 75, 0.95);
  caret-color: rgba(212, 168, 75, 0.95);

  &::placeholder {
    color: rgba(212, 168, 75, 0.3);
  }
`;

const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 24px;
`;

// -----------------------------------------------------------------------------
// Voice Captions Sub-component
// -----------------------------------------------------------------------------

interface VoiceCaptionsProps {
  text: string | null;
  onComplete?: () => void;
}

const VoiceCaptions: React.FC<VoiceCaptionsProps> = ({ text, onComplete }) => {
  const [visibleWords, setVisibleWords] = useState<string[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lingerTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Check for reduced motion preference
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!text) {
      setVisibleWords([]);
      setIsComplete(false);
      return;
    }

    const words = text.split(' ').filter(Boolean);
    setVisibleWords([]);
    setIsComplete(false);

    if (prefersReducedMotion) {
      // Instant reveal for reduced motion
      setVisibleWords(words);
      setIsComplete(true);
      lingerTimeoutRef.current = setTimeout(() => {
        onComplete?.();
      }, 2000);
      return;
    }

    // Word-by-word reveal with 60ms stagger
    const wordDelay = 60;
    words.forEach((word, index) => {
      timeoutRef.current = setTimeout(() => {
        setVisibleWords((prev) => [...prev, word]);

        // After last word, mark complete and start linger timer
        if (index === words.length - 1) {
          setIsComplete(true);
          lingerTimeoutRef.current = setTimeout(() => {
            onComplete?.();
          }, 2000);
        }
      }, index * wordDelay);
    });

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (lingerTimeoutRef.current) clearTimeout(lingerTimeoutRef.current);
    };
  }, [text, onComplete, prefersReducedMotion]);

  if (!text || visibleWords.length === 0) return null;

  return (
    <CaptionLine
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      {visibleWords.map((word, index) => (
        <Word
          key={`${word}-${index}`}
          initial={{ opacity: 0, filter: 'blur(4px)' }}
          animate={{
            opacity: 1,
            filter: 'blur(0px)',
            textShadow: [
              '0 0 12px rgba(212, 168, 75, 0.6)',
              '0 0 20px rgba(212, 168, 75, 0.9)',
              '0 0 12px rgba(212, 168, 75, 0.6)',
            ]
          }}
          transition={{
            duration: 0.2,
            textShadow: { duration: 0.4, times: [0, 0.5, 1] }
          }}
        >
          {word}
        </Word>
      ))}
    </CaptionLine>
  );
};

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export const SentinelConversation: React.FC = () => {
  const conversationState = useSentinelStore((s) => s.conversationState);
  const isTextInputEnabled = useSentinelStore((s) => s.isTextInputEnabled);
  const isMuted = useSentinelStore((s) => s.isMuted);
  const toggleTextInput = useSentinelStore((s) => s.toggleTextInput);
  const toggleMute = useSentinelStore((s) => s.toggleMute);
  const currentCaption = useSentinelStore((s) => s.currentCaption);
  const setCurrentCaption = useSentinelStore((s) => s.setCurrentCaption);
  const orbPosition = useSentinelStore((s) => s.orbPosition);
  const targetPosition = useSentinelStore((s) => s.targetPosition);

  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when text input is enabled
  useEffect(() => {
    if (isTextInputEnabled && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isTextInputEnabled]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    // TODO: Send message to agent
    console.log('Sending message:', inputValue);
    setInputValue('');
  }, [inputValue]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      toggleTextInput();
    }
  }, [toggleTextInput]);

  const handleCaptionComplete = useCallback(() => {
    // Clear caption after it's done displaying
    setCurrentCaption(null);
  }, [setCurrentCaption]);

  const isListening = conversationState === 'listening';

  // Use targetPosition when available (during animation), otherwise orbPosition
  const currentY = targetPosition.y || orbPosition.y || window.innerHeight / 2;

  return (
    <ConversationContainer
      $orbY={currentY}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.3, delay: 0.2 }}
    >
      {/* Captions Zone */}
      <CaptionsZone>
        <AnimatePresence mode="wait">
          {currentCaption && (
            <VoiceCaptions
              key={currentCaption}
              text={currentCaption}
              onComplete={handleCaptionComplete}
            />
          )}
        </AnimatePresence>
      </CaptionsZone>

      {/* Command Line (when enabled) */}
      <AnimatePresence>
        {isTextInputEnabled && (
          <CommandLineContainer
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
          >
            <form onSubmit={handleSubmit} style={{ display: 'contents' }}>
              <Prompt>&gt;</Prompt>
              <CommandInput
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder=""
                autoComplete="off"
                spellCheck={false}
              />
            </form>
          </CommandLineContainer>
        )}
      </AnimatePresence>

      {/* Control Sigils */}
      <ControlsRow>
        <MicSigil
          isListening={isListening}
          isMuted={isMuted}
          onClick={toggleMute}
          size={32}
        />
        <TextSigil
          isActive={isTextInputEnabled}
          onClick={toggleTextInput}
          size={32}
        />
      </ControlsRow>
    </ConversationContainer>
  );
};
