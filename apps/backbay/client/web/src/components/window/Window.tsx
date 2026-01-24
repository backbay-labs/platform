'use client';

import React, { useCallback, useRef, useMemo, useState, useEffect, memo } from 'react';
import { Rnd, type DraggableData } from 'react-rnd';
import styled from 'styled-components';
import { motion, type Transition, type Variants, AnimatePresence } from 'motion/react';
import { useShallow } from 'zustand/shallow';
import {
  useWindowStore,
  useWindow,
  useIsWindowFocused,
  useWindowGroup,
  useIsWindowFullscreen,
  type WindowId
} from '@/state/windowStore';
import { useSnapZoneStore } from '@/state/snapZoneStore';
import { useTaskbarStore } from '@/state/taskbarStore';
import { processRegistry, type WindowType } from '@/state/processRegistry';
import { WindowTitlebar } from './WindowTitlebar';
import { WindowTabBar } from './WindowTabBar';

// ═══════════════════════════════════════════════════════════════════════════
// Hyprland-style animation configurations
// Fast, smooth springs with minimal overshoot for that polished feel
// ═══════════════════════════════════════════════════════════════════════════

const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 35,
  mass: 0.8,
};

const SPRING_SMOOTH: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 30,
  mass: 1,
};

// Minimize animation - fast ease-out curve
const MINIMIZE_TRANSITION: Transition = {
  type: 'tween',
  duration: 0.3,
  ease: [0.32, 0, 0.67, 0], // ease-out cubic
};

// Restore animation - spring physics for that snappy feel
const RESTORE_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 32,
  mass: 0.8,
};

// Transition duration for maximize/tile state changes (in ms)
const STATE_TRANSITION_DURATION_MS = 350;

// Animation variants per window type
function getWindowAnimations(windowType: WindowType) {
  if (windowType === 'cluster') {
    // Cluster: dramatic slide-up with scale, like opening a workspace
    return {
      initial: { opacity: 0, scale: 0.92, y: 40 },
      animate: { opacity: 1, scale: 1, y: 0 },
      exit: { opacity: 0, scale: 0.96, y: 20 },
      transition: SPRING_SMOOTH,
    };
  }
  // Node: snappy pop-in from center
  return {
    initial: { opacity: 0, scale: 0.9 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.95 },
    transition: SPRING_SNAPPY,
  };
}

/**
 * Calculate animation variants for minimize/restore based on taskbar button position.
 * The window shrinks toward and grows from its taskbar button.
 */
function getMinimizeRestoreVariants(
  windowRect: { x: number; y: number; width: number; height: number },
  taskbarButtonCenter: { x: number; y: number } | undefined
): Variants {
  // Calculate window center
  const windowCenterX = windowRect.x + windowRect.width / 2;
  const windowCenterY = windowRect.y + windowRect.height / 2;

  // If no taskbar button position, use a default animation toward bottom
  if (!taskbarButtonCenter) {
    return {
      minimized: {
        opacity: 0,
        scale: 0.1,
        y: 200,
        transition: MINIMIZE_TRANSITION,
      },
      visible: {
        opacity: 1,
        scale: 1,
        x: 0,
        y: 0,
        transition: RESTORE_TRANSITION,
      },
    };
  }

  // Calculate the delta from window center to taskbar button center
  const deltaX = taskbarButtonCenter.x - windowCenterX;
  const deltaY = taskbarButtonCenter.y - windowCenterY;

  return {
    minimized: {
      opacity: 0,
      scale: 0.1,
      x: deltaX,
      y: deltaY,
      transition: MINIMIZE_TRANSITION,
    },
    visible: {
      opacity: 1,
      scale: 1,
      x: 0,
      y: 0,
      transition: RESTORE_TRANSITION,
    },
  };
}

// =============================================================================
// GPU-ACCELERATED WINDOW FRAME - LUXURY OVERHAUL
// =============================================================================
// PERFORMANCE OPTIMIZATIONS:
// - will-change: transform, opacity - hints browser to prepare GPU layer
// - transform: translateZ(0) - forces GPU compositing for smoother animations
// - contain: layout paint - isolates layout recalculations from rest of page
// - Animations use transform/opacity (GPU-composited) not top/left (layout-triggering)

const CORNER_SIZE = 14;

const WindowFrame = styled(motion.div)<{ $focused: boolean; $windowType: WindowType; $hasGroup: boolean }>`
  position: absolute;
  display: flex;
  flex-direction: column;

  /* Glass background - luxury aesthetic */
  background: linear-gradient(
    180deg,
    rgba(8, 8, 12, 0.95) 0%,
    rgba(4, 4, 8, 0.98) 100%
  );
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  border: ${({ theme }) => theme.spacing.windowBorderWidth} solid
    ${({ $focused, theme }) =>
      $focused
        ? 'rgba(212, 168, 75, 0.2)'
        : theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: visible;
  transition: border-color 0.3s ease, box-shadow 0.3s ease;

  /* GPU acceleration hints for smooth animations */
  will-change: transform, opacity;
  transform: translateZ(0);
  backface-visibility: hidden;

  /* Layout containment - isolates reflows from parent */
  contain: layout paint;

  /* Enhanced shadow with inset highlight */
  box-shadow: ${({ $windowType, $focused }) =>
    $windowType === 'cluster'
      ? $focused
        ? `0 32px 80px -12px rgba(0, 0, 0, 0.6),
           0 16px 40px -8px rgba(0, 0, 0, 0.4),
           0 0 80px -20px rgba(212, 168, 75, 0.15),
           inset 0 1px 0 rgba(212, 168, 75, 0.08)`
        : `0 24px 60px -12px rgba(0, 0, 0, 0.5),
           0 12px 30px -8px rgba(0, 0, 0, 0.35),
           inset 0 1px 0 rgba(212, 168, 75, 0.04)`
      : $focused
        ? `0 16px 48px -8px rgba(0, 0, 0, 0.5),
           0 8px 24px -4px rgba(0, 0, 0, 0.3),
           inset 0 1px 0 rgba(212, 168, 75, 0.08)`
        : `0 12px 32px -8px rgba(0, 0, 0, 0.4),
           0 4px 16px -4px rgba(0, 0, 0, 0.25),
           inset 0 1px 0 rgba(212, 168, 75, 0.04)`};

  /* Subtle dim for unfocused cluster windows */
  ${({ $windowType, $focused }) =>
    $windowType === 'cluster' && !$focused
      ? 'filter: brightness(0.92);'
      : ''}

  /* Corner accents - ALWAYS visible, brighter when focused */
  &::before {
    content: '';
    position: absolute;
    top: -1px;
    left: -1px;
    right: -1px;
    bottom: -1px;
    pointer-events: none;
    opacity: ${({ $focused }) => ($focused ? 0.45 : 0.15)};
    transition: opacity 0.25s ease;
    background:
      /* Top-left corner */
      linear-gradient(to right, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 0,
      /* Top-right corner */
      linear-gradient(to left, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 0,
      linear-gradient(to bottom, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 0,
      /* Bottom-left corner */
      linear-gradient(to right, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 100%,
      linear-gradient(to top, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 0 100%,
      /* Bottom-right corner */
      linear-gradient(to left, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 100%,
      linear-gradient(to top, rgba(212, 168, 75, 1) ${CORNER_SIZE}px, transparent ${CORNER_SIZE}px) 100% 100%;
    background-repeat: no-repeat;
    background-size: ${CORNER_SIZE}px 2px, 2px ${CORNER_SIZE}px;
    border-radius: ${({ theme }) => theme.spacing.borderRadius};
  }
`;

const WindowContent = styled.div`
  flex: 1;
  min-height: 0; /* Critical: allows flex to constrain height for children using height: 100% */
  overflow: auto;
  position: relative;

  /* Luxury scrollbar styling */
  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.12);
    border-radius: 2px;
    transition: background 0.2s ease;

    &:hover {
      background: rgba(212, 168, 75, 0.25);
    }
  }
`;

// ═══════════════════════════════════════════════════════════════════════════
// Group Drop Zone Overlay
// Shows when dragging a window over another window's center area
// ═══════════════════════════════════════════════════════════════════════════

const GroupDropZoneOverlay = styled(motion.div)`
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => `${theme.colors.gold}15`};
  border: 2px dashed ${({ theme }) => `${theme.colors.gold}60`};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const GroupDropZoneLabel = styled.div`
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

interface WindowProps {
  id: WindowId;
  children: React.ReactNode;
}

// =============================================================================
// WINDOW COMPONENT WITH OPTIMIZED SELECTORS
// =============================================================================
// PERFORMANCE OPTIMIZATIONS:
// - useWindow(id): Only subscribes to this specific window, not entire Map
// - useIsWindowFocused(id): Primitive comparison, minimal re-renders
// - useShallow for actions: Stable reference to action functions
// - memo wrapper: Prevents re-renders from parent when props unchanged

function WindowInner({ id, children }: WindowProps) {
  // OPTIMIZATION: Subscribe to single window by ID instead of entire windows Map
  const window = useWindow(id);

  // OPTIMIZATION: Primitive comparison - only re-renders when this window's focus changes
  const isFocused = useIsWindowFocused(id);

  // Check if this window is fullscreen
  const isFullscreen = useIsWindowFullscreen(id);

  // Get the window group if this window is grouped
  const group = useWindowGroup(window?.groupId);

  // OPTIMIZATION: Get actions with stable references using shallow comparison
  const {
    focusWindow,
    updateWindowPosition,
    updateWindowSize,
    tileWindow,
    untileWindow,
    maximizeWindow,
    createGroup,
    exitFullscreen,
  } = useWindowStore(
    useShallow((state) => ({
      focusWindow: state.focusWindow,
      updateWindowPosition: state.updateWindowPosition,
      updateWindowSize: state.updateWindowSize,
      tileWindow: state.tileWindow,
      untileWindow: state.untileWindow,
      maximizeWindow: state.maximizeWindow,
      createGroup: state.createGroup,
      exitFullscreen: state.exitFullscreen,
    }))
  );


  // OPTIMIZATION: Snap zone selectors - only subscribe to needed values
  const { detectSnapZone, setActiveZone, setDraggingWindow } = useSnapZoneStore(
    useShallow((state) => ({
      detectSnapZone: state.detectSnapZone,
      setActiveZone: state.setActiveZone,
      setDraggingWindow: state.setDraggingWindow,
    }))
  );
  const activeZone = useSnapZoneStore((state) => state.activeZone);
  const draggingWindowId = useSnapZoneStore((state) => state.draggingWindowId);

  // Taskbar button position for minimize/restore animations
  const getButtonCenter = useTaskbarStore((state) => state.getButtonCenter);

  const rndRef = useRef<Rnd>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  // Track minimize state for animations
  const [isMinimizeAnimating, setIsMinimizeAnimating] = useState(false);
  const [minimizeAnimationState, setMinimizeAnimationState] = useState<'visible' | 'minimized'>('visible');
  const prevMinimized = useRef(window?.isMinimized ?? false);

  // Track maximize/tile state changes for smooth transitions
  const [isTransitioning, setIsTransitioning] = useState(false);
  const prevMaximized = useRef(window?.isMaximized);
  const prevTiled = useRef(window?.isTiled);

  // Group drop zone state
  const [showGroupDropZone, setShowGroupDropZone] = useState(false);

  // CRITICAL: Refs to avoid stale closures in event handlers
  const windowRef = useRef(window);
  windowRef.current = window;
  const showGroupDropZoneRef = useRef(showGroupDropZone);
  showGroupDropZoneRef.current = showGroupDropZone;

  // Handle minimize/restore animation state
  // We intentionally only depend on isMinimized to avoid re-running on every window property change
  useEffect(() => {
    if (!window) return;

    const wasMinimized = prevMinimized.current;
    const isMinimized = window.isMinimized;

    if (wasMinimized !== isMinimized) {
      prevMinimized.current = isMinimized;

      if (isMinimized) {
        // Starting minimize animation
        setIsMinimizeAnimating(true);
        setMinimizeAnimationState('minimized');
      } else {
        // Starting restore animation
        setIsMinimizeAnimating(true);
        setMinimizeAnimationState('visible');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [window?.isMinimized]);

  // Clear animation flag when animation completes
  const handleMinimizeAnimationComplete = useCallback(() => {
    setIsMinimizeAnimating(false);
  }, []);

  // Track maximize/tile state changes for smooth Rnd transitions
  // We intentionally only depend on isMaximized/isTiled to avoid re-running on every window property change
  useEffect(() => {
    let mounted = true;
    if (window && (prevMaximized.current !== window.isMaximized || prevTiled.current !== window.isTiled)) {
      setIsTransitioning(true);
      prevMaximized.current = window.isMaximized;
      prevTiled.current = window.isTiled;
      // Clear transition flag after animation completes
      const timer = setTimeout(() => {
        if (mounted) setIsTransitioning(false);
      }, STATE_TRANSITION_DURATION_MS);
      return () => {
        mounted = false;
        clearTimeout(timer);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [window?.isMaximized, window?.isTiled]);

  // Check if cursor is over this window's center (for group drop detection)
  useEffect(() => {
    if (!draggingWindowId || draggingWindowId === id || !window) {
      setShowGroupDropZone(false);
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      // Use ref to get current window state, avoiding stale closure
      const currentWindow = windowRef.current;
      if (!currentWindow || currentWindow.isMinimized) {
        setShowGroupDropZone(false);
        return;
      }

      // Check if cursor is over center 50% of this window
      const centerX = currentWindow.x + currentWindow.width / 2;
      const centerY = currentWindow.y + currentWindow.height / 2;
      const halfWidth = currentWindow.width * 0.25;
      const halfHeight = currentWindow.height * 0.25;

      const isInCenter =
        e.clientX >= centerX - halfWidth &&
        e.clientX <= centerX + halfWidth &&
        e.clientY >= centerY - halfHeight &&
        e.clientY <= centerY + halfHeight;

      setShowGroupDropZone(isInCenter);
    };

    globalThis.addEventListener('mousemove', handleMouseMove);
    return () => globalThis.removeEventListener('mousemove', handleMouseMove);
  }, [draggingWindowId, id, window]);

  // Handle window drop for grouping
  useEffect(() => {
    if (!draggingWindowId || draggingWindowId === id) return;

    const handleMouseUp = () => {
      // Use ref to get current drop zone state, avoiding stale closure
      if (showGroupDropZoneRef.current) {
        // Create group with dragged window and this window
        createGroup(draggingWindowId, id);
        setShowGroupDropZone(false);
      }
    };

    globalThis.addEventListener('mouseup', handleMouseUp);
    return () => globalThis.removeEventListener('mouseup', handleMouseUp);
  }, [draggingWindowId, id, createGroup]);

  // Get fullscreenWindow action for F11 shortcut
  const fullscreenWindow = useWindowStore((state) => state.fullscreenWindow);

  // Handle keyboard shortcuts for fullscreen (Escape to exit, Cmd+Shift+F to toggle)
  useEffect(() => {
    if (!isFocused) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape exits fullscreen
      if (e.key === 'Escape' && isFullscreen) {
        exitFullscreen();
      }
      // Cmd+Shift+F (Mac) or Ctrl+Shift+F (Windows/Linux) toggles fullscreen
      if (e.key === 'f' && e.shiftKey && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (isFullscreen) {
          exitFullscreen();
        } else {
          fullscreenWindow(id);
        }
      }
    };

    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isFocused, isFullscreen, exitFullscreen, fullscreenWindow, id]);

  // Get animation config based on window type
  const animations = useMemo(
    () => getWindowAnimations(window?.windowType ?? 'node'),
    [window?.windowType]
  );

  // Get minimize/restore variants based on current window position and taskbar button
  // We intentionally only depend on specific position/size properties to avoid re-running on every window property change
  const minimizeVariants = useMemo(() => {
    if (!window) return null;
    const buttonCenter = getButtonCenter(id);
    return getMinimizeRestoreVariants(
      { x: window.x, y: window.y, width: window.width, height: window.height },
      buttonCenter
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [window?.x, window?.y, window?.width, window?.height, id, getButtonCenter]);

  // Handle drag start - mark window as being dragged and untile if tiled
  const handleDragStart = useCallback(() => {
    setDraggingWindow(id);
    // If window is tiled, untile it when drag starts
    if (window?.isTiled) {
      untileWindow(id);
    }
  }, [id, setDraggingWindow, window?.isTiled, untileWindow]);

  // Handle drag - detect snap zones based on cursor position
  const handleDrag = useCallback(
    (e: MouseEvent) => {
      const zone = detectSnapZone(e.clientX, e.clientY);
      setActiveZone(zone);
    },
    [detectSnapZone, setActiveZone]
  );

  // Handle drag stop - apply snap zone if active, or check for group drop
  const handleDragStop = useCallback(
    (_e: unknown, d: DraggableData) => {
      setDraggingWindow(null);

      // Check if we should snap to a zone
      if (activeZone) {
        if (activeZone === 'maximize') {
          maximizeWindow(id);
        } else {
          tileWindow(id, activeZone);
        }
        setActiveZone(null);
      } else {
        updateWindowPosition(id, d.x, d.y);
      }
    },
    [id, activeZone, setDraggingWindow, setActiveZone, maximizeWindow, tileWindow, updateWindowPosition]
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

  // Don't render if window doesn't exist
  if (!window) return null;

  // For grouped windows, only render the active tab
  if (window.groupId && !window.isGroupActive) {
    return null;
  }

  // Hide completely when minimized and not animating
  const isVisible = !window.isMinimized || isMinimizeAnimating;
  if (!isVisible) return null;

  // isFocused is already computed from useIsWindowFocused(id) hook above
  const windowType = window.windowType ?? 'node';
  const hasGroup = !!group && group.windowIds.length > 1;

  // Check if app provides its own chrome (control strip)
  const definition = processRegistry[window.appId];
  const showTitlebar = !definition?.hideWindowTitlebar;

  // Smooth transition style for maximize/restore
  const transitionStyle = isTransitioning
    ? {
        transition: `all ${STATE_TRANSITION_DURATION_MS / 1000}s cubic-bezier(0.22, 1, 0.36, 1)`,
      }
    : undefined;

  // Disable dragging for maximized/fullscreen windows or during animations (tiled windows untile on drag start)
  const disableDragging = window.isMaximized || isFullscreen || isMinimizeAnimating;

  // Disable resizing for maximized/tiled/fullscreen windows
  const enableResizing = !window.isMaximized && !window.isTiled && !isFullscreen && !isMinimizeAnimating;

  // Determine if we're using minimize animation
  const useMinimizeAnimation = isMinimizeAnimating && minimizeVariants;

  // Hide chrome (titlebar/tabbar) in fullscreen mode
  const hideChrome = isFullscreen;

  return (
    <Rnd
      ref={rndRef}
      position={{ x: window.x, y: window.y }}
      size={{ width: window.width, height: window.height }}
      minWidth={isFullscreen ? undefined : window.minWidth}
      minHeight={isFullscreen ? undefined : window.minHeight}
      disableDragging={disableDragging}
      enableResizing={enableResizing}
      onDragStart={handleDragStart}
      onDrag={(_e, _d) => {
        // Get mouse position from the drag event
        const mouseEvent = _e as MouseEvent;
        if (mouseEvent.clientX !== undefined) {
          handleDrag(mouseEvent);
        }
      }}
      onDragStop={handleDragStop}
      onResizeStop={handleResizeStop}
      onMouseDown={handleMouseDown}
      dragHandleClassName="window-drag-handle"
      bounds={isFullscreen ? undefined : 'parent'}
      style={{
        zIndex: window.zIndex,
        display: 'flex',
        pointerEvents: isMinimizeAnimating && minimizeAnimationState === 'minimized' ? 'none' : 'auto',
        // In fullscreen, use fixed positioning to cover entire viewport
        ...(isFullscreen ? {
          position: 'fixed' as const,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100vw',
          height: '100vh',
          borderRadius: 0,
        } : {}),
        ...transitionStyle,
      }}
    >
      <WindowFrame
        ref={frameRef}
        $focused={isFocused}
        $windowType={windowType}
        $hasGroup={hasGroup}
        // Use minimize variants when animating minimize/restore
        variants={useMinimizeAnimation ? minimizeVariants : undefined}
        initial={useMinimizeAnimation ? undefined : animations.initial}
        animate={useMinimizeAnimation ? minimizeAnimationState : animations.animate}
        onAnimationComplete={useMinimizeAnimation ? handleMinimizeAnimationComplete : undefined}
        style={{
          width: '100%',
          height: '100%',
          // In fullscreen, remove borders and rounded corners
          ...(isFullscreen ? { border: 'none', borderRadius: 0 } : {}),
        }}
        data-shell-target="window"
        data-id={id}
        data-window-type={windowType}
        data-fullscreen={isFullscreen ? 'true' : undefined}
      >
        {/* Tab bar for grouped windows - hidden in fullscreen */}
        {!hideChrome && hasGroup && window.groupId && (
          <WindowTabBar groupId={window.groupId} />
        )}

        {/* Titlebar - hidden in fullscreen */}
        {!hideChrome && showTitlebar && (
          <WindowTitlebar
            id={id}
            title={window.title}
            isMaximized={window.isMaximized}
            isFullscreen={isFullscreen}
            isTiled={window.isTiled}
            isFocused={isFocused}
          />
        )}
        <WindowContent>{children}</WindowContent>

        {/* Group drop zone overlay */}
        <AnimatePresence>
          {showGroupDropZone && (
            <GroupDropZoneOverlay
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <GroupDropZoneLabel>Group Windows</GroupDropZoneLabel>
            </GroupDropZoneOverlay>
          )}
        </AnimatePresence>
      </WindowFrame>
    </Rnd>
  );
}

// OPTIMIZATION: Wrap in React.memo to prevent re-renders when parent changes
// but this window's props (id, children) haven't changed
export const Window = memo(WindowInner);
