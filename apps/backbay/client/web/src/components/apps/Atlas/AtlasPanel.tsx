'use client';

import React, { useRef, useCallback, useState } from 'react';
import styled from 'styled-components';
import type { PanelConfig, PanelPosition } from './types';
import { PANEL_MIN_SIZE } from './types';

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

  const handleMouseDownHeader = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    onFocus();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      px: config.position.x,
      py: config.position.y,
    };

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      onPositionChange({
        x: Math.max(0, dragStartRef.current.px + dx),
        y: Math.max(0, dragStartRef.current.py + dy),
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [config.position, onFocus, onPositionChange]);

  const handleMouseDownResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    setIsResizing(true);
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      w: config.position.w,
      h: config.position.h,
    };

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - resizeStartRef.current.x;
      const dy = e.clientY - resizeStartRef.current.y;
      onPositionChange({
        w: Math.max(PANEL_MIN_SIZE.w, resizeStartRef.current.w + dx),
        h: Math.max(PANEL_MIN_SIZE.h, resizeStartRef.current.h + dy),
      });
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [config.position, onFocus, onPositionChange]);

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
