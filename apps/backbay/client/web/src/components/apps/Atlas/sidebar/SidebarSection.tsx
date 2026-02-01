'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useSidebarStore } from './sidebarStore';
import { DraggableWidget } from './DraggableWidget';
import type { WidgetDefinition } from './widgetRegistry';

const Container = styled.div`
  border-bottom: 1px solid var(--color-border-subtle, #2a2a2a);
`;

const Header = styled.button<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: ${({ $collapsed }) => ($collapsed ? '10px 8px' : '8px 12px')};
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-text-muted, #666);
  background: transparent;
  border: none;
  cursor: pointer;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};
  transition: color 0.1s ease;

  &:hover {
    color: var(--color-gold, #d4a84b);
  }
`;

const Arrow = styled.span<{ $expanded: boolean }>`
  font-size: 8px;
  transform: rotate(${({ $expanded }) => ($expanded ? 90 : 0)}deg);
  transition: transform 0.15s ease;
`;

const Content = styled.div<{ $expanded: boolean }>`
  display: ${({ $expanded }) => ($expanded ? 'flex' : 'none')};
  flex-direction: column;
  padding: 4px 8px 8px;
  gap: 2px;
`;

interface SidebarSectionProps {
  id: string;
  label: string;
  icon: string;
  widgets: WidgetDefinition[];
  collapsed?: boolean;
  onWidgetAdd?: (widget: WidgetDefinition) => void;
}

export const SidebarSection = memo(function SidebarSection({
  id,
  label,
  icon,
  widgets,
  collapsed = false,
  onWidgetAdd,
}: SidebarSectionProps) {
  const expandedSections = useSidebarStore((s) => s.expandedSections);
  const toggleSection = useSidebarStore((s) => s.toggleSection);
  const isExpanded = expandedSections.includes(id);

  return (
    <Container>
      <Header $collapsed={collapsed} onClick={() => toggleSection(id)}>
        {!collapsed && <Arrow $expanded={isExpanded}>{'\u25B6'}</Arrow>}
        <span>{icon}</span>
        {!collapsed && <span>{label}</span>}
      </Header>
      {!collapsed && (
        <Content $expanded={isExpanded}>
          {widgets.map((widget) => (
            <DraggableWidget
              key={widget.id}
              widget={widget}
              collapsed={collapsed}
              onDoubleClick={() => onWidgetAdd?.(widget)}
            />
          ))}
        </Content>
      )}
    </Container>
  );
});
