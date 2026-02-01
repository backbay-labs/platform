'use client';

import React, { useCallback, useRef, useState } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useProcessStore } from '@/state/processStore';
import {
  useWindowStore,
  useWindowGroup,
  type WindowId,
} from '@/state/windowStore';

// ═══════════════════════════════════════════════════════════════════════════
// Styled Components
// ═══════════════════════════════════════════════════════════════════════════

const TabBarContainer = styled.div`
  display: flex;
  align-items: stretch;
  height: 28px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  user-select: none;
  overflow-x: auto;
  overflow-y: hidden;

  /* Hide scrollbar but allow scrolling */
  scrollbar-width: none;
  -ms-overflow-style: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const TabItem = styled(motion.div)<{ $isActive: boolean; $isDragging: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  min-width: 80px;
  max-width: 180px;
  height: 100%;
  cursor: pointer;
  position: relative;
  flex-shrink: 0;

  background: ${({ theme, $isActive }) =>
    $isActive ? theme.colors.bgSurface : 'transparent'};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  transition: background 0.15s ease;

  ${({ $isDragging }) => $isDragging && `
    opacity: 0.6;
    cursor: grabbing;
  `}

  &:hover {
    background: ${({ theme, $isActive }) =>
      $isActive ? theme.colors.bgSurface : theme.colors.bgRaised};
  }

  /* Active tab indicator */
  ${({ $isActive, theme }) =>
    $isActive &&
    `
    &::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: ${theme.colors.gold};
    }
  `}
`;

const TabTitle = styled.span<{ $isActive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme, $isActive }) =>
    $isActive ? theme.colors.textBright : theme.colors.textDim};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
`;

const TabCloseButton = styled.button`
  width: 14px;
  height: 14px;
  border-radius: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  padding: 0;
  opacity: 0;
  transition: all 0.1s ease;
  flex-shrink: 0;

  svg {
    width: 8px;
    height: 8px;
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:hover {
    background: ${({ theme }) => theme.colors.borderMid};
    svg {
      color: ${({ theme }) => theme.colors.textBright};
    }
  }

  ${TabItem}:hover & {
    opacity: 1;
  }
`;


// ═══════════════════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════════════════

interface WindowTabBarProps {
  groupId: string;
}

export function WindowTabBar({ groupId }: WindowTabBarProps) {
  const group = useWindowGroup(groupId);
  const windows = useWindowStore((state) => state.windows);
  const setActiveTab = useWindowStore((state) => state.setActiveTab);
  const closeByWindowId = useProcessStore((state) => state.closeByWindowId);
  const removeFromGroup = useWindowStore((state) => state.removeFromGroup);

  // Drag state for tab reordering and ungrouping
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [dragStartPos, setDragStartPos] = useState<{ x: number; y: number } | null>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);

  const handleTabClick = useCallback((windowId: WindowId) => {
    if (group) {
      setActiveTab(groupId, windowId);
    }
  }, [group, groupId, setActiveTab]);

  const handleTabClose = useCallback((e: React.MouseEvent, windowId: WindowId) => {
    e.stopPropagation();
    closeByWindowId(windowId);
  }, [closeByWindowId]);

  // Tab drag handling for ungrouping
  const handleTabMouseDown = useCallback((e: React.MouseEvent, windowId: WindowId) => {
    if (e.button !== 0) return; // Only left click
    setDraggedTabId(windowId);
    setDragStartPos({ x: e.clientX, y: e.clientY });
  }, []);

  const handleTabMouseMove = useCallback((e: MouseEvent) => {
    if (!draggedTabId || !dragStartPos || !tabBarRef.current) return;

    const deltaX = Math.abs(e.clientX - dragStartPos.x);
    const deltaY = Math.abs(e.clientY - dragStartPos.y);

    // If dragged far enough outside the tab bar, ungroup the window
    const tabBarRect = tabBarRef.current.getBoundingClientRect();
    const outsideThreshold = 50;

    if (
      e.clientY < tabBarRect.top - outsideThreshold ||
      e.clientY > tabBarRect.bottom + outsideThreshold ||
      deltaX > 100 || deltaY > 50
    ) {
      // Ungroup this window
      removeFromGroup(draggedTabId);
      setDraggedTabId(null);
      setDragStartPos(null);
    }
  }, [draggedTabId, dragStartPos, removeFromGroup]);

  const handleTabMouseUp = useCallback(() => {
    setDraggedTabId(null);
    setDragStartPos(null);
  }, []);

  // Add global mouse listeners when dragging
  React.useEffect(() => {
    if (draggedTabId) {
      window.addEventListener('mousemove', handleTabMouseMove);
      window.addEventListener('mouseup', handleTabMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleTabMouseMove);
        window.removeEventListener('mouseup', handleTabMouseUp);
      };
    }
  }, [draggedTabId, handleTabMouseMove, handleTabMouseUp]);

  if (!group) return null;

  return (
    <TabBarContainer ref={tabBarRef}>
      <AnimatePresence mode="popLayout">
        {group.windowIds.map((windowId) => {
          const window = windows.get(windowId);
          if (!window) return null;

          const isActive = group.activeWindowId === windowId;
          const isDragging = draggedTabId === windowId;

          return (
            <TabItem
              key={windowId}
              $isActive={isActive}
              $isDragging={isDragging}
              onClick={() => handleTabClick(windowId)}
              onMouseDown={(e) => handleTabMouseDown(e, windowId)}
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{
                type: 'spring',
                stiffness: 400,
                damping: 35,
                mass: 0.8,
              }}
              layout
            >
              <TabTitle $isActive={isActive} title={window.title}>
                {window.title}
              </TabTitle>
              <TabCloseButton
                onClick={(e) => handleTabClose(e, windowId)}
                title="Close tab"
              >
                <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
                  <line x1="2" y1="2" x2="8" y2="8" strokeWidth="1.5" />
                  <line x1="8" y1="2" x2="2" y2="8" strokeWidth="1.5" />
                </svg>
              </TabCloseButton>
            </TabItem>
          );
        })}
      </AnimatePresence>
    </TabBarContainer>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Compact Tab Bar for Titlebar Integration
// Shows tabs inline with the titlebar when grouped
// ═══════════════════════════════════════════════════════════════════════════

const CompactTabBarContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  height: 100%;
  margin-left: 8px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
`;

const CompactTab = styled.button<{ $isActive: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  height: 24px;
  border-radius: 3px;
  background: ${({ theme, $isActive }) =>
    $isActive ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ theme, $isActive }) =>
    $isActive ? theme.colors.borderMid : 'transparent'};
  cursor: pointer;
  transition: all 0.1s ease;
  flex-shrink: 0;
  max-width: 120px;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const CompactTabTitle = styled.span<{ $isActive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme, $isActive }) =>
    $isActive ? theme.fontWeights.semibold : theme.fontWeights.medium};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme, $isActive }) =>
    $isActive ? theme.colors.textBright : theme.colors.textDim};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

interface CompactWindowTabBarProps {
  groupId: string;
  onTabClick?: (windowId: WindowId) => void;
}

export function CompactWindowTabBar({ groupId, onTabClick }: CompactWindowTabBarProps) {
  const group = useWindowGroup(groupId);
  const windows = useWindowStore((state) => state.windows);
  const setActiveTab = useWindowStore((state) => state.setActiveTab);

  const handleTabClick = useCallback((e: React.MouseEvent, windowId: WindowId) => {
    e.stopPropagation();
    if (group) {
      setActiveTab(groupId, windowId);
      onTabClick?.(windowId);
    }
  }, [group, groupId, setActiveTab, onTabClick]);

  if (!group || group.windowIds.length <= 1) return null;

  return (
    <CompactTabBarContainer>
      {group.windowIds.map((windowId) => {
        const window = windows.get(windowId);
        if (!window) return null;

        const isActive = group.activeWindowId === windowId;

        return (
          <CompactTab
            key={windowId}
            $isActive={isActive}
            onClick={(e) => handleTabClick(e, windowId)}
            title={window.title}
          >
            <CompactTabTitle $isActive={isActive}>
              {window.title}
            </CompactTabTitle>
          </CompactTab>
        );
      })}
    </CompactTabBarContainer>
  );
}
