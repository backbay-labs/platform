'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import {
  DesktopOSProvider,
  useDesktopOS,
  type ProcessDefinition as BBUIProcessDefinition,
} from '@backbay/bb-ui/desktop';
import { Wallpaper } from '@/components/desktop/Wallpaper';
import { processDefinitions, desktopIcons, pinnedApps } from '@/state/processRegistry';

// ═══════════════════════════════════════════════════════════════════════════
// Theme Configuration
// ═══════════════════════════════════════════════════════════════════════════

const CLUSTER = {
  id: 'kdot',
  name: 'KDoT',
  tagline: 'Kernel Design of Thought',
  latinMotto: 'MENS * MACHINA * DEUS',
  accentColor: '#00D4AA',
  accentRgb: '0, 212, 170',
};

const kdotTheme = {
  colors: {
    accent: CLUSTER.accentColor,
    accentGlow: `rgba(${CLUSTER.accentRgb}, 0.25)`,
    desktopBg: '#010403',
    windowBg: 'rgba(4, 8, 7, 0.95)',
    windowBorder: '#152220',
    taskbarBg: 'rgba(4, 8, 7, 0.92)',
    textBase: '#a8ccc4',
    textMuted: '#3d5751',
    textBright: '#e0f5f0',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// Keyframes
// ═══════════════════════════════════════════════════════════════════════════

const pulseGlow = keyframes`
  0%, 100% { box-shadow: 0 0 8px rgba(0, 212, 170, 0.3); }
  50% { box-shadow: 0 0 16px rgba(0, 212, 170, 0.5); }
`;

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
  padding-bottom: calc(24px + 52px);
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
  background: ${({ $selected }) => ($selected ? 'rgba(0, 212, 170, 0.15)' : 'transparent')};
  border: 1px solid ${({ $selected }) => ($selected ? 'var(--accent)' : 'transparent')};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(0, 212, 170, 0.1);
  }
`;

const IconEmoji = styled.span`
  font-family: var(--font-mono);
  font-size: 24px;
  font-weight: 700;
  color: var(--accent);
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  text-shadow: 0 0 12px var(--accent-glow);
`;

const IconLabel = styled.span`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-base);
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
  word-break: break-word;
  max-width: 80px;
  letter-spacing: 0.02em;
`;

const TaskbarContainer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 52px;
  background: rgba(4, 8, 7, 0.94);
  backdrop-filter: blur(16px);
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  padding: 0 12px;
  gap: 8px;
  z-index: 9000;
`;

const StartButton = styled(motion.button)`
  width: 42px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 700;
  color: var(--accent);
  transition: all 0.15s ease;

  &:hover {
    background: rgba(0, 212, 170, 0.15);
    border-color: var(--accent);
    animation: ${pulseGlow} 1.5s ease-in-out infinite;
  }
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
  background: ${({ $active }) => ($active ? 'rgba(0, 212, 170, 0.2)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(0, 212, 170, 0.15);
  }
`;

const AppButtonIcon = styled.span`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--accent);
  font-weight: 600;
`;

const AppButtonTitle = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-base);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Clock = styled.div`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-dim);
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const StatusDot = styled.span`
  width: 6px;
  height: 6px;
  background: var(--matrix);
  border-radius: 50%;
  box-shadow: 0 0 8px rgba(0, 255, 136, 0.6);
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
  border-radius: 2px;
  overflow: hidden;
  box-shadow: ${({ $focused }) =>
    $focused
      ? '0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 212, 170, 0.3), 0 0 40px rgba(0, 212, 170, 0.1)'
      : '0 4px 16px rgba(0, 0, 0, 0.4)'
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
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-bright);
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '>';
    color: var(--accent);
    font-weight: 600;
  }
`;

const WindowControls = styled.div`
  display: flex;
  gap: 6px;
`;

const WindowButton = styled.button<{ $variant?: 'close' | 'minimize' | 'maximize' }>`
  width: 12px;
  height: 12px;
  border-radius: 2px;
  border: 1px solid ${({ $variant }) =>
    $variant === 'close' ? '#ff5f57' :
    $variant === 'minimize' ? '#febc2e' :
    '#28c840'
  };
  background: ${({ $variant }) =>
    $variant === 'close' ? 'rgba(255, 95, 87, 0.3)' :
    $variant === 'minimize' ? 'rgba(254, 188, 46, 0.3)' :
    'rgba(40, 200, 64, 0.3)'
  };
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ $variant }) =>
      $variant === 'close' ? '#ff5f57' :
      $variant === 'minimize' ? '#febc2e' :
      '#28c840'
    };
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

  // Update clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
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
      processes.launch(icon.processId);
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
              <IconEmoji>{icon.icon}</IconEmoji>
              <IconLabel>{icon.label}</IconLabel>
            </DesktopIconWrapper>
          ))}
        </IconGrid>
      </DesktopArea>

      {/* Windows */}
      <WindowsContainer>
        <AnimatePresence>
          {windows.windows.map((win) => {
            const instance = processes.getInstanceByWindow(win.id);
            const definition = instance ? processes.getDefinition(instance.processId) : null;

            if (!definition) return null;

            const Component = definition.component;
            const isFocused = windows.focusedId === win.id;

            return (
              <WindowFrame
                key={win.id}
                $focused={isFocused}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: win.position.x,
                  y: win.position.y,
                  width: win.size.width,
                  height: win.size.height,
                  zIndex: isFocused ? 200 : 100,
                }}
                exit={{ opacity: 0, scale: 0.95 }}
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
                  <Component windowId={win.id} />
                </WindowContent>
              </WindowFrame>
            );
          })}
        </AnimatePresence>
      </WindowsContainer>

      {/* Taskbar */}
      <TaskbarContainer>
        <StartButton
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          title="KDoT"
        >
          {'>'}
        </StartButton>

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
                onClick={() => windows.focus(win.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <AppButtonIcon>{definition?.icon ?? '>'}</AppButtonIcon>
                <AppButtonTitle>{win.title}</AppButtonTitle>
              </TaskbarAppButton>
            );
          })}
        </TaskbarApps>

        <TaskbarDivider />

        <Clock>
          <StatusDot />
          {currentTime}
        </Clock>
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
      theme={kdotTheme}
      enableSnapZones={true}
      enableWindowGroups={false}
      enableAnimations={true}
    >
      <DesktopExperience />
    </DesktopOSProvider>
  );
}
