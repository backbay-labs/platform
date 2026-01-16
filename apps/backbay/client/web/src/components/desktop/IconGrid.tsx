'use client';

import { useCallback } from 'react';
import styled from 'styled-components';
import { DesktopIcon } from './DesktopIcon';
import { useProcessStore } from '@/state/processStore';
import { useUiStore } from '@/state/uiStore';
import { iconGroups, type DesktopIconConfig } from '@/state/processRegistry';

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
  margin-top: ${({ $index }) => ($index === 1 ? '4px' : '0')};
`;

const GroupLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 0 4px;
  margin-bottom: 6px;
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
