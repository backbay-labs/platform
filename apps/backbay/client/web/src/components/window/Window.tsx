'use client';

import { useCallback, useRef } from 'react';
import { Rnd } from 'react-rnd';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'framer-motion';
import { useWindowStore, type WindowId } from '@/state/windowStore';
import { WindowTitlebar } from './WindowTitlebar';

const WindowFrame = styled(motion.div)<{ $focused: boolean }>`
  position: absolute;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgBase};
  border: ${({ theme }) => theme.spacing.windowBorderWidth} solid
    ${({ theme, $focused }) =>
      $focused ? theme.colors.gold : theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: ${({ theme }) => theme.shadows.window};
  overflow: hidden;
  transition: border-color 0.15s ease;

  ${({ $focused, theme }) =>
    $focused &&
    `
    box-shadow: ${theme.shadows.window}, ${theme.shadows.goldGlow};
  `}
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
