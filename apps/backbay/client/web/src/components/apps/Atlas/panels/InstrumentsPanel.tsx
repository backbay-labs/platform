'use client';

/**
 * Instruments Panel
 *
 * Unified watchlist for all asset classes:
 * - Market assets (crypto, equities, forex)
 * - Agent economy assets (compute, artifacts, signals)
 *
 * Connects to atlasStore for live data.
 */

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import {
  useAtlasStore,
  useWatchlist,
  type Instrument,
  type InstrumentClass,
} from '@/state/atlasStore';
import { useFieldEmitters } from '@/providers/FieldBusProvider';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const FilterBar = styled.div`
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FilterButton = styled.button<{ $active: boolean }>`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.borderMid};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Table = styled.div`
  flex: 1;
  overflow: auto;
`;

const HeaderRow = styled.div`
  display: grid;
  grid-template-columns: 28px 1fr 90px 70px 60px;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: sticky;
  top: 0;
  z-index: 10;
`;

const HeaderCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const DataRow = styled.div<{ $selected: boolean; $dragging?: boolean }>`
  display: grid;
  grid-template-columns: 28px 1fr 90px 70px 60px;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: grab;
  background: ${({ $selected, $dragging, theme }) =>
    $dragging ? 'rgba(255, 215, 0, 0.1)' : $selected ? theme.colors.bgRaised : 'transparent'};
  transition: background 0.1s ease, opacity 0.1s ease;
  opacity: ${({ $dragging }) => ($dragging ? 0.5 : 1)};

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:active {
    cursor: grabbing;
  }
`;

const ClassIcon = styled.span<{ $class: InstrumentClass }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: ${({ $class, theme }) => {
    switch ($class) {
      case 'market': return 'rgba(255, 215, 0, 0.15)';
      case 'compute': return 'rgba(46, 204, 113, 0.15)';
      case 'artifact': return 'rgba(155, 89, 182, 0.15)';
      case 'signal': return 'rgba(52, 152, 219, 0.15)';
      default: return theme.colors.bgRaised;
    }
  }};
  color: ${({ $class, theme }) => {
    switch ($class) {
      case 'market': return theme.colors.gold;
      case 'compute': return '#2ecc71';
      case 'artifact': return '#9b59b6';
      case 'signal': return '#3498db';
      default: return theme.colors.textMuted;
    }
  }};
`;

const SymbolCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const Symbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.02em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SymbolName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  text-align: right;
`;

const Delta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
  text-align: right;
`;

const Volume = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
`;

const AddRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const AddInput = styled.input`
  flex: 1;
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textBase};
  text-transform: uppercase;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
    text-transform: none;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const AddButton = styled.button`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ConnectionDot = styled.span<{ $connected: boolean }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  background: ${({ $connected }) => ($connected ? '#2ecc71' : '#ff6b6b')};
  border-radius: 50%;
  margin-right: 6px;
`;

const EmptyState = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

// =============================================================================
// Helpers
// =============================================================================

function getClassIcon(cls: InstrumentClass): string {
  switch (cls) {
    case 'market': return '◈';
    case 'compute': return '⚡';
    case 'artifact': return '★';
    case 'signal': return '↑';
    default: return '•';
  }
}

function formatPrice(price: number, unit: string = 'USD'): string {
  if (price >= 1000) {
    return price.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  if (price >= 1) {
    return price.toFixed(2);
  }
  return price.toFixed(6);
}

function formatVolume(vol: number | undefined): string {
  if (!vol) return '-';
  if (vol >= 1000000000) return `${(vol / 1000000000).toFixed(1)}B`;
  if (vol >= 1000000) return `${(vol / 1000000).toFixed(1)}M`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(0)}K`;
  return vol.toString();
}

// =============================================================================
// Component
// =============================================================================

type FilterType = 'all' | InstrumentClass;

interface InstrumentsPanelProps {
  onSelectSymbol?: (symbol: string) => void;
  onDoubleClickSymbol?: (symbol: string) => void;
}

export function InstrumentsPanel({ onSelectSymbol, onDoubleClickSymbol }: InstrumentsPanelProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [addInput, setAddInput] = useState('');
  const [draggedSymbol, setDraggedSymbol] = useState<string | null>(null);

  // Store connections
  const watchlist = useWatchlist();
  const instruments = useAtlasStore((s) => s.instruments);
  const binanceConnected = useAtlasStore((s) => s.binanceConnected);
  const addToWatchlist = useAtlasStore((s) => s.addToWatchlist);

  // FieldBus for hover effects
  const { emitHover, emitHoverLeave, emitBurst } = useFieldEmitters();

  // Get instruments for watchlist
  const watchlistInstruments: (Instrument | { symbol: string; placeholder: true })[] = watchlist.map((symbol) => {
    const instrument = instruments.get(symbol);
    if (instrument) return instrument;
    // Return placeholder for symbols not yet loaded
    return { symbol, placeholder: true };
  });

  // Filter instruments
  const filteredInstruments = filter === 'all'
    ? watchlistInstruments
    : watchlistInstruments.filter((inst) => {
        if ('placeholder' in inst) return false;
        return inst.class === filter;
      });

  const handleSelect = useCallback((symbol: string, event: React.MouseEvent) => {
    setSelectedSymbol(symbol);
    onSelectSymbol?.(symbol);
    // Emit burst on click
    emitBurst(event.clientX, event.clientY, 0.5);
  }, [onSelectSymbol, emitBurst]);

  // Double-click to open detailed view (chart or quote panel)
  const handleDoubleClick = useCallback((symbol: string, event: React.MouseEvent) => {
    event.preventDefault();
    onDoubleClickSymbol?.(symbol);
    emitBurst(event.clientX, event.clientY, 0.8);
  }, [onDoubleClickSymbol, emitBurst]);

  const handleHover = useCallback((event: React.MouseEvent) => {
    emitHover(event.clientX, event.clientY, 'probe');
  }, [emitHover]);

  // Drag handlers for dragging symbols to other panels
  const handleDragStart = useCallback((symbol: string, event: React.DragEvent) => {
    setDraggedSymbol(symbol);
    // Set data for drag-and-drop
    event.dataTransfer.setData('text/plain', symbol);
    event.dataTransfer.setData('application/atlas-instrument', JSON.stringify({
      symbol,
      type: 'instrument',
    }));
    event.dataTransfer.effectAllowed = 'copyMove';
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggedSymbol(null);
  }, []);

  const handleAdd = useCallback(() => {
    if (!addInput.trim()) return;
    const symbol = addInput.trim().toUpperCase();
    addToWatchlist(symbol);
    setAddInput('');
  }, [addInput, addToWatchlist]);

  return (
    <Container>
      <FilterBar>
        {(['all', 'market', 'compute', 'artifact', 'signal'] as FilterType[]).map((f) => (
          <FilterButton key={f} $active={filter === f} onClick={() => setFilter(f)}>
            {f}
          </FilterButton>
        ))}
      </FilterBar>

      <Table>
        <HeaderRow>
          <HeaderCell></HeaderCell>
          <HeaderCell>Symbol</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>Price</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>24h%</HeaderCell>
          <HeaderCell style={{ textAlign: 'right' }}>Vol</HeaderCell>
        </HeaderRow>

        {filteredInstruments.length === 0 ? (
          <EmptyState>No instruments in watchlist</EmptyState>
        ) : (
          filteredInstruments.map((inst) => {
            const isPlaceholder = 'placeholder' in inst;
            const symbol = inst.symbol;
            const cls: InstrumentClass = isPlaceholder ? 'market' : inst.class;
            const price = isPlaceholder ? 0 : inst.price;
            const delta = isPlaceholder ? 0 : (inst.delta24h ?? 0);
            const volume = isPlaceholder ? undefined : inst.volume24h;
            const name = isPlaceholder ? 'Loading...' : inst.name;

            return (
              <DataRow
                key={symbol}
                $selected={selectedSymbol === symbol}
                $dragging={draggedSymbol === symbol}
                onClick={(e) => handleSelect(symbol, e)}
                onDoubleClick={(e) => handleDoubleClick(symbol, e)}
                onMouseMove={handleHover}
                onMouseLeave={emitHoverLeave}
                draggable
                onDragStart={(e) => handleDragStart(symbol, e)}
                onDragEnd={handleDragEnd}
              >
                <ClassIcon $class={cls}>{getClassIcon(cls)}</ClassIcon>
                <SymbolCell>
                  <Symbol>{symbol}</Symbol>
                  <SymbolName>{name}</SymbolName>
                </SymbolCell>
                <Price>
                  {isPlaceholder ? '...' : `◈ ${formatPrice(price)}`}
                </Price>
                <Delta $positive={delta >= 0}>
                  {isPlaceholder ? '...' : `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}%`}
                </Delta>
                <Volume>{formatVolume(volume)}</Volume>
              </DataRow>
            );
          })
        )}
      </Table>

      <AddRow>
        <AddInput
          type="text"
          value={addInput}
          onChange={(e) => setAddInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          placeholder="Add symbol..."
        />
        <AddButton onClick={handleAdd}>+</AddButton>
      </AddRow>

      <Footer>
        <FooterText>
          <ConnectionDot $connected={binanceConnected} />
          {binanceConnected ? 'LIVE' : 'OFFLINE'}
        </FooterText>
        <FooterText>{watchlist.length} INSTRUMENTS</FooterText>
      </Footer>
    </Container>
  );
}
