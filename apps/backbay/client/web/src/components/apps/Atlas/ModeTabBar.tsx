'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useCurrentMode, useSetMode, type AtlasMode } from '@/state/atlasModeStore';

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 12px;
  height: 32px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Tab = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: none;
  border-bottom: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const TabIcon = styled.span`
  font-size: 12px;
`;

const Shortcut = styled.span`
  font-size: 8px;
  opacity: 0.5;
  margin-left: 4px;
`;

interface ModeConfig {
  id: AtlasMode;
  label: string;
  icon: string;
  shortcut: string;
}

const MODES: ModeConfig[] = [
  { id: 'canvas', label: 'Canvas', icon: '◬', shortcut: '⌘1' },
  { id: 'execute', label: 'Execute', icon: '⚡', shortcut: '⌘2' },
  { id: 'watchlist', label: 'Watchlist', icon: '▤', shortcut: '⌘3' },
  { id: 'settings', label: 'Settings', icon: '⚙', shortcut: '⌘4' },
];

export const ModeTabBar = memo(function ModeTabBar() {
  const currentMode = useCurrentMode();
  const setMode = useSetMode();

  return (
    <Container>
      {MODES.map((mode) => (
        <Tab
          key={mode.id}
          $active={currentMode === mode.id}
          onClick={() => setMode(mode.id)}
          title={`${mode.label} (${mode.shortcut})`}
        >
          <TabIcon>{mode.icon}</TabIcon>
          {mode.label}
          <Shortcut>{mode.shortcut}</Shortcut>
        </Tab>
      ))}
    </Container>
  );
});
