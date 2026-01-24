'use client';

import { useCallback, useRef, useEffect } from 'react';
import styled from 'styled-components';
import { useUiStore, type ShellTargetType } from '@/state/uiStore';
import { ContextMenu } from './ContextMenu';
import { MarqueeSelection } from './MarqueeSelection';
import { SentinelCard } from './SentinelCard';
import { WhisperBriefing } from './WhisperBriefing';
import { desktopIcons } from '@/state/processRegistry';

// Minimum selection size to trigger Sentinel Card
const MIN_SENTINEL_WIDTH = 100;
const MIN_SENTINEL_HEIGHT = 80;

const ShellRoot = styled.div`
  position: fixed;
  inset: 0;
  overflow: hidden;
`;

interface ShellControllerProps {
  children: React.ReactNode;
}

/**
 * Extracts shell target info from a click/context event
 */
function getTargetFromEvent(e: React.MouseEvent): {
  target: ShellTargetType;
  id?: string;
} {
  const el = (e.target as HTMLElement).closest(
    '[data-shell-target]'
  ) as HTMLElement | null;

  if (!el) return { target: 'desktop' };

  return {
    target: el.dataset.shellTarget as ShellTargetType,
    id: el.dataset.id,
  };
}

/**
 * Shell Controller - the OS input layer
 *
 * Handles:
 * - Context menu (right-click) with target detection
 * - Pointer tracking for reactive wallpaper effects
 * - Marquee selection for multi-selecting icons
 * - Click-to-deselect behavior
 */
export function ShellController({ children }: ShellControllerProps) {
  const openContextMenu = useUiStore((s) => s.openContextMenu);
  const closeContextMenu = useUiStore((s) => s.closeContextMenu);
  const setPointer = useUiStore((s) => s.setPointer);
  const startSelection = useUiStore((s) => s.startSelection);
  const updateSelection = useUiStore((s) => s.updateSelection);
  const endSelection = useUiStore((s) => s.endSelection);
  const selectionRect = useUiStore((s) => s.selectionRect);
  const selectIcons = useUiStore((s) => s.selectIcons);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const selectedIconIds = useUiStore((s) => s.selectedIconIds);
  const showSentinelCard = useUiStore((s) => s.showSentinelCard);
  const hideSentinelCard = useUiStore((s) => s.hideSentinelCard);
  const whisperBriefing = useUiStore((s) => s.whisperBriefing);
  const showWhisperBriefing = useUiStore((s) => s.showWhisperBriefing);
  const hideWhisperBriefing = useUiStore((s) => s.hideWhisperBriefing);

  const isSelecting = useRef(false);
  const iconRefs = useRef<Map<string, DOMRect>>(new Map());

  // Update icon bounds for marquee hit testing
  const updateIconBounds = useCallback(() => {
    const bounds = new Map<string, DOMRect>();
    document.querySelectorAll('[data-shell-target="icon"]').forEach((el) => {
      const id = (el as HTMLElement).dataset.id;
      if (id) {
        bounds.set(id, el.getBoundingClientRect());
      }
    });
    iconRefs.current = bounds;
  }, []);

  // Handle context menu (right-click / 2-finger click)
  // Desktop: Opens Whisper Briefing
  // Ctrl+right-click or other targets: Opens context menu
  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const { target, id } = getTargetFromEvent(e);

      // If clicking on desktop without modifier, show Whisper Briefing
      if (target === 'desktop' && !e.ctrlKey && !e.metaKey) {
        hideWhisperBriefing(); // Close if already open, then reopen at new position
        setTimeout(() => {
          showWhisperBriefing({ x: e.clientX, y: e.clientY });
        }, 50);
        return;
      }

      // Otherwise show context menu (other targets, or Ctrl+click on desktop)
      openContextMenu({ x: e.clientX, y: e.clientY, target, id });
    },
    [openContextMenu, showWhisperBriefing, hideWhisperBriefing]
  );

  // Handle pointer move for reactive wallpaper
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;

      setPointer({ x: e.clientX, y: e.clientY, nx, ny });

      // Update CSS vars for wallpaper effects
      document.documentElement.style.setProperty('--mx', nx.toFixed(4));
      document.documentElement.style.setProperty('--my', ny.toFixed(4));

      // Update marquee selection
      if (isSelecting.current) {
        updateSelection(e.clientX, e.clientY);
      }
    },
    [setPointer, updateSelection]
  );

  // Handle mouse down - start marquee or clear selection
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Close context menu and sentinel card on any click
      closeContextMenu();
      hideSentinelCard();

      // Only start marquee on left-click on empty desktop
      if (e.button !== 0) return;

      const { target } = getTargetFromEvent(e);

      // If clicking on desktop (not on icon/window/taskbar), start marquee
      if (target === 'desktop') {
        isSelecting.current = true;
        updateIconBounds();
        startSelection(e.clientX, e.clientY);
      }
    },
    [closeContextMenu, hideSentinelCard, startSelection, updateIconBounds]
  );

  // Handle mouse up - finish marquee selection or show Sentinel Card
  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (isSelecting.current) {
        isSelecting.current = false;

        // Get final selection rect before clearing
        const rect = useUiStore.getState().selectionRect;
        const currentSelectedIds = useUiStore.getState().selectedIconIds;

        // If no icons selected and rect is large enough, show Sentinel Card
        if (rect && currentSelectedIds.size === 0) {
          const width = Math.abs(rect.endX - rect.startX);
          const height = Math.abs(rect.endY - rect.startY);

          if (width >= MIN_SENTINEL_WIDTH && height >= MIN_SENTINEL_HEIGHT) {
            showSentinelCard({
              x: Math.min(rect.startX, rect.endX),
              y: Math.min(rect.startY, rect.endY),
              width,
              height,
            });
          }
        }

        endSelection();
      }
    },
    [endSelection, showSentinelCard]
  );

  // Compute which icons intersect the selection rect
  useEffect(() => {
    if (!selectionRect) return;

    const { startX, startY, endX, endY } = selectionRect;
    const left = Math.min(startX, endX);
    const right = Math.max(startX, endX);
    const top = Math.min(startY, endY);
    const bottom = Math.max(startY, endY);

    const selectedIds: string[] = [];

    iconRefs.current.forEach((bounds, id) => {
      // Check intersection
      const intersects =
        bounds.left < right &&
        bounds.right > left &&
        bounds.top < bottom &&
        bounds.bottom > top;

      if (intersects) {
        selectedIds.push(id);
      }
    });

    selectIcons(selectedIds);
  }, [selectionRect, selectIcons]);

  // Global mouse up listener (in case mouse leaves the window)
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isSelecting.current) {
        isSelecting.current = false;

        // Get final selection rect before clearing
        const rect = useUiStore.getState().selectionRect;
        const currentSelectedIds = useUiStore.getState().selectedIconIds;

        // If no icons selected and rect is large enough, show Sentinel Card
        if (rect && currentSelectedIds.size === 0) {
          const width = Math.abs(rect.endX - rect.startX);
          const height = Math.abs(rect.endY - rect.startY);

          if (width >= MIN_SENTINEL_WIDTH && height >= MIN_SENTINEL_HEIGHT) {
            showSentinelCard({
              x: Math.min(rect.startX, rect.endX),
              y: Math.min(rect.startY, rect.endY),
              width,
              height,
            });
          }
        }

        endSelection();
      }
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, [endSelection, showSentinelCard]);

  // Handle closing whisper briefing
  const handleCloseWhisper = useCallback(() => {
    hideWhisperBriefing();
  }, [hideWhisperBriefing]);

  return (
    <ShellRoot
      onContextMenu={handleContextMenu}
      onPointerMove={handlePointerMove}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
    >
      {children}
      <ContextMenu />
      <MarqueeSelection />
      <SentinelCard />
      <WhisperBriefing
        isVisible={whisperBriefing !== null}
        position={whisperBriefing ?? { x: 0, y: 0 }}
        onClose={handleCloseWhisper}
      />
    </ShellRoot>
  );
}
