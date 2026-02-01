'use client';

import { useEffect, useRef, useCallback, memo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useShallow } from 'zustand/shallow';
import {
  useWindowStore,
  useWindow,
  useIsWindowFocused,
  type WindowId
} from '@/state/windowStore';
import { useTaskbarStore } from '@/state/taskbarStore';
import { useMouseIntention } from '@/hooks/useMouseIntention';
import type { AppIconName } from '@/types/iconography';
import { AppGlyph } from '@/components/icons/AppGlyph';

// =============================================================================
// ANIMATIONS
// =============================================================================

const frameGlow = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

const iconPulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
`;

// =============================================================================
// DIAMOND CARTOUCHE TAB - PROGRESSIVE REVEAL
// =============================================================================
// Default: Icon-only in compact diamond (like vault/purse)
// On intention: Expands to reveal title
// Focused: Gold glow, icon pulse

const CartoucheFrame = styled.div<{
  $focused: boolean;
  $active: boolean;
  $expanded: boolean;
}>`
  position: absolute;
  inset: 0;
  pointer-events: none;

  svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .frame-diamond {
    fill: none;
    stroke: ${({ $focused, theme }) =>
      $focused ? theme.colors.gold : theme.colors.borderMid};
    stroke-width: ${({ $focused }) => ($focused ? 1.4 : 1)};
    transition: stroke 0.2s ease, stroke-width 0.2s ease, d 0.25s ease;
    ${({ $focused }) =>
      $focused &&
      css`
        animation: ${frameGlow} 2s ease-in-out infinite;
      `}
  }

  .frame-outer {
    fill: none;
    stroke: ${({ $focused, theme }) =>
      $focused ? `${theme.colors.gold}40` : 'transparent'};
    stroke-width: 0.5;
    transition: stroke 0.2s ease, d 0.25s ease;
  }

  .frame-accent {
    stroke: ${({ $active, $focused, theme }) => {
      if ($focused) return `${theme.colors.crimson}50`;
      if ($active) return `${theme.colors.crimson}30`;
      return 'transparent';
    }};
    stroke-width: 0.6;
    transition: stroke 0.2s ease;
  }
`;

const IconContainer = styled.span<{ $focused: boolean; $active: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  color: ${({ $focused, $active, theme }) => {
    if ($focused) return theme.colors.gold;
    if ($active) return theme.colors.crimson;
    return theme.colors.textDim;
  }};
  transition: color 0.2s ease, transform 0.2s ease;

  ${({ $focused }) =>
    $focused &&
    css`
      animation: ${iconPulse} 2s ease-in-out infinite;
    `}
`;

const TitleText = styled.span<{ $visible: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 0.58rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  white-space: nowrap;
  overflow: hidden;
  max-width: ${({ $visible }) => ($visible ? '100px' : '0')};
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  margin-left: ${({ $visible }) => ($visible ? '6px' : '0')};
  transition: max-width 0.25s ease, opacity 0.2s ease, margin-left 0.25s ease;
`;

const Button = styled.button<{
  $active: boolean;
  $focused: boolean;
  $expanded: boolean;
}>`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  height: 32px;
  min-width: 36px;
  background: transparent;
  position: relative;
  transition: filter 0.2s ease, min-width 0.25s ease, padding 0.25s ease;

  /* Expand width when revealing title */
  min-width: ${({ $expanded }) => ($expanded ? '90px' : '36px')};
  padding: ${({ $expanded }) => ($expanded ? '4px 14px' : '4px 10px')};

  /* Glow effect on focus */
  filter: ${({ $focused, theme }) =>
    $focused
      ? `drop-shadow(0 0 4px ${theme.colors.gold}60) drop-shadow(0 0 8px ${theme.colors.gold}30)`
      : 'none'};

  &:hover {
    filter: drop-shadow(0 0 6px ${({ theme }) => theme.colors.gold}50)
      drop-shadow(0 0 12px ${({ theme }) => theme.colors.gold}25);

    ${TitleText} {
      color: ${({ theme }) => theme.colors.textBright};
    }

    ${IconContainer} {
      color: ${({ theme }) => theme.colors.gold};
    }

    .frame-diamond {
      stroke: ${({ theme }) => theme.colors.gold};
      stroke-width: 1.4;
    }

    .frame-outer {
      stroke: ${({ theme }) => theme.colors.gold}30;
    }

    .frame-accent {
      stroke: ${({ theme }) => theme.colors.crimson}50;
    }
  }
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

  // Mouse intention detection for progressive reveal
  const { isIntending, isHovering } = useMouseIntention(buttonRef, {
    proximityThreshold: 80,
    angleCone: 50,
    minVelocity: 1.2,
    hideDelay: 400,
  });

  // Show title ONLY when: intending toward or hovering over the button
  // Focus state affects styling (glow), not visibility
  const showTitle = isIntending || isHovering;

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
      $expanded={showTitle}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-taskbar-button={windowId}
      title={title}
    >
      {/* Diamond Cartouche Frame - adapts to expanded state */}
      <CartoucheFrame $focused={isFocused} $active={isActive} $expanded={showTitle}>
        <svg viewBox="0 0 100 32" preserveAspectRatio="none">
          {/* Outer glow frame */}
          <path
            className="frame-outer"
            d="M6 16 L14 3 L86 3 L94 16 L86 29 L14 29 Z"
          />
          {/* Main diamond frame */}
          <path
            className="frame-diamond"
            d="M8 16 L16 5 L84 5 L92 16 L84 27 L16 27 Z"
          />
          {/* Inner crimson accent - horizontal line */}
          <line
            className="frame-accent"
            x1="20"
            y1="16"
            x2="80"
            y2="16"
          />
        </svg>
      </CartoucheFrame>

      {icon && (
        <IconContainer $focused={isFocused} $active={isActive}>
          <AppGlyph name={icon} size={14} />
        </IconContainer>
      )}
      <TitleText $visible={showTitle}>{title}</TitleText>
    </Button>
  );
}

// OPTIMIZATION: Wrap in React.memo to prevent re-renders when parent changes
export const TaskbarButton = memo(TaskbarButtonInner);
