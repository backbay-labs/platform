import { describe, it, expect, beforeEach } from 'vitest';
import { usePurseStore } from '../purseStore';

beforeEach(() => {
  usePurseStore.setState({
    isOpen: false,
    connections: {},
    balances: {},
  });
});

describe('purseStore', () => {
  it('connects and disconnects a chain', () => {
    const { connect, disconnect } = usePurseStore.getState();

    connect('evm', '0xabc', { chainId: '1' });
    expect(usePurseStore.getState().connections.evm?.address).toBe('0xabc');

    disconnect('evm');
    expect(usePurseStore.getState().connections.evm).toBeUndefined();
  });

  it('tracks balances and clears on disconnect', () => {
    const { connect, setBalance, disconnect } = usePurseStore.getState();

    connect('solana', 'solana-address');
    setBalance('solana', {
      chain: 'solana',
      amount: '1.23',
      symbol: 'SOL',
      updatedAt: Date.now(),
    });

    expect(usePurseStore.getState().balances.solana?.amount).toBe('1.23');

    disconnect('solana');
    expect(usePurseStore.getState().balances.solana).toBeUndefined();
  });

  it('toggles open state', () => {
    const { toggle } = usePurseStore.getState();
    toggle();
    expect(usePurseStore.getState().isOpen).toBe(true);
    toggle();
    expect(usePurseStore.getState().isOpen).toBe(false);
  });
});
