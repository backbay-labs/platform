'use client';

import { memo, useState } from 'react';
import styled from 'styled-components';
import { useSidebarStore } from './sidebarStore';
import {
  CREATIVITY_LEVELS,
  type CreativityLevel,
} from './creativityLevels';

// =============================================================================
// Styled Components (using CSS variables for consistency)
// =============================================================================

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
  color: var(--color-gold, #d4a84b);
  background: transparent;
  border: none;
  cursor: pointer;
  justify-content: ${({ $collapsed }) => ($collapsed ? 'center' : 'flex-start')};
  transition: color 0.1s ease;

  &:hover {
    color: var(--color-gold, #d4a84b);
    background: var(--color-bg-raised, #1a1a1a);
  }
`;

const Arrow = styled.span<{ $expanded: boolean }>`
  font-size: 8px;
  transform: rotate(${({ $expanded }) => ($expanded ? 90 : 0)}deg);
  transition: transform 0.15s ease;
`;

const Content = styled.div<{ $expanded: boolean }>`
  display: ${({ $expanded }) => ($expanded ? 'block' : 'none')};
  padding: 4px 8px 12px;
`;

const CreativitySelector = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 12px;
  padding: 8px;
  background: var(--color-bg-void, #0a0a0a);
  border-radius: 4px;
`;

const CreativityChip = styled.button<{ $active: boolean; $color: string }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 9px;
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  background: ${({ $active, $color }) => ($active ? `${$color}22` : 'transparent')};
  border: 1px solid ${({ $active, $color }) =>
    $active ? $color : 'var(--color-border-subtle, #2a2a2a)'};
  border-radius: 3px;
  color: ${({ $active, $color }) => ($active ? $color : 'var(--color-text-muted, #666)')};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ $color }) => $color};
    color: ${({ $color }) => $color};
  }
`;

const ChipIcon = styled.span`
  font-size: 11px;
`;

const ActivePersonaDisplay = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: ${({ $color }) => `${$color}15`};
  border: 1px solid ${({ $color }) => `${$color}44`};
  border-radius: 4px;
  margin-bottom: 8px;
`;

const PersonaIcon = styled.span`
  font-size: 18px;
`;

const PersonaInfo = styled.div`
  flex: 1;
`;

const PersonaName = styled.div<{ $color: string }>`
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 11px;
  font-weight: 600;
  color: ${({ $color }) => $color};
`;

const PersonaTagline = styled.div`
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 9px;
  color: var(--color-text-muted, #666);
  font-style: italic;
`;

const TraitsList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 12px;
`;

const Trait = styled.span<{ $color: string }>`
  padding: 2px 6px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 8px;
  background: ${({ $color }) => `${$color}15`};
  border-radius: 2px;
  color: ${({ $color }) => $color};
`;

const SectionLabel = styled.div`
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-text-dim, #555);
  margin: 12px 0 6px;
`;

const ActionItem = styled.button<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10px;
  background: transparent;
  border: 1px solid var(--color-border-subtle, #2a2a2a);
  border-radius: 3px;
  color: var(--color-text-base, #b8b8b8);
  cursor: pointer;
  text-align: left;
  transition: all 0.1s ease;
  margin-bottom: 4px;

  &:hover {
    border-color: ${({ $color }) => $color};
    color: ${({ $color }) => $color};
    background: ${({ $color }) => `${$color}10`};
  }
`;

const ActionIcon = styled.span`
  font-size: 12px;
  width: 18px;
  text-align: center;
`;

const ActionLabel = styled.span`
  flex: 1;
`;

const ActionShortcut = styled.span`
  font-size: 8px;
  color: var(--color-text-dim, #555);
`;

// =============================================================================
// AI Actions by Category
// =============================================================================

interface AIAction {
  id: string;
  label: string;
  icon: string;
  type: 'zone' | 'hyperaction';
  command?: string;
}

const AI_ZONES: AIAction[] = [
  { id: 'ai-orb', label: 'AI Orb', icon: '◉', type: 'zone' },
  { id: 'ai-strip', label: 'AI Strip', icon: '▣', type: 'zone' },
  { id: 'ai-region', label: 'Claim Region', icon: '◫', type: 'zone' },
];

const HYPERACTIONS: AIAction[] = [
  { id: 'hyperisk', label: 'HYPERISK', icon: '⚡', type: 'hyperaction', command: 'HYPERISK' },
  { id: 'hyperscan', label: 'HYPERSCAN', icon: '🔍', type: 'hyperaction', command: 'HYPERSCAN' },
  { id: 'hyperflow', label: 'HYPERFLOW', icon: '🔄', type: 'hyperaction', command: 'HYPERFLOW' },
  { id: 'hyperdrill', label: 'HYPERDRILL', icon: '🔬', type: 'hyperaction', command: 'HYPERDRILL' },
];

// =============================================================================
// Component
// =============================================================================

interface AIHyperactionsSectionProps {
  collapsed?: boolean;
  onAIZoneSelect?: (zoneId: string) => void;
  onHyperactionSelect?: (command: string, creativity: CreativityLevel) => void;
}

export const AIHyperactionsSection = memo(function AIHyperactionsSection({
  collapsed = false,
  onAIZoneSelect,
  onHyperactionSelect,
}: AIHyperactionsSectionProps) {
  const expandedSections = useSidebarStore((s) => s.expandedSections);
  const toggleSection = useSidebarStore((s) => s.toggleSection);
  const isExpanded = expandedSections.includes('ai-hyperactions');

  const [activeCreativity, setActiveCreativity] = useState<CreativityLevel>('modern');
  const activeConfig = CREATIVITY_LEVELS.find((c) => c.id === activeCreativity)!;

  const handleHyperactionClick = (action: AIAction) => {
    if (action.command) {
      onHyperactionSelect?.(action.command, activeCreativity);
    }
  };

  if (collapsed) {
    return (
      <Container>
        <Header $collapsed onClick={() => toggleSection('ai-hyperactions')}>
          <span>🧠</span>
        </Header>
      </Container>
    );
  }

  return (
    <Container>
      <Header $collapsed={false} onClick={() => toggleSection('ai-hyperactions')}>
        <Arrow $expanded={isExpanded}>▶</Arrow>
        <span>🧠</span>
        <span>AI HYPERACTIONS</span>
      </Header>

      <Content $expanded={isExpanded}>
        {/* Creativity Level Selector */}
        <CreativitySelector>
          {CREATIVITY_LEVELS.map((level) => (
            <CreativityChip
              key={level.id}
              $active={activeCreativity === level.id}
              $color={level.color}
              onClick={() => setActiveCreativity(level.id)}
              title={level.tagline}
            >
              <ChipIcon>{level.icon}</ChipIcon>
              {level.name}
            </CreativityChip>
          ))}
        </CreativitySelector>

        {/* Active Persona Display */}
        <ActivePersonaDisplay $color={activeConfig.color}>
          <PersonaIcon>{activeConfig.icon}</PersonaIcon>
          <PersonaInfo>
            <PersonaName $color={activeConfig.color}>{activeConfig.name} Mode</PersonaName>
            <PersonaTagline>"{activeConfig.tagline}"</PersonaTagline>
          </PersonaInfo>
        </ActivePersonaDisplay>

        {/* Traits */}
        <TraitsList>
          {activeConfig.traits.map((trait) => (
            <Trait key={trait} $color={activeConfig.color}>
              {trait}
            </Trait>
          ))}
        </TraitsList>

        {/* AI Zones */}
        <SectionLabel>Summon AI</SectionLabel>
        {AI_ZONES.map((zone) => (
          <ActionItem
            key={zone.id}
            $color={activeConfig.color}
            onClick={() => onAIZoneSelect?.(zone.id)}
          >
            <ActionIcon>{zone.icon}</ActionIcon>
            <ActionLabel>{zone.label}</ActionLabel>
            {zone.id === 'ai-orb' && <ActionShortcut>⌘.</ActionShortcut>}
            {zone.id === 'ai-strip' && <ActionShortcut>⌘J</ActionShortcut>}
          </ActionItem>
        ))}

        {/* Hyperactions */}
        <SectionLabel>Hyperactions</SectionLabel>
        {HYPERACTIONS.map((action) => (
          <ActionItem
            key={action.id}
            $color={activeConfig.color}
            onClick={() => handleHyperactionClick(action)}
          >
            <ActionIcon>{action.icon}</ActionIcon>
            <ActionLabel>{action.label}</ActionLabel>
          </ActionItem>
        ))}
      </Content>
    </Container>
  );
});
