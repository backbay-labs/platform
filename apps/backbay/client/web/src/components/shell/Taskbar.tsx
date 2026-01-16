'use client';

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import { useWindowStore } from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { processRegistry, taskbarApps } from '@/state/processRegistry';
import { Clock } from './Clock';
import { TaskbarButton } from './TaskbarButton';
import { StartMenu } from './StartMenu';
import { BackbayIcon } from '@/components/icons/BackbayIcon';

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

const StartButton = styled.button<{ $active: boolean }>`
  width: 40px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-size: 18px;
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textDim)};
  background: ${({ $active, theme }) => ($active ? theme.colors.goldGlow : 'transparent')};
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

const PinnedApps = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

const PinnedButton = styled.button<{ $active: boolean }>`
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-size: 16px;
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textDim)};
  background: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.1)' : 'transparent')};
  border: 1px solid ${({ $active, theme }) => ($active ? theme.colors.borderMid : 'transparent')};
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.textBright};
  }

  /* Active indicator dot */
  ${({ $active, theme }) =>
    $active &&
    `
    &::after {
      content: '';
      position: absolute;
      bottom: 3px;
      left: 50%;
      transform: translateX(-50%);
      width: 4px;
      height: 4px;
      background: ${theme.colors.gold};
      border-radius: 50%;
    }
  `}
`;

const SystemTray = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

export function Taskbar() {
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const windowsMap = useWindowStore((state) => state.windows);
  const windows = Array.from(windowsMap.values());
  const openProcess = useProcessStore((state) => state.open);
  const processesMap = useProcessStore((state) => state.processes);

  const toggleStartMenu = useCallback(() => {
    setStartMenuOpen((prev) => !prev);
  }, []);

  const closeStartMenu = useCallback(() => {
    setStartMenuOpen(false);
  }, []);

  // Get icon for an app
  const getAppIcon = (appId: string) => {
    return processRegistry[appId]?.icon || '◇';
  };

  // Check if a process is running
  const isProcessRunning = useCallback(
    (processId: string) => {
      return Array.from(processesMap.values()).some((p) => p.processId === processId);
    },
    [processesMap]
  );

  // Handle pinned app click
  const handlePinnedClick = useCallback(
    (processId: string) => {
      openProcess(processId, {});
    },
    [openProcess]
  );

  return (
    <>
      <StartMenu isOpen={startMenuOpen} onClose={closeStartMenu} />

      <TaskbarContainer data-shell-target="taskbar">
        <StartButton
          $active={startMenuOpen}
          onClick={toggleStartMenu}
          title="Start Menu"
        >
          <BackbayIcon size={18} />
        </StartButton>
        <Divider />
        <RunningApps>
          {windows.map((w) => (
            <TaskbarButton
              key={w.id}
              windowId={w.id}
              icon={getAppIcon(w.appId)}
              title={w.title}
            />
          ))}
        </RunningApps>
        <Divider />
        <PinnedApps>
          {taskbarApps.map((app) => (
            <PinnedButton
              key={app.id}
              $active={isProcessRunning(app.processId)}
              onClick={() => handlePinnedClick(app.processId)}
              title={app.label}
            >
              {app.icon}
            </PinnedButton>
          ))}
        </PinnedApps>
        <Divider />
        <SystemTray>
          <Clock />
        </SystemTray>
      </TaskbarContainer>
    </>
  );
}
