'use client';

import { Suspense, useMemo, memo, useEffect } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useShallow } from 'zustand/shallow';
import {
  useWindowStore,
  useWindowIds,
  useWindow,
  type WindowId,
} from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { useSnapZoneStore, getSnapZoneDimensions } from '@/state/snapZoneStore';
import { useWorkspaceStore, type WorkspaceTransition } from '@/state/workspaceStore';
import { processRegistry } from '@/state/processRegistry';
import { Window } from './Window';

const Container = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;

  > * {
    pointer-events: auto;
  }
`;

// Workspace layer that slides during transitions
const WorkspaceLayer = styled(motion.div)`
  position: absolute;
  inset: 0;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }
`;

// Backdrop overlay for immersive cluster focus
const ClusterBackdrop = styled(motion.div)`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  pointer-events: none;
  z-index: 0;
`;

const LoadingFallback = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
`;

// =============================================================================
// VIRTUALIZED WINDOW PLACEHOLDER
// =============================================================================
// PERFORMANCE OPTIMIZATION: When a window is minimized, we don't need to render
// its full content. This placeholder uses minimal resources while the window
// is not visible, then the full content re-renders when the window is restored.

const WindowPlaceholder = styled.div`
  width: 100%;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  letter-spacing: 0.1em;
`;

// ═══════════════════════════════════════════════════════════════════════════
// Hyprland-style snap zone preview
// Shows a translucent preview of where the window will tile when released
// ═══════════════════════════════════════════════════════════════════════════

const SnapZonePreviewWrapper = styled(motion.div)`
  position: absolute;
  pointer-events: none;
  z-index: 9998; /* Below windows but above backdrop */
  background: ${({ theme }) => `${theme.colors.gold}15`};
  border: 2px solid ${({ theme }) => `${theme.colors.gold}40`};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  backdrop-filter: blur(4px);

  /* Corner accents like focused windows */
  &::before {
    content: '';
    position: absolute;
    top: -2px;
    left: -2px;
    right: -2px;
    bottom: -2px;
    background:
      /* Top-left corner */
      linear-gradient(to right, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 0 0,
      linear-gradient(to bottom, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 0 0,
      /* Top-right corner */
      linear-gradient(to left, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 100% 0,
      linear-gradient(to bottom, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 100% 0,
      /* Bottom-left corner */
      linear-gradient(to right, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 0 100%,
      linear-gradient(to top, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 0 100%,
      /* Bottom-right corner */
      linear-gradient(to left, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 100% 100%,
      linear-gradient(to top, ${({ theme }) => theme.colors.gold} 16px, transparent 16px) 100% 100%;
    background-repeat: no-repeat;
    background-size: 18px 2px, 2px 18px;
    border-radius: ${({ theme }) => theme.spacing.borderRadius};
    pointer-events: none;
  }
`;

function SnapZonePreview() {
  const activeZone = useSnapZoneStore((state) => state.activeZone);
  const draggingWindowId = useSnapZoneStore((state) => state.draggingWindowId);

  // Only show preview when dragging and there's an active zone
  if (!draggingWindowId || !activeZone) {
    return null;
  }

  const dims = getSnapZoneDimensions(activeZone);

  return (
    <AnimatePresence>
      <SnapZonePreviewWrapper
        key="snap-preview"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{
          type: 'spring',
          stiffness: 400,
          damping: 35,
          mass: 0.8,
        }}
        style={{
          left: dims.x,
          top: dims.y,
          width: dims.width,
          height: dims.height,
        }}
      />
    </AnimatePresence>
  );
}

// =============================================================================
// MEMOIZED WINDOW ITEM COMPONENT
// =============================================================================
// PERFORMANCE OPTIMIZATION: Each window item is memoized and uses its own
// selectors, so it only re-renders when its specific data changes.

interface WindowItemProps {
  windowId: WindowId;
  activeWorkspaceId: string;
}

const WindowItem = memo(function WindowItem({ windowId, activeWorkspaceId }: WindowItemProps) {
  // OPTIMIZATION: Subscribe to single window instead of entire Map
  const window = useWindow(windowId);

  // OPTIMIZATION: Get processes map with shallow comparison
  const processesMap = useProcessStore((state) => state.processes);


  // Early return if window doesn't exist or belongs to different workspace
  if (!window) return null;
  if (window.workspaceId !== activeWorkspaceId) return null;

  // For grouped windows, only render if this is the active tab
  // The Window component also checks this, but we can skip processing entirely here
  if (window.groupId && !window.isGroupActive) {
    return null;
  }

  // Find the process instance for this window
  const processInstance = Array.from(processesMap.values()).find(
    (p) => p.windowId === window.id
  );

  // Get the component from registry
  const definition = processRegistry[window.appId];
  if (!definition) {
    return null;
  }

  const AppComponent = definition.Component;

  // PERFORMANCE OPTIMIZATION: When window is minimized, render a lightweight
  // placeholder instead of the full app component. The window frame handles
  // the minimize animation, so we can skip rendering heavy content.
  const isMinimized = window.isMinimized;

  return (
    <Window key={window.id} id={window.id}>
      {isMinimized ? (
        <WindowPlaceholder>SUSPENDED</WindowPlaceholder>
      ) : (
        <Suspense fallback={<LoadingFallback>INITIALIZING...</LoadingFallback>}>
          <AppComponent
            id={window.id}
            {...(processInstance?.args || {})}
          />
        </Suspense>
      )}
    </Window>
  );
});

// =============================================================================
// WINDOW CONTAINER WITH OPTIMIZED SELECTORS
// =============================================================================

// Get animation variants based on transition direction
function getWorkspaceVariants(transition: WorkspaceTransition) {
  const slideDistance = typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;

  return {
    initial: {
      x: transition === 'left' ? slideDistance : transition === 'right' ? -slideDistance : 0,
      opacity: transition ? 0.3 : 1,
    },
    animate: {
      x: 0,
      opacity: 1,
    },
    exit: {
      x: transition === 'left' ? -slideDistance : transition === 'right' ? slideDistance : 0,
      opacity: 0.3,
    },
  };
}

export function WindowContainer() {
  // OPTIMIZATION: Use useWindowIds which has shallow equality comparison
  // Only re-renders when windows are added/removed, not when window properties change
  const windowIds = useWindowIds();

  // OPTIMIZATION: Select only what we need for cluster backdrop
  const { focusedWindowId, windowsMap } = useWindowStore(
    useShallow((state) => ({
      focusedWindowId: state.focusedWindowId,
      windowsMap: state.windows,
    }))
  );

  // Get workspace state
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const transition = useWorkspaceStore((state) => state.transition);
  const clearTransition = useWorkspaceStore((state) => state.clearTransition);

  // Clear transition after animation completes
  useEffect(() => {
    if (transition) {
      const timer = setTimeout(() => {
        clearTransition();
      }, 350); // Match animation duration
      return () => clearTimeout(timer);
    }
  }, [transition, clearTransition, activeWorkspaceId]);

  // Check if focused window is a cluster (for backdrop effect)
  // Memoize to prevent recalculation on every render
  const isClusterFocused = useMemo(() => {
    if (!focusedWindowId) return false;
    const focusedWindow = windowsMap.get(focusedWindowId);
    return focusedWindow?.windowType === 'cluster' && !focusedWindow.isMinimized;
  }, [focusedWindowId, windowsMap]);

  // Get animation variants
  const variants = useMemo(() => getWorkspaceVariants(transition), [transition]);

  return (
    <Container>
      {/* Backdrop dim when cluster is focused - creates immersive focus */}
      <AnimatePresence>
        {isClusterFocused && (
          <ClusterBackdrop
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>

      {/* Hyprland-style snap zone preview during window drag */}
      <SnapZonePreview />

      {/* Animated workspace layer */}
      <AnimatePresence mode="wait">
        <WorkspaceLayer
          key={activeWorkspaceId}
          initial={variants.initial}
          animate={variants.animate}
          exit={variants.exit}
          transition={{
            type: 'spring',
            stiffness: 300,
            damping: 30,
            mass: 0.8,
          }}
        >
          {/* OPTIMIZATION: Each WindowItem is memoized and manages its own subscriptions */}
          {windowIds.map((windowId) => (
            <WindowItem
              key={windowId}
              windowId={windowId}
              activeWorkspaceId={activeWorkspaceId}
            />
          ))}
        </WorkspaceLayer>
      </AnimatePresence>
    </Container>
  );
}
