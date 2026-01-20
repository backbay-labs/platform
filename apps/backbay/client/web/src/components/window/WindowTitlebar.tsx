'use client';

import { useCallback, memo } from 'react';
import styled from 'styled-components';
import { useShallow } from 'zustand/shallow';
import { useProcessStore } from '@/state/processStore';
import { useWindowStore, type WindowId, type TilePosition } from '@/state/windowStore';

const TitlebarContainer = styled.div<{ $focused: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  user-select: none;
`;

const TitleText = styled.span<{ $focused: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme, $focused }) =>
    $focused ? theme.colors.textBright : theme.colors.textDim};
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: 12px;
`;

const ControlButton = styled.button<{ $variant?: 'close' | 'default' }>`
  width: 12px;
  height: 12px;
  border-radius: 2px;
  background: ${({ theme }) => theme.colors.borderMid};
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  padding: 0;

  &:hover {
    background: ${({ theme, $variant }) =>
      $variant === 'close' ? '#c44' : theme.colors.textMuted};
  }

  svg {
    width: 8px;
    height: 8px;
    opacity: 0;
    color: ${({ theme }) => theme.colors.textBright};
  }

  &:hover svg {
    opacity: 1;
  }
`;

interface WindowTitlebarProps {
  id: WindowId;
  title: string;
  isMaximized: boolean;
  isFullscreen?: boolean;
  isTiled?: TilePosition;
  isFocused: boolean;
  groupId?: string;  // If window is part of a group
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
  groupId,
}: WindowTitlebarProps) {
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
      <Controls>
        <ControlButton onClick={handleMinimize} title="Minimize">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            <line x1="2" y1="5" x2="8" y2="5" strokeWidth="1.5" />
          </svg>
        </ControlButton>
        <ControlButton
          onClick={handleMaximize}
          title={isMaximized || isTiled ? 'Restore' : 'Maximize'}
        >
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            {isMaximized || isTiled ? (
              <>
                <rect x="1" y="3" width="5" height="5" strokeWidth="1" />
                <path d="M3 3V1h6v6h-2" strokeWidth="1" />
              </>
            ) : (
              <rect x="2" y="2" width="6" height="6" strokeWidth="1.5" />
            )}
          </svg>
        </ControlButton>
        <ControlButton
          onClick={handleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen (⌘⇧F)'}
        >
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            {isFullscreen ? (
              // Exit fullscreen icon (corners pointing inward)
              <>
                <path d="M1 4H3V2" strokeWidth="1" />
                <path d="M9 4H7V2" strokeWidth="1" />
                <path d="M1 6H3V8" strokeWidth="1" />
                <path d="M9 6H7V8" strokeWidth="1" />
              </>
            ) : (
              // Enter fullscreen icon (corners pointing outward)
              <>
                <path d="M1 3V1H3" strokeWidth="1" />
                <path d="M7 1H9V3" strokeWidth="1" />
                <path d="M9 7V9H7" strokeWidth="1" />
                <path d="M3 9H1V7" strokeWidth="1" />
              </>
            )}
          </svg>
        </ControlButton>
        <ControlButton $variant="close" onClick={handleClose} title="Close">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            <line x1="2" y1="2" x2="8" y2="8" strokeWidth="1.5" />
            <line x1="8" y1="2" x2="2" y2="8" strokeWidth="1.5" />
          </svg>
        </ControlButton>
      </Controls>
    </TitlebarContainer>
  );
}

// OPTIMIZATION: Wrap in React.memo to prevent re-renders when props unchanged
export const WindowTitlebar = memo(WindowTitlebarInner);
