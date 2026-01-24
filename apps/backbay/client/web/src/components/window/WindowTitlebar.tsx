'use client';

import { useCallback, memo, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useShallow } from 'zustand/shallow';
import { useProcessStore } from '@/state/processStore';
import { useWindowStore, type WindowId, type TilePosition } from '@/state/windowStore';
import { useMouseIntention } from '@/hooks/useMouseIntention';

// =============================================================================
// LUXURY TITLEBAR - Art Deco meets Technical Blueprint
// =============================================================================

const BUTTON_SIZE = 14;
const CORNER_ACCENT_SIZE = 4;

const TitlebarContainer = styled.div<{ $focused: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 14px;
  background: rgba(212, 168, 75, 0.02);
  user-select: none;
  position: relative;

  /* Gradient separator instead of solid border */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 10%;
    right: 10%;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(212, 168, 75, ${({ $focused }) => ($focused ? 0.25 : 0.12)}) 20%,
      rgba(212, 168, 75, ${({ $focused }) => ($focused ? 0.25 : 0.12)}) 80%,
      transparent 100%
    );
    transition: background 0.3s ease;
  }
`;

const TitleText = styled.span<{ $focused: boolean }>`
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 15px;
  font-weight: 500;
  font-style: italic;
  letter-spacing: 0.08em;
  text-transform: lowercase;
  color: rgba(212, 168, 75, ${({ $focused }) => ($focused ? 0.75 : 0.4)});
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.25s ease;
`;

// Animation for sigil pulse
const sigilPulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.55; }
`;

const ControlsWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  margin-left: 12px;
  height: 100%;
`;

const Controls = styled.div<{ $revealed: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: ${({ $revealed }) => ($revealed ? 1 : 0)};
  transform: ${({ $revealed }) => ($revealed ? 'scale(1)' : 'scale(0.8)')};
  transition: opacity 0.2s ease, transform 0.2s ease;
  pointer-events: ${({ $revealed }) => ($revealed ? 'auto' : 'none')};
`;

// Default sigil shown when controls are hidden
const DefaultSigil = styled.div<{ $revealed: boolean; $focused: boolean }>`
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: rgba(212, 168, 75, ${({ $focused }) => ($focused ? 0.5 : 0.25)});
  opacity: ${({ $revealed }) => ($revealed ? 0 : 1)};
  transition: opacity 0.2s ease, color 0.3s ease;
  pointer-events: none;
  animation: ${({ $revealed }) =>
    $revealed
      ? 'none'
      : css`${sigilPulse} 3s ease-in-out infinite`};

  /* Subtle glow on the sigil */
  text-shadow: ${({ $focused }) =>
    $focused
      ? '0 0 8px rgba(212, 168, 75, 0.3)'
      : 'none'};
`;

const ControlButton = styled.button<{ $variant?: 'close' | 'default' }>`
  width: ${BUTTON_SIZE}px;
  height: ${BUTTON_SIZE}px;
  background: transparent;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  position: relative;
  padding: 0;
  transition: background 0.2s ease;

  /* Focus-visible styles for keyboard accessibility */
  &:focus {
    outline: none;
  }

  &:focus-visible {
    outline: 2px solid rgba(212, 168, 75, 0.6);
    outline-offset: 2px;
  }

  /* Corner bracket accents - always visible */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0.35;
    transition: opacity 0.2s ease;
    background:
      /* Top-left */
      linear-gradient(to right, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 0,
      /* Top-right */
      linear-gradient(to left, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 0,
      /* Bottom-left */
      linear-gradient(to right, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 100%,
      linear-gradient(to top, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 100%,
      /* Bottom-right */
      linear-gradient(to left, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 100%,
      linear-gradient(to top, rgba(212, 168, 75, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 100%;
    background-repeat: no-repeat;
    background-size: ${CORNER_ACCENT_SIZE}px 1px, 1px ${CORNER_ACCENT_SIZE}px;
  }

  &:hover {
    background: ${({ $variant }) =>
      $variant === 'close'
        ? 'rgba(180, 60, 60, 0.15)'
        : 'rgba(212, 168, 75, 0.08)'};

    &::before {
      opacity: ${({ $variant }) => ($variant === 'close' ? 0 : 0.6)};
    }
  }

  /* Close button crimson corners on hover */
  ${({ $variant }) =>
    $variant === 'close' &&
    `
    &:hover::before {
      opacity: 0.5;
      background:
        linear-gradient(to right, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 0,
        linear-gradient(to bottom, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 0,
        linear-gradient(to left, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 0,
        linear-gradient(to bottom, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 0,
        linear-gradient(to right, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 100%,
        linear-gradient(to top, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 0 100%,
        linear-gradient(to left, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 100%,
        linear-gradient(to top, rgba(180, 60, 60, 1) ${CORNER_ACCENT_SIZE}px, transparent ${CORNER_ACCENT_SIZE}px) 100% 100%;
      background-repeat: no-repeat;
      background-size: ${CORNER_ACCENT_SIZE}px 1px, 1px ${CORNER_ACCENT_SIZE}px;
    }
  `}
`;

const ButtonGlyph = styled.span<{ $variant?: 'close' | 'default' }>`
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 10px;
  line-height: 1;
  color: rgba(212, 168, 75, 0.5);
  opacity: 0;
  transition: opacity 0.15s ease, color 0.15s ease;

  button:hover & {
    opacity: 1;
    color: ${({ $variant }) =>
      $variant === 'close'
        ? 'rgba(180, 60, 60, 0.9)'
        : 'rgba(212, 168, 75, 0.9)'};
  }
`;

interface WindowTitlebarProps {
  id: WindowId;
  title: string;
  isMaximized: boolean;
  isFullscreen?: boolean;
  isTiled?: TilePosition;
  isFocused: boolean;
}

// =============================================================================
// WINDOW TITLEBAR WITH OPTIMIZED SELECTORS
// =============================================================================
// PERFORMANCE OPTIMIZATIONS:
// - useShallow for actions: Stable reference to action functions
// - useCallback for all handlers: Prevents recreation on every render
// - memo wrapper: Prevents re-renders when props unchanged

function WindowTitlebarInner({
  id,
  title,
  isMaximized,
  isFullscreen,
  isTiled,
  isFocused,
}: WindowTitlebarProps) {
  // Ref for mouse intention detection
  const controlsRef = useRef<HTMLDivElement>(null);

  // Detect mouse intention toward controls
  const { isIntending } = useMouseIntention(controlsRef, {
    proximityThreshold: 100,
    angleCone: 50,
    minVelocity: 1.5,
    hideDelay: 400,
  });

  // OPTIMIZATION: Get all actions with a single shallow selector
  // Actions never change, so this selector will never cause re-renders
  const {
    minimizeWindow,
    maximizeWindow,
    restoreWindow,
    untileWindow,
    fullscreenWindow,
    exitFullscreen,
  } = useWindowStore(
    useShallow((state) => ({
      minimizeWindow: state.minimizeWindow,
      maximizeWindow: state.maximizeWindow,
      restoreWindow: state.restoreWindow,
      untileWindow: state.untileWindow,
      fullscreenWindow: state.fullscreenWindow,
      exitFullscreen: state.exitFullscreen,
    }))
  );
  const closeByWindowId = useProcessStore((state) => state.closeByWindowId);

  // OPTIMIZATION: Memoize handlers to prevent recreation on each render
  const handleClose = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    closeByWindowId(id);
  }, [id, closeByWindowId]);

  const handleMinimize = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    minimizeWindow(id);
  }, [id, minimizeWindow]);

  const handleMaximize = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (isMaximized) {
      restoreWindow(id);
    } else if (isTiled) {
      untileWindow(id);
    } else {
      maximizeWindow(id);
    }
  }, [id, isMaximized, isTiled, restoreWindow, untileWindow, maximizeWindow]);

  const handleFullscreen = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (isFullscreen) {
      exitFullscreen();
    } else {
      fullscreenWindow(id);
    }
  }, [id, isFullscreen, fullscreenWindow, exitFullscreen]);

  // Double-click titlebar to maximize/restore/untile (standard UX pattern)
  const handleDoubleClick = useCallback(() => {
    if (isMaximized) {
      restoreWindow(id);
    } else if (isTiled) {
      untileWindow(id);
    } else {
      maximizeWindow(id);
    }
  }, [id, isMaximized, isTiled, restoreWindow, untileWindow, maximizeWindow]);

  return (
    <TitlebarContainer
      $focused={isFocused}
      className="window-drag-handle"
      onDoubleClick={handleDoubleClick}
    >
      <TitleText $focused={isFocused}>{title}</TitleText>
      <ControlsWrapper ref={controlsRef}>
        {/* Default sigil - visible when controls are hidden */}
        <DefaultSigil $revealed={isIntending} $focused={isFocused}>
          ◈
        </DefaultSigil>

        {/* Revealed controls - visible on mouse intention */}
        <Controls $revealed={isIntending} role="group" aria-label="Window controls">
          <ControlButton
            onClick={handleMinimize}
            title="Minimize"
            aria-label="Minimize window"
          >
            <ButtonGlyph>─</ButtonGlyph>
          </ControlButton>
          <ControlButton
            onClick={handleMaximize}
            title={isMaximized || isTiled ? 'Restore' : 'Maximize'}
            aria-label={isMaximized || isTiled ? 'Restore window' : 'Maximize window'}
          >
            <ButtonGlyph>{isMaximized || isTiled ? '◈' : '◇'}</ButtonGlyph>
          </ControlButton>
          <ControlButton
            onClick={handleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen (⌘⇧F)'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-keyshortcuts="Meta+Shift+F"
          >
            <ButtonGlyph>◎</ButtonGlyph>
          </ControlButton>
          <ControlButton
            $variant="close"
            onClick={handleClose}
            title="Close"
            aria-label="Close window"
          >
            <ButtonGlyph $variant="close">×</ButtonGlyph>
          </ControlButton>
        </Controls>
      </ControlsWrapper>
    </TitlebarContainer>
  );
}

// OPTIMIZATION: Wrap in React.memo to prevent re-renders when props unchanged
export const WindowTitlebar = memo(WindowTitlebarInner);
