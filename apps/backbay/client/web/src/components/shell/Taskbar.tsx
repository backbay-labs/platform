'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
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
import { TaskbarWidget } from '@/components/apps/NpcTv/components/TaskbarWidget';
import { mockChannels } from '@/components/apps/NpcTv/data/mockAgents';

// =============================================================================
// Animations
// =============================================================================

const cursorBlink = keyframes`
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
`;

const promptPulse = keyframes`
  0%, 100% { opacity: 0.7; stroke-width: 1.5; }
  50% { opacity: 1; stroke-width: 2; }
`;

const playPulse = keyframes`
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50% { opacity: 0.9; transform: scale(1.1); }
`;

const sigilGlow = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

const sigilRotate = keyframes`
  0%, 100% { opacity: 0.4; }
  33% { opacity: 0.9; }
  66% { opacity: 0.4; }
`;

const TaskbarContainer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: ${({ theme }) => theme.spacing.taskbarHeight};
  background: ${({ theme }) => theme.colors.bgChrome};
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

/* Semi-circular notch cutout at top of taskbar for the thumb dial */
const TaskbarNotch = styled.div`
  position: absolute;
  left: 50%;
  top: -1px;
  transform: translateX(-50%);
  width: 52px;
  height: 14px;
  z-index: 0;

  /* The notch shape - semi-circle carved into taskbar top */
  &::before {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 28px;
    background: ${({ theme }) => theme.colors.bgChrome};
    border-radius: 28px 28px 0 0;
    box-shadow:
      inset 0 2px 4px rgba(0, 0, 0, 0.4),
      inset 0 1px 2px rgba(0, 0, 0, 0.2);
  }

  /* Brass bezel ring */
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 1px;
    right: 1px;
    height: 27px;
    border-radius: 26px 26px 0 0;
    border: 1.5px solid rgba(212, 168, 75, 0.5);
    border-bottom: none;
    pointer-events: none;
  }
`;

const StartButton = styled.button<{ $active: boolean }>`
  width: 44px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  color: ${({ $active }) => ($active ? '#f5e0a0' : '#e8c868')};
  background: transparent;
  transition: all 0.2s ease;
  filter: ${({ $active }) =>
    $active
      ? 'drop-shadow(0 0 6px #d4a84b) drop-shadow(0 0 14px #d4a84b) drop-shadow(0 0 24px #d4a84ba0)'
      : 'drop-shadow(0 0 2px #d4a84b50)'};

  &:hover {
    color: #f5e8b0;
    filter: drop-shadow(0 0 8px #d4a84b) drop-shadow(0 0 18px #d4a84b) drop-shadow(0 0 30px #d4a84ba0);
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

const PinnedButton = styled.button<{ $active: boolean; $icon?: string }>`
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

  /* Always-on subtle animations for living icons */
  .term-cursor {
    animation: ${cursorBlink} 1s step-end infinite;
    stroke: ${({ theme }) => theme.colors.gold};
  }
  .term-prompt {
    animation: ${promptPulse} 2s ease-in-out infinite;
  }

  .play-inner {
    animation: ${playPulse} 1.5s ease-in-out infinite;
    transform-origin: center;
    transform-box: fill-box;
    fill: ${({ theme }) => theme.colors.gold};
    opacity: 0.4;
  }

  .sigil-core {
    animation: ${sigilGlow} 1.5s ease-in-out infinite;
    fill: ${({ theme }) => theme.colors.gold};
  }
  .sigil-rune {
    stroke: ${({ theme }) => theme.colors.gold};
    opacity: 0.5;
  }
  .sigil-rune-1 {
    animation: ${sigilRotate} 2s ease-in-out infinite;
  }
  .sigil-rune-2 {
    animation: ${sigilRotate} 2s ease-in-out infinite 0.6s;
  }
  .sigil-rune-3 {
    animation: ${sigilRotate} 2s ease-in-out infinite 1.2s;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    filter: drop-shadow(0 0 6px ${({ theme }) => theme.colors.gold}66) drop-shadow(0 0 12px ${({ theme }) => theme.colors.gold}33);

    /* Intensify animations on hover */
    .term-prompt {
      opacity: 1;
      animation: ${promptPulse} 1s ease-in-out infinite;
    }
    .play-inner {
      opacity: 0.9;
      animation: ${playPulse} 0.8s ease-in-out infinite;
    }
    .sigil-core {
      opacity: 1;
      animation: ${sigilGlow} 0.8s ease-in-out infinite;
    }
  }

  /* Brighten when active */
  ${({ $active }) =>
    $active &&
    css`
      .term-cursor {
        animation: ${cursorBlink} 1s step-end infinite;
      }
      .sigil-core {
        animation: ${sigilGlow} 1.5s ease-in-out infinite;
      }
      .play-inner {
        opacity: 0.7;
      }
    `}

  /* Active indicator dot */
  ${({ $active, theme }) =>
    $active &&
    css`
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

const QuickActionButton = styled.button<{ $active?: boolean }>`
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: transparent;
  border: none;
  transition: all 0.2s ease;
  position: relative;
  opacity: ${({ $active }) => ($active ? 0.85 : 0.5)};
  filter: ${({ $active }) =>
    $active
      ? 'drop-shadow(0 0 3px #d4a84b)'
      : 'none'};

  &:hover {
    opacity: 1;
    filter: drop-shadow(0 0 4px #d4a84b);
  }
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
        {/* Notch cutout for thumb dial */}
        <TaskbarNotch />

        {/* Sentinel Agent - Absolute Center */}
        <CenterSection>
          <AngelSentinel />
        </CenterSection>

        <StartButton
          $active={startMenuOpen}
          onClick={toggleStartMenu}
          title="Start Menu"
        >
          <BackbayIcon size={28} />
        </StartButton>

        {/* User Quick Actions - Vault & Purse */}
        <UserQuickActions>
          <QuickActionButton
            onClick={handleOpenVault}
            $active={isProcessRunning('vault')}
            title="Vault - Your Files"
          >
            <VaultGlyph size={14} highlight={isProcessRunning('vault')} />
          </QuickActionButton>

          <QuickActionButton
            onClick={togglePurse}
            $active={isPurseOpen}
            title="Purse"
          >
            <PurseGlyph size={14} highlight={hasWallet || isPurseOpen} />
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
          {taskbarApps.map((app) =>
            app.processId === 'npctv' ? (
              <TaskbarWidget
                key={app.id}
                channels={mockChannels}
                onOpenApp={() => handlePinnedClick('npctv')}
                onSelectChannel={() => {
                  // Open npctv app (channel selection can be added later)
                  handlePinnedClick('npctv');
                }}
              />
            ) : (
              <PinnedButton
                key={app.id}
                $active={isProcessRunning(app.processId)}
                $icon={app.icon}
                onClick={() => handlePinnedClick(app.processId)}
                title={app.label}
              >
                <AppGlyph name={app.icon} size={16} />
              </PinnedButton>
            )
          )}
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
