'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import {
  DesktopOSProvider,
  useDesktopOS,
  type ProcessDefinition as BBUIProcessDefinition,
} from '@backbay/bb-ui/desktop';
import { Wallpaper } from '@/components/desktop/Wallpaper';
import { OpusSigil } from '@/components/icons/OpusSigil';
import { OpusClusterSigil } from '@/components/icons/OpusClusterSigil';
import { OpusAppGlyph } from '@/components/icons/OpusAppGlyph';
import { FeaturedSection } from '@/components/desktop/FeaturedSection';
import { StartMenu } from '@/components/shell/StartMenu';
import { OpusSentinel } from '@/components/shell/OpusSentinel';
import { WorkspaceIndicator } from '@/components/shell/WorkspaceIndicator';
import { processDefinitions, desktopIcons, pinnedApps, featuredRows } from '@/state/processRegistry';

// ═══════════════════════════════════════════════════════════════════════════
// Theme Configuration - Opus Clinical Care
// ═══════════════════════════════════════════════════════════════════════════

const CLUSTER = {
  id: 'opus',
  name: 'Opus',
  tagline: 'Where care meets clarity',
  latinMotto: 'CURA ET CLARITAS',
  accentColor: '#5ba4d4',
  accentRgb: '91, 164, 212',
};

const opusTheme = {
  colors: {
    accent: CLUSTER.accentColor,
    accentGlow: `rgba(${CLUSTER.accentRgb}, 0.2)`,
    desktopBg: '#0a1220',
    windowBg: 'rgba(14, 23, 40, 0.95)',
    windowBorder: '#243044',
    taskbarBg: 'rgba(14, 23, 40, 0.92)',
    textBase: '#a8b8cc',
    textMuted: '#4a5a72',
    textBright: '#e8eef5',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// Styled Components
// ═══════════════════════════════════════════════════════════════════════════

const DesktopContainer = styled.div`
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
`;

const DesktopArea = styled.div`
  flex: 1;
  position: relative;
  padding: 24px;
  --taskbar-height: 52px;
  --featured-height: clamp(220px, 36vh, 360px);
  padding-bottom: calc(24px + var(--taskbar-height) + var(--featured-height));

  @media (max-width: 900px) {
    --featured-height: clamp(180px, 42vh, 300px);
  }
`;

const IconGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, 88px);
  grid-auto-rows: 100px;
  gap: 12px;
  padding: 8px;
  align-content: start;
`;

const DesktopIconWrapper = styled(motion.button)<{ $selected?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  padding: 8px;
  background: ${({ $selected }) => ($selected ? 'rgba(91, 164, 212, 0.15)' : 'transparent')};
  border: 1px solid ${({ $selected }) => ($selected ? 'var(--accent)' : 'transparent')};
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(91, 164, 212, 0.1);
  }
`;

const IconSigil = styled.div<{ $selected?: boolean }>`
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  filter: ${({ $selected }) =>
    $selected ? 'drop-shadow(0 0 12px rgba(91, 164, 212, 0.35))' : 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45))'};
  transition: filter 0.2s ease;

  ${DesktopIconWrapper}:hover & {
    filter: drop-shadow(0 0 12px rgba(91, 164, 212, 0.4));
  }
`;

const IconLabel = styled.span`
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--text-base);
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
  word-break: break-word;
  max-width: 80px;
`;

const TaskbarContainer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 52px;
  background: rgba(14, 23, 40, 0.92);
  backdrop-filter: blur(16px);
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  padding: 0 10px;
  gap: 6px;
  z-index: 9000;
`;

const CenterSection = styled.div`
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  z-index: 1;
`;

const StartButton = styled(motion.button)<{ $active?: boolean }>`
  width: 40px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ $active }) => ($active ? 'rgba(91, 164, 212, 0.2)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  border-radius: 4px;
  cursor: pointer;
  color: ${({ $active }) => ($active ? 'var(--text-bright)' : 'var(--accent)')};
  transition: all 0.15s ease;

  &:hover {
    background: rgba(91, 164, 212, 0.15);
    border-color: var(--border-subtle);
    color: var(--text-bright);
  }
`;

const QuickActions = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

const QuickActionButton = styled.button<{ $active?: boolean }>`
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: ${({ $active }) => ($active ? 'rgba(91, 164, 212, 0.12)' : 'transparent')};
  border: 1px solid transparent;
  cursor: pointer;
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  transition: all 0.15s ease;

  &:hover {
    background: rgba(91, 164, 212, 0.1);
    color: var(--text-bright);
  }
`;

const PinnedApps = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

const PinnedButton = styled.button<{ $active?: boolean }>`
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: ${({ $active }) => ($active ? 'rgba(91, 164, 212, 0.12)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'var(--border-mid)' : 'transparent')};
  cursor: pointer;
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: rgba(91, 164, 212, 0.1);
    color: var(--text-bright);
  }

  ${({ $active }) =>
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
      background: var(--accent);
      border-radius: 50%;
    }
  `}
`;

const TaskbarDivider = styled.div`
  width: 1px;
  height: 28px;
  background: var(--border-subtle);
  margin: 0 4px;
`;

const TaskbarApps = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`;

const TaskbarAppButton = styled(motion.button)<{ $active?: boolean }>`
  height: 38px;
  min-width: 140px;
  max-width: 180px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  background: ${({ $active }) => ($active ? 'rgba(91, 164, 212, 0.2)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(91, 164, 212, 0.15);
  }
`;

const AppButtonIcon = styled.span`
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const AppButtonTitle = styled.span`
  font-family: var(--font-body);
  font-size: 12px;
  color: var(--text-base);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const StatusIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
`;

const StatusDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--status-healthy);
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
`;

const Clock = styled.div`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-dim);
  padding: 0 12px;
`;

const WindowsContainer = styled.div`
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 100;

  & > * {
    pointer-events: auto;
  }
`;

const WindowFrame = styled(motion.div)<{ $focused?: boolean }>`
  position: absolute;
  display: flex;
  flex-direction: column;
  background: var(--bg-base);
  border: 1px solid ${({ $focused }) => ($focused ? 'var(--accent)' : 'var(--border-mid)')};
  border-radius: 6px;
  overflow: hidden;
  box-shadow: ${({ $focused }) =>
    $focused
      ? '0 8px 32px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(91, 164, 212, 0.2)'
      : '0 4px 16px rgba(0, 0, 0, 0.3)'
  };
`;

const WindowTitlebar = styled.div`
  height: 36px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
  cursor: grab;
  user-select: none;

  &:active {
    cursor: grabbing;
  }
`;

const WindowTitle = styled.span`
  flex: 1;
  font-family: var(--font-display);
  font-size: 13px;
  color: var(--text-bright);
`;

const WindowControls = styled.div`
  display: flex;
  gap: 8px;
`;

const WindowButton = styled.button<{ $variant?: 'close' | 'minimize' | 'maximize' }>`
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  transition: opacity 0.15s ease;
  background: ${({ $variant }) =>
    $variant === 'close' ? '#f87171' :
    $variant === 'minimize' ? '#fbbf24' :
    'var(--accent)'
  };

  &:hover {
    opacity: 0.8;
  }
`;

const WindowContent = styled.div`
  flex: 1;
  overflow: hidden;
`;

// ═══════════════════════════════════════════════════════════════════════════
// Desktop Experience Component
// ═══════════════════════════════════════════════════════════════════════════

function DesktopExperience() {
  const { windows, processes } = useDesktopOS();
  const [selectedIcon, setSelectedIcon] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState('');
  const [startMenuOpen, setStartMenuOpen] = useState(false);

  const toggleStartMenu = useCallback(() => {
    setStartMenuOpen((prev) => !prev);
  }, []);

  const closeStartMenu = useCallback(() => {
    setStartMenuOpen(false);
  }, []);

  // Check if a process is running
  const isProcessRunning = useCallback(
    (processId: string) => {
      return windows.windows.some((win) => {
        const instance = processes.getInstanceByWindow(win.id);
        return instance?.processId === processId;
      });
    },
    [windows, processes]
  );

  // Handle pinned app click
  const handlePinnedClick = useCallback(
    (processId: string) => {
      processes.launch(processId);
    },
    [processes]
  );

  // Update clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Handle icon double-click
  const handleIconActivate = useCallback((iconId: string) => {
    const icon = desktopIcons.find(i => i.id === iconId);
    if (icon) {
      const args = icon.templateId ? { templateId: icon.templateId } : undefined;
      processes.launch(icon.processId, args);
    }
  }, [processes]);

  // Handle icon click
  const handleIconClick = useCallback((iconId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIcon(iconId);
  }, []);

  // Clear selection on desktop click
  const handleDesktopClick = useCallback(() => {
    setSelectedIcon(null);
  }, []);

  return (
    <DesktopContainer onClick={handleDesktopClick}>
      <Wallpaper />

      <DesktopArea>
        <IconGrid>
          {desktopIcons.map((icon, index) => (
            <DesktopIconWrapper
              key={icon.id}
              $selected={selectedIcon === icon.id}
              onClick={(e) => handleIconClick(icon.id, e)}
              onDoubleClick={() => handleIconActivate(icon.id)}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.98 }}
            >
              <IconSigil $selected={selectedIcon === icon.id}>
                <OpusSigil name={icon.icon} size={44} glyphSize={24} />
              </IconSigil>
              <IconLabel>{icon.label}</IconLabel>
            </DesktopIconWrapper>
          ))}
        </IconGrid>
        <FeaturedSection rows={featuredRows} />
      </DesktopArea>

      {/* Windows */}
      <WindowsContainer>
        <AnimatePresence>
          {windows.windows.map((win) => {
            const instance = processes.getInstanceByWindow(win.id);
            const definition = instance ? processes.getDefinition(instance.processId) : null;

            if (!definition) return null;

            const Component = definition.component;
            const templateId = (instance?.args as { templateId?: string } | undefined)?.templateId;
            const isFocused = windows.focusedId === win.id;

            return (
              <WindowFrame
                key={win.id}
                $focused={isFocused}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: win.position.x,
                  y: win.position.y,
                  width: win.size.width,
                  height: win.size.height,
                  zIndex: isFocused ? 200 : 100,
                }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.15 }}
                onClick={() => windows.focus(win.id)}
              >
                <WindowTitlebar
                  onMouseDown={(e) => {
                    e.preventDefault();
                    windows.focus(win.id);
                  }}
                >
                  <WindowTitle>{win.title}</WindowTitle>
                  <WindowControls>
                    <WindowButton
                      $variant="minimize"
                      onClick={(e) => {
                        e.stopPropagation();
                        windows.minimize(win.id);
                      }}
                    />
                    <WindowButton
                      $variant="maximize"
                      onClick={(e) => {
                        e.stopPropagation();
                        windows.maximize(win.id);
                      }}
                    />
                    <WindowButton
                      $variant="close"
                      onClick={(e) => {
                        e.stopPropagation();
                        windows.close(win.id);
                      }}
                    />
                  </WindowControls>
                </WindowTitlebar>
                <WindowContent>
                  <Component windowId={win.id} {...(templateId ? { templateId } : {})} />
                </WindowContent>
              </WindowFrame>
            );
          })}
        </AnimatePresence>
      </WindowsContainer>

      {/* Start Menu */}
      <StartMenu isOpen={startMenuOpen} onClose={closeStartMenu} />

      {/* Taskbar */}
      <TaskbarContainer>
        {/* Sentinel Agent - Absolute Center */}
        <CenterSection>
          <OpusSentinel />
        </CenterSection>

        <StartButton
          $active={startMenuOpen}
          onClick={toggleStartMenu}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          title="Opus Menu"
        >
          <OpusClusterSigil size={18} />
        </StartButton>

        {/* Quick Actions */}
        <QuickActions>
          <QuickActionButton
            onClick={() => processes.launch('docs')}
            $active={isProcessRunning('docs')}
            title="Documentation"
          >
            <OpusAppGlyph name="docs" size={16} />
          </QuickActionButton>
          <QuickActionButton
            onClick={() => processes.launch('receipts')}
            $active={isProcessRunning('receipts')}
            title="Receipts"
          >
            <OpusAppGlyph name="receipts" size={16} />
          </QuickActionButton>
        </QuickActions>

        <TaskbarDivider />

        <TaskbarApps>
          {windows.windows.map((win) => {
            const instance = processes.getInstanceByWindow(win.id);
            const definition = instance ? processes.getDefinition(instance.processId) : null;
            const isFocused = windows.focusedId === win.id;

            return (
              <TaskbarAppButton
                key={win.id}
                $active={isFocused}
                onClick={() => {
                  if (isFocused) {
                    windows.minimize(win.id);
                  } else {
                    windows.focus(win.id);
                  }
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <AppButtonIcon>
                  <OpusSigil name={(definition?.icon as import('@/components/icons/OpusAppGlyph').OpusIconName) ?? 'docs'} size={22} glyphSize={12} />
                </AppButtonIcon>
                <AppButtonTitle>{win.title}</AppButtonTitle>
              </TaskbarAppButton>
            );
          })}
        </TaskbarApps>

        <TaskbarDivider />

        {/* Pinned Apps */}
        <PinnedApps>
          {pinnedApps.map((app) => (
            <PinnedButton
              key={app.id}
              $active={isProcessRunning(app.processId)}
              onClick={() => handlePinnedClick(app.processId)}
              title={app.label}
            >
              <OpusAppGlyph name={app.icon} size={14} />
            </PinnedButton>
          ))}
        </PinnedApps>

        <TaskbarDivider />

        {/* Workspace Indicator */}
        <WorkspaceIndicator />

        <TaskbarDivider />

        <StatusIndicator>
          <StatusDot />
        </StatusIndicator>

        <Clock>{currentTime}</Clock>
      </TaskbarContainer>
    </DesktopContainer>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Page Component
// ═══════════════════════════════════════════════════════════════════════════

export default function HomePage() {
  const [mounted, setMounted] = useState(false);

  // Adapt process definitions for bb-ui
  const bbUIProcesses: BBUIProcessDefinition[] = useMemo(() => {
    return processDefinitions.map((def) => ({
      id: def.id,
      name: def.name,
      icon: def.icon,
      component: def.component,
      defaultSize: def.defaultSize,
      minSize: def.minSize,
      singleton: def.singleton,
    }));
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <DesktopOSProvider
      processes={bbUIProcesses}
      theme={opusTheme}
      enableSnapZones={true}
      enableWindowGroups={false}
      enableAnimations={true}
    >
      <DesktopExperience />
    </DesktopOSProvider>
  );
}
