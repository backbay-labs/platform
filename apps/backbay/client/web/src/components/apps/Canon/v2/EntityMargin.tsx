'use client';

// Canon v2: Entity Margin
// Left margin showing detected entities with peripheral emergence
// Ghosts at first, solidifying as they gain mass

import { useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { Entity } from '../types';
import type { IntensityLevel } from './hooks/useIntensity';

interface EntityMarginProps {
  entities: Entity[];
  selectedEntityId: string | null;
  onSelectEntity: (id: string | null) => void;
  intensity: IntensityLevel;
  presence: number;
}

// Fade in from left
const slideIn = keyframes`
  from {
    opacity: 0;
    transform: translateX(-12px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

// Subtle glow pulse for selected entity
const selectedPulse = keyframes`
  0%, 100% { box-shadow: 0 0 12px rgba(212, 168, 75, 0.2); }
  50% { box-shadow: 0 0 20px rgba(212, 168, 75, 0.35); }
`;

const Container = styled.aside<{ $presence: number; $expanded: boolean }>`
  width: ${({ $expanded }) => ($expanded ? '200px' : '52px')};
  min-width: ${({ $expanded }) => ($expanded ? '200px' : '52px')};
  display: flex;
  flex-direction: column;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.bgBase}ee 0%,
    ${({ theme }) => theme.colors.bgBase}88 80%,
    transparent 100%
  );
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle}44;
  padding: 16px 8px;
  gap: 8px;
  overflow-y: auto;
  overflow-x: hidden;
  opacity: ${({ $presence }) => 0.4 + $presence * 0.6};
  transition: all 0.3s ease;

  /* Subtle left edge glow */
  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 1px;
    background: linear-gradient(
      180deg,
      transparent 0%,
      ${({ theme }) => theme.colors.gold}22 30%,
      ${({ theme }) => theme.colors.gold}22 70%,
      transparent 100%
    );
    opacity: var(--glow-intensity, 0.3);
  }

  /* Custom scrollbar */
  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 2px;
  }
`;

const SectionLabel = styled.div<{ $expanded: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 8px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 4px 8px;
  margin-bottom: 4px;
  opacity: ${({ $expanded }) => ($expanded ? 1 : 0)};
  transition: opacity 0.2s ease;
  white-space: nowrap;
`;

const EntityList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const EntityCard = styled.button<{
  $selected: boolean;
  $mass: number;
  $expanded: boolean;
}>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: ${({ $expanded }) => ($expanded ? '8px 10px' : '8px')};
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.gold + '18' : theme.colors.bgSurface + '88'};
  border: 1px solid ${({ theme, $selected, $mass }) =>
    $selected
      ? theme.colors.gold + '66'
      : `rgba(212, 168, 75, ${0.1 + $mass * 0.2})`};
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s ease;
  animation: ${slideIn} 0.3s ease backwards;
  animation-delay: ${({ $mass }) => (1 - $mass) * 0.1}s;
  justify-content: ${({ $expanded }) => ($expanded ? 'flex-start' : 'center')};

  /* Opacity based on entity "mass" (mention count) */
  opacity: ${({ $mass }) => 0.5 + $mass * 0.5};

  ${({ $selected }) =>
    $selected &&
    css`
      animation: ${selectedPulse} 2s ease-in-out infinite;
    `}

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.gold}44;
    transform: translateX(2px);
  }
`;

const EntityIcon = styled.div<{ $type: string; $selected: boolean }>`
  width: 24px;
  height: 24px;
  min-width: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.gold + '33' : theme.colors.bgVoid};
  border-radius: 4px;
  font-size: 12px;
  color: ${({ theme, $type }) => {
    switch ($type) {
      case 'character':
        return theme.colors.gold;
      case 'location':
        return theme.colors.steel;
      case 'event':
        return theme.colors.crimson;
      case 'theme':
        return '#9b59b6';
      default:
        return theme.colors.textDim;
    }
  }};
`;

const EntityInfo = styled.div<{ $expanded: boolean }>`
  flex: 1;
  display: ${({ $expanded }) => ($expanded ? 'flex' : 'none')};
  flex-direction: column;
  align-items: flex-start;
  overflow: hidden;
`;

const EntityName = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
`;

const EntityMeta = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const EmptyState = styled.div<{ $expanded: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 8px;
  gap: 8px;
  opacity: 0.4;
`;

const EmptyIcon = styled.div`
  font-size: 20px;
  opacity: 0.5;
`;

const EmptyText = styled.div<{ $expanded: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  display: ${({ $expanded }) => ($expanded ? 'block' : 'none')};
`;

const ExpandToggle = styled.button`
  position: absolute;
  top: 50%;
  right: -12px;
  transform: translateY(-50%);
  width: 24px;
  height: 48px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-left: none;
  border-radius: 0 4px 4px 0;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
  cursor: pointer;
  opacity: 0;
  transition: all 0.2s ease;

  ${Container}:hover & {
    opacity: 1;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const ENTITY_ICONS: Record<string, string> = {
  character: '👤',
  location: '📍',
  event: '⚡',
  claim: '💬',
  theme: '🎭',
  object: '🔮',
};

export function EntityMargin({
  entities,
  selectedEntityId,
  onSelectEntity,
  intensity,
  presence,
}: EntityMarginProps) {
  const [expanded, setExpanded] = useState(false);

  // Auto-expand when heavy focus and entities exist
  const shouldExpand = expanded || (intensity === 'heavy' && entities.length > 0);

  // Calculate entity "mass" based on a mock mention count
  // In real implementation, this would come from signals.entityMentions
  const getEntityMass = useCallback((entity: Entity) => {
    // Mock mass based on name length (placeholder)
    return Math.min(1, entity.name.length / 15);
  }, []);

  const handleSelect = useCallback((id: string) => {
    onSelectEntity(selectedEntityId === id ? null : id);
  }, [selectedEntityId, onSelectEntity]);

  return (
    <Container $presence={presence} $expanded={shouldExpand}>
      <SectionLabel $expanded={shouldExpand}>Entities</SectionLabel>

      {entities.length > 0 ? (
        <EntityList>
          {entities.map((entity, index) => {
            const mass = getEntityMass(entity);
            const isSelected = selectedEntityId === entity.id;

            return (
              <EntityCard
                key={entity.id}
                $selected={isSelected}
                $mass={mass}
                $expanded={shouldExpand}
                onClick={() => handleSelect(entity.id)}
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <EntityIcon $type={entity.type} $selected={isSelected}>
                  {ENTITY_ICONS[entity.type] || '◆'}
                </EntityIcon>
                <EntityInfo $expanded={shouldExpand}>
                  <EntityName>{entity.name}</EntityName>
                  <EntityMeta>{entity.type}</EntityMeta>
                </EntityInfo>
              </EntityCard>
            );
          })}
        </EntityList>
      ) : (
        <EmptyState $expanded={shouldExpand}>
          <EmptyIcon>◇</EmptyIcon>
          <EmptyText $expanded={shouldExpand}>
            Entities will appear as you write
          </EmptyText>
        </EmptyState>
      )}

      <ExpandToggle onClick={() => setExpanded(!expanded)}>
        {shouldExpand ? '◀' : '▶'}
      </ExpandToggle>
    </Container>
  );
}
