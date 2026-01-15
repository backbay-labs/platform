'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { DesktopIcon } from './DesktopIcon';
import { useProcessStore } from '@/state/processStore';
import { desktopIcons } from '@/state/processRegistry';

const Grid = styled.div`
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  gap: 8px;
  align-content: flex-start;
  max-height: calc(100vh - 100px);
  padding: 8px;
`;

export function IconGrid() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const openProcess = useProcessStore((state) => state.open);

  const handleClick = (id: string) => {
    setSelectedId(id);
  };

  const handleDoubleClick = (iconConfig: typeof desktopIcons[0]) => {
    const args: Record<string, unknown> = {};
    if (iconConfig.documentId) {
      args.documentId = iconConfig.documentId;
    }
    openProcess(iconConfig.processId, args);
  };

  return (
    <Grid>
      {desktopIcons.map((config) => (
        <DesktopIcon
          key={config.id}
          icon={config.icon}
          label={config.label}
          selected={selectedId === config.id}
          onClick={() => handleClick(config.id)}
          onDoubleClick={() => handleDoubleClick(config)}
        />
      ))}
    </Grid>
  );
}
