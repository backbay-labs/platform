'use client';

import { useCallback, memo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useShallow } from 'zustand/shallow';
import { useProcessStore } from '@/state/processStore';
import { useWindowStore, type WindowId } from '@/state/windowStore';

// ============================================================================
// Types
// ============================================================================

export type ConnectionStatus = 'live' | 'delayed' | 'offline';

export interface AppControlStripProps {
  windowId: WindowId;
  glyph?: string;
  kernelName?: string;
  kernelGlyph?: string;
  kernelColor?: string;
  connectionStatus?: ConnectionStatus;
  isFocused?: boolean;
  onKernelClick?: () => void;
  children?: React.ReactNode;
}

// ============================================================================
// Animations
// ============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
`;

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div<{ $focused?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
  padding: 0 8px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  user-select: none;
  position: relative;

  /* Gold corner accents on focus */
  &::before,
  &::after {
    content: '';
    position: absolute;
    pointer-events: none;
    opacity: ${({ $focused }) => ($focused ? 1 : 0)};
    transition: opacity 0.25s ease;
  }

  &::before {
    top: 0;
    left: 0;
    width: 12px;
    height: 12px;
    border-top: 1px solid ${({ theme }) => theme.colors.gold};
    border-left: 1px solid ${({ theme }) => theme.colors.gold};
  }

  &::after {
    top: 0;
    right: 0;
    width: 12px;
    height: 12px;
    border-top: 1px solid ${({ theme }) => theme.colors.gold};
    border-right: 1px solid ${({ theme }) => theme.colors.gold};
  }
`;

const Left = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
`;

const DragHandle = styled.div`
  display: flex;
  align-items: center;
  cursor: grab;
  padding: 0 4px;

  &:active {
    cursor: grabbing;
  }
`;

const Glyph = styled.span`
  font-size: 14px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Center = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const KernelIndicator = styled.button<{ $color?: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ $color, theme }) => $color || theme.colors.gold};
    color: ${({ $color, theme }) => $color || theme.colors.gold};
  }
`;

const KernelGlyph = styled.span<{ $color?: string }>`
  font-size: 11px;
  color: ${({ $color, theme }) => $color || theme.colors.gold};
`;

const Right = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const StatusDot = styled.span<{ $status: ConnectionStatus }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;

  ${({ $status }) => {
    switch ($status) {
      case 'live':
        return css`
          background: #2ecc71;
          box-shadow: 0 0 4px #2ecc7180;
          animation: ${pulse} 2s ease-in-out infinite;
        `;
      case 'delayed':
        return css`
          background: #f39c12;
          box-shadow: 0 0 4px #f39c1280;
        `;
      case 'offline':
        return css`
          background: #e74c3c;
          opacity: 0.8;
        `;
      default:
        return css`
          background: #888888;
        `;
    }
  }}
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ControlButton = styled.button<{ $variant?: 'close' | 'default' }>`
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: ${({ theme }) => theme.colors.borderMid};
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  padding: 0;
  border: none;
  cursor: pointer;

  &:hover {
    background: ${({ theme, $variant }) =>
      $variant === 'close' ? '#c44' : theme.colors.textMuted};
  }

  svg {
    width: 6px;
    height: 6px;
    opacity: 0;
    color: ${({ theme }) => theme.colors.textBright};
  }

  &:hover svg {
    opacity: 1;
  }
`;

// ============================================================================
// Component
// ============================================================================

function AppControlStripInner({
  windowId,
  glyph = '◆',
  kernelName,
  kernelGlyph,
  kernelColor,
  connectionStatus,
  isFocused = false,
  onKernelClick,
  children,
}: AppControlStripProps) {
  const { minimizeWindow, maximizeWindow, restoreWindow } = useWindowStore(
    useShallow((state) => ({
      minimizeWindow: state.minimizeWindow,
      maximizeWindow: state.maximizeWindow,
      restoreWindow: state.restoreWindow,
    }))
  );
  const closeByWindowId = useProcessStore((state) => state.closeByWindowId);

  const window = useWindowStore((state) => state.windows.get(windowId));
  const isMaximized = window?.isMaximized ?? false;

  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      closeByWindowId(windowId);
    },
    [windowId, closeByWindowId]
  );

  const handleMinimize = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      minimizeWindow(windowId);
    },
    [windowId, minimizeWindow]
  );

  const handleMaximize = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isMaximized) {
        restoreWindow(windowId);
      } else {
        maximizeWindow(windowId);
      }
    },
    [windowId, isMaximized, restoreWindow, maximizeWindow]
  );

  return (
    <Container $focused={isFocused}>
      <Left>
        <DragHandle className="window-drag-handle">
          <Glyph>{glyph}</Glyph>
        </DragHandle>
        {children}
      </Left>

      {kernelName && (
        <Center>
          <KernelIndicator
            $color={kernelColor}
            onClick={onKernelClick}
            title={`Current kernel: ${kernelName}. Click to switch.`}
          >
            {kernelGlyph && <KernelGlyph $color={kernelColor}>{kernelGlyph}</KernelGlyph>}
            {kernelName}
          </KernelIndicator>
        </Center>
      )}

      <Right>
        {connectionStatus && <StatusDot $status={connectionStatus} />}
        <Controls>
          <ControlButton onClick={handleMinimize} title="Minimize">
            <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
              <line x1="2" y1="5" x2="8" y2="5" strokeWidth="1.5" />
            </svg>
          </ControlButton>
          <ControlButton
            onClick={handleMaximize}
            title={isMaximized ? 'Restore' : 'Maximize'}
          >
            <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
              {isMaximized ? (
                <>
                  <rect x="1" y="3" width="5" height="5" strokeWidth="1" />
                  <path d="M3 3V1h6v6h-2" strokeWidth="1" />
                </>
              ) : (
                <rect x="2" y="2" width="6" height="6" strokeWidth="1.5" />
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
      </Right>
    </Container>
  );
}

export const AppControlStrip = memo(AppControlStripInner);
