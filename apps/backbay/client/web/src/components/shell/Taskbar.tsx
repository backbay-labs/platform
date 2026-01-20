'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import styled, { keyframes } from 'styled-components';
import { useWindowStore, useIsFullscreenActive } from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { useAuthStore } from '@/state/authStore';
import { processRegistry, taskbarApps } from '@/state/processRegistry';
import { Clock } from './Clock';
import { TaskbarButton } from './TaskbarButton';
import { StartMenu } from './StartMenu';
import { WindowPreview } from './WindowPreview';
import { WorkspaceIndicatorCompact } from './WorkspaceIndicator';
import { AngelSentinel } from './AngelSentinel';
import { BackbayIcon } from '@/components/icons/BackbayIcon';
import { LedgerGlyph, VaultGlyph } from '@/components/icons/BackbayGlyphs';
import type { AppIconName } from '@/types/iconography';
import { AppGlyph } from '@/components/icons/AppGlyph';

// =============================================================================
// Animations
// =============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
`;

const glow = keyframes`
  0%, 100% { box-shadow: 0 0 4px rgba(212, 168, 75, 0.2); }
  50% { box-shadow: 0 0 8px rgba(212, 168, 75, 0.4); }
`;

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

const WalletPopover = styled.div`
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  padding: 12px 16px;
  min-width: 220px;
  z-index: 9100;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);

  &::after {
    content: '';
    position: absolute;
    bottom: -6px;
    left: 50%;
    transform: translateX(-50%) rotate(45deg);
    width: 10px;
    height: 10px;
    background: ${({ theme }) => theme.colors.bgBase};
    border-right: 1px solid ${({ theme }) => theme.colors.borderMid};
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
  }
`;

const WalletHeader = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 8px;
`;

const WalletAddress = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  word-break: break-all;
  padding: 8px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 2px;
  margin-bottom: 10px;
`;

const WalletBalance = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 10px;
`;

const BalanceLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const BalanceValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 16px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

const WalletAction = styled.button`
  width: 100%;
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const NoWalletMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  padding: 8px 0;
`;

const ConnectWalletButton = styled.button`
  width: 100%;
  padding: 10px 16px;
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.bgVoid};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    filter: brightness(1.1);
    box-shadow: 0 0 12px rgba(212, 168, 75, 0.4);
  }
`;

export function Taskbar() {
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [walletPopoverOpen, setWalletPopoverOpen] = useState(false);
  const walletPopoverRef = useRef<HTMLDivElement>(null);
  const windowsMap = useWindowStore((state) => state.windows);
  const windows = Array.from(windowsMap.values());
  const openProcess = useProcessStore((state) => state.open);
  const processesMap = useProcessStore((state) => state.processes);
  const { user, isAuthenticated, connectWallet, disconnectWallet } = useAuthStore();

  // Hide taskbar when a window is in fullscreen mode
  const isFullscreenActive = useIsFullscreenActive();

  const toggleStartMenu = useCallback(() => {
    setStartMenuOpen((prev) => !prev);
    setWalletPopoverOpen(false);
  }, []);

  const closeStartMenu = useCallback(() => {
    setStartMenuOpen(false);
  }, []);

  const toggleWalletPopover = useCallback(() => {
    setWalletPopoverOpen((prev) => !prev);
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

  // Generate mock wallet address
  const generateWalletAddress = useCallback(() => {
    const chars = '0123456789abcdef';
    let address = '0x';
    for (let i = 0; i < 40; i++) {
      address += chars[Math.floor(Math.random() * chars.length)];
    }
    return address;
  }, []);

  // Handle connect wallet
  const handleConnectWallet = useCallback(() => {
    const address = generateWalletAddress();
    connectWallet(address);
  }, [connectWallet, generateWalletAddress]);

  // Format wallet address for display
  const formatAddress = (address: string) => {
    if (address.length <= 14) return address;
    return `${address.slice(0, 8)}...${address.slice(-6)}`;
  };

  // Close wallet popover on click outside
  useEffect(() => {
    if (!walletPopoverOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (walletPopoverRef.current && !walletPopoverRef.current.contains(e.target as Node)) {
        setWalletPopoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [walletPopoverOpen]);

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

        {/* User Quick Actions - Vault & Wallet */}
        <UserQuickActions>
          <QuickActionButton
            onClick={handleOpenVault}
            $active={isProcessRunning('vault')}
            title="Vault - Your Files"
          >
            <VaultGlyph size={16} />
          </QuickActionButton>

          <div style={{ position: 'relative' }} ref={walletPopoverRef}>
            <QuickActionButton
              onClick={toggleWalletPopover}
              $active={walletPopoverOpen}
              $hasWallet={!!user?.walletAddress}
              title="Wallet"
            >
              <LedgerGlyph size={16} />
            </QuickActionButton>

            {walletPopoverOpen && (
              <WalletPopover>
                <WalletHeader>Operator Wallet</WalletHeader>
                {isAuthenticated && user?.walletAddress ? (
                  <>
                    <WalletAddress>{user.walletAddress}</WalletAddress>
                    <WalletBalance>
                      <BalanceLabel>Balance</BalanceLabel>
                      <BalanceValue>◆ 2,450.00</BalanceValue>
                    </WalletBalance>
                    <WalletAction onClick={disconnectWallet}>
                      Disconnect Wallet
                    </WalletAction>
                  </>
                ) : isAuthenticated ? (
                  <>
                    <NoWalletMessage>No wallet connected</NoWalletMessage>
                    <ConnectWalletButton onClick={handleConnectWallet}>
                      Connect Wallet
                    </ConnectWalletButton>
                  </>
                ) : (
                  <NoWalletMessage>
                    Login to access wallet
                  </NoWalletMessage>
                )}
              </WalletPopover>
            )}
          </div>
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
