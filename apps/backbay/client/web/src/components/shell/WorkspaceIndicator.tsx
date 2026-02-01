'use client';

import { useCallback } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { useWindowStore } from '@/state/windowStore';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
`;

const WorkspaceDot = styled(motion.button)<{ $isActive: boolean; $hasWindows: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid ${({ $isActive, theme }) =>
    $isActive ? theme.colors.gold : theme.colors.borderMid};
  background: ${({ $isActive, $hasWindows, theme }) =>
    $isActive
      ? theme.colors.gold
      : $hasWindows
        ? theme.colors.textMuted
        : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;
  padding: 0;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    background: ${({ $isActive, theme }) =>
      $isActive ? theme.colors.gold : theme.colors.goldDim};
    transform: scale(1.2);
  }
`;

const WorkspaceLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-left: 2px;
`;

const Divider = styled.div`
  width: 1px;
  height: 16px;
  background: ${({ theme }) => theme.colors.borderSubtle};
  margin: 0 4px;
`;

// Extended version with labels and window count
const WorkspaceTab = styled(motion.button)<{ $isActive: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ $isActive, theme }) =>
    $isActive ? theme.colors.borderMid : 'transparent'};
  background: ${({ $isActive, theme }) =>
    $isActive ? theme.colors.bgRaised : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const TabNumber = styled.span<{ $isActive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ $isActive, theme }) =>
    $isActive ? theme.colors.gold : theme.colors.textDim};
`;

const TabWindowCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.7;
`;

// =============================================================================
// Component
// =============================================================================

interface WorkspaceIndicatorProps {
  /** Display mode: 'dots' (minimal) or 'tabs' (with labels) */
  mode?: 'dots' | 'tabs';
  /** Show window count on each workspace */
  showWindowCount?: boolean;
}

export function WorkspaceIndicator({
  mode = 'dots',
  showWindowCount = false,
}: WorkspaceIndicatorProps) {
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const switchWorkspace = useWorkspaceStore((state) => state.switchWorkspace);
  const windows = useWindowStore((state) => state.windows);

  // Count windows per workspace
  const getWindowCount = useCallback(
    (workspaceId: string) => {
      return Array.from(windows.values()).filter(
        (w) => w.workspaceId === workspaceId
      ).length;
    },
    [windows]
  );

  const handleClick = useCallback(
    (id: string) => {
      switchWorkspace(id);
    },
    [switchWorkspace]
  );

  if (mode === 'tabs') {
    return (
      <Container>
        <AnimatePresence mode="popLayout">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspaceId;
            const windowCount = getWindowCount(ws.id);

            return (
              <WorkspaceTab
                key={ws.id}
                $isActive={isActive}
                onClick={() => handleClick(ws.id)}
                title={`${ws.name} (Ctrl+${ws.index + 1})`}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <TabNumber $isActive={isActive}>{ws.index + 1}</TabNumber>
                {showWindowCount && windowCount > 0 && (
                  <TabWindowCount>{windowCount}</TabWindowCount>
                )}
              </WorkspaceTab>
            );
          })}
        </AnimatePresence>
      </Container>
    );
  }

  // Default dots mode
  return (
    <Container>
      <WorkspaceLabel>WS</WorkspaceLabel>
      {workspaces.map((ws) => {
        const isActive = ws.id === activeWorkspaceId;
        const hasWindows = getWindowCount(ws.id) > 0;

        return (
          <WorkspaceDot
            key={ws.id}
            $isActive={isActive}
            $hasWindows={hasWindows}
            onClick={() => handleClick(ws.id)}
            title={`${ws.name} (Ctrl+${ws.index + 1})`}
            whileHover={{ scale: 1.3 }}
            whileTap={{ scale: 0.9 }}
          />
        );
      })}
    </Container>
  );
}

// =============================================================================
// Compact Version for Taskbar
// =============================================================================

const CompactContainer = styled.div`
  display: flex;
  align-items: center;
  height: 100%;
`;

const CompactDot = styled.button<{ $isActive: boolean; $hasWindows: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: none;
  background: ${({ $isActive, $hasWindows, theme }) =>
    $isActive
      ? theme.colors.gold
      : $hasWindows
        ? theme.colors.textMuted
        : theme.colors.borderMid};
  cursor: pointer;
  transition: all 0.15s ease;
  padding: 0;
  margin: 0 2px;
  opacity: ${({ $isActive }) => ($isActive ? 1 : 0.6)};

  &:hover {
    background: ${({ theme }) => theme.colors.gold};
    opacity: 1;
    transform: scale(1.4);
  }
`;

export function WorkspaceIndicatorCompact() {
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const switchWorkspace = useWorkspaceStore((state) => state.switchWorkspace);
  const windows = useWindowStore((state) => state.windows);

  const getWindowCount = useCallback(
    (workspaceId: string) => {
      return Array.from(windows.values()).filter(
        (w) => w.workspaceId === workspaceId
      ).length;
    },
    [windows]
  );

  return (
    <CompactContainer>
      {workspaces.map((ws) => {
        const isActive = ws.id === activeWorkspaceId;
        const hasWindows = getWindowCount(ws.id) > 0;

        return (
          <CompactDot
            key={ws.id}
            $isActive={isActive}
            $hasWindows={hasWindows}
            onClick={() => switchWorkspace(ws.id)}
            title={`${ws.name} (Ctrl+${ws.index + 1})`}
          />
        );
      })}
    </CompactContainer>
  );
}
