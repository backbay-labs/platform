'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useDraggable } from '@dnd-kit/core';
import type { WidgetDefinition } from './widgetRegistry';

const Item = styled.div<{ $isDragging: boolean; $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: ${({ $collapsed }) => ($collapsed ? '8px' : '6px 10px')};
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10px;
  color: var(--color-text-base, #b8b8b8);
  cursor: grab;
  border-radius: 3px;
  opacity: ${({ $isDragging }) => ($isDragging ? 0.5 : 1)};
  transition: background 0.1s ease;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};

  &:hover {
    background: var(--color-bg-raised, #1a1a1a);
    color: var(--color-gold, #d4a84b);
  }

  &:active {
    cursor: grabbing;
  }
`;

const Icon = styled.span`
  font-size: 14px;
  width: 20px;
  text-align: center;
  flex-shrink: 0;
`;

const Label = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

interface DraggableWidgetProps {
  widget: WidgetDefinition;
  collapsed?: boolean;
  onDoubleClick?: () => void;
}

export const DraggableWidget = memo(function DraggableWidget({
  widget,
  collapsed = false,
  onDoubleClick,
}: DraggableWidgetProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `widget-${widget.id}`,
    data: {
      type: 'widget',
      widget,
    },
  });

  return (
    <Item
      ref={setNodeRef}
      $isDragging={isDragging}
      $collapsed={collapsed}
      title={widget.description}
      onDoubleClick={onDoubleClick}
      {...listeners}
      {...attributes}
    >
      <Icon>{widget.icon}</Icon>
      {!collapsed && <Label>{widget.label}</Label>}
    </Item>
  );
});
