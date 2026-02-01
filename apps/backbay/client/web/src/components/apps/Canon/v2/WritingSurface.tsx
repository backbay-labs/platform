'use client';

// Canon v2: Writing Surface
// The main text area — clean, atmospheric, with ghost completions
// Typography optimized for creative flow

import { useState, useCallback, useRef, useEffect } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { IntensityLevel } from './hooks/useIntensity';

interface WritingSurfaceProps {
  content: string;
  onChange: (content: string) => void;
  ghostCompletion: string | null;
  onAcceptGhost: () => void;
  onDismissGhost: () => void;
  intensity: IntensityLevel;
  breathing: number;
  onSelectionChange?: (anchor: { start: number; end: number; text: string } | null) => void;
}

// Ghost text fade in
const ghostAppear = keyframes`
  from {
    opacity: 0;
    transform: translateX(-4px);
  }
  to {
    opacity: var(--ghost-opacity);
    transform: translateX(0);
  }
`;

// Cursor blink
const cursorBlink = keyframes`
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
`;

const Container = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
`;

const EditorWrapper = styled.div`
  flex: 1;
  display: flex;
  position: relative;
  overflow: hidden;
`;

const LineNumberGutter = styled.div`
  width: 48px;
  min-width: 48px;
  padding: 24px 8px 24px 16px;
  background: transparent;
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle}33;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  line-height: 1.75;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
  user-select: none;
  overflow: hidden;

  /* Fade effect at top and bottom */
  mask-image: linear-gradient(
    180deg,
    transparent 0%,
    black 5%,
    black 95%,
    transparent 100%
  );
`;

const LineNumber = styled.div<{ $active?: boolean }>`
  height: 1.75em;
  opacity: ${({ $active }) => ($active ? 1 : 0.5)};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  transition: all 0.15s ease;
`;

const TextAreaContainer = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
`;

const TextArea = styled.textarea<{ $intensity: IntensityLevel }>`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 24px 48px 24px 24px;
  background: transparent;
  border: none;
  resize: none;
  outline: none;

  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 15px;
  font-weight: ${({ theme }) => theme.fontWeights.normal};
  line-height: 1.75;
  color: ${({ theme }) => theme.colors.textBase};
  letter-spacing: 0.01em;

  /* Subtle text shadow for depth */
  text-shadow: 0 0 40px ${({ theme }) => theme.colors.bgVoid};

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
    font-style: italic;
    opacity: 0.6;
  }

  &::selection {
    background: ${({ theme }) => theme.colors.gold}33;
    color: ${({ theme }) => theme.colors.textBright};
  }

  /* Custom scrollbar */
  &::-webkit-scrollbar {
    width: 8px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 4px;

    &:hover {
      background: ${({ theme }) => theme.colors.borderMid};
    }
  }

  /* Intensity-based cursor */
  caret-color: ${({ theme, $intensity }) =>
    $intensity === 'stuck' ? theme.colors.gold :
    $intensity === 'heavy' ? theme.colors.gold :
    theme.colors.textBase};
`;

// Ghost completion overlay (positioned after the text)
const GhostOverlay = styled.div<{ $visible: boolean }>`
  position: absolute;
  pointer-events: none;
  padding: 24px 48px 24px 24px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 15px;
  line-height: 1.75;
  color: ${({ theme }) => theme.colors.gold};
  opacity: ${({ $visible }) => ($visible ? 'var(--ghost-opacity)' : 0)};
  white-space: pre-wrap;
  word-wrap: break-word;
  overflow: hidden;

  animation: ${({ $visible }) =>
    $visible
      ? css`${ghostAppear} 0.3s ease forwards`
      : 'none'};
`;

const GhostText = styled.span`
  background: ${({ theme }) => theme.colors.gold}11;
  border-radius: 2px;
  padding: 0 2px;
`;

const GhostHint = styled.div<{ $visible: boolean }>`
  position: absolute;
  bottom: 12px;
  right: 12px;
  display: ${({ $visible }) => ($visible ? 'flex' : 'none')};
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgSurface}ee;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  animation: ${ghostAppear} 0.2s ease;
`;

const KeyHint = styled.span`
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 3px;
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textDim};
`;

// Atmospheric gradient at edges
const EdgeFade = styled.div<{ $position: 'top' | 'bottom' }>`
  position: absolute;
  left: 0;
  right: 0;
  height: 48px;
  pointer-events: none;
  z-index: 5;

  ${({ $position, theme }) =>
    $position === 'top'
      ? css`
          top: 0;
          background: linear-gradient(
            180deg,
            ${theme.colors.bgVoid}cc 0%,
            transparent 100%
          );
        `
      : css`
          bottom: 0;
          background: linear-gradient(
            0deg,
            ${theme.colors.bgVoid}cc 0%,
            transparent 100%
          );
        `}
`;

// Focus indicator line
const FocusLine = styled.div<{ $intensity: IntensityLevel; $visible: boolean }>`
  position: absolute;
  left: 47px;
  right: 0;
  height: 1px;
  background: ${({ theme, $intensity }) =>
    $intensity === 'heavy' ? theme.colors.gold + '44' :
    $intensity === 'sustained' ? theme.colors.gold + '22' :
    'transparent'};
  pointer-events: none;
  transition: background 0.3s ease, opacity 0.3s ease;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
`;

export function WritingSurface({
  content,
  onChange,
  ghostCompletion,
  onAcceptGhost,
  onDismissGhost,
  intensity,
  breathing,
  onSelectionChange,
}: WritingSurfaceProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const [cursorLine, setCursorLine] = useState(1);
  const [scrollTop, setScrollTop] = useState(0);
  const [isFocused, setIsFocused] = useState(false);

  const lines = content.split('\n');
  const lineCount = lines.length;

  // Sync scroll between textarea and line numbers
  const handleScroll = useCallback((e: React.UIEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    setScrollTop(target.scrollTop);
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = target.scrollTop;
    }
  }, []);

  // Track cursor line
  const handleSelect = useCallback(() => {
    if (textareaRef.current) {
      const cursorPos = textareaRef.current.selectionStart;
      const selectionEnd = textareaRef.current.selectionEnd;
      const textBeforeCursor = content.slice(0, cursorPos);
      const lineNum = textBeforeCursor.split('\n').length;
      setCursorLine(lineNum);

      if (onSelectionChange && selectionEnd > cursorPos) {
        const text = content.slice(cursorPos, selectionEnd);
        onSelectionChange({ start: cursorPos, end: selectionEnd, text });
      }
    }
  }, [content, onSelectionChange]);

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    // Tab to accept ghost completion
    if (e.key === 'Tab' && ghostCompletion) {
      e.preventDefault();
      onAcceptGhost();
      return;
    }

    // Escape to dismiss ghost
    if (e.key === 'Escape' && ghostCompletion) {
      e.preventDefault();
      onDismissGhost();
      return;
    }
  }, [ghostCompletion, onAcceptGhost, onDismissGhost]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    // Dismiss ghost on any typing
    if (ghostCompletion) {
      onDismissGhost();
    }
  }, [onChange, ghostCompletion, onDismissGhost]);

  // Calculate focus line position
  const focusLineTop = (cursorLine - 1) * 26.25 + 24 - scrollTop; // line-height: 1.75 * 15px = 26.25px

  return (
    <Container>
      <EdgeFade $position="top" />

      <EditorWrapper>
        <LineNumberGutter ref={lineNumbersRef}>
          {Array.from({ length: lineCount }, (_, i) => (
            <LineNumber key={i + 1} $active={cursorLine === i + 1}>
              {i + 1}
            </LineNumber>
          ))}
        </LineNumberGutter>

        <TextAreaContainer>
          <TextArea
            ref={textareaRef}
            value={content}
            onChange={handleChange}
            onScroll={handleScroll}
            onSelect={handleSelect}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="Begin writing..."
            spellCheck={false}
            $intensity={intensity}
          />

          {ghostCompletion && (
            <GhostOverlay $visible={!!ghostCompletion}>
              {/* Position ghost after existing content */}
              <span style={{ visibility: 'hidden' }}>{content}</span>
              <GhostText>{ghostCompletion}</GhostText>
            </GhostOverlay>
          )}

          <FocusLine
            $intensity={intensity}
            $visible={isFocused && focusLineTop > 24 && focusLineTop < 500}
            style={{ top: focusLineTop }}
          />
        </TextAreaContainer>
      </EditorWrapper>

      <EdgeFade $position="bottom" />

      <GhostHint $visible={!!ghostCompletion}>
        <KeyHint>Tab</KeyHint> accept
        <KeyHint>Esc</KeyHint> dismiss
      </GhostHint>
    </Container>
  );
}
