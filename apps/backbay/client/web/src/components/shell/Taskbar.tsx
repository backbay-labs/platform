'use client';

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import { useWindowStore, useIsFullscreenActive } from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { usePurseStore } from '@/state/purseStore';
import { processRegistry, taskbarApps } from '@/state/processRegistry';
import { Clock } from './Clock';
import { TaskbarButton } from './TaskbarButton';
import { StartMenu } from './StartMenu';
import { WindowPreview } from './WindowPreview';
import { WorkspaceIndicatorCompact } from './WorkspaceIndicator';
import { AngelSentinel } from './AngelSentinel';
import { BackbayIcon } from '@/components/icons/BackbayIcon';
import { PurseGlyph, VaultGlyph } from '@/components/icons/BackbayGlyphs';
import type { AppIconName } from '@/types/iconography';
import { AppGlyph } from '@/components/icons/AppGlyph';

// =============================================================================
// Animations
// =============================================================================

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

const CenterSection = styled.div`
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  z-index: 1;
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

// User Quick Access Buttons (next to Start)
const UserQuickActions = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

const QuickActionButton = styled.button<{ $active?: boolean; $hasWallet?: boolean }>`
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-size: 15px;
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textDim)};
  background: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.1)' : 'transparent')};
  border: 1px solid transparent;
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.textBright};
  }

  /* Connected wallet indicator */
  ${({ $hasWallet, theme }) =>
    $hasWallet &&
    `
    &::after {
      content: '';
      position: absolute;
      bottom: 4px;
      right: 4px;
      width: 6px;
      height: 6px;
      background: ${theme.colors.gold};
      border-radius: 50%;
      box-shadow: 0 0 6px ${theme.colors.gold};
    }
  `}
`;

export function Taskbar() {
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const windowsMap = useWindowStore((state) => state.windows);
  const windows = Array.from(windowsMap.values());
  const openProcess = useProcessStore((state) => state.open);
  const processesMap = useProcessStore((state) => state.processes);
  const isPurseOpen = usePurseStore((state) => state.isOpen);
  const togglePurse = usePurseStore((state) => state.toggle);
  const purseConnections = usePurseStore((state) => state.connections);
  const hasWallet = Object.keys(purseConnections).length > 0;

  // Hide taskbar when a window is in fullscreen mode
  const isFullscreenActive = useIsFullscreenActive();

  const toggleStartMenu = useCallback(() => {
    setStartMenuOpen((prev) => !prev);
  }, []);

  const closeStartMenu = useCallback(() => {
    setStartMenuOpen(false);
  }, []);

  // Get icon for an app
  const getAppIcon = (appId: string): AppIconName => {
    return processRegistry[appId]?.icon ?? 'vault';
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

  // Open Vault (filesystem)
  const handleOpenVault = useCallback(() => {
    openProcess('vault', {});
  }, [openProcess]);

  // Don't render taskbar in fullscreen mode (must be after all hooks)
  if (isFullscreenActive) {
    return null;
  }

  return (
    <>
      <StartMenu isOpen={startMenuOpen} onClose={closeStartMenu} />
      <WindowPreview />

      <TaskbarContainer data-shell-target="taskbar">
        {/* Sentinel Agent - Absolute Center */}
        <CenterSection>
          <AngelSentinel />
        </CenterSection>

        <StartButton
          $active={startMenuOpen}
          onClick={toggleStartMenu}
          title="Start Menu"
        >
          <BackbayIcon size={18} />
        </StartButton>

        {/* User Quick Actions - Vault & Purse */}
        <UserQuickActions>
          <QuickActionButton
            onClick={handleOpenVault}
            $active={isProcessRunning('vault')}
            title="Vault - Your Files"
          >
            <VaultGlyph size={16} />
          </QuickActionButton>

          <QuickActionButton
            onClick={togglePurse}
            $active={isPurseOpen}
            $hasWallet={hasWallet}
            title="Purse"
            >
            <PurseGlyph size={16} />
            </QuickActionButton>
        </UserQuickActions>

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
              <AppGlyph name={app.icon} size={14} />
            </PinnedButton>
          ))}
        </PinnedApps>
        <Divider />

        {/* Workspace Indicator */}
        <WorkspaceIndicatorCompact />

        <Divider />
        <SystemTray>
          <Clock />
        </SystemTray>
      </TaskbarContainer>
    </>
  );
}
