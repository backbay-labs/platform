'use client';

import { useMemo, memo, useCallback, useRef, useEffect, useState } from 'react';
import styled from 'styled-components';

// ============================================================================
// Types
// ============================================================================

export type ResearchNodeType = 'query' | 'kernel' | 'panel' | 'symbol';

export interface ResearchNode {
  id: string;
  label: string;
  type?: ResearchNodeType;
  kernelId?: string;
  color?: string;
}

export interface ResearchTrailProps {
  nodes: ResearchNode[];
  onNodeClick?: (id: string) => void;
  className?: string;
}

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  align-items: center;
  padding: 0 12px;
  height: 20px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow: hidden;
`;

const TrailWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
`;

const Ellipsis = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
  flex-shrink: 0;
`;

const Separator = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
  flex-shrink: 0;
  margin: 0 2px;
`;

const Node = styled.button<{ $active?: boolean; $type?: ResearchNodeType; $color?: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: ${({ theme, $active, $type, $color }) => {
    if ($type === 'kernel') return $color || theme.colors.gold;
    return $active ? theme.colors.gold : theme.colors.textMuted;
  }};
  background: ${({ $type, $color }) =>
    $type === 'kernel' ? `${$color || '#d4a84b'}18` : 'none'};
  border: ${({ $type, $color }) =>
    $type === 'kernel' ? `1px solid ${$color || '#d4a84b'}44` : 'none'};
  padding: ${({ $type }) => ($type === 'kernel' ? '1px 6px' : '2px 4px')};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
  flex-shrink: 0;

  &:hover {
    color: ${({ theme, $active, $type, $color }) => {
      if ($type === 'kernel') return $color || theme.colors.gold;
      return $active ? theme.colors.gold : theme.colors.textBright;
    }};
    background: ${({ theme, $type, $color }) =>
      $type === 'kernel' ? `${$color || '#d4a84b'}28` : `${theme.colors.borderSubtle}40`};
  }
`;

const EmptyState = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-style: italic;
  color: ${({ theme }) => theme.colors.textDim};
  opacity: 0.7;
`;

const StartGlyph = styled.span`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.6;
  margin-right: 6px;
`;

// ============================================================================
// Component
// ============================================================================

function ResearchTrailInner({ nodes, onNodeClick, className }: ResearchTrailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [visibleStartIndex, setVisibleStartIndex] = useState(0);

  // Calculate which nodes are visible (truncate from left)
  useEffect(() => {
    const calculateVisible = () => {
      if (!containerRef.current || !wrapperRef.current || nodes.length === 0) {
        setVisibleStartIndex(0);
        return;
      }

      const containerWidth = containerRef.current.clientWidth;
      const wrapperWidth = wrapperRef.current.scrollWidth;

      if (wrapperWidth <= containerWidth) {
        setVisibleStartIndex(0);
        return;
      }

      // Binary search to find how many nodes we can show
      // Start from the end and work backwards
      let start = 0;
      const nodeWidths: number[] = [];
      const nodeElements = wrapperRef.current.children;

      for (let i = 0; i < nodeElements.length; i++) {
        nodeWidths.push((nodeElements[i] as HTMLElement).offsetWidth);
      }

      // Calculate cumulative width from right to left
      let totalWidth = 40; // Reserve space for ellipsis
      for (let i = nodes.length - 1; i >= 0; i--) {
        const nodeWidth = nodeWidths[i * 2] || 60; // Node width
        const separatorWidth = i > 0 ? 16 : 0; // Separator width
        totalWidth += nodeWidth + separatorWidth;

        if (totalWidth > containerWidth) {
          start = i + 1;
          break;
        }
      }

      setVisibleStartIndex(Math.min(start, nodes.length - 1));
    };

    calculateVisible();
    window.addEventListener('resize', calculateVisible);
    return () => window.removeEventListener('resize', calculateVisible);
  }, [nodes]);

  const handleNodeClick = useCallback(
    (id: string) => {
      onNodeClick?.(id);
    },
    [onNodeClick]
  );

  const visibleNodes = useMemo(
    () => nodes.slice(visibleStartIndex),
    [nodes, visibleStartIndex]
  );

  const showEllipsis = visibleStartIndex > 0;

  // Empty state
  if (nodes.length === 0) {
    return (
      <Container className={className}>
        <StartGlyph>◬</StartGlyph>
        <EmptyState>Start exploring...</EmptyState>
      </Container>
    );
  }

  return (
    <Container ref={containerRef} className={className}>
      <TrailWrapper ref={wrapperRef}>
        {showEllipsis && (
          <>
            <Ellipsis>...</Ellipsis>
            <Separator>›</Separator>
          </>
        )}
        {visibleNodes.map((node, index) => {
          const isLast = index === visibleNodes.length - 1;
          return (
            <span key={node.id} style={{ display: 'contents' }}>
              <Node
                $active={isLast}
                $type={node.type}
                $color={node.color}
                onClick={() => handleNodeClick(node.id)}
                title={node.type === 'kernel' ? `Switch to ${node.label}` : node.label}
              >
                {node.label}
              </Node>
              {!isLast && <Separator>›</Separator>}
            </span>
          );
        })}
      </TrailWrapper>
    </Container>
  );
}

export const ResearchTrail = memo(ResearchTrailInner);
