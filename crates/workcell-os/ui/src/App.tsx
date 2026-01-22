/**
 * Workcell OS - Main Application
 *
 * Desktop environment for monitoring and interacting with AI agent activity.
 * Built with bb-ui desktop components using the Gold+Steel theme.
 */

import React, { useCallback, useMemo, useEffect, useState } from 'react';
import {
  DesktopOSProvider,
  Desktop,
  Taskbar,
  Window,
  useDesktopOS,
} from '@backbay/bb-ui/desktop';
import type { PartialDesktopOSTheme, WindowState } from '@backbay/bb-ui/desktop';
import { motion } from 'framer-motion';
import { Bot, Shield, Activity } from 'lucide-react';

import { processes, desktopIcons, pinnedApps, getInitialWindows } from './processes';
import { useWorkcellState, getAgentAccentHue, getAgentName } from './hooks/useWorkcellState';
import { reportWindowState } from './ipc';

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
      <div
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: statusColors[status] ?? '#888',
          boxShadow: status === 'running' ? `0 0 8px ${statusColors[status]}` : 'none',
        }}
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

  return (
    <div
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
      title={hasViolations ? `${violations} security violation(s)` : 'Aegis: Secure'}
    >
      <Shield size={16} />
      {hasViolations && (
        <div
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
        >
          {violations}
        </div>
      )}
    </div>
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
}

function TaskbarAppButton({ icon, title, isActive, isRunning, onClick }: TaskbarAppButtonProps) {
  return (
    <motion.button
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '6px 12px',
        height: '36px',
        background: isActive ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
        borderRadius: '2px',
        fontFamily: "'Cinzel', serif",
        fontSize: '11px',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: isActive ? '#d4a84b' : '#888',
        cursor: 'pointer',
        position: 'relative',
        border: 'none',
        outline: 'none',
      }}
      onClick={onClick}
      whileHover={{
        background: 'rgba(255, 255, 255, 0.05)',
        color: '#ccc',
      }}
      transition={{ duration: 0.15 }}
    >
      <span style={{ display: 'flex', alignItems: 'center' }}>{icon}</span>
      <span>{title}</span>
      {isRunning && (
        <span
          style={{
            position: 'absolute',
            bottom: '2px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: isActive ? '60%' : '4px',
            height: '2px',
            background: '#d4a84b',
            borderRadius: '1px',
            transition: 'width 0.15s ease',
          }}
        />
      )}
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
        windows.focus(runningInstance.windowId);
      } else {
        processManager.launch(appId);
      }
    },
    [processManager, windows]
  );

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
              />
            );
          })}
        </Taskbar.PinnedApps>

        <Taskbar.Divider />

        {/* Running apps (not pinned) */}
        <Taskbar.RunningApps>
          {taskbar.items
            .filter((item) => !pinnedApps.includes(item.appId))
            .map((item) => {
              const definition = processManager.getDefinition(item.appId);
              return (
                <TaskbarAppButton
                  key={item.id}
                  icon={definition?.icon}
                  title={item.title}
                  isActive={item.isActive}
                  isRunning={true}
                  onClick={() => windows.focus(item.id)}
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
        <Activity size={32} style={{ animation: 'spin 2s linear infinite' }} />
        <div>Connecting to workcell...</div>
        <style>{`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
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
