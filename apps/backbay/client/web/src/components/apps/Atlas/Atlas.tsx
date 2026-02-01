'use client';

import { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import styled from 'styled-components';
import { DndContext, type DragEndEvent } from '@dnd-kit/core';
import { useIsWindowFocused } from '@/state/windowStore';
import { AppControlStrip } from '@/components/shared/AppControlStrip';
import { useAtlasLayout, useAtlasCommands, useAtlasKeyboard, useAnticipations, useGlobalShortcuts, useModeShortcuts } from './hooks';
import { AtlasCommandBar, type AtlasCommandBarRef } from './AtlasCommandBar';
import { AtlasPanel } from './AtlasPanel';
import { AtlasHelp } from './AtlasHelp';
import { ResearchTrail, type ResearchNode } from './ResearchTrail';
import { AnticipationBar } from './AnticipationBar';
import type { Anticipation } from './lib/anticipation/types';
import { KeyboardShortcutsOverlay } from './KeyboardShortcutsOverlay';
import { CommandPalette } from './CommandPalette';
import { Onboarding } from './Onboarding';
import { LayoutManager } from './LayoutManager';
import {
  QuotePanel,
  WatchPanel,
  ChartPanel,
  NewsPanel,
  DepthPanel,
  MatrixPanel,
  // Phase 2+ panels
  InstrumentsPanel,
  SignalsPanel,
  CorrelationMatrixPanel,
  QuotePanelLive,
  ChartPanelLive,
  PipelinePanel,
  StagedOrdersPanel,
  AlertsPanel,
} from './panels';
import { ErrorBoundary } from './ErrorBoundary';
import { ModeTabBar } from './ModeTabBar';
import { CanvasMode, ExecuteMode, WatchlistMode, SettingsMode } from './modes';
import { useCurrentMode, useSetMode } from '@/state/atlasModeStore';
import type { PanelConfig, PanelType, KernelId, KernelDefinition } from './types';
import { KERNEL_DEFINITIONS } from './types';

// Sidebar integration
import { AtlasSidebar, useSidebarStore, type WidgetDefinition, type CreativityLevel } from './sidebar';

// AI integration
import { AIOrb, AIStrip, useAIContextStore } from './ai';

// Hyperaction integration
import { useHyperaction, HyperactionProgressDisplay } from './hyperactions';

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const MainLayout = styled.div`
  display: flex;
  flex: 1;
  overflow: hidden;
`;

const ContentArea = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  overflow: hidden;
`;

const LayoutInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ModeContainer = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const EmptyState = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  pointer-events: none;
`;

const EmptyLogo = styled.div`
  font-size: 64px;
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.3;
  text-shadow: 0 0 40px rgba(212, 168, 75, 0.2);
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyHint = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
  text-align: center;
  line-height: 1.6;
`;

const QuickActions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
  pointer-events: auto;
`;

const QuickAction = styled.button`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: rgba(212, 168, 75, 0.1);
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.2);
    border-color: ${({ theme }) => theme.colors.gold};
    transform: translateY(-1px);
  }
`;

const Footer = styled.footer`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const FooterItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const StatusDot = styled.span<{ $status: 'live' | 'offline' }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-right: 6px;
  background: ${({ $status }) => ($status === 'live' ? '#2ecc71' : '#ff6b6b')};
  animation: ${({ $status }) => ($status === 'live' ? 'pulse 2s ease-in-out infinite' : 'none')};

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }
`;

// ============================================================================
// Panel Title Helper
// ============================================================================

function getPanelTitle(config: PanelConfig): string {
  const symbol = config.props.symbol as string | undefined;
  switch (config.type) {
    case 'quote':
      return symbol ? `QUOTE: ${symbol}` : 'QUOTE';
    case 'watch':
      return 'WATCH';
    case 'chart':
      return symbol ? `CHART: ${symbol}` : 'CHART';
    case 'news':
      return 'NEWS';
    case 'depth':
      return symbol ? `DEPTH: ${symbol}` : 'DEPTH';
    case 'matrix':
      return 'MATRIX';
    // Phase 2+ panels
    case 'instruments':
      return 'INSTRUMENTS';
    case 'signals':
      return 'SIGNALS';
    case 'correlation':
      return 'CORRELATION';
    case 'quotelive':
      return symbol ? `QUOTE ◉ ${symbol}` : 'QUOTE ◉';
    case 'chartlive':
      return symbol ? `CHART ◉ ${symbol}` : 'CHART ◉';
    case 'pipeline':
      return 'PIPELINE';
    case 'orders':
      return 'STAGED ORDERS';
    case 'alerts':
      return 'ALERTS';
    default:
      return 'PANEL';
  }
}

// ============================================================================
// Component
// ============================================================================

interface AtlasProps {
  id: string;
}

export function Atlas({ id }: AtlasProps) {
  const commandBarRef = useRef<AtlasCommandBarRef>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [researchTrail, setResearchTrail] = useState<ResearchNode[]>([]);
  const [currentKernelId, setCurrentKernelId] = useState<KernelId>('derivatives');
  const prevKernelRef = useRef<KernelId>(currentKernelId);

  // Overlay visibility states
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showLayoutManager, setShowLayoutManager] = useState(false);

  // AI component visibility states
  const [showAIStrip, setShowAIStrip] = useState(false);
  const [showAIOrb, setShowAIOrb] = useState(true);

  // Sidebar store access
  const sidebarToggle = useSidebarStore((s) => s.toggle);

  // AI context store for syncing focused panel
  const setAIFocusedPanel = useAIContextStore((s) => s.setFocusedPanel);
  const setAIFocusedSymbol = useAIContextStore((s) => s.setFocusedSymbol);
  const setAIActiveKernel = useAIContextStore((s) => s.setActiveKernel);

  // Get current kernel definition
  const currentKernel: KernelDefinition = KERNEL_DEFINITIONS[currentKernelId];

  // Mode state and shortcuts
  const currentMode = useCurrentMode();
  const setMode = useSetMode();
  useModeShortcuts(true);

  // Get window focus state for AppControlStrip
  const isFocused = useIsWindowFocused(id);

  const {
    panels,
    activeLayoutName,
    focusedPanelId,
    addPanel,
    removePanel,
    updatePanelPosition,
    // updatePanelProps, // Available for future panel prop updates
    bringToFront,
    saveLayout,
    loadLayout,
    cycleFocus,
  } = useAtlasLayout();

  // Hyperaction hook for executing HYPERISK, HYPERSCAN, etc.
  const {
    runHyperaction,
    isHyperactionCommand,
    progress: hyperactionProgress,
    isRunning: isHyperactionRunning,
  } = useHyperaction({
    onSpawnPanel: (type, props) => addPanel(type, props),
    onInsight: (message) => {
      // Add hyperaction insights to research trail
      setResearchTrail((prev) => [
        ...prev,
        {
          id: `insight-${Date.now()}`,
          label: message.length > 30 ? message.slice(0, 30) + '...' : message,
          type: 'query',
        },
      ]);
    },
  });

  // Sync focused panel to AI context store
  useEffect(() => {
    const panel = panels.find((p) => p.id === focusedPanelId);
    setAIFocusedPanel(panel ?? null);
    if (panel?.props.symbol) {
      setAIFocusedSymbol(panel.props.symbol as string);
    }
  }, [focusedPanelId, panels, setAIFocusedPanel, setAIFocusedSymbol]);

  // Sync kernel to AI context store
  useEffect(() => {
    setAIActiveKernel(currentKernelId);
  }, [currentKernelId, setAIActiveKernel]);

  // Anticipation engine state
  const [commandInput, setCommandInput] = useState('');
  const [focusedSymbol, setFocusedSymbol] = useState<string | undefined>();

  // Get focused panel info for anticipation context
  const focusedPanel = useMemo(() => {
    if (!focusedPanelId) return undefined;
    return panels.find((p) => p.id === focusedPanelId);
  }, [focusedPanelId, panels]);

  // Anticipation engine
  const { anticipations, selectAnticipation, isLoading: anticipationsLoading } = useAnticipations({
    currentQuery: commandInput,
    currentSymbol: focusedSymbol,
    activePanel: focusedPanel?.type,
    activePanelData: focusedPanel?.props,
    kernelId: currentKernelId,
    enabled: true,
  });

  // Command handlers ref for anticipation callback (avoid circular dependency)
  const executeCommandRef = useRef<(cmd: string) => { success: boolean; error?: string }>(() => ({ success: false }));

  // Handle kernel switching
  const handleSwitchKernel = useCallback((kernelId: KernelId) => {
    if (kernelId !== currentKernelId) {
      setCurrentKernelId(kernelId);

      // Track kernel change in research trail with type and color
      const kernel = KERNEL_DEFINITIONS[kernelId];
      setResearchTrail((prev) => [
        ...prev,
        {
          id: `kernel-${Date.now()}`,
          label: `[${kernel.name}]`,
          type: 'kernel',
          kernelId: kernel.id,
          color: kernel.color,
        },
      ]);
    }
  }, [currentKernelId]);

  // Handle clicking the kernel indicator to focus command bar
  const handleKernelClick = useCallback(() => {
    commandBarRef.current?.focus();
    commandBarRef.current?.setInput('kernel ');
  }, []);

  // Handle trail updates from command execution
  const handleTrailUpdate = useCallback((node: { id: string; label: string; type: 'query' | 'symbol' | 'panel' | 'action' }) => {
    setResearchTrail((prev) => [
      ...prev,
      {
        id: node.id,
        label: node.label,
        type: node.type === 'action' ? 'query' : node.type, // Map 'action' to 'query' for styling
      },
    ]);
  }, []);

  // Command handlers
  const commandHandlers = useMemo(() => ({
    onOpenPanel: (type: PanelType, props?: Record<string, unknown>) => {
      addPanel(type, props);
    },
    onAddToWatch: (symbol: string) => {
      // Find watch panel and update it, or create one
      const watchPanel = panels.find((p) => p.type === 'watch');
      if (watchPanel) {
        // In a real app, this would update the watchlist
        console.log('Adding to watch:', symbol);
      } else {
        addPanel('watch', {});
      }
    },
    onSaveLayout: (name: string) => {
      saveLayout(name);
    },
    onLoadLayout: (name: string) => {
      loadLayout(name);
    },
    onHelp: () => {
      setShowHelp(true);
    },
    onRefresh: () => {
      setRefreshKey((k) => k + 1);
    },
    onSwitchKernel: handleSwitchKernel,
    onListKernels: () => {
      // Could show a modal with kernel list, for now just log
      console.log('Available kernels:', Object.values(KERNEL_DEFINITIONS).map((k) => k.name));
    },
    onTrailUpdate: handleTrailUpdate,
    onSwitchMode: setMode,
  }), [addPanel, panels, saveLayout, loadLayout, handleSwitchKernel, handleTrailUpdate, setMode]);

  const { executeCommand: executeAtlasCommand, getHistoryPrev, getHistoryNext, getSuggestions } = useAtlasCommands(commandHandlers);

  // Wrapper that checks for hyperaction commands first
  const executeCommand = useCallback((cmd: string): { success: boolean; error?: string } => {
    if (isHyperactionCommand(cmd)) {
      // Don't await - hyperactions run asynchronously
      runHyperaction(cmd);
      return { success: true };
    }
    return executeAtlasCommand(cmd);
  }, [isHyperactionCommand, runHyperaction, executeAtlasCommand]);

  // Keep executeCommand ref updated for anticipation callbacks
  executeCommandRef.current = executeCommand;

  // Handle anticipation selection (uses ref to avoid circular dependency)
  const handleSelectAnticipation = useCallback((anticipation: Anticipation) => {
    const query = selectAnticipation(anticipation);
    executeCommandRef.current(query);
    setCommandInput(''); // Clear input after executing
  }, [selectAnticipation]);

  // Keyboard handlers
  const keyboardHandlers = useMemo(() => ({
    onFocusCommandBar: () => {
      commandBarRef.current?.focus();
    },
    onHelp: () => {
      setShowHelp(true);
    },
    onRefresh: () => {
      setRefreshKey((k) => k + 1);
    },
    onToggleNews: () => {
      const newsPanel = panels.find((p) => p.type === 'news');
      if (newsPanel) {
        removePanel(newsPanel.id);
      } else {
        addPanel('news', {});
      }
    },
    onCloseActivePanel: () => {
      if (focusedPanelId) {
        removePanel(focusedPanelId);
      }
    },
    onQuickPanel: (type: PanelType) => {
      addPanel(type, {});
    },
    onSaveLayout: () => {
      const name = prompt('Save layout as:');
      if (name) {
        saveLayout(name);
      }
    },
    onCycleFocus: () => {
      cycleFocus();
    },
    onEscape: () => {
      if (showHelp) {
        setShowHelp(false);
      } else if (focusedPanelId) {
        removePanel(focusedPanelId);
      } else {
        commandBarRef.current?.clear();
      }
    },
  }), [panels, focusedPanelId, addPanel, removePanel, saveLayout, cycleFocus, showHelp]);

  useAtlasKeyboard(keyboardHandlers, true);

  // Global shortcuts for overlays
  useGlobalShortcuts({
    onToggleShortcutsOverlay: () => setShowShortcuts((prev) => !prev),
    onOpenCommandPalette: () => setShowPalette(true),
    onFocusCommandBar: () => commandBarRef.current?.focus(),
    onToggleSidebar: sidebarToggle,
    onToggleAIStrip: () => setShowAIStrip((prev) => !prev),
    onToggleAIOrb: () => setShowAIOrb((prev) => !prev),
    onEscape: () => {
      if (showShortcuts) {
        setShowShortcuts(false);
      } else if (showPalette) {
        setShowPalette(false);
      } else if (showLayoutManager) {
        setShowLayoutManager(false);
      } else if (showAIStrip) {
        setShowAIStrip(false);
      }
    },
  });

  // Commands for command palette
  const commands = useMemo(() => [
    // Global commands
    {
      id: 'show-shortcuts',
      label: 'Show Keyboard Shortcuts',
      shortcut: 'F1',
      category: 'Global',
      action: () => setShowShortcuts(true),
    },
    {
      id: 'manage-layouts',
      label: 'Manage Layouts',
      shortcut: '',
      category: 'Layout',
      action: () => setShowLayoutManager(true),
    },
    {
      id: 'save-layout',
      label: 'Save Current Layout',
      shortcut: '',
      category: 'Layout',
      action: () => {
        const name = prompt('Save layout as:');
        if (name) saveLayout(name);
      },
    },
    {
      id: 'reset-layout',
      label: 'Reset Layout',
      shortcut: '',
      category: 'Layout',
      action: () => loadLayout('default'),
    },
    // Panel commands
    {
      id: 'open-watch',
      label: 'Open Watch Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('watch', {}),
    },
    {
      id: 'open-quote',
      label: 'Open Quote Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('quote', { symbol: 'BTCUSDT' }),
    },
    {
      id: 'open-chart',
      label: 'Open Chart Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('chart', { symbol: 'BTCUSDT' }),
    },
    {
      id: 'open-news',
      label: 'Open News Panel',
      shortcut: 'N',
      category: 'Panels',
      action: () => addPanel('news', {}),
    },
    {
      id: 'open-depth',
      label: 'Open Depth Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('depth', { symbol: 'BTCUSDT' }),
    },
    {
      id: 'open-matrix',
      label: 'Open Matrix Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('matrix', {}),
    },
    {
      id: 'open-instruments',
      label: 'Open Instruments Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('instruments', {}),
    },
    {
      id: 'open-signals',
      label: 'Open Signals Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('signals', {}),
    },
    {
      id: 'open-correlation',
      label: 'Open Correlation Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('correlation', {}),
    },
    {
      id: 'open-pipeline',
      label: 'Open Pipeline Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('pipeline', {}),
    },
    {
      id: 'open-alerts',
      label: 'Open Alerts Panel',
      shortcut: '',
      category: 'Panels',
      action: () => addPanel('alerts', {}),
    },
    // Kernel commands
    {
      id: 'kernel-derivatives',
      label: 'Switch to Derivatives Kernel',
      shortcut: '',
      category: 'Kernel',
      action: () => handleSwitchKernel('derivatives'),
    },
    {
      id: 'kernel-macro',
      label: 'Switch to Macro Kernel',
      shortcut: '',
      category: 'Kernel',
      action: () => handleSwitchKernel('macro'),
    },
    {
      id: 'kernel-alpha',
      label: 'Switch to Alpha Kernel',
      shortcut: '',
      category: 'Kernel',
      action: () => handleSwitchKernel('alpha'),
    },
    {
      id: 'kernel-crypto',
      label: 'Switch to Crypto Kernel',
      shortcut: '',
      category: 'Kernel',
      action: () => handleSwitchKernel('crypto'),
    },
    // Query shortcuts
    {
      id: 'query-btc',
      label: 'Query BTC Price',
      shortcut: '',
      category: 'Quick Queries',
      action: () => executeCommand('QUOTE BTCUSDT'),
    },
    {
      id: 'query-eth',
      label: 'Query ETH Price',
      shortcut: '',
      category: 'Quick Queries',
      action: () => executeCommand('QUOTE ETHUSDT'),
    },
    {
      id: 'help',
      label: 'Show Help',
      shortcut: 'F1',
      category: 'Global',
      action: () => setShowHelp(true),
    },
    {
      id: 'refresh',
      label: 'Refresh All Panels',
      shortcut: 'R',
      category: 'Global',
      action: () => setRefreshKey((k) => k + 1),
    },
  ], [addPanel, executeCommand, handleSwitchKernel, saveLayout, loadLayout]);

  // Render panel content with error boundary
  const renderPanelContent = useCallback((config: PanelConfig) => {
    const symbol = config.props.symbol as string | undefined;
    const key = `${config.id}-${refreshKey}`;

    const wrapWithBoundary = (content: React.ReactNode, panelName: string) => (
      <ErrorBoundary key={key} panelName={panelName}>
        {content}
      </ErrorBoundary>
    );

    switch (config.type) {
      case 'quote':
        return wrapWithBoundary(<QuotePanel symbol={symbol} />, 'Quote');
      case 'watch':
        return wrapWithBoundary(
          <WatchPanel
            onSelectSymbol={(sym) => addPanel('quote', { symbol: sym })}
            onAddSymbol={(sym) => console.log('Added:', sym)}
          />,
          'Watch'
        );
      case 'chart':
        return wrapWithBoundary(<ChartPanel symbol={symbol} />, 'Chart');
      case 'news':
        return wrapWithBoundary(
          <NewsPanel
            onSymbolClick={(sym) => addPanel('quote', { symbol: sym })}
          />,
          'News'
        );
      case 'depth':
        return wrapWithBoundary(<DepthPanel symbol={symbol} />, 'Depth');
      case 'matrix':
        return wrapWithBoundary(
          <MatrixPanel
            onSelectSymbol={(sym) => addPanel('quote', { symbol: sym })}
          />,
          'Matrix'
        );
      // Phase 2+ panels
      case 'instruments':
        return wrapWithBoundary(
          <InstrumentsPanel
            onSelectSymbol={(sym) => console.log('Selected:', sym)}
            onDoubleClickSymbol={(sym) => addPanel('chartlive', { symbol: sym })}
          />,
          'Instruments'
        );
      case 'signals':
        return wrapWithBoundary(<SignalsPanel />, 'Signals');
      case 'correlation':
        return wrapWithBoundary(
          <CorrelationMatrixPanel
            onPairClick={(a, b) => console.log('Selected pair:', a, b)}
          />,
          'Correlation'
        );
      case 'quotelive':
        return wrapWithBoundary(<QuotePanelLive symbol={symbol} />, 'Quote Live');
      case 'chartlive':
        return wrapWithBoundary(<ChartPanelLive symbol={symbol} />, 'Chart Live');
      case 'pipeline':
        return wrapWithBoundary(<PipelinePanel />, 'Pipeline');
      case 'orders':
        return wrapWithBoundary(<StagedOrdersPanel />, 'Staged Orders');
      case 'alerts':
        return wrapWithBoundary(<AlertsPanel />, 'Alerts');
      default:
        return null;
    }
  }, [refreshKey, addPanel]);

  // Handle research trail navigation
  const handleTrailNodeClick = useCallback((nodeId: string) => {
    // Find node index and truncate trail to that point
    const nodeIndex = researchTrail.findIndex((n) => n.id === nodeId);
    if (nodeIndex >= 0) {
      setResearchTrail((prev) => prev.slice(0, nodeIndex + 1));
    }
  }, [researchTrail]);

  // Handle sidebar widget add (from drag or click)
  const handleWidgetAdd = useCallback((widget: WidgetDefinition) => {
    addPanel(widget.type, widget.defaultProps ?? {});
  }, [addPanel]);

  // Handle template load from sidebar
  const handleTemplateLoad = useCallback((templateId: string) => {
    // Template loading - could load predefined layouts
    console.log('Loading template:', templateId);
    if (templateId === 'morning-scan') {
      // Clear and add morning scan panels
      loadLayout('morning-scan');
    } else if (templateId === 'risk-check') {
      loadLayout('risk-check');
    }
  }, [loadLayout]);

  // Handle AI zone selection from sidebar
  const handleAIZoneSelect = useCallback((zoneId: string) => {
    if (zoneId === 'ai-orb') {
      setShowAIOrb(true);
    } else if (zoneId === 'ai-strip') {
      setShowAIStrip(true);
    } else if (zoneId === 'ai-region') {
      // AI region claiming - future feature
      console.log('AI region claiming not yet implemented');
    }
  }, []);

  // Handle hyperaction trigger from sidebar (with creativity level)
  const handleHyperactionSelect = useCallback((command: string, creativity: CreativityLevel) => {
    // Pass creativity level to hyperaction engine for modifying prompts
    console.log(`Running ${command} with creativity: ${creativity}`);
    runHyperaction(command.toUpperCase());
    // TODO: Pass creativity level to hyperaction engine once supported
  }, [runHyperaction]);

  // Handle DnD drag end for sidebar widgets
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    // If dropped on canvas, add the widget
    if (active && over?.id === 'atlas-canvas') {
      const widgetData = active.data.current as WidgetDefinition | undefined;
      if (widgetData) {
        addPanel(widgetData.type, widgetData.defaultProps ?? {});
      }
    }
  }, [addPanel]);

  return (
    <DndContext onDragEnd={handleDragEnd}>
      <Container>
        <AppControlStrip
          windowId={id}
          glyph="\u25EC"
          kernelName={currentKernel.name}
          kernelGlyph={currentKernel.glyph}
          kernelColor={currentKernel.color}
          connectionStatus="live"
          isFocused={isFocused}
          onKernelClick={handleKernelClick}
        >
          <LayoutInfo>
            <span>{activeLayoutName.toUpperCase()}</span>
            <span>\u00B7</span>
            <span>{panels.length} PANELS</span>
          </LayoutInfo>
        </AppControlStrip>

        <ModeTabBar />

        <ResearchTrail
          nodes={researchTrail}
          onNodeClick={handleTrailNodeClick}
        />

        <AtlasCommandBar
          ref={commandBarRef}
          onExecute={executeCommand}
          onHistoryPrev={getHistoryPrev}
          onHistoryNext={getHistoryNext}
          getSuggestions={getSuggestions}
          onInputChange={setCommandInput}
        />

        <AnticipationBar
          anticipations={anticipations}
          onSelect={handleSelectAnticipation}
          isLoading={anticipationsLoading}
        />

        {/* Hyperaction progress display */}
        {isHyperactionRunning && (
          <HyperactionProgressDisplay progress={hyperactionProgress} />
        )}

        <MainLayout>
          {/* Sidebar with drag-and-drop widgets */}
          <AtlasSidebar
            onWidgetAdd={handleWidgetAdd}
            onTemplateLoad={handleTemplateLoad}
            onAIZoneSelect={handleAIZoneSelect}
            onHyperactionSelect={handleHyperactionSelect}
          />

          <ContentArea>
            <ModeContainer>
              {currentMode === 'canvas' && (
                <CanvasMode>
                  {panels.length === 0 && (
                    <EmptyState>
                      <EmptyLogo>{'\u25EC'}</EmptyLogo>
                      <EmptyText>Atlas Terminal</EmptyText>
                      <EmptyHint>
                        Type commands: WATCH, QUOTE AAPL, CHART BTCUSDT, NEWS, MATRIX<br />
                        Press F1 for help \u00B7 Tab to cycle panels \u00B7 Esc to close<br />
                        Cmd+B toggles sidebar \u00B7 Cmd+J toggles AI strip
                      </EmptyHint>
                      <QuickActions>
                        <QuickAction onClick={() => addPanel('watch', {})}>Watch</QuickAction>
                        <QuickAction onClick={() => addPanel('quote', { symbol: 'BTCUSDT' })}>Quote</QuickAction>
                        <QuickAction onClick={() => addPanel('chart', { symbol: 'BTCUSDT' })}>Chart</QuickAction>
                        <QuickAction onClick={() => addPanel('matrix', {})}>Matrix</QuickAction>
                        <QuickAction onClick={() => addPanel('news', {})}>News</QuickAction>
                      </QuickActions>
                    </EmptyState>
                  )}

                  {panels.map((config) => (
                    <AtlasPanel
                      key={config.id}
                      config={config}
                      title={getPanelTitle(config)}
                      focused={focusedPanelId === config.id}
                      onClose={() => removePanel(config.id)}
                      onFocus={() => bringToFront(config.id)}
                      onPositionChange={(pos) => updatePanelPosition(config.id, pos)}
                    >
                      {renderPanelContent(config)}
                    </AtlasPanel>
                  ))}

                  {showHelp && <AtlasHelp onClose={() => setShowHelp(false)} />}
                </CanvasMode>
              )}
              {currentMode === 'execute' && <ExecuteMode />}
              {currentMode === 'watchlist' && <WatchlistMode />}
              {currentMode === 'settings' && <SettingsMode />}
            </ModeContainer>

            {/* AI Strip - renders before footer */}
            <AIStrip expanded={showAIStrip} onToggle={() => setShowAIStrip(false)} />
          </ContentArea>
        </MainLayout>

        <Footer>
          <FooterItem>
            <StatusDot $status="live" />
            LIVE
          </FooterItem>
          <FooterItem>{'\u25EC'} ATLAS TERMINAL v1.0.0</FooterItem>
          <FooterItem>INSTANCE: ATL-{id.slice(0, 4).toUpperCase()}</FooterItem>
        </Footer>

        {/* Overlay components */}
        <KeyboardShortcutsOverlay isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
        <CommandPalette isOpen={showPalette} onClose={() => setShowPalette(false)} commands={commands} />
        <LayoutManager isOpen={showLayoutManager} onClose={() => setShowLayoutManager(false)} />
        <Onboarding />

        {/* AI Orb - floating, rendered last for z-index */}
        {showAIOrb && <AIOrb onClose={() => setShowAIOrb(false)} />}
      </Container>
    </DndContext>
  );
}
