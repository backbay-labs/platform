'use client';

/**
 * SplitPane
 *
 * Tmux-style split pane layout with draggable dividers.
 * Supports horizontal and vertical splits with resizable panels.
 */

import { useCallback, useRef, useState, useEffect, type ReactNode } from 'react';
import styled from 'styled-components';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type SplitDirection = 'horizontal' | 'vertical';

export interface SplitPaneProps {
  /** Direction of the split */
  direction: SplitDirection;
  /** First pane content */
  first: ReactNode;
  /** Second pane content */
  second: ReactNode;
  /** Initial split position (0-100, percentage for first pane) */
  initialSplit?: number;
  /** Minimum size for any pane in pixels */
  minPaneSize?: number;
  /** Callback when split changes */
  onSplitChange?: (splitPercent: number) => void;
  /** Whether the first pane is collapsible */
  collapsible?: boolean;
  /** Whether currently collapsed */
  collapsed?: boolean;
  /** Callback when collapsed state changes */
  onCollapsedChange?: (collapsed: boolean) => void;
}

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Container = styled.div<{ $direction: SplitDirection }>`
  display: flex;
  flex-direction: ${({ $direction }) => ($direction === 'horizontal' ? 'row' : 'column')};
  width: 100%;
  height: 100%;
  overflow: hidden;
`;

const Pane = styled.div<{ $size: number; $collapsed: boolean }>`
  position: relative;
  overflow: hidden;
  transition: ${({ $collapsed }) => ($collapsed ? 'flex-basis 0.2s ease' : 'none')};
  flex-shrink: 0;
  flex-grow: 0;
  flex-basis: ${({ $size, $collapsed }) => ($collapsed ? '0%' : `${$size}%`)};
`;

const Divider = styled.div<{ $direction: SplitDirection; $isDragging: boolean }>`
  position: relative;
  flex-shrink: 0;
  background: ${({ theme }) => theme.colors.borderSubtle};
  cursor: ${({ $direction }) => ($direction === 'horizontal' ? 'col-resize' : 'row-resize')};
  transition: background 0.15s ease;
  z-index: 10;

  ${({ $direction }) =>
    $direction === 'horizontal'
      ? `
        width: 4px;
        height: 100%;
      `
      : `
        width: 100%;
        height: 4px;
      `}

  &:hover, &[data-dragging="true"] {
    background: ${({ theme }) => theme.colors.gold};
  }

  &::before {
    content: '';
    position: absolute;
    ${({ $direction }) =>
      $direction === 'horizontal'
        ? `
          top: 0;
          bottom: 0;
          left: -4px;
          right: -4px;
        `
        : `
          left: 0;
          right: 0;
          top: -4px;
          bottom: -4px;
        `}
  }
`;

const CollapseHandle = styled.button<{ $direction: SplitDirection; $collapsed: boolean }>`
  position: absolute;
  ${({ $direction }) =>
    $direction === 'horizontal'
      ? `
        top: 50%;
        left: -12px;
        transform: translateY(-50%);
      `
      : `
        left: 50%;
        top: -12px;
        transform: translateX(-50%);
      `}
  width: 24px;
  height: 24px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  background: ${({ theme }) => theme.colors.bgSurface};
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 10px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  z-index: 11;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.textBase};
    border-color: ${({ theme }) => theme.colors.gold};
  }

  svg {
    width: 12px;
    height: 12px;
    transform: ${({ $collapsed, $direction }) =>
      $collapsed
        ? $direction === 'horizontal'
          ? 'rotate(180deg)'
          : 'rotate(180deg)'
        : 'rotate(0deg)'};
    transition: transform 0.15s ease;
  }
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function SplitPane({
  direction,
  first,
  second,
  initialSplit = 30,
  minPaneSize = 100,
  onSplitChange,
  collapsible = false,
  collapsed = false,
  onCollapsedChange,
}: SplitPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [splitPercent, setSplitPercent] = useState(initialSplit);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ position: number; splitPercent: number } | null>(null);

  // Calculate min percentages based on container size
  const getMinPercent = useCallback(() => {
    if (!containerRef.current) return 5;
    const containerSize =
      direction === 'horizontal'
        ? containerRef.current.offsetWidth
        : containerRef.current.offsetHeight;
    return (minPaneSize / containerSize) * 100;
  }, [direction, minPaneSize]);

  // Handle drag start
  const handleDragStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      dragStartRef.current = {
        position: direction === 'horizontal' ? e.clientX : e.clientY,
        splitPercent,
      };
    },
    [direction, splitPercent]
  );

  // Handle drag move
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStartRef.current || !containerRef.current) return;

      const containerRect = containerRef.current.getBoundingClientRect();
      const containerSize =
        direction === 'horizontal' ? containerRect.width : containerRect.height;
      const currentPosition = direction === 'horizontal' ? e.clientX : e.clientY;
      const containerStart =
        direction === 'horizontal' ? containerRect.left : containerRect.top;

      // Calculate new split percent based on mouse position relative to container
      const relativePosition = currentPosition - containerStart;
      let newPercent = (relativePosition / containerSize) * 100;

      // Enforce min sizes
      const minPercent = getMinPercent();
      newPercent = Math.max(minPercent, Math.min(100 - minPercent, newPercent));

      setSplitPercent(newPercent);
      onSplitChange?.(newPercent);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      dragStartRef.current = null;
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, direction, getMinPercent, onSplitChange]);

  // Handle collapse toggle
  const handleCollapseToggle = useCallback(() => {
    onCollapsedChange?.(!collapsed);
  }, [collapsed, onCollapsedChange]);

  // Handle double-click to reset to initial
  const handleDoubleClick = useCallback(() => {
    setSplitPercent(initialSplit);
    onSplitChange?.(initialSplit);
  }, [initialSplit, onSplitChange]);

  return (
    <Container ref={containerRef} $direction={direction}>
      <Pane $size={splitPercent} $collapsed={collapsed}>
        {first}
      </Pane>

      <Divider
        $direction={direction}
        $isDragging={isDragging}
        data-dragging={isDragging}
        onMouseDown={handleDragStart}
        onDoubleClick={handleDoubleClick}
      >
        {collapsible && (
          <CollapseHandle
            $direction={direction}
            $collapsed={collapsed}
            onClick={handleCollapseToggle}
            title={collapsed ? 'Expand panel' : 'Collapse panel'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points={direction === 'horizontal' ? '15,6 9,12 15,18' : '6,15 12,9 18,15'} />
            </svg>
          </CollapseHandle>
        )}
      </Divider>

      <Pane $size={100 - splitPercent} $collapsed={false}>
        {second}
      </Pane>
    </Container>
  );
}

// -----------------------------------------------------------------------------
// Multi-Pane Container (for tmux-style multiple splits)
// -----------------------------------------------------------------------------

export interface TerminalPaneData {
  id: string;
  sessionId?: string;
  isActive?: boolean;
}

export interface MultiPaneLayoutProps {
  /** Array of pane configurations */
  panes: TerminalPaneData[];
  /** Currently active pane ID */
  activePaneId?: string;
  /** Render function for each pane */
  renderPane: (pane: TerminalPaneData, isActive: boolean) => ReactNode;
  /** Callback when active pane changes */
  onActivePaneChange?: (paneId: string) => void;
  /** Callback when pane is closed */
  onPaneClose?: (paneId: string) => void;
}

const PaneWrapper = styled.div<{ $isActive: boolean }>`
  position: relative;
  width: 100%;
  height: 100%;
  border: 1px solid ${({ $isActive, theme }) =>
    $isActive ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: 4px;
  overflow: hidden;
  transition: border-color 0.15s ease;
`;

const PaneHeader = styled.div<{ $isActive: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
  padding: 0 8px;
  background: ${({ $isActive, theme }) =>
    $isActive ? theme.colors.bgRaised : theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-size: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  color: ${({ theme }) => theme.colors.textDim};
`;

const PaneTitle = styled.span``;

const PaneControls = styled.div`
  display: flex;
  gap: 4px;
`;

const PaneButton = styled.button`
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 2px;
  background: transparent;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  transition: all 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.borderSubtle};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const PaneContent = styled.div`
  position: absolute;
  top: 24px;
  left: 0;
  right: 0;
  bottom: 0;
`;

export function TerminalPaneContainer({
  pane,
  isActive,
  children,
  onActivate,
  onClose,
}: {
  pane: TerminalPaneData;
  isActive: boolean;
  children: ReactNode;
  onActivate?: () => void;
  onClose?: () => void;
}) {
  return (
    <PaneWrapper $isActive={isActive} onClick={onActivate}>
      <PaneHeader $isActive={isActive}>
        <PaneTitle>
          {pane.sessionId ? `Session ${pane.sessionId.slice(0, 8)}` : `Pane ${pane.id.slice(0, 4)}`}
        </PaneTitle>
        <PaneControls>
          <PaneButton onClick={onClose} title="Close pane">
            ×
          </PaneButton>
        </PaneControls>
      </PaneHeader>
      <PaneContent>{children}</PaneContent>
    </PaneWrapper>
  );
}
