'use client';

import { useRef, useState, useCallback, useMemo } from 'react';
import styled from 'styled-components';
import { useAtlasLayout, useAtlasCommands, useAtlasKeyboard } from './hooks';
import { AtlasCommandBar, type AtlasCommandBarRef } from './AtlasCommandBar';
import { AtlasPanel } from './AtlasPanel';
import { AtlasHelp } from './AtlasHelp';
import { QuotePanel, WatchPanel, ChartPanel, NewsPanel, DepthPanel, MatrixPanel } from './panels';
import type { PanelConfig, PanelType } from './types';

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

const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Logo = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const LogoIcon = styled.span`
  font-size: 20px;
  color: ${({ theme }) => theme.colors.gold};
`;

const LogoText = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const LayoutInfo = styled.div`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 16px;
`;

const LayoutName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PanelCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const WorkArea = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
  background:
    linear-gradient(90deg, ${({ theme }) => theme.colors.borderSubtle} 1px, transparent 1px),
    linear-gradient(${({ theme }) => theme.colors.borderSubtle} 1px, transparent 1px);
  background-size: 40px 40px;
  background-position: -1px -1px;
`;

const EmptyState = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  pointer-events: none;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyHint = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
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
  }), [addPanel, panels, saveLayout, loadLayout]);

  const { executeCommand, getHistoryPrev, getHistoryNext, getSuggestions } = useAtlasCommands(commandHandlers);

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

  // Render panel content
  const renderPanelContent = useCallback((config: PanelConfig) => {
    const symbol = config.props.symbol as string | undefined;
    const key = `${config.id}-${refreshKey}`;

    switch (config.type) {
      case 'quote':
        return <QuotePanel key={key} symbol={symbol} />;
      case 'watch':
        return (
          <WatchPanel
            key={key}
            onSelectSymbol={(sym) => addPanel('quote', { symbol: sym })}
            onAddSymbol={(sym) => console.log('Added:', sym)}
          />
        );
      case 'chart':
        return <ChartPanel key={key} symbol={symbol} />;
      case 'news':
        return (
          <NewsPanel
            key={key}
            onSymbolClick={(sym) => addPanel('quote', { symbol: sym })}
          />
        );
      case 'depth':
        return <DepthPanel key={key} symbol={symbol} />;
      case 'matrix':
        return (
          <MatrixPanel
            key={key}
            onSelectSymbol={(sym) => addPanel('quote', { symbol: sym })}
          />
        );
      default:
        return null;
    }
  }, [refreshKey, addPanel]);

  return (
    <Container>
      <Header>
        <Logo>
          <LogoIcon>◬</LogoIcon>
          <LogoText>Atlas Terminal</LogoText>
        </Logo>
        <LayoutInfo>
          <LayoutName>LAYOUT: {activeLayoutName.toUpperCase()}</LayoutName>
          <PanelCount>{panels.length} PANELS</PanelCount>
        </LayoutInfo>
      </Header>

      <AtlasCommandBar
        ref={commandBarRef}
        onExecute={executeCommand}
        onHistoryPrev={getHistoryPrev}
        onHistoryNext={getHistoryNext}
        getSuggestions={getSuggestions}
      />

      <WorkArea>
        {panels.length === 0 && (
          <EmptyState>
            <EmptyText>No panels open</EmptyText>
            <EmptyHint>Type WATCH, NEWS, or MATRIX to get started</EmptyHint>
            <EmptyHint>Press F1 for help</EmptyHint>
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
      </WorkArea>

      <Footer>
        <FooterItem>
          <StatusDot $status="live" />
          LIVE
        </FooterItem>
        <FooterItem>◬ ATLAS TERMINAL v1.0.0</FooterItem>
        <FooterItem>INSTANCE: ATL-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}
