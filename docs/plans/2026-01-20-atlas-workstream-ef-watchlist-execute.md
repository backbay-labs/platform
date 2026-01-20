# Atlas Watchlist & Execute Modes Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement Watchlist mode (dense symbol table + live simulations) and Execute mode (trading cockpit).

**Architecture:** Each mode is a self-contained component with its own internal state management. Watchlist has master-detail layout. Execute has 3-column fixed layout.

**Tech Stack:** React, styled-components, Zustand, WebSocket for live data

---

## Part 1: Watchlist Mode

### Task 1: Create Watchlist Store

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/watchlistStore.ts`

**Step 1: Write watchlist store**

```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface WatchlistSymbol {
  symbol: string;
  price: number;
  change24h: number;
  signal: 'long' | 'short' | 'hold';
  score: number; // 0-100 AI confidence
  group: string;
}

export interface WatchlistGroup {
  id: string;
  name: string;
  symbols: string[];
  collapsed: boolean;
}

export interface LiveSimulation {
  id: string;
  name: string;
  strategy: string;
  pnlPercent: number;
  status: 'running' | 'paused' | 'completed';
  winRate: number;
}

interface WatchlistState {
  groups: WatchlistGroup[];
  symbols: Record<string, WatchlistSymbol>;
  selectedSymbol: string | null;
  selectedGroup: string | null;
  simulations: LiveSimulation[];

  // Actions
  addGroup: (name: string) => void;
  removeGroup: (id: string) => void;
  toggleGroupCollapse: (id: string) => void;
  addSymbolToGroup: (groupId: string, symbol: string) => void;
  removeSymbolFromGroup: (groupId: string, symbol: string) => void;
  setSelectedSymbol: (symbol: string | null) => void;
  updateSymbolData: (symbol: string, data: Partial<WatchlistSymbol>) => void;
  addSimulation: (simulation: LiveSimulation) => void;
  updateSimulation: (id: string, data: Partial<LiveSimulation>) => void;
}

export const useWatchlistStore = create<WatchlistState>()(
  persist(
    (set, get) => ({
      groups: [
        { id: 'portfolio', name: 'Portfolio', symbols: ['AAPL', 'NVDA', 'TSLA', 'MSFT'], collapsed: false },
        { id: 'crypto', name: 'Crypto', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], collapsed: false },
      ],
      symbols: {
        AAPL: { symbol: 'AAPL', price: 198.45, change24h: 1.64, signal: 'long', score: 87, group: 'portfolio' },
        NVDA: { symbol: 'NVDA', price: 891.20, change24h: 3.21, signal: 'long', score: 92, group: 'portfolio' },
        TSLA: { symbol: 'TSLA', price: 178.30, change24h: -2.14, signal: 'hold', score: 54, group: 'portfolio' },
        MSFT: { symbol: 'MSFT', price: 425.80, change24h: 0.89, signal: 'long', score: 78, group: 'portfolio' },
        BTCUSDT: { symbol: 'BTCUSDT', price: 97420, change24h: -1.24, signal: 'hold', score: 61, group: 'crypto' },
        ETHUSDT: { symbol: 'ETHUSDT', price: 3180, change24h: 0.42, signal: 'long', score: 78, group: 'crypto' },
        SOLUSDT: { symbol: 'SOLUSDT', price: 198.50, change24h: 2.31, signal: 'long', score: 85, group: 'crypto' },
      },
      selectedSymbol: null,
      selectedGroup: 'portfolio',
      simulations: [
        { id: 'sim-1', name: 'momentum-v2', strategy: 'momentum', pnlPercent: 2.3, status: 'running', winRate: 0.68 },
        { id: 'sim-2', name: 'mean-revert', strategy: 'mean-reversion', pnlPercent: -0.4, status: 'running', winRate: 0.52 },
        { id: 'sim-3', name: 'breakout-btc', strategy: 'breakout', pnlPercent: 5.1, status: 'running', winRate: 0.71 },
      ],

      addGroup: (name) => {
        const id = `group-${Date.now()}`;
        set({ groups: [...get().groups, { id, name, symbols: [], collapsed: false }] });
      },

      removeGroup: (id) => {
        set({ groups: get().groups.filter((g) => g.id !== id) });
      },

      toggleGroupCollapse: (id) => {
        set({
          groups: get().groups.map((g) =>
            g.id === id ? { ...g, collapsed: !g.collapsed } : g
          ),
        });
      },

      addSymbolToGroup: (groupId, symbol) => {
        set({
          groups: get().groups.map((g) =>
            g.id === groupId ? { ...g, symbols: [...g.symbols, symbol] } : g
          ),
        });
      },

      removeSymbolFromGroup: (groupId, symbol) => {
        set({
          groups: get().groups.map((g) =>
            g.id === groupId ? { ...g, symbols: g.symbols.filter((s) => s !== symbol) } : g
          ),
        });
      },

      setSelectedSymbol: (symbol) => set({ selectedSymbol: symbol }),

      updateSymbolData: (symbol, data) => {
        const current = get().symbols[symbol];
        if (current) {
          set({ symbols: { ...get().symbols, [symbol]: { ...current, ...data } } });
        }
      },

      addSimulation: (simulation) => {
        set({ simulations: [...get().simulations, simulation] });
      },

      updateSimulation: (id, data) => {
        set({
          simulations: get().simulations.map((s) =>
            s.id === id ? { ...s, ...data } : s
          ),
        });
      },
    }),
    { name: 'atlas-watchlist-storage' }
  )
);
```

**Step 2: Commit**

```bash
mkdir -p apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist
git add apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/watchlistStore.ts
git commit -m "feat(atlas): add watchlist store"
```

---

### Task 2: Create Symbol Table Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/SymbolTable.tsx`

**Step 1: Write symbol table**

```typescript
'use client';

import { memo, useCallback } from 'react';
import styled from 'styled-components';
import { useWatchlistStore, type WatchlistSymbol } from './watchlistStore';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0;
`;

const AddButton = styled.button`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const GroupList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const Group = styled.div`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const GroupHeader = styled.button<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 10px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: none;
  cursor: pointer;
`;

const GroupName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
`;

const GroupMeta = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const SymbolList = styled.div<{ $collapsed: boolean }>`
  display: ${({ $collapsed }) => ($collapsed ? 'none' : 'block')};
`;

const SymbolRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: 80px 100px 70px 60px 50px;
  align-items: center;
  padding: 8px 16px;
  cursor: pointer;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold + '15' : 'transparent'};
  border-left: 2px solid ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : 'transparent'};

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const Symbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
`;

const Price = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const Change = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const Signal = styled.span<{ $signal: 'long' | 'short' | 'hold' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  color: ${({ $signal }) =>
    $signal === 'long' ? '#2ecc71' : $signal === 'short' ? '#ff6b6b' : '#888'};
`;

const Score = styled.span<{ $score: number }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  color: ${({ $score, theme }) =>
    $score >= 80 ? '#2ecc71' : $score >= 60 ? theme.colors.gold : '#888'};
`;

function formatPrice(price: number): string {
  if (price >= 1000) return price.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return price.toFixed(2);
}

export const SymbolTable = memo(function SymbolTable() {
  const groups = useWatchlistStore((s) => s.groups);
  const symbols = useWatchlistStore((s) => s.symbols);
  const selectedSymbol = useWatchlistStore((s) => s.selectedSymbol);
  const setSelectedSymbol = useWatchlistStore((s) => s.setSelectedSymbol);
  const toggleGroupCollapse = useWatchlistStore((s) => s.toggleGroupCollapse);

  const getGroupTotal = useCallback(
    (group: { symbols: string[] }) => {
      const groupSymbols = group.symbols.map((s) => symbols[s]).filter(Boolean);
      const total = groupSymbols.reduce((sum, s) => sum + s.change24h, 0) / groupSymbols.length;
      return total || 0;
    },
    [symbols]
  );

  return (
    <Container>
      <Header>
        <Title>Watchlist</Title>
        <AddButton>+ Add</AddButton>
      </Header>
      <GroupList>
        {groups.map((group) => {
          const total = getGroupTotal(group);
          return (
            <Group key={group.id}>
              <GroupHeader
                $collapsed={group.collapsed}
                onClick={() => toggleGroupCollapse(group.id)}
              >
                <GroupName>
                  {group.collapsed ? '▶' : '▼'} {group.name} ({group.symbols.length})
                </GroupName>
                <GroupMeta $positive={total >= 0}>
                  Σ {total >= 0 ? '+' : ''}{total.toFixed(1)}%
                </GroupMeta>
              </GroupHeader>
              <SymbolList $collapsed={group.collapsed}>
                {group.symbols.map((sym) => {
                  const data = symbols[sym];
                  if (!data) return null;
                  return (
                    <SymbolRow
                      key={sym}
                      $selected={selectedSymbol === sym}
                      onClick={() => setSelectedSymbol(sym)}
                    >
                      <Symbol>{data.symbol}</Symbol>
                      <Price>{formatPrice(data.price)}</Price>
                      <Change $positive={data.change24h >= 0}>
                        {data.change24h >= 0 ? '+' : ''}{data.change24h.toFixed(1)}%
                      </Change>
                      <Signal $signal={data.signal}>
                        {data.signal === 'long' ? '▲' : data.signal === 'short' ? '▼' : '—'} {data.signal.toUpperCase()}
                      </Signal>
                      <Score $score={data.score}>{data.score}</Score>
                    </SymbolRow>
                  );
                })}
              </SymbolList>
            </Group>
          );
        })}
      </GroupList>
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/SymbolTable.tsx
git commit -m "feat(atlas): add watchlist symbol table"
```

---

### Task 3: Create Analysis Pane Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/AnalysisPane.tsx`

**Step 1: Write analysis pane**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useWatchlistStore } from './watchlistStore';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`;

const Section = styled.div`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionHeader = styled.div`
  padding: 10px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
`;

const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
`;

const SectionContent = styled.div`
  padding: 12px 16px;
`;

const CorrelationPlaceholder = styled.div`
  height: 150px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const AnomalyAlert = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.gold}15;
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 4px;
  margin-top: 8px;
`;

const AnomalyIcon = styled.span`
  color: ${({ theme }) => theme.colors.gold};
`;

const AnomalyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const SimulationList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SimulationItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
`;

const SimName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const SimPnL = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const SimBadge = styled.span<{ $good: boolean }>`
  font-size: 10px;
  color: ${({ $good }) => ($good ? '#2ecc71' : '#888')};
`;

const InsightBox = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-left: 3px solid ${({ theme }) => theme.colors.gold};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBase};
`;

export const AnalysisPane = memo(function AnalysisPane() {
  const simulations = useWatchlistStore((s) => s.simulations);
  const selectedSymbol = useWatchlistStore((s) => s.selectedSymbol);

  return (
    <Container>
      <Section>
        <SectionHeader>
          <SectionTitle>Correlation Matrix</SectionTitle>
        </SectionHeader>
        <SectionContent>
          <CorrelationPlaceholder>
            [Correlation Heatmap]
          </CorrelationPlaceholder>
          <AnomalyAlert>
            <AnomalyIcon>!</AnomalyIcon>
            <AnomalyText>ANOMALY: AAPL-NVDA decorrelation detected</AnomalyText>
          </AnomalyAlert>
        </SectionContent>
      </Section>

      <Section>
        <SectionHeader>
          <SectionTitle>Live Simulations</SectionTitle>
        </SectionHeader>
        <SectionContent>
          <SimulationList>
            {simulations.map((sim) => (
              <SimulationItem key={sim.id}>
                <SimName>{sim.name}</SimName>
                <SimPnL $positive={sim.pnlPercent >= 0}>
                  {sim.pnlPercent >= 0 ? '+' : ''}{sim.pnlPercent.toFixed(1)}%
                </SimPnL>
                <SimBadge $good={sim.winRate >= 0.6}>
                  {sim.winRate >= 0.7 ? '✓✓' : sim.winRate >= 0.6 ? '✓' : ''}
                </SimBadge>
              </SimulationItem>
            ))}
          </SimulationList>
        </SectionContent>
      </Section>

      <Section style={{ flex: 1 }}>
        <SectionHeader>
          <SectionTitle>AI Insights</SectionTitle>
        </SectionHeader>
        <SectionContent>
          <InsightBox>
            {selectedSymbol
              ? `Analyzing ${selectedSymbol}... NVDA momentum diverging from sector. Consider reducing exposure if correlation continues to break down.`
              : 'Select a symbol to see AI insights'}
          </InsightBox>
        </SectionContent>
      </Section>
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/AnalysisPane.tsx
git commit -m "feat(atlas): add watchlist analysis pane"
```

---

### Task 4: Update WatchlistMode Component

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/modes/WatchlistMode.tsx`

**Step 1: Import and compose components**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { SymbolTable } from './watchlist/SymbolTable';
import { AnalysisPane } from './watchlist/AnalysisPane';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 400px 1fr;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Pane = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

export const WatchlistMode = memo(function WatchlistMode() {
  return (
    <Container>
      <Pane>
        <SymbolTable />
      </Pane>
      <Pane>
        <AnalysisPane />
      </Pane>
    </Container>
  );
});
```

**Step 2: Create index for watchlist folder**

Create `apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/index.ts`:

```typescript
export { SymbolTable } from './SymbolTable';
export { AnalysisPane } from './AnalysisPane';
export { useWatchlistStore } from './watchlistStore';
```

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/modes/WatchlistMode.tsx
git add apps/backbay/client/web/src/components/apps/Atlas/modes/watchlist/
git commit -m "feat(atlas): complete watchlist mode"
```

---

## Part 2: Execute Mode

### Task 5: Update ExecuteMode Component

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/modes/ExecuteMode.tsx`

**Step 1: Implement trading cockpit layout**

```typescript
'use client';

import { memo, useState } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 280px 1fr 320px;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Column = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const ColumnHeader = styled.div`
  padding: 10px 16px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ColumnTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
`;

const ColumnContent = styled.div`
  flex: 1;
  padding: 12px;
  overflow-y: auto;
`;

// Order Book Column
const BookRow = styled.div<{ $side: 'bid' | 'ask' }>`
  display: grid;
  grid-template-columns: 1fr 80px 60px;
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $side }) => ($side === 'bid' ? '#2ecc71' : '#ff6b6b')};
  background: ${({ $side }) => ($side === 'bid' ? 'rgba(46, 204, 113, 0.05)' : 'rgba(255, 107, 107, 0.05)')};
`;

// Order Entry Column
const OrderForm = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const Input = styled.input`
  padding: 10px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBase};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const ButtonRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

const OrderButton = styled.button<{ $side: 'buy' | 'sell' }>`
  padding: 14px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  background: ${({ $side }) => ($side === 'buy' ? '#2ecc71' : '#ff6b6b')};
  border: none;
  border-radius: 4px;
  color: white;
  cursor: pointer;

  &:hover {
    opacity: 0.9;
  }
`;

// Positions Column
const PositionCard = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  margin-bottom: 8px;
`;

const PositionHeader = styled.div`
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const PositionSymbol = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
`;

const PositionPnL = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const PositionMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TotalPnL = styled.div<{ $positive: boolean }>`
  padding: 16px;
  background: ${({ $positive }) => ($positive ? 'rgba(46, 204, 113, 0.1)' : 'rgba(255, 107, 107, 0.1)')};
  border: 1px solid ${({ $positive }) => ($positive ? '#2ecc7144' : '#ff6b6b44')};
  border-radius: 4px;
  text-align: center;
`;

const TotalLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 4px;
`;

const TotalValue = styled.div<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 24px;
  font-weight: 700;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

// Mock data
const mockBook = {
  bids: [
    { price: 97415, size: 1.234, total: 1.234 },
    { price: 97410, size: 2.567, total: 3.801 },
    { price: 97405, size: 0.891, total: 4.692 },
  ],
  asks: [
    { price: 97420, size: 0.567, total: 0.567 },
    { price: 97425, size: 1.234, total: 1.801 },
    { price: 97430, size: 2.345, total: 4.146 },
  ],
};

const mockPositions = [
  { symbol: 'BTCUSDT', side: 'long', size: 0.5, entry: 96500, current: 97420, pnl: 460 },
  { symbol: 'ETHUSDT', side: 'long', size: 2.0, entry: 3150, current: 3180, pnl: 60 },
];

export const ExecuteMode = memo(function ExecuteMode() {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [quantity, setQuantity] = useState('0.01');
  const [price, setPrice] = useState('97420');

  const totalPnL = mockPositions.reduce((sum, p) => sum + p.pnl, 0);

  return (
    <Container>
      {/* Order Book */}
      <Column>
        <ColumnHeader>
          <ColumnTitle>Order Book · {symbol}</ColumnTitle>
        </ColumnHeader>
        <ColumnContent>
          {mockBook.asks.reverse().map((ask, i) => (
            <BookRow key={`ask-${i}`} $side="ask">
              <span>{ask.total.toFixed(3)}</span>
              <span>{ask.size.toFixed(3)}</span>
              <span>{ask.price.toLocaleString()}</span>
            </BookRow>
          ))}
          <div style={{ padding: '8px', textAlign: 'center', borderTop: '1px solid #333', borderBottom: '1px solid #333' }}>
            <span style={{ fontFamily: 'monospace', fontSize: '16px', fontWeight: 700, color: '#d4a84b' }}>
              97,420
            </span>
          </div>
          {mockBook.bids.map((bid, i) => (
            <BookRow key={`bid-${i}`} $side="bid">
              <span>{bid.total.toFixed(3)}</span>
              <span>{bid.size.toFixed(3)}</span>
              <span>{bid.price.toLocaleString()}</span>
            </BookRow>
          ))}
        </ColumnContent>
      </Column>

      {/* Order Entry */}
      <Column>
        <ColumnHeader>
          <ColumnTitle>Order Entry</ColumnTitle>
        </ColumnHeader>
        <ColumnContent>
          <OrderForm>
            <FormGroup>
              <Label>Symbol</Label>
              <Input value={symbol} onChange={(e) => setSymbol(e.target.value)} />
            </FormGroup>
            <FormGroup>
              <Label>Quantity</Label>
              <Input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </FormGroup>
            <FormGroup>
              <Label>Limit Price</Label>
              <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
            </FormGroup>
            <ButtonRow>
              <OrderButton $side="buy">Buy / Long</OrderButton>
              <OrderButton $side="sell">Sell / Short</OrderButton>
            </ButtonRow>
          </OrderForm>
        </ColumnContent>
      </Column>

      {/* Positions & P&L */}
      <Column>
        <ColumnHeader>
          <ColumnTitle>Positions & P/L</ColumnTitle>
        </ColumnHeader>
        <ColumnContent>
          <TotalPnL $positive={totalPnL >= 0}>
            <TotalLabel>Total P&L</TotalLabel>
            <TotalValue $positive={totalPnL >= 0}>
              {totalPnL >= 0 ? '+' : ''}${totalPnL.toLocaleString()}
            </TotalValue>
          </TotalPnL>

          <div style={{ marginTop: 16 }}>
            {mockPositions.map((pos) => (
              <PositionCard key={pos.symbol}>
                <PositionHeader>
                  <PositionSymbol>{pos.symbol}</PositionSymbol>
                  <PositionPnL $positive={pos.pnl >= 0}>
                    {pos.pnl >= 0 ? '+' : ''}${pos.pnl}
                  </PositionPnL>
                </PositionHeader>
                <PositionMeta>
                  {pos.side.toUpperCase()} {pos.size} @ {pos.entry.toLocaleString()} → {pos.current.toLocaleString()}
                </PositionMeta>
              </PositionCard>
            ))}
          </div>
        </ColumnContent>
      </Column>
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/modes/ExecuteMode.tsx
git commit -m "feat(atlas): complete execute mode trading cockpit"
```

---

### Task 6: Final Integration

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/modes/index.ts`

**Step 1: Update exports**

```typescript
export { CanvasMode } from './CanvasMode';
export { ExecuteMode } from './ExecuteMode';
export { WatchlistMode } from './WatchlistMode';
export { SettingsMode } from './SettingsMode';
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/modes/
git commit -m "feat(atlas): complete watchlist and execute modes"
```
