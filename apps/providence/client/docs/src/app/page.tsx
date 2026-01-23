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

// Arsenal Theme - National Armory aesthetic
const CLUSTER = {
  id: 'providence',
  name: 'Providence',
  tagline: 'National armory for autonomous industry',
  latinMotto: 'INDUSTRIA ET FORTITUDO',
  accentColor: '#c9a066',       // Muted brass
  signalColor: '#c45c5c',       // Warning red
  inspectionColor: '#d4d8e0',   // Cold white
  accentRgb: '201, 160, 102',
};

const providenceTheme = {
  colors: {
    accent: CLUSTER.accentColor,
    accentGlow: `rgba(${CLUSTER.accentRgb}, 0.2)`,
    signal: CLUSTER.signalColor,
    desktopBg: '#08090b',
    windowBg: 'rgba(20, 23, 28, 0.95)',
    windowBorder: '#323840',
    taskbarBg: 'rgba(20, 23, 28, 0.92)',
    textBase: '#b8bcc8',
    textMuted: '#4a5060',
    textBright: '#f0ede8',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// Keyframes
// ═══════════════════════════════════════════════════════════════════════════

const arsenalGlow = keyframes`
  0%, 100% { box-shadow: 0 0 12px rgba(201, 160, 102, 0.25); }
  50% { box-shadow: 0 0 20px rgba(201, 160, 102, 0.4), 0 0 30px rgba(196, 92, 92, 0.15); }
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
  background: ${({ $selected }) => ($selected ? 'rgba(201, 160, 102, 0.12)' : 'transparent')};
  border: 1px solid ${({ $selected }) => ($selected ? 'var(--accent)' : 'transparent')};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(201, 160, 102, 0.08);
  }
`;

const IconSymbol = styled.span`
  font-size: 32px;
  color: var(--accent);
  text-shadow: 0 0 15px var(--accent-glow);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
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
  background: rgba(20, 23, 28, 0.94);
  backdrop-filter: blur(12px);
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  padding: 0 12px;
  gap: 8px;
  z-index: 9000;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent,
      var(--accent-dim) 20%,
      var(--accent) 50%,
      var(--accent-dim) 80%,
      transparent
    );
    opacity: 0.25;
  }
`;

const StartButton = styled(motion.button)`
  width: 42px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 2px;
  cursor: pointer;
  font-size: 18px;
  color: var(--accent);
  transition: all 0.15s ease;
  animation: ${arsenalGlow} 5s ease-in-out infinite;

  &:hover {
    background: rgba(201, 160, 102, 0.12);
    border-color: var(--border-subtle);
  }
`;

const TaskbarDivider = styled.div`
  width: 1px;
  height: 28px;
  background: linear-gradient(
    180deg,
    transparent,
    var(--border-mid),
    transparent
  );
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
  background: ${({ $active }) => ($active ? 'rgba(201, 160, 102, 0.15)' : 'transparent')};
  border: 1px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(201, 160, 102, 0.1);
  }
`;

const AppButtonIcon = styled.span`
  font-size: 14px;
  color: var(--accent);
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
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 10px var(--accent-glow);
    animation: pulse 2s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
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
  border-radius: 3px;
  overflow: hidden;
  box-shadow: ${({ $focused }) =>
    $focused
      ? '0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(201, 160, 102, 0.15), 0 0 40px rgba(201, 160, 102, 0.08)'
      : '0 4px 16px rgba(0, 0, 0, 0.35)'
  };

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent,
      var(--accent-dim) 20%,
      var(--accent) 50%,
      var(--accent-dim) 80%,
      transparent
    );
    opacity: ${({ $focused }) => ($focused ? 0.7 : 0.25)};
    z-index: 1;
  }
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
  font-style: italic;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const WindowControls = styled.div`
  display: flex;
  gap: 8px;
`;

const WindowButton = styled.button<{ $variant?: 'close' | 'minimize' | 'maximize' }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  transition: opacity 0.15s ease;
  background: ${({ $variant }) =>
    $variant === 'close' ? 'var(--signal)' :
    $variant === 'minimize' ? 'var(--border-mid)' :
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
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.98 }}
            >
              <IconSymbol>{icon.icon}</IconSymbol>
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
                  <WindowTitle>
                    <span style={{ fontSize: '12px', color: 'var(--accent)' }}>{definition?.icon ?? '★'}</span>
                    {win.title}
                  </WindowTitle>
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
          title="Providence"
        >
          ★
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
                <AppButtonIcon>{definition?.icon ?? '★'}</AppButtonIcon>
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
      theme={providenceTheme}
      enableSnapZones={true}
      enableWindowGroups={false}
      enableAnimations={true}
    >
      <DesktopExperience />
    </DesktopOSProvider>
  );
}
