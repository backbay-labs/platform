'use client';

import React, { useRef, useCallback, useState, useMemo, useEffect } from 'react';
import styled from 'styled-components';
import { useFieldEmittersSafe } from '@/providers/FieldBusProvider';
import type { PanelConfig, PanelPosition } from './types';
import { PANEL_MIN_SIZE } from './types';

// Simple throttle utility for ~60fps (16ms)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function throttle<T extends (...args: any[]) => void>(
  fn: T,
  limit: number
): T & { cancel: () => void } {
  let lastCall = 0;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Parameters<T> | null = null;

  const throttled = ((...args: Parameters<T>) => {
    const now = Date.now();
    const remaining = limit - (now - lastCall);

    if (remaining <= 0) {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      lastCall = now;
      lastArgs = null;
      fn(...args);
    } else {
      // Store latest args for trailing call
      lastArgs = args;
      if (!timeoutId) {
        // Schedule trailing call to ensure final position is captured
        timeoutId = setTimeout(() => {
          lastCall = Date.now();
          timeoutId = null;
          if (lastArgs) {
            fn(...lastArgs);
            lastArgs = null;
          }
        }, remaining);
      }
    }
  }) as T & { cancel: () => void };

  throttled.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    lastArgs = null;
  };

  return throttled;
}

const PanelContainer = styled.div<{ $focused: boolean }>`
  position: absolute;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ $focused, theme }) =>
    $focused ? theme.colors.gold : theme.colors.borderMid};
  box-shadow: ${({ $focused }) =>
    $focused ? '0 0 12px rgba(212, 168, 75, 0.15)' : '0 4px 20px rgba(0, 0, 0, 0.4)'};
  overflow: hidden;
  transition: border-color 0.1s ease, box-shadow 0.1s ease;
`;

const PanelHeader = styled.div<{ $focused: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: ${({ $focused, theme }) =>
    $focused ? theme.colors.bgRaised : theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: move;
  user-select: none;
`;

const PanelTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const PanelActions = styled.div`
  display: flex;
  gap: 6px;
`;

const PanelButton = styled.button`
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const PanelContent = styled.div`
  flex: 1;
  overflow: auto;
  min-height: 0;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const ResizeHandle = styled.div`
  position: absolute;
  bottom: 0;
  right: 0;
  width: 16px;
  height: 16px;
  cursor: se-resize;

  &::after {
    content: '';
    position: absolute;
    bottom: 3px;
    right: 3px;
    width: 8px;
    height: 8px;
    border-right: 2px solid ${({ theme }) => theme.colors.borderMid};
    border-bottom: 2px solid ${({ theme }) => theme.colors.borderMid};
  }

  &:hover::after {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

interface AtlasPanelProps {
  config: PanelConfig;
  title: string;
  focused: boolean;
  children: React.ReactNode;
  onClose: () => void;
  onFocus: () => void;
  onPositionChange: (position: Partial<PanelPosition>) => void;
}

export function AtlasPanel({
  config,
  title,
  focused,
  children,
  onClose,
  onFocus,
  onPositionChange,
}: AtlasPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, px: 0, py: 0 });
  const resizeStartRef = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const { emitBurst } = useFieldEmittersSafe();

  // Refs to store active throttled handlers for cleanup
  const activeDragThrottleRef = useRef<{ cancel: () => void } | null>(null);
  const activeResizeThrottleRef = useRef<{ cancel: () => void } | null>(null);

  // Cleanup any pending throttled calls on unmount
  useEffect(() => {
    return () => {
      activeDragThrottleRef.current?.cancel();
      activeResizeThrottleRef.current?.cancel();
    };
  }, []);

  // Throttled drag position updater - memoized to maintain reference stability
  const throttledDragMove = useMemo(
    () =>
      throttle((dx: number, dy: number) => {
        onPositionChange({
          x: Math.max(0, dragStartRef.current.px + dx),
          y: Math.max(0, dragStartRef.current.py + dy),
        });
      }, 16),
    [onPositionChange]
  );

  // Throttled resize updater - memoized to maintain reference stability
  const throttledResizeMove = useMemo(
    () =>
      throttle((dx: number, dy: number) => {
        onPositionChange({
          w: Math.max(PANEL_MIN_SIZE.w, resizeStartRef.current.w + dx),
          h: Math.max(PANEL_MIN_SIZE.h, resizeStartRef.current.h + dy),
        });
      }, 16),
    [onPositionChange]
  );

  const handleMouseDownHeader = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    onFocus();
    setIsDragging(true);
    // FieldBus: subtle pulse at grab point
    emitBurst(e.clientX, e.clientY, 0.3);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      px: config.position.x,
      py: config.position.y,
    };

    // Store reference to active throttle for cleanup
    activeDragThrottleRef.current = throttledDragMove;

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      throttledDragMove(dx, dy);
    };

    const handleMouseUp = () => {
      // Cancel any pending throttled call and apply final position immediately
      throttledDragMove.cancel();
      activeDragThrottleRef.current = null;
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [config.position, onFocus, emitBurst, throttledDragMove]);

  const handleMouseDownResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    setIsResizing(true);
    // FieldBus: subtle pulse at resize corner
    emitBurst(e.clientX, e.clientY, 0.3);
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      w: config.position.w,
      h: config.position.h,
    };

    // Store reference to active throttle for cleanup
    activeResizeThrottleRef.current = throttledResizeMove;

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - resizeStartRef.current.x;
      const dy = e.clientY - resizeStartRef.current.y;
      throttledResizeMove(dx, dy);
    };

    const handleMouseUp = () => {
      // Cancel any pending throttled call and apply final position immediately
      throttledResizeMove.cancel();
      activeResizeThrottleRef.current = null;
      setIsResizing(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [config.position, onFocus, emitBurst, throttledResizeMove]);

  return (
    <PanelContainer
      ref={containerRef}
      $focused={focused}
      style={{
        left: config.position.x,
        top: config.position.y,
        width: config.position.w,
        height: config.position.h,
        zIndex: focused ? 100 : 10,
        cursor: isDragging ? 'move' : isResizing ? 'se-resize' : 'default',
      }}
      onMouseDown={onFocus}
    >
      <PanelHeader $focused={focused} onMouseDown={handleMouseDownHeader}>
        <PanelTitle>{title}</PanelTitle>
        <PanelActions>
          <PanelButton onClick={onClose} title="Close panel">×</PanelButton>
        </PanelActions>
      </PanelHeader>
      <PanelContent>{children}</PanelContent>
      <ResizeHandle onMouseDown={handleMouseDownResize} />
    </PanelContainer>
  );
}
