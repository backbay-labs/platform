'use client';

import styled from 'styled-components';
import { useWindowStore } from '@/state/windowStore';
import { Clock } from './Clock';
import { TaskbarButton } from './TaskbarButton';

const TaskbarContainer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: ${({ theme }) => theme.spacing.taskbarHeight};
  background: ${({ theme }) => theme.colors.bgSurface}cc;
  backdrop-filter: ${({ theme }) => theme.blur.backdrop};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  align-items: center;
  padding: 0 8px;
  z-index: 9000;
  gap: 4px;
`;

const StartButton = styled.button`
  width: 40px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-size: 18px;
  color: ${({ theme }) => theme.colors.textDim};
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Divider = styled.div`
  width: 1px;
  height: 24px;
  background: ${({ theme }) => theme.colors.borderSubtle};
  margin: 0 4px;
`;

const RunningApps = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  gap: 2px;
  overflow-x: auto;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const SystemTray = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

// Map app IDs to icons
const APP_ICONS: Record<string, string> = {
  terminal: '☠',
  dossier: '📋',
  musicae: '♫',
  baia: '◈',
  play: '▶',
};

export function Taskbar() {
  const windowsMap = useWindowStore((state) => state.windows);
  const windows = Array.from(windowsMap.values());

  return (
    <TaskbarContainer>
      <StartButton title="Start Menu">☠</StartButton>
      <Divider />
      <RunningApps>
        {windows.map((w) => (
          <TaskbarButton
            key={w.id}
            windowId={w.id}
            icon={APP_ICONS[w.appId]}
            title={w.title}
          />
        ))}
      </RunningApps>
      <Divider />
      <SystemTray>
        <Clock />
      </SystemTray>
    </TaskbarContainer>
  );
}
