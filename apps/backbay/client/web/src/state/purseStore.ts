import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type PurseChain = 'evm' | 'starknet' | 'solana';

export interface ChainConnection {
  chain: PurseChain;
  address: string;
  connectedAt: number;
  chainId?: string;
  sessionId?: string;
  provider?: string;
}

export interface ChainBalance {
  chain: PurseChain;
  amount: string;
  symbol: string;
  updatedAt: number;
}

interface PurseState {
  isOpen: boolean;
  connections: Partial<Record<PurseChain, ChainConnection>>;
  balances: Partial<Record<PurseChain, ChainBalance>>;

  open: () => void;
  close: () => void;
  toggle: () => void;

  connect: (chain: PurseChain, address: string, meta?: Partial<ChainConnection>) => void;
  setConnection: (chain: PurseChain, connection: ChainConnection | null) => void;
  disconnect: (chain: PurseChain) => void;
  clear: () => void;
  setBalance: (chain: PurseChain, balance: ChainBalance | null) => void;
}

export const usePurseStore = create<PurseState>()(
  persist(
    (set) => ({
      isOpen: false,
      connections: {},
      balances: {},

      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
      toggle: () => set((state) => ({ isOpen: !state.isOpen })),

      connect: (chain, address, meta) =>
        set((state) => ({
          connections: {
            ...state.connections,
            [chain]: {
              chain,
              address,
              connectedAt: Date.now(),
              ...meta,
            },
          },
        })),

      setConnection: (chain, connection) =>
        set((state) => {
          const next = { ...state.connections };
          if (connection) {
            next[chain] = connection;
          } else {
            delete next[chain];
          }
          return { connections: next };
        }),

      disconnect: (chain) =>
        set((state) => {
          const nextConnections = { ...state.connections };
          const nextBalances = { ...state.balances };
          delete nextConnections[chain];
          delete nextBalances[chain];
          return { connections: nextConnections, balances: nextBalances };
        }),

      clear: () => set({ connections: {}, balances: {} }),

      setBalance: (chain, balance) =>
        set((state) => {
          const next = { ...state.balances };
          if (balance) {
            next[chain] = balance;
          } else {
            delete next[chain];
          }
          return { balances: next };
        }),
    }),
    {
      name: 'backbay-purse',
      partialize: (state) => ({
        isOpen: state.isOpen,
        connections: state.connections,
        balances: state.balances,
      }),
    }
  )
);
