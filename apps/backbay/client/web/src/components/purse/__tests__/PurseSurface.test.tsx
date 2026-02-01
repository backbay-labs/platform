import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/lib/theme';
import { PurseSurface } from '../PurseSurface';
import { usePurseStore } from '@/state/purseStore';
import { useAuthStore } from '@/state/authStore';

const mockConnection = {
  getBalance: vi.fn().mockResolvedValue(0),
  getParsedTokenAccountsByOwner: vi.fn().mockResolvedValue({ value: [] }),
  getSignaturesForAddress: vi.fn().mockResolvedValue([]),
  getFeeForMessage: vi.fn().mockResolvedValue({ value: 5000 }),
};

vi.mock('@/hooks/useSolanaWallet', () => ({
  useSolanaWallet: () => ({
    address: null,
    publicKey: null,
    connection: mockConnection,
    connectWallet: vi.fn(),
    disconnectWallet: vi.fn(),
    sendTransaction: vi.fn(),
    connected: false,
    wallets: [],
    selectedWalletName: null,
    selectWallet: vi.fn(),
  }),
}));

const connectEvmWallet = vi.fn().mockResolvedValue({
  address: '0x1111111111111111111111111111111111111111',
  chainId: '1',
});
const getEvmBalance = vi.fn().mockResolvedValue(1000000000000000000n);

vi.mock('@/lib/wallet/evmWallet', () => ({
  connectEvmWallet,
  disconnectEvmWallet: vi.fn(),
  getEvmAccounts: vi.fn().mockResolvedValue([]),
  getEvmBalance,
  getEvmChainId: vi.fn().mockResolvedValue('1'),
  subscribeEvmEvents: vi.fn().mockResolvedValue(() => {}),
  estimateEvmFee: vi.fn().mockResolvedValue({ gasLimit: 21000n, gasPrice: 1n, fee: 21000n }),
  sendEvmTransaction: vi.fn().mockResolvedValue('0xhash'),
  readErc20Balance: vi.fn().mockResolvedValue(0n),
  getEvmBlockNumber: vi.fn().mockResolvedValue(0),
  getEvmBlockTimestamp: vi.fn().mockResolvedValue(0),
  getEvmTokenTransferLogs: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/wallet/starknetController', () => ({
  connectStarknetController: vi.fn(),
  disconnectController: vi.fn(),
  executeControllerCalls: vi.fn(),
  getControllerSession: vi.fn().mockResolvedValue({ valid: false }),
  getControllerTransactions: vi.fn().mockResolvedValue([]),
  getStarknetBalance: vi.fn().mockResolvedValue(0n),
  getStarknetTokenBalance: vi.fn().mockResolvedValue(0n),
  getStarknetTransferEvents: vi.fn().mockResolvedValue([]),
}));

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

beforeEach(() => {
  usePurseStore.setState({
    isOpen: true,
    connections: {},
    balances: {},
  });
  useAuthStore.setState({
    user: {
      id: 'user-1',
      username: 'user',
      displayName: 'User',
      clearanceLevel: 1,
      createdAt: Date.now(),
    },
    isAuthenticated: true,
  });
  connectEvmWallet.mockClear();
});

describe('PurseSurface', () => {
  it('connects and disconnects the EVM wallet', async () => {
    renderWithTheme(<PurseSurface />);

    const connectButtons = screen.getAllByRole('button', { name: /connect/i });
    fireEvent.click(connectButtons[0]);

    await waitFor(() => {
      expect(connectEvmWallet).toHaveBeenCalled();
    });

    expect(usePurseStore.getState().connections.evm?.address).toBe(
      '0x1111111111111111111111111111111111111111'
    );

    const disconnectButton = await screen.findByRole('button', { name: /disconnect/i });
    fireEvent.click(disconnectButton);

    await waitFor(() => {
      expect(usePurseStore.getState().connections.evm).toBeUndefined();
    });
  });

  it('rehydrates existing connections and balances', () => {
    getEvmBalance.mockResolvedValueOnce(2500000000000000000n);
    usePurseStore.setState({
      connections: {
        evm: {
          chain: 'evm',
          address: '0xabc',
          connectedAt: Date.now(),
          chainId: '1',
        },
      },
      balances: {
        evm: {
          chain: 'evm',
          amount: '2.5000',
          symbol: 'ETH',
          updatedAt: Date.now(),
        },
      },
    });

    renderWithTheme(<PurseSurface />);

    expect(screen.getByText(/2.5000/)).toBeInTheDocument();
  });
});
