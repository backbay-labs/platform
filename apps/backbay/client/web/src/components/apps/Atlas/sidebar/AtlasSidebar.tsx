'use client';

import { memo, useMemo } from 'react';
import styled from 'styled-components';
import { useSidebarStore } from './sidebarStore';
import { SidebarSection } from './SidebarSection';
import { AIHyperactionsSection } from './AIHyperactionsSection';
import {
  WIDGET_CATEGORIES,
  getWidgetsByCategory,
  type WidgetDefinition,
} from './widgetRegistry';
import type { CreativityLevel } from './creativityLevels';

const Container = styled.aside<{ $state: 'expanded' | 'collapsed' | 'hidden' }>`
  display: ${({ $state }) => ($state === 'hidden' ? 'none' : 'flex')};
  flex-direction: column;
  width: ${({ $state }) => ($state === 'expanded' ? '200px' : '48px')};
  background: var(--color-bg-void, #0a0a0a);
  border-right: 1px solid var(--color-border-subtle, #2a2a2a);
  overflow: hidden;
  transition: width 0.15s ease;
`;

const Header = styled.div<{ $collapsed: boolean; $clickable: boolean }>`
  display: flex;
  align-items: center;
  justify-content: ${({ $collapsed }) =>
    $collapsed ? 'center' : 'space-between'};
  padding: 12px;
  border-bottom: 1px solid var(--color-border-subtle, #2a2a2a);
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};

  ${({ $clickable }) =>
    $clickable &&
    `
    &:hover {
      background: var(--color-bg-raised, #1a1a1a);
    }
  `}
`;

const Logo = styled.span`
  font-size: 16px;
  color: var(--color-gold, #d4a84b);
`;

const Title = styled.span`
  font-family: var(--font-display, 'Space Grotesk', sans-serif);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--color-text-base, #b8b8b8);
  margin-left: 8px;
`;

const ToggleButton = styled.button`
  padding: 4px;
  background: transparent;
  border: none;
  color: var(--color-text-muted, #666);
  cursor: pointer;
  font-size: 12px;

  &:hover {
    color: var(--color-gold, #d4a84b);
  }
`;

const SearchInput = styled.input<{ $collapsed: boolean }>`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'block')};
  width: 100%;
  padding: 8px 12px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10px;
  background: var(--color-bg-base, #121212);
  border: none;
  border-bottom: 1px solid var(--color-border-subtle, #2a2a2a);
  color: var(--color-text-base, #b8b8b8);

  &::placeholder {
    color: var(--color-text-muted, #666);
  }

  &:focus {
    outline: none;
    background: var(--color-bg-raised, #1a1a1a);
  }
`;

const Sections = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const TemplatesSection = styled.div`
  padding: 8px 12px;
  border-top: 1px solid var(--color-border-subtle, #2a2a2a);
`;

const SectionLabel = styled.div<{ $collapsed: boolean }>`
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-text-muted, #666);
  margin-bottom: 8px;
  text-align: ${({ $collapsed }) => ($collapsed ? 'center' : 'left')};
`;

const TemplateItem = styled.button<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10px;
  background: transparent;
  border: none;
  color: var(--color-text-base, #b8b8b8);
  cursor: pointer;
  border-radius: 3px;
  justify-content: ${({ $collapsed }) =>
    $collapsed ? 'center' : 'flex-start'};

  &:hover {
    background: var(--color-bg-raised, #1a1a1a);
    color: var(--color-gold, #d4a84b);
  }
`;

interface AtlasSidebarProps {
  onWidgetAdd?: (widget: WidgetDefinition) => void;
  onTemplateLoad?: (templateId: string) => void;
  onAIZoneSelect?: (zoneId: string) => void;
  onHyperactionSelect?: (command: string, creativity: CreativityLevel) => void;
}

export const AtlasSidebar = memo(function AtlasSidebar({
  onWidgetAdd,
  onTemplateLoad,
  onAIZoneSelect,
  onHyperactionSelect,
}: AtlasSidebarProps) {
  const state = useSidebarStore((s) => s.state);
  const setState = useSidebarStore((s) => s.setState);
  const toggle = useSidebarStore((s) => s.toggle);
  const searchQuery = useSidebarStore((s) => s.searchQuery);
  const setSearchQuery = useSidebarStore((s) => s.setSearchQuery);

  const isCollapsed = state === 'collapsed';

  // Handle header click - expand when collapsed
  const handleHeaderClick = () => {
    if (isCollapsed) {
      setState('expanded');
    }
  };

  const filteredCategories = useMemo(() => {
    if (!searchQuery) return WIDGET_CATEGORIES;
    const query = searchQuery.toLowerCase();
    return WIDGET_CATEGORIES.filter((cat) => {
      const widgets = getWidgetsByCategory(cat.id);
      return widgets.some(
        (w) =>
          w.label.toLowerCase().includes(query) ||
          w.description.toLowerCase().includes(query)
      );
    });
  }, [searchQuery]);

  return (
    <Container $state={state}>
      <Header
        $collapsed={isCollapsed}
        $clickable={isCollapsed}
        onClick={handleHeaderClick}
        title={isCollapsed ? 'Click to expand sidebar' : undefined}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Logo>{'\u25AC'}</Logo>
          {!isCollapsed && <Title>ATLAS</Title>}
        </div>
        {!isCollapsed && (
          <ToggleButton onClick={toggle} title="Toggle sidebar (Cmd+B)">
            {'\u25C0'}
          </ToggleButton>
        )}
      </Header>

      <SearchInput
        $collapsed={isCollapsed}
        type="text"
        placeholder="Search widgets..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <Sections>
        {filteredCategories.map((cat) => (
          <SidebarSection
            key={cat.id}
            id={cat.id}
            label={cat.label}
            icon={cat.icon}
            widgets={getWidgetsByCategory(cat.id)}
            collapsed={isCollapsed}
            onWidgetAdd={onWidgetAdd}
          />
        ))}

        {/* AI Hyperactions - Combined AI Zones + Hyperactions with Creativity Levels */}
        <AIHyperactionsSection
          collapsed={isCollapsed}
          onAIZoneSelect={onAIZoneSelect}
          onHyperactionSelect={onHyperactionSelect}
        />

        {/* Templates Section */}
        <TemplatesSection>
          <SectionLabel $collapsed={isCollapsed}>
            {isCollapsed ? '\u2630' : 'Templates'}
          </SectionLabel>
          <TemplateItem
            $collapsed={isCollapsed}
            onClick={() => onTemplateLoad?.('morning-scan')}
          >
            {!isCollapsed && '@morning-scan'}
            {isCollapsed && '\u2600'}
          </TemplateItem>
          <TemplateItem
            $collapsed={isCollapsed}
            onClick={() => onTemplateLoad?.('risk-check')}
          >
            {!isCollapsed && '@risk-check'}
            {isCollapsed && '\u26A0'}
          </TemplateItem>
        </TemplatesSection>
      </Sections>
    </Container>
  );
});
