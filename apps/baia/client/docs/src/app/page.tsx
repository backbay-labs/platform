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
import { processDefinitions, desktopIcons, pinnedApps } from '@/state/processRegistry';

// ═══════════════════════════════════════════════════════════════════════════
// Baia Cluster Configuration
// ═══════════════════════════════════════════════════════════════════════════

const CLUSTER = {
  id: 'baia',
  name: 'Baia',
  tagline: 'Where imagination renders',
  latinMotto: 'ARS EX MACHINA',
  accentColor: '#D4AF37',
  accentRgb: '212, 175, 55',
};

const baiaTheme = {
  colors: {
    accent: CLUSTER.accentColor,
    accentGlow: `rgba(${CLUSTER.accentRgb}, 0.2)`,
    desktopBg: '#050404',
    windowBg: 'rgba(20, 18, 16, 0.96)',
    windowBorder: '#27231f',
    taskbarBg: 'rgba(20, 18, 16, 0.92)',
    textBase: '#cec5b8',
    textMuted: '#5c554d',
    textBright: '#faf6f0',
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
  padding: 28px;
  padding-bottom: calc(28px + 56px);
`;

const IconGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, 92px);
  grid-auto-rows: 104px;
  gap: 14px;
  padding: 10px;
  align-content: start;
`;

const DesktopIconWrapper = styled(motion.button)<{ $selected?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  padding: 10px;
  background: ${({ $selected }) => ($selected ? 'var(--accent-glow)' : 'transparent')};
  border: 1px solid ${({ $selected }) => ($selected ? 'var(--accent)' : 'transparent')};
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 175, 55, 0.08);
  }
`;

const IconEmoji = styled.span`
  font-size: 38px;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.4));
`;

const IconLabel = styled.span`
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--text-base);
  text-align: center;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
  word-break: break-word;
  max-width: 84px;
`;

const TaskbarContainer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 56px;
  background: rgba(20, 18, 16, 0.94);
  backdrop-filter: blur(20px);
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  padding: 0 14px;
  gap: 10px;
  z-index: 9000;
`;

const StartButton = styled(motion.button)`
  width: 44px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  font-size: 24px;
  transition: all 0.2s ease;
  filter: drop-shadow(0 2px 8px rgba(212, 175, 55, 0.2));

  &:hover {
    background: var(--accent-glow);
    border-color: var(--border-subtle);
  }
`;

const TaskbarDivider = styled.div`
  width: 1px;
  height: 30px;
  background: linear-gradient(180deg, transparent, var(--border-mid), transparent);
  margin: 0 6px;
`;

const TaskbarApps = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`;

const TaskbarAppButton = styled(motion.button)<{ $active?: boolean }>`
  height: 40px;
  min-width: 150px;
  max-width: 190px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'rgba(212, 175, 55, 0.3)' : 'transparent')};
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 175, 55, 0.1);
  }
`;

const AppButtonIcon = styled.span`
  font-size: 17px;
`;

const AppButtonTitle = styled.span`
  font-family: var(--font-body);
  font-size: 12px;
  color: var(--text-base);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Clock = styled.div`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-dim);
  padding: 0 14px;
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
  border-radius: 8px;
  overflow: hidden;
  box-shadow: ${({ $focused }) =>
    $focused
      ? '0 10px 40px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(212, 175, 55, 0.15)'
      : '0 6px 24px rgba(0, 0, 0, 0.35)'
  };
`;

const WindowTitlebar = styled.div`
  height: 38px;
  display: flex;
  align-items: center;
  padding: 0 14px;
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
  font-style: italic;
  color: var(--text-bright);
`;

const WindowControls = styled.div`
  display: flex;
  gap: 9px;
`;

const WindowButton = styled.button<{ $variant?: 'close' | 'minimize' | 'maximize' }>`
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  transition: opacity 0.2s ease;
  background: ${({ $variant }) =>
    $variant === 'close' ? '#e85c4a' :
    $variant === 'minimize' ? '#d4af37' :
    '#5cb85c'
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
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: index * 0.06 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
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
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: win.position.x,
                  y: win.position.y,
                  width: win.size.width,
                  height: win.size.height,
                  zIndex: isFocused ? 200 : 100,
                }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18 }}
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
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          title="Baia"
        >
          ✦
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
                <AppButtonIcon>{definition?.icon ?? '◇'}</AppButtonIcon>
                <AppButtonTitle>{win.title}</AppButtonTitle>
              </TaskbarAppButton>
            );
          })}
        </TaskbarApps>

        <TaskbarDivider />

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
      theme={baiaTheme}
      enableSnapZones={true}
      enableWindowGroups={false}
      enableAnimations={true}
    >
      <DesktopExperience />
    </DesktopOSProvider>
  );
}
