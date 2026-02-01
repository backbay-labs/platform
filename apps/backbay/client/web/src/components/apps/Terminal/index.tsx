'use client';

import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import styled from 'styled-components';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { useIsWindowFocused } from '@/state/windowStore';
import { AppControlStrip } from '@/components/shared/AppControlStrip';
import { useTerminalStore, useActiveSession, useSessionIds, useWorkcells, useClipboardFeedback, useIsRecoveringSessions } from '@/state/terminalStore';
import { useIndustryStore, useIndustries, useTemplates } from '@/state/industryStore';
import { SessionTabs } from './SessionTabs';
import { WorkcellSelector } from './WorkcellSelector';
import { HypersendToolbar } from './HypersendToolbar';
import { SplitPane } from './SplitPane';
import type { Industry as IndustryType, Workcell as IndustryWorkcell } from './IndustryGraph/types';
import '@xterm/xterm/css/xterm.css';

// Dynamic import for Three.js HUD (avoid SSR issues)
const TerminalHUD = dynamic(
  () => import('./IndustryGraph/TerminalHUD').then(mod => ({ default: mod.TerminalHUD })),
  { ssr: false }
);

// Layout modes
type LayoutMode = 'hud-only' | 'terminal-only' | 'split';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.mono};
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  padding: 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
  height: 40px;
`;

const ToolbarSection = styled.div<{ $flex?: number }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  height: 100%;
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex: ${({ $flex }) => $flex || 'none'};

  &:last-child {
    border-right: none;
  }
`;

const SectionLabel = styled.span`
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textDim};
  margin-right: 4px;
`;

const TerminalContainer = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;

  .xterm {
    height: 100%;
    padding: 8px;
  }

  .xterm-viewport::-webkit-scrollbar {
    width: 6px;
  }

  .xterm-viewport::-webkit-scrollbar-track {
    background: transparent;
  }

  .xterm-viewport::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
  }
`;

const HUDContainer = styled.div`
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
`;

const MainContent = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
`;

const LayoutToggle = styled.div`
  display: flex;
  gap: 2px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: 4px;
  padding: 2px;
`;

const LayoutButton = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 3px;
  background: ${({ $active, theme }) => ($active ? theme.colors.gold : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.colors.bgVoid : theme.colors.textDim)};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    background: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.bgRaised)};
    color: ${({ $active, theme }) => ($active ? theme.colors.bgVoid : theme.colors.textBase)};
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

const ShortcutHint = styled.span`
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  margin-left: 8px;
  opacity: 0.7;

  kbd {
    display: inline-block;
    padding: 1px 4px;
    background: ${({ theme }) => theme.colors.bgSurface};
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 2px;
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 9px;
    margin: 0 2px;
  }
`;

const ClipboardFeedbackToast = styled.div<{ $type: 'copy' | 'paste' }>`
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 8px 12px;
  background: ${({ theme, $type }) =>
    $type === 'copy' ? theme.colors.steel : theme.colors.gold};
  color: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  z-index: 100;
  pointer-events: none;
  animation: fadeInOut 2s ease-in-out;
  display: flex;
  align-items: center;
  gap: 6px;

  @keyframes fadeInOut {
    0% { opacity: 0; transform: translateY(-10px); }
    10% { opacity: 1; transform: translateY(0); }
    80% { opacity: 1; }
    100% { opacity: 0; transform: translateY(-5px); }
  }
`;

const RecoveringOverlay = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: ${({ theme }) => theme.colors.bgVoid}ee;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const RecoveringSpinner = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '';
    width: 16px;
    height: 16px;
    border: 2px solid ${({ theme }) => theme.colors.borderMid};
    border-top-color: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;

interface TerminalProps {
  id: string;
}

export function Terminal({ id }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [splitPercent, setSplitPercent] = useState(35);

  // Get window focus state for AppControlStrip
  const isFocused = useIsWindowFocused(id);

  const activeSession = useActiveSession();
  const sessionIds = useSessionIds();
  const workcells = useWorkcells();
  const industries = useIndustries();
  const templates = useTemplates();
  const clipboardFeedback = useClipboardFeedback();
  const isRecoveringSessions = useIsRecoveringSessions();

  // Refs to avoid stale closures in callbacks
  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;

  const {
    fetchWorkcells,
    createSession,
    writeToSession,
    resizeSession,
    setActiveSession,
    killSession,
    recoverSessions,
    showCopyFeedback,
    showPasteFeedback,
  } = useTerminalStore();

  const {
    fetchIndustries,
    fetchTemplates,
    createIndustry,
    executeAction,
  } = useIndustryStore();

  // Fetch workcells and industries on mount
  useEffect(() => {
    fetchWorkcells();
    fetchIndustries();
    fetchTemplates();
  }, [fetchWorkcells, fetchIndustries, fetchTemplates]);

  // Recover sessions on mount
  useEffect(() => {
    recoverSessions();
  }, [recoverSessions]);

  // Refetch industries periodically to get status updates
  // Uses visibility API to pause when tab is hidden
  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null;
    const POLL_INTERVAL = 30000; // 30 seconds when visible

    const startPolling = () => {
      if (intervalId) clearInterval(intervalId);
      intervalId = setInterval(() => {
        fetchIndustries();
      }, POLL_INTERVAL);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        fetchIndustries(); // Refresh immediately when tab becomes visible
        startPolling();
      }
    };

    // Start polling if tab is visible
    if (!document.hidden) {
      startPolling();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchIndustries]);

  // Initialize xterm
  useEffect(() => {
    if (!terminalRef.current || xtermRef.current) return;

    const xterm = new XTerm({
      theme: {
        background: '#010100',      // bgVoid
        foreground: '#cccccc',      // textBase
        cursor: '#d4a84b',          // gold
        cursorAccent: '#010100',
        selectionBackground: '#4a6fa544',  // steel with alpha
        selectionForeground: '#ffffff',
        black: '#1a1a1a',
        red: '#c44',
        green: '#4a6fa5',           // steel
        yellow: '#d4a84b',          // gold
        blue: '#4a6fa5',            // steel
        magenta: '#a67c35',         // goldDim
        cyan: '#6b8cbe',            // steelBright
        white: '#cccccc',           // textBase
        brightBlack: '#555555',
        brightRed: '#ff6b6b',
        brightGreen: '#6b8cbe',
        brightYellow: '#ffd700',
        brightBlue: '#6b8cbe',
        brightMagenta: '#d4a84b',
        brightCyan: '#87ceeb',
        brightWhite: '#ffffff',
      },
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 13,
      lineHeight: 1.4,
      cursorBlink: true,
      cursorStyle: 'bar',
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    xterm.loadAddon(fitAddon);

    xterm.open(terminalRef.current);
    fitAddon.fit();

    xtermRef.current = xterm;
    fitAddonRef.current = fitAddon;
    setIsInitialized(true);

    // Handle resize - use ref to get latest activeSession to avoid stale closure
    const resizeObserver = new ResizeObserver(() => {
      if (fitAddonRef.current) {
        fitAddonRef.current.fit();
        const session = activeSessionRef.current;
        if (session && xtermRef.current) {
          const { cols, rows } = xtermRef.current;
          useTerminalStore.getState().resizeSession(session.session.id, cols, rows);
        }
      }
    });

    resizeObserver.observe(terminalRef.current);

    return () => {
      resizeObserver.disconnect();
      xterm.dispose();
      xtermRef.current = null;
      fitAddonRef.current = null;
    };
  }, []);

  // Handle input from xterm
  useEffect(() => {
    if (!xtermRef.current || !activeSession) return;

    const disposable = xtermRef.current.onData((data) => {
      writeToSession(activeSession.session.id, data);
    });

    return () => {
      disposable.dispose();
    };
  }, [activeSession, writeToSession]);

  // Write output to xterm
  useEffect(() => {
    if (!xtermRef.current || !activeSession) return;

    // Clear terminal and write history
    xtermRef.current.clear();
    if (activeSession.history) {
      xtermRef.current.write(activeSession.history);
    }
  }, [activeSession?.session.id]);

  // Subscribe to history updates
  const lastHistoryLengthRef = useRef(0);
  useEffect(() => {
    if (!xtermRef.current || !activeSession) return;

    const historyLength = activeSession.history.length;
    if (historyLength > lastHistoryLengthRef.current) {
      const newData = activeSession.history.slice(lastHistoryLengthRef.current);
      xtermRef.current.write(newData);
    }
    lastHistoryLengthRef.current = historyLength;
  }, [activeSession?.history]);

  // Fit terminal when session changes
  useEffect(() => {
    if (fitAddonRef.current && activeSession) {
      setTimeout(() => {
        fitAddonRef.current?.fit();
        if (xtermRef.current) {
          const { cols, rows } = xtermRef.current;
          resizeSession(activeSession.session.id, cols, rows);
        }
      }, 0);
    }
  }, [activeSession?.session.id, resizeSession]);

  // Create new session handler
  const handleCreateSession = useCallback(async (workcellId?: string) => {
    await createSession(workcellId);
    // Focus the terminal after creating
    xtermRef.current?.focus();
  }, [createSession]);

  // Handle terminal container click to focus
  const handleContainerClick = useCallback(() => {
    xtermRef.current?.focus();
  }, []);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+Shift+S for Hypersend
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 's') {
        e.preventDefault();
        if (activeSession) {
          useTerminalStore.getState().hypersend(activeSession.session.id, {
            destination: 'claude',
          });
        }
      }

      // Cmd+D for split (create new terminal pane)
      if ((e.metaKey || e.ctrlKey) && e.key === 'd') {
        e.preventDefault();
        handleCreateSession();
      }

      // Cmd+W for close current pane
      if ((e.metaKey || e.ctrlKey) && e.key === 'w') {
        e.preventDefault();
        if (activeSession) {
          killSession(activeSession.session.id);
        }
      }

      // Cmd+\ for toggle HUD panel
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setHudCollapsed(prev => !prev);
      }

      // Cmd+1/2/3 for layout modes
      if ((e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        setLayoutMode('hud-only');
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '2') {
        e.preventDefault();
        setLayoutMode('split');
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '3') {
        e.preventDefault();
        setLayoutMode('terminal-only');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSession, handleCreateSession, killSession]);

  // Handle copy/paste with visual feedback (scoped to terminal)
  useEffect(() => {
    const container = terminalRef.current;
    if (!container) return;

    const handleCopy = (_e: ClipboardEvent) => {
      // Only show feedback if terminal has a selection
      const selection = xtermRef.current?.getSelection();
      if (selection) {
        showCopyFeedback(selection);
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      // Only show feedback if terminal is active
      if (!activeSession) return;
      const text = e.clipboardData?.getData('text');
      if (text) {
        showPasteFeedback(text);
      }
    };

    container.addEventListener('copy', handleCopy);
    container.addEventListener('paste', handlePaste);

    return () => {
      container.removeEventListener('copy', handleCopy);
      container.removeEventListener('paste', handlePaste);
    };
  }, [activeSession, showCopyFeedback, showPasteFeedback]);

  // Focus terminal when switching sessions (focus management)
  const activeSessionId = activeSession?.session.id ?? null;
  useEffect(() => {
    if (activeSessionId && layoutMode !== 'hud-only') {
      // Slight delay to ensure DOM is ready
      const timer = setTimeout(() => {
        xtermRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [activeSessionId, layoutMode]);

  // Focus terminal when window gains focus
  useEffect(() => {
    if (isFocused && activeSession && layoutMode !== 'hud-only') {
      xtermRef.current?.focus();
    }
  }, [isFocused, activeSession, layoutMode]);

  const hasActiveSessions = sessionIds.length > 0;

  // Convert workcells to industry graph format
  const graphWorkcells: IndustryWorkcell[] = useMemo(() => {
    return workcells.map(wc => ({
      id: wc.id,
      path: wc.path || '',
      branch: wc.branch,
      // Map workcell status - the store and graph types are compatible
      status: (wc.status === 'idle' || wc.status === 'active' || wc.status === 'locked')
        ? wc.status
        : 'idle',
    }));
  }, [workcells]);

  // Map API industry status to graph status
  // API has: active | idle | deploying | stopped | error
  // Graph expects: active | idle | deploying | error
  const mapIndustryStatus = (status: string): 'active' | 'idle' | 'deploying' | 'error' => {
    switch (status) {
      case 'active': return 'active';
      case 'deploying': return 'deploying';
      case 'error': return 'error';
      case 'stopped': return 'idle'; // Map stopped to idle for visualization
      case 'idle':
      default: return 'idle';
    }
  };

  // Convert industries from store to graph format
  const graphIndustries: IndustryType[] = useMemo(() => {
    return industries.map(ind => ({
      id: ind.id,
      name: ind.name,
      type: ind.type as IndustryType['type'],
      status: mapIndustryStatus(ind.status),
      description: ind.description,
      endpoint: ind.endpoint,
      createdAt: ind.createdAt,
      connectedWorkcells: ind.workcellId ? [ind.workcellId] : undefined,
    }));
  }, [industries]);

  // Handle HUD node double-click to open terminal
  const handleOpenTerminal = useCallback((nodeId: string, category: string) => {
    if (category === 'workcell') {
      handleCreateSession(nodeId);
    } else if (category === 'industry') {
      // If it's an existing session/industry, switch to it
      setActiveSession(nodeId);
    } else {
      // System node or other - create new session
      handleCreateSession();
    }
  }, [handleCreateSession, setActiveSession]);

  // Handler for creating new industry
  const handleCreateIndustry = useCallback(async () => {
    // Create a new kernel industry by default (can be extended with a modal)
    const newIndustry = await createIndustry({
      name: `Industry ${industries.length + 1}`,
      type: 'kernel',
      description: 'New industry',
      autoStart: true,
    });
    if (newIndustry) {
      // Optionally create a terminal session for the new industry
      handleCreateSession();
    }
  }, [createIndustry, industries.length, handleCreateSession]);

  // HUD component (memoized)
  const hudContent = useMemo(() => (
    <TerminalHUD
      industries={graphIndustries}
      workcells={graphWorkcells}
      onCreateIndustry={handleCreateIndustry}
      onOpenTerminal={handleOpenTerminal}
    />
  ), [graphIndustries, graphWorkcells, handleCreateIndustry, handleOpenTerminal]);

  // Terminal content component
  const terminalContent = (
    <TerminalContainer ref={terminalRef} onClick={handleContainerClick} />
  );

  // Render content based on layout mode
  const renderContent = () => {
    // If no sessions, always show HUD
    if (!hasActiveSessions) {
      return (
        <HUDContainer>
          {hudContent}
        </HUDContainer>
      );
    }

    switch (layoutMode) {
      case 'hud-only':
        return (
          <HUDContainer>
            {hudContent}
          </HUDContainer>
        );
      case 'terminal-only':
        return terminalContent;
      case 'split':
      default:
        return (
          <SplitPane
            direction="horizontal"
            first={hudContent}
            second={terminalContent}
            initialSplit={splitPercent}
            minPaneSize={200}
            onSplitChange={setSplitPercent}
            collapsible
            collapsed={hudCollapsed}
            onCollapsedChange={setHudCollapsed}
          />
        );
    }
  };

  return (
    <Container>
      <AppControlStrip
        windowId={id}
        glyph="⌘"
        connectionStatus={hasActiveSessions ? 'live' : 'offline'}
        isFocused={isFocused}
      />
      <Toolbar>
        <ToolbarSection>
          <LayoutToggle>
            <LayoutButton
              $active={layoutMode === 'hud-only'}
              onClick={() => setLayoutMode('hud-only')}
              title="HUD only (⌘1)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </LayoutButton>
            <LayoutButton
              $active={layoutMode === 'split'}
              onClick={() => setLayoutMode('split')}
              title="Split view (⌘2)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <line x1="12" y1="3" x2="12" y2="21" />
              </svg>
            </LayoutButton>
            <LayoutButton
              $active={layoutMode === 'terminal-only'}
              onClick={() => setLayoutMode('terminal-only')}
              title="Terminal only (⌘3)"
              disabled={!hasActiveSessions}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <polyline points="9,10 12,13 9,16" />
              </svg>
            </LayoutButton>
          </LayoutToggle>
        </ToolbarSection>
        <ToolbarSection $flex={1}>
          <SectionLabel>Industries</SectionLabel>
          <SessionTabs />
        </ToolbarSection>
        <ToolbarSection>
          <SectionLabel>Workcells</SectionLabel>
          <WorkcellSelector
            workcells={workcells}
            onSelect={handleCreateSession}
          />
        </ToolbarSection>
        <ToolbarSection>
          <HypersendToolbar sessionId={activeSession?.session.id} />
          <ShortcutHint>
            <kbd>⌘D</kbd> split
            <kbd>⌘W</kbd> close
          </ShortcutHint>
        </ToolbarSection>
      </Toolbar>

      <MainContent>
        {renderContent()}

        {/* Clipboard feedback toast */}
        {clipboardFeedback && (
          <ClipboardFeedbackToast $type={clipboardFeedback.type}>
            {clipboardFeedback.type === 'copy' ? '📋 Copied' : '📥 Pasted'}
            <span style={{ opacity: 0.8, fontWeight: 400 }}>
              {clipboardFeedback.text}
            </span>
          </ClipboardFeedbackToast>
        )}

        {/* Session recovery overlay */}
        {isRecoveringSessions && (
          <RecoveringOverlay>
            <RecoveringSpinner>
              Restoring sessions...
            </RecoveringSpinner>
          </RecoveringOverlay>
        )}
      </MainContent>
    </Container>
  );
}
