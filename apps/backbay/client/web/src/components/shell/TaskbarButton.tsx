'use client';

import { useEffect, useRef, useCallback, memo } from 'react';
import styled from 'styled-components';
import { useShallow } from 'zustand/shallow';
import {
  useWindowStore,
  useWindow,
  useIsWindowFocused,
  type WindowId
} from '@/state/windowStore';
import { useTaskbarStore } from '@/state/taskbarStore';
import type { AppIconName } from '@/types/iconography';
import { AppGlyph } from '@/components/icons/AppGlyph';

const Button = styled.button<{ $active: boolean; $focused: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  height: 36px;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $focused, theme }) =>
    $focused ? theme.colors.gold : theme.colors.textDim};
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.textBase};
  }

  &::after {
    content: '';
    position: absolute;
    bottom: 2px;
    left: 50%;
    transform: translateX(-50%);
    width: ${({ $focused }) => ($focused ? '60%' : '0')};
    height: 2px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 1px;
    transition: width 0.15s ease;
  }
`;

const Icon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

interface TaskbarButtonProps {
  windowId: WindowId;
  icon?: AppIconName;
  title: string;
}

// =============================================================================
// TASKBAR BUTTON WITH OPTIMIZED SELECTORS
// =============================================================================
// PERFORMANCE OPTIMIZATIONS:
// - useWindow(windowId): Only subscribes to this specific window
// - useIsWindowFocused(windowId): Primitive comparison, minimal re-renders
// - useShallow for actions: Stable reference to action functions
// - memo wrapper: Prevents re-renders from parent when props unchanged

function TaskbarButtonInner({ windowId, icon, title }: TaskbarButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  // OPTIMIZATION: Subscribe to single window by ID instead of entire windows Map
  const window = useWindow(windowId);

  // OPTIMIZATION: Primitive comparison - only re-renders when focus changes for this window
  const isFocused = useIsWindowFocused(windowId);

  // OPTIMIZATION: Get actions with stable references using shallow comparison
  const { focusWindow, minimizeWindow } = useWindowStore(
    useShallow((state) => ({
      focusWindow: state.focusWindow,
      minimizeWindow: state.minimizeWindow,
    }))
  );

  // OPTIMIZATION: Taskbar actions with shallow comparison
  const {
    registerButtonPosition,
    unregisterButtonPosition,
    startPreviewHover,
    endPreviewHover,
    hidePreview
  } = useTaskbarStore(
    useShallow((state) => ({
      registerButtonPosition: state.registerButtonPosition,
      unregisterButtonPosition: state.unregisterButtonPosition,
      startPreviewHover: state.startPreviewHover,
      endPreviewHover: state.endPreviewHover,
      hidePreview: state.hidePreview,
    }))
  );

  // Update button position when mounted or when layout changes
  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    registerButtonPosition(windowId, {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
  }, [windowId, registerButtonPosition]);

  useEffect(() => {
    updatePosition();

    // Update position on resize
    const handleResize = () => updatePosition();
    globalThis.addEventListener('resize', handleResize);

    return () => {
      globalThis.removeEventListener('resize', handleResize);
      unregisterButtonPosition(windowId);
    };
  }, [windowId, updatePosition, unregisterButtonPosition]);

  // Update position after render (for layout shifts)
  useEffect(() => {
    const timer = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(timer);
  });

  // Hover handlers for preview
  const handleMouseEnter = useCallback(() => {
    startPreviewHover(windowId, icon);
  }, [windowId, icon, startPreviewHover]);

  const handleMouseLeave = useCallback(() => {
    endPreviewHover();
  }, [endPreviewHover]);

  // Hide preview on click (window will focus/minimize)
  // OPTIMIZATION: Uses isFocused from hook instead of comparing every render
  const handleClick = useCallback(() => {
    hidePreview();
    if (window) {
      const isActive = !window.isMinimized;
      if (isFocused && isActive) {
        minimizeWindow(windowId);
      } else {
        focusWindow(windowId);
      }
    }
  }, [window, windowId, isFocused, focusWindow, minimizeWindow, hidePreview]);

  if (!window) return null;

  // isFocused is already computed from useIsWindowFocused(windowId) hook above
  const isActive = !window.isMinimized;

  return (
    <Button
      ref={buttonRef}
      $active={isActive}
      $focused={isFocused}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-taskbar-button={windowId}
    >
      {icon && (
        <Icon>
          <AppGlyph name={icon} size={14} />
        </Icon>
      )}
      {title}
    </Button>
  );
}

// OPTIMIZATION: Wrap in React.memo to prevent re-renders when parent changes
export const TaskbarButton = memo(TaskbarButtonInner);
