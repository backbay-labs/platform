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
