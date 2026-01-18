'use client';

import React, { useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion } from 'motion/react';
import { DesktopIcon } from './DesktopIcon';
import { useProcessStore } from '@/state/processStore';
import { useUiStore } from '@/state/uiStore';
import { iconGroups, type DesktopIconConfig } from '@/state/processRegistry';

const fadeSlideIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 32px;
  padding: 20px 16px;
  height: calc(100vh - 80px);
`;

/* Intentional asymmetry: second group offset slightly */
const Group = styled.div<{ $index: number }>`
  display: flex;
  flex-direction: column;
  gap: 4px;
  /* Subtle offset for second group - designed, not templated */
  margin-left: ${({ $index }) => ($index === 1 ? '3px' : '0')};
  /* Vary spacing after first group */
  margin-top: ${({ $index }) => ($index === 1 ? '12px' : '0')};

  /* Staggered entrance animation */
  opacity: 0;
  animation: ${fadeSlideIn} 600ms ease-out forwards;
  animation-delay: ${({ $index }) => $index * 150}ms;
`;

const GroupLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.7;
  padding: 0 10px 4px 10px;
  margin-bottom: 4px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.15);
`;

const IconRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

export function IconGrid() {
  const openProcess = useProcessStore((state) => state.open);
  const selectedIconIds = useUiStore((state) => state.selectedIconIds);
  const selectIcon = useUiStore((state) => state.selectIcon);

  const handleClick = useCallback(
    (id: string, e: React.MouseEvent) => {
      // Cmd/Ctrl for additive selection
      selectIcon(id, e.metaKey || e.ctrlKey);
    },
    [selectIcon]
  );

  const handleDoubleClick = useCallback(
    (iconConfig: DesktopIconConfig) => {
      const args: Record<string, unknown> = {};
      if (iconConfig.documentId) {
        args.documentId = iconConfig.documentId;
      }
      openProcess(iconConfig.processId, args);
    },
    [openProcess]
  );

  return (
    <Container>
      {iconGroups.map((group, index) => (
        <Group key={group.id} $index={index}>
          {group.label && <GroupLabel>{group.label}</GroupLabel>}
          <IconRow>
            {group.icons.map((config) => (
              <DesktopIcon
                key={config.id}
                id={config.id}
                icon={config.icon}
                label={config.label}
                selected={selectedIconIds.has(config.id)}
                classification={config.classification}
                status={config.status}
                svgIcon={config.svgIcon}
                economy={config.economy}
                onClick={(e) => handleClick(config.id, e)}
                onDoubleClick={() => handleDoubleClick(config)}
              />
            ))}
          </IconRow>
        </Group>
      ))}
    </Container>
  );
}
