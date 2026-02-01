'use client';

import { useMemo, useCallback } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useWindowStore, type WindowId, type WindowState } from '@/state/windowStore';
import { useDesktopStore } from '@/state/desktopStore';

// ═══════════════════════════════════════════════════════════════════════════
// Overview Mode (Expose-style window grid)
// ═══════════════════════════════════════════════════════════════════════════
//
// Shows all windows as scaled-down thumbnails arranged in a grid.
// Clicking a window focuses it and exits overview.
// Pressing Escape exits overview.
// ═══════════════════════════════════════════════════════════════════════════

const GRID_PADDING = 80;
const TASKBAR_HEIGHT = 48;
const WINDOW_GAP = 24;
const MAX_COLUMNS = 4;
const CORNER_SIZE = 10;

// Calculate grid layout for N windows
function calculateGridLayout(
  windowCount: number,
  screenWidth: number,
  screenHeight: number
): { columns: number; rows: number; cellWidth: number; cellHeight: number } {
  const availableWidth = screenWidth - GRID_PADDING * 2;
  const availableHeight = screenHeight - TASKBAR_HEIGHT - GRID_PADDING * 2;

  // Determine optimal column count based on window count
  let columns = Math.ceil(Math.sqrt(windowCount));
  columns = Math.min(columns, MAX_COLUMNS);
  columns = Math.max(columns, 1);

  const rows = Math.ceil(windowCount / columns);

  // Calculate cell dimensions with gaps
  const cellWidth = (availableWidth - (columns - 1) * WINDOW_GAP) / columns;
  const cellHeight = (availableHeight - (rows - 1) * WINDOW_GAP) / rows;

  return { columns, rows, cellWidth, cellHeight };
}

// Calculate position and scale for a window in the grid
function getWindowGridPosition(
  index: number,
  window: WindowState,
  layout: { columns: number; cellWidth: number; cellHeight: number },
  screenWidth: number
): { x: number; y: number; scale: number } {
  const col = index % layout.columns;
  const row = Math.floor(index / layout.columns);

  // Target position in grid
  const targetX = GRID_PADDING + col * (layout.cellWidth + WINDOW_GAP);
  const targetY = GRID_PADDING + row * (layout.cellHeight + WINDOW_GAP);

  // Calculate scale to fit window in cell while maintaining aspect ratio
  const windowAspect = window.width / window.height;
  const cellAspect = layout.cellWidth / layout.cellHeight;

  let scale: number;
  if (windowAspect > cellAspect) {
    // Window is wider than cell, fit by width
    scale = layout.cellWidth / window.width;
  } else {
    // Window is taller than cell, fit by height
    scale = layout.cellHeight / window.height;
  }

  // Cap scale at 0.9 to never make windows appear larger than original
  scale = Math.min(scale, 0.9);

  // Center window within its cell
  const scaledWidth = window.width * scale;
  const scaledHeight = window.height * scale;
  const offsetX = (layout.cellWidth - scaledWidth) / 2;
  const offsetY = (layout.cellHeight - scaledHeight) / 2;

  // Calculate transform from original position to grid position
  // Motion's x/y are deltas from the element's natural position
  const deltaX = targetX + offsetX - window.x;
  const deltaY = targetY + offsetY - window.y;

  return { x: deltaX, y: deltaY, scale };
}

const OverviewBackdrop = styled(motion.div)`
  position: fixed;
  inset: 0;
  background: rgba(3, 3, 3, 0.85);
  z-index: 9999;
  cursor: default;
`;

const OverviewTitle = styled(motion.div)`
  position: fixed;
  top: 32px;
  left: 50%;
  transform: translateX(-50%);
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  z-index: 10001;
  pointer-events: none;
`;

const WindowThumbnailContainer = styled(motion.div)`
  position: fixed;
  z-index: 10000;
  cursor: pointer;
  transform-origin: center center;
`;

const WindowThumbnail = styled.div<{ $isFocused: boolean }>`
  width: 100%;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 2px solid
    ${({ $isFocused, theme }) =>
      $isFocused ? theme.colors.gold : theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
  box-shadow: ${({ $isFocused }) =>
    $isFocused
      ? '0 0 40px rgba(212, 168, 75, 0.3), 0 20px 60px rgba(0, 0, 0, 0.5)'
      : '0 16px 48px rgba(0, 0, 0, 0.4)'};
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  /* Corner accents for focused window */
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: -2px;
    left: -2px;
    right: -2px;
    bottom: -2px;
    opacity: ${({ $isFocused }) => ($isFocused ? 1 : 0)};
    transition: opacity 0.2s ease;
    pointer-events: none;
    background: linear-gradient(
          to right,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        0 0,
      linear-gradient(
          to bottom,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        0 0,
      linear-gradient(
          to left,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        100% 0,
      linear-gradient(
          to bottom,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        100% 0,
      linear-gradient(
          to right,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        0 100%,
      linear-gradient(
          to top,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        0 100%,
      linear-gradient(
          to left,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        100% 100%,
      linear-gradient(
          to top,
          ${({ theme }) => theme.colors.gold} ${CORNER_SIZE}px,
          transparent ${CORNER_SIZE}px
        )
        100% 100%;
    background-repeat: no-repeat;
    background-size: 12px 2px, 2px 12px;
    border-radius: ${({ theme }) => theme.spacing.borderRadius};
  }

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const ThumbnailTitlebar = styled.div`
  height: 32px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  align-items: center;
  padding: 0 12px;
  gap: 8px;
`;

const ThumbnailTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textDim};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ThumbnailContent = styled.div`
  flex: 1;
  background: ${({ theme }) => theme.colors.bgBase};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 24px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const CloseHint = styled(motion.div)`
  position: fixed;
  bottom: 72px;
  left: 50%;
  transform: translateX(-50%);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  z-index: 10001;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 8px;

  kbd {
    padding: 2px 8px;
    background: ${({ theme }) => theme.colors.bgRaised};
    border: 1px solid ${({ theme }) => theme.colors.borderMid};
    border-radius: 4px;
    font-size: 11px;
  }
`;

interface WindowThumbnailItemProps {
  window: WindowState;
  index: number;
  layout: { columns: number; cellWidth: number; cellHeight: number };
  screenWidth: number;
  isFocused: boolean;
  onClick: () => void;
}

function WindowThumbnailItem({
  window: w,
  index,
  layout,
  screenWidth,
  isFocused,
  onClick,
}: WindowThumbnailItemProps) {
  const { x, y, scale } = getWindowGridPosition(index, w, layout, screenWidth);

  return (
    <WindowThumbnailContainer
      key={w.id}
      initial={{
        x: 0,
        y: 0,
        scale: 1,
        opacity: 1,
      }}
      animate={{
        x,
        y,
        scale,
        opacity: 1,
      }}
      exit={{
        x: 0,
        y: 0,
        scale: 1,
        opacity: 1,
      }}
      transition={{
        type: 'spring',
        stiffness: 300,
        damping: 30,
        mass: 0.8,
      }}
      style={{
        left: w.x,
        top: w.y,
        width: w.width,
        height: w.height,
        zIndex: w.zIndex,
      }}
      onClick={onClick}
      whileHover={{ scale: scale * 1.02 }}
    >
      <WindowThumbnail $isFocused={isFocused}>
        <ThumbnailTitlebar>
          <ThumbnailTitle>{w.title}</ThumbnailTitle>
        </ThumbnailTitlebar>
        <ThumbnailContent>
          {/* Show app icon or first letter of title */}
          {w.title.charAt(0).toUpperCase()}
        </ThumbnailContent>
      </WindowThumbnail>
    </WindowThumbnailContainer>
  );
}

export function OverviewMode() {
  const isOverviewMode = useDesktopStore((state) => state.isOverviewMode);
  const exitOverview = useDesktopStore((state) => state.exitOverview);
  const windowsMap = useWindowStore((state) => state.windows);
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);

  // Get visible (non-minimized) windows sorted by z-index
  const visibleWindows = useMemo(() => {
    return Array.from(windowsMap.values())
      .filter((w) => !w.isMinimized)
      .sort((a, b) => a.zIndex - b.zIndex);
  }, [windowsMap]);

  // Calculate grid layout
  const layout = useMemo(() => {
    const screenWidth =
      typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;
    const screenHeight =
      typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight : 1080;
    return calculateGridLayout(visibleWindows.length, screenWidth, screenHeight);
  }, [visibleWindows.length]);

  const screenWidth = useMemo(
    () => (typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920),
    []
  );

  const handleWindowClick = useCallback(
    (windowId: WindowId) => {
      exitOverview(windowId);
    },
    [exitOverview]
  );

  const handleBackdropClick = useCallback(() => {
    exitOverview();
  }, [exitOverview]);

  // Handle Escape key
  useMemo(() => {
    if (!isOverviewMode) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        exitOverview();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOverviewMode, exitOverview]);

  if (!isOverviewMode || visibleWindows.length === 0) {
    return null;
  }

  return (
    <AnimatePresence>
      {isOverviewMode && (
        <>
          <OverviewBackdrop
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={handleBackdropClick}
          />

          <OverviewTitle
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ delay: 0.1, duration: 0.2 }}
          >
            Overview
          </OverviewTitle>

          {visibleWindows.map((w, index) => (
            <WindowThumbnailItem
              key={w.id}
              window={w}
              index={index}
              layout={layout}
              screenWidth={screenWidth}
              isFocused={w.id === focusedWindowId}
              onClick={() => handleWindowClick(w.id)}
            />
          ))}

          <CloseHint
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ delay: 0.15, duration: 0.2 }}
          >
            <kbd>ESC</kbd> to close | Click window to focus
          </CloseHint>
        </>
      )}
    </AnimatePresence>
  );
}
