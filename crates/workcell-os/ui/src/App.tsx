/**
 * Workcell OS - Main Application
 *
 * Desktop environment for monitoring and interacting with AI agent activity.
 * Built with bb-ui desktop components using the Gold+Steel theme.
 *
 * Features:
 * - Keyboard shortcuts (Cmd+1-9 to switch windows)
 * - Window snapping (drag to edge)
 * - Minimize all / show desktop (Cmd+D)
 * - Polished taskbar hover states
 */

import React, { useCallback, useMemo, useEffect, useState, useRef } from 'react';
import {
  DesktopOSProvider,
  Desktop,
  Taskbar,
  Window,
  useDesktopOS,
} from '@backbay/bb-ui/desktop';
import type { PartialDesktopOSTheme, WindowState } from '@backbay/bb-ui/desktop';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Shield, Activity, Minimize2, Maximize2 } from 'lucide-react';

import { processes, desktopIcons, pinnedApps, getInitialWindows } from './processes';
import { useWorkcellState, getAgentAccentHue, getAgentName } from './hooks/useWorkcellState';
import { reportWindowState } from './ipc';
import { PermissionModal } from './components/PermissionModal';

// ═══════════════════════════════════════════════════════════════════════════
// Theme Configuration
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get theme with agent-specific accent color.
 */
function getAgentTheme(toolchain: string): PartialDesktopOSTheme {
  const hue = getAgentAccentHue(toolchain as any);

  return {
    id: 'workcell-os',
    name: 'Workcell OS',
    colors: {
      // Use agent-specific accent
      accent: `oklch(0.75 0.15 ${hue})`,
      accentMuted: `oklch(0.45 0.10 ${hue})`,
      accentGlow: `oklch(0.75 0.15 ${hue} / 0.2)`,
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Status Indicator Component
// ═══════════════════════════════════════════════════════════════════════════

function WorkcellStatus({ status, progress }: { status: string; progress?: number }) {
  const statusColors: Record<string, string> = {
    running: '#4cd964',
    completed: '#d4a84b',
    failed: '#e74c3c',
    idle: '#888',
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '4px 12px',
        background: 'rgba(255, 255, 255, 0.03)',
        borderRadius: '4px',
        fontSize: '11px',
        fontFamily: "'Rajdhani', sans-serif",
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
      }}
    >
      <motion.div
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: statusColors[status] ?? '#888',
          boxShadow: status === 'running' ? `0 0 8px ${statusColors[status]}` : 'none',
        }}
        animate={status === 'running' ? { scale: [1, 1.2, 1] } : {}}
        transition={{ duration: 1.5, repeat: Infinity }}
      />
      <span style={{ color: '#888' }}>{status}</span>
      {progress !== undefined && status === 'running' && (
        <span style={{ color: '#666' }}>{Math.round(progress * 100)}%</span>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Aegis Shield Indicator
// ═══════════════════════════════════════════════════════════════════════════

function AegisIndicator({ violations = 0 }: { violations?: number }) {
  const hasViolations = violations > 0;
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '28px',
        height: '28px',
        borderRadius: '4px',
        background: hasViolations ? 'rgba(231, 76, 60, 0.15)' : 'transparent',
        color: hasViolations ? '#e74c3c' : '#4cd964',
        cursor: 'pointer',
        position: 'relative',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      whileHover={{ scale: 1.05, background: 'rgba(255, 255, 255, 0.05)' }}
      title={hasViolations ? `${violations} security violation(s)` : 'Aegis: Secure'}
    >
      <Shield size={16} />
      {hasViolations && (
        <motion.div
          style={{
            position: 'absolute',
            top: '-2px',
            right: '-2px',
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            background: '#e74c3c',
            fontSize: '8px',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
          }}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
        >
          {violations}
        </motion.div>
      )}
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Agent Sigil (Start Button Icon)
// ═══════════════════════════════════════════════════════════════════════════

function AgentSigil({ toolchain }: { toolchain: string }) {
  const hue = getAgentAccentHue(toolchain as any);

  return (
    <div
      style={{
        width: '24px',
        height: '24px',
        borderRadius: '50%',
        background: `oklch(0.2 0.08 ${hue})`,
        border: `1.5px solid oklch(0.6 0.15 ${hue})`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Bot size={14} color={`oklch(0.7 0.15 ${hue})`} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Custom Taskbar Button (supports ReactNode icons)
// ═══════════════════════════════════════════════════════════════════════════

interface TaskbarAppButtonProps {
  icon: React.ReactNode;
  title: string;
  isActive?: boolean;
  isRunning?: boolean;
  onClick?: () => void;
  shortcutNumber?: number;
}

function TaskbarAppButton({ icon, title, isActive, isRunning, onClick, shortcutNumber }: TaskbarAppButtonProps) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.button
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '6px 12px',
        height: '36px',
        background: isActive ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
        borderRadius: '4px',
        fontFamily: "'Cinzel', serif",
        fontSize: '11px',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: isActive ? '#d4a84b' : '#888',
        cursor: 'pointer',
        position: 'relative',
        border: isHovered ? '1px solid rgba(212, 168, 75, 0.3)' : '1px solid transparent',
        outline: 'none',
        transition: 'border-color 0.15s ease',
      }}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      whileHover={{
        background: 'rgba(255, 255, 255, 0.05)',
        color: '#ccc',
      }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.1 }}
    >
      <motion.span
        style={{ display: 'flex', alignItems: 'center' }}
        animate={isHovered ? { scale: 1.1 } : { scale: 1 }}
        transition={{ duration: 0.15 }}
      >
        {icon}
      </motion.span>
      <span>{title}</span>
      {shortcutNumber && (
        <span
          style={{
            fontSize: '9px',
            color: '#555',
            opacity: isHovered ? 1 : 0,
            transition: 'opacity 0.15s ease',
            marginLeft: '4px',
          }}
        >
          {shortcutNumber}
        </span>
      )}
      {isRunning && (
        <motion.span
          style={{
            position: 'absolute',
            bottom: '2px',
            left: '50%',
            transform: 'translateX(-50%)',
            height: '2px',
            background: '#d4a84b',
            borderRadius: '1px',
          }}
          initial={{ width: '4px' }}
          animate={{ width: isActive ? '60%' : '4px' }}
          transition={{ duration: 0.2 }}
        />
      )}
    </motion.button>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Show Desktop Button
// ═══════════════════════════════════════════════════════════════════════════

interface ShowDesktopButtonProps {
  isDesktopMode: boolean;
  onClick: () => void;
}

function ShowDesktopButton({ isDesktopMode, onClick }: ShowDesktopButtonProps) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.button
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '28px',
        height: '28px',
        background: isDesktopMode ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
        border: '1px solid transparent',
        borderRadius: '4px',
        color: isDesktopMode ? '#d4a84b' : '#666',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
      }}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      whileHover={{
        background: 'rgba(255, 255, 255, 0.05)',
        borderColor: 'rgba(212, 168, 75, 0.3)',
      }}
      whileTap={{ scale: 0.95 }}
      title={isDesktopMode ? 'Show all windows (Cmd+D)' : 'Show desktop (Cmd+D)'}
    >
      {isDesktopMode ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
    </motion.button>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Window Manager Component (renders windows from process instances)
// ═══════════════════════════════════════════════════════════════════════════

function WindowManager() {
  const { windows, processes: processManager } = useDesktopOS();

  return (
    <>
      {windows.windows.map((window: WindowState) => {
        // Find the process instance for this window
        const instance = processManager.getInstanceByWindow(window.id);
        const definition = instance
          ? processManager.getDefinition(instance.processId)
          : null;

        if (!definition) {
          return null;
        }

        const Component = definition.component;

        return (
          <Window key={window.id} id={window.id}>
            <Component windowId={window.id} {...(instance?.args ?? {})} />
          </Window>
        );
      })}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Desktop App
// ═══════════════════════════════════════════════════════════════════════════

function DesktopApp() {
  const { windows, processes: processManager, taskbar } = useDesktopOS();
  const workcell = useWorkcellState();
  const [isDesktopMode, setIsDesktopMode] = useState(false);
  const savedWindowStates = useRef<Map<string, { isMinimized: boolean }>>(new Map());

  // Sync window state to Rust backend
  useEffect(() => {
    reportWindowState({
      windows: windows.windows.map((w) => ({
        id: w.id,
        x: w.position.x,
        y: w.position.y,
        width: w.size.width,
        height: w.size.height,
        focused: w.id === windows.focusedId,
        minimized: w.isMinimized,
        maximized: w.isMaximized,
      })),
      focusedWindowId: windows.focusedId,
    });
  }, [windows.windows, windows.focusedId]);

  // Handle icon activation (launch app)
  const handleIconActivate = useCallback(
    (iconId: string) => {
      processManager.launch(iconId);
    },
    [processManager]
  );

  // Handle taskbar button click (launch if not running, focus if running)
  const handleTaskbarClick = useCallback(
    (appId: string) => {
      // Check if already running
      const runningInstance = processManager.instances.find((i) => i.processId === appId);
      if (runningInstance) {
        // If minimized, restore it
        const windowState = windows.windows.find((w) => w.id === runningInstance.windowId);
        if (windowState?.isMinimized) {
          windows.restore(runningInstance.windowId);
        }
        windows.focus(runningInstance.windowId);
      } else {
        processManager.launch(appId);
      }
    },
    [processManager, windows]
  );

  // Toggle show desktop mode
  const handleShowDesktop = useCallback(() => {
    if (isDesktopMode) {
      // Restore all windows
      savedWindowStates.current.forEach((state, windowId) => {
        if (!state.isMinimized) {
          windows.restore(windowId);
        }
      });
      savedWindowStates.current.clear();
      setIsDesktopMode(false);
    } else {
      // Minimize all windows
      windows.windows.forEach((w) => {
        savedWindowStates.current.set(w.id, { isMinimized: w.isMinimized });
        if (!w.isMinimized) {
          windows.minimize(w.id);
        }
      });
      setIsDesktopMode(true);
    }
  }, [isDesktopMode, windows]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+D to show desktop
      if ((e.metaKey || e.ctrlKey) && e.key === 'd') {
        e.preventDefault();
        handleShowDesktop();
        return;
      }

      // Cmd+1-9 to switch windows
      if ((e.metaKey || e.ctrlKey) && e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        const index = parseInt(e.key, 10) - 1;

        // Get list of windows in taskbar order
        const allWindows = [
          ...pinnedApps.map((appId) => {
            const instance = processManager.instances.find((i) => i.processId === appId);
            return instance?.windowId;
          }),
          ...taskbar.items
            .filter((item) => !pinnedApps.includes(item.appId))
            .map((item) => item.id),
        ].filter(Boolean) as string[];

        if (index < allWindows.length) {
          const windowId = allWindows[index];
          const windowState = windows.windows.find((w) => w.id === windowId);
          if (windowState?.isMinimized) {
            windows.restore(windowId);
          }
          windows.focus(windowId);
          setIsDesktopMode(false);
        }
        return;
      }

      // Cmd+M to minimize current window
      if ((e.metaKey || e.ctrlKey) && e.key === 'm' && windows.focusedId) {
        e.preventDefault();
        windows.minimize(windows.focusedId);
        return;
      }

      // Cmd+W to close current window
      if ((e.metaKey || e.ctrlKey) && e.key === 'w' && windows.focusedId) {
        e.preventDefault();
        const instance = processManager.getInstanceByWindow(windows.focusedId);
        if (instance) {
          processManager.terminate(instance.id);
        }
        return;
      }

      // Cmd+` to cycle windows
      if ((e.metaKey || e.ctrlKey) && e.key === '`') {
        e.preventDefault();
        const nonMinimizedWindows = windows.windows.filter((w) => !w.isMinimized);
        if (nonMinimizedWindows.length > 1) {
          const currentIndex = nonMinimizedWindows.findIndex((w) => w.id === windows.focusedId);
          const nextIndex = (currentIndex + 1) % nonMinimizedWindows.length;
          windows.focus(nonMinimizedWindows[nextIndex].id);
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleShowDesktop, windows, processManager, taskbar.items]);

  // Get shortcut number for a pinned app
  const getShortcutNumber = useCallback((appId: string): number | undefined => {
    const index = pinnedApps.indexOf(appId);
    return index >= 0 && index < 9 ? index + 1 : undefined;
  }, []);

  return (
    <>
      {/* Desktop surface with icons */}
      <Desktop icons={desktopIcons} onIconActivate={handleIconActivate}>
        <WindowManager />
      </Desktop>

      {/* Taskbar */}
      <Taskbar showClock>
        <Taskbar.StartButton
          icon={<AgentSigil toolchain={workcell.toolchain} />}
          title={`${getAgentName(workcell.toolchain)} Workcell`}
        />
        <Taskbar.Divider />

        {/* Pinned apps */}
        <Taskbar.PinnedApps>
          {pinnedApps.map((appId) => {
            const definition = processManager.getDefinition(appId);
            if (!definition) return null;

            const runningInstance = processManager.instances.find((i) => i.processId === appId);
            const isActive = runningInstance && windows.focusedId === runningInstance.windowId;

            return (
              <TaskbarAppButton
                key={appId}
                icon={definition.icon}
                title={definition.name}
                isActive={isActive}
                isRunning={!!runningInstance}
                onClick={() => handleTaskbarClick(appId)}
                shortcutNumber={getShortcutNumber(appId)}
              />
            );
          })}
        </Taskbar.PinnedApps>

        <Taskbar.Divider />

        {/* Running apps (not pinned) */}
        <Taskbar.RunningApps>
          {taskbar.items
            .filter((item) => !pinnedApps.includes(item.appId))
            .map((item, index) => {
              const definition = processManager.getDefinition(item.appId);
              const shortcutNum = pinnedApps.length + index + 1;
              return (
                <TaskbarAppButton
                  key={item.id}
                  icon={definition?.icon}
                  title={item.title}
                  isActive={item.isActive}
                  isRunning={true}
                  onClick={() => {
                    const windowState = windows.windows.find((w) => w.id === item.id);
                    if (windowState?.isMinimized) {
                      windows.restore(item.id);
                    }
                    windows.focus(item.id);
                  }}
                  shortcutNumber={shortcutNum <= 9 ? shortcutNum : undefined}
                />
              );
            })}
        </Taskbar.RunningApps>

        {/* Center section with status */}
        <Taskbar.CenterSection>
          <WorkcellStatus status={workcell.status} progress={workcell.progress} />
        </Taskbar.CenterSection>

        {/* System tray */}
        <Taskbar.SystemTray>
          <ShowDesktopButton isDesktopMode={isDesktopMode} onClick={handleShowDesktop} />
          <AegisIndicator violations={0} />
          <Taskbar.Clock />
        </Taskbar.SystemTray>
      </Taskbar>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Root App with Provider
// ═══════════════════════════════════════════════════════════════════════════

export function App() {
  const [isReady, setIsReady] = useState(false);
  const workcell = useWorkcellState();

  // Theme based on agent
  const theme = useMemo(() => getAgentTheme(workcell.toolchain), [workcell.toolchain]);

  // Initial windows based on workcell state
  const initialWindowApps = useMemo(
    () => getInitialWindows(workcell.status),
    [workcell.status]
  );

  // Launch initial windows after mount
  useEffect(() => {
    if (!workcell.isLoading) {
      setIsReady(true);
    }
  }, [workcell.isLoading]);

  if (workcell.isLoading) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#010100',
          color: '#d4a84b',
          fontFamily: "'Cinzel', serif",
          gap: '16px',
        }}
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
        >
          <Activity size={32} />
        </motion.div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          Connecting to workcell...
        </motion.div>
      </div>
    );
  }

  return (
    <DesktopOSProvider
      processes={processes}
      initialPinnedApps={pinnedApps}
      theme={theme}
      enableSnapZones
      enableWindowGroups
      enableAnimations
    >
      <DesktopApp />
      {/* Auto-launch initial windows */}
      {isReady && <InitialWindowLauncher apps={initialWindowApps} />}
      {/* Permission escalation modal - overlays everything */}
      <PermissionModal />
    </DesktopOSProvider>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Initial Window Launcher (launches windows on first render)
// ═══════════════════════════════════════════════════════════════════════════

function InitialWindowLauncher({ apps }: { apps: string[] }) {
  const { processes: processManager } = useDesktopOS();
  const [launched, setLaunched] = useState(false);

  useEffect(() => {
    if (!launched) {
      // Stagger window launches for visual effect
      apps.forEach((appId, index) => {
        setTimeout(() => {
          processManager.launch(appId);
        }, index * 100);
      });
      setLaunched(true);
    }
  }, [apps, processManager, launched]);

  return null;
}
