'use client';

import { useCallback, useRef } from 'react';
import { Rnd } from 'react-rnd';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useWindowStore, type WindowId } from '@/state/windowStore';
import { WindowTitlebar } from './WindowTitlebar';

const WindowFrame = styled(motion.div)<{ $focused: boolean }>`
  position: absolute;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgBase};
  border: ${({ theme }) => theme.spacing.windowBorderWidth} solid
    ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: ${({ theme }) => theme.shadows.window};
  overflow: visible;

  /* Corner accents container */
  &::before,
  &::after {
    content: '';
    position: absolute;
    pointer-events: none;
    opacity: ${({ $focused }) => ($focused ? 1 : 0)};
    transition: opacity 0.2s ease;
  }

  /* Top-left and top-right corners */
  &::before {
    top: -1px;
    left: -1px;
    right: -1px;
    bottom: -1px;
    background:
      /* Top-left corner */
      linear-gradient(to right, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 0 0,
      linear-gradient(to bottom, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 0 0,
      /* Top-right corner */
      linear-gradient(to left, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 100% 0,
      linear-gradient(to bottom, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 100% 0,
      /* Bottom-left corner */
      linear-gradient(to right, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 0 100%,
      linear-gradient(to top, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 0 100%,
      /* Bottom-right corner */
      linear-gradient(to left, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 100% 100%,
      linear-gradient(to top, ${({ theme }) => theme.colors.gold} 12px, transparent 12px) 100% 100%;
    background-repeat: no-repeat;
    background-size: 14px 2px, 2px 14px;
    border-radius: ${({ theme }) => theme.spacing.borderRadius};
  }
`;

const WindowContent = styled.div`
  flex: 1;
  overflow: auto;
  position: relative;
`;

interface WindowProps {
  id: WindowId;
  children: React.ReactNode;
}

export function Window({ id, children }: WindowProps) {
  const window = useWindowStore((state) => state.windows.get(id));
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);
  const focusWindow = useWindowStore((state) => state.focusWindow);
  const updateWindowPosition = useWindowStore(
    (state) => state.updateWindowPosition
  );
  const updateWindowSize = useWindowStore((state) => state.updateWindowSize);

  const rndRef = useRef<Rnd>(null);

  const handleDragStop = useCallback(
    (_e: unknown, d: { x: number; y: number }) => {
      updateWindowPosition(id, d.x, d.y);
    },
    [id, updateWindowPosition]
  );

  const handleResizeStop = useCallback(
    (
      _e: unknown,
      _direction: unknown,
      ref: HTMLElement,
      _delta: unknown,
      position: { x: number; y: number }
    ) => {
      updateWindowSize(
        id,
        parseInt(ref.style.width, 10),
        parseInt(ref.style.height, 10)
      );
      updateWindowPosition(id, position.x, position.y);
    },
    [id, updateWindowPosition, updateWindowSize]
  );

  const handleMouseDown = useCallback(() => {
    focusWindow(id);
  }, [id, focusWindow]);

  if (!window || window.isMinimized) return null;

  const isFocused = focusedWindowId === id;

  return (
    <AnimatePresence>
      <Rnd
        ref={rndRef}
        position={{ x: window.x, y: window.y }}
        size={{ width: window.width, height: window.height }}
        minWidth={window.minWidth}
        minHeight={window.minHeight}
        disableDragging={window.isMaximized}
        enableResizing={!window.isMaximized}
        onDragStop={handleDragStop}
        onResizeStop={handleResizeStop}
        onMouseDown={handleMouseDown}
        dragHandleClassName="window-drag-handle"
        bounds="parent"
        style={{
          zIndex: window.zIndex,
          display: 'flex',
        }}
      >
        <WindowFrame
          $focused={isFocused}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.15 }}
          style={{ width: '100%', height: '100%' }}
          data-shell-target="window"
          data-id={id}
        >
          <WindowTitlebar
            id={id}
            title={window.title}
            isMaximized={window.isMaximized}
            isFocused={isFocused}
          />
          <WindowContent>{children}</WindowContent>
        </WindowFrame>
      </Rnd>
    </AnimatePresence>
  );
}
