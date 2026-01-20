'use client';

import { useMemo } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';

export function useSolanaWallet() {
  const { connection } = useConnection();
  const {
    publicKey,
    wallets,
    select,
    connect,
    disconnect,
    connected,
    connecting,
  } = useWallet();

  const address = useMemo(() => publicKey?.toBase58() ?? null, [publicKey]);

  const connectWallet = async () => {
    if (connected) return;
    if (!wallets.length) {
      throw new Error('No Solana wallet adapters available');
    }
    const installed = wallets.find(
      (wallet) => wallet.readyState === WalletReadyState.Installed
    );
    const target = installed ?? wallets[0];
    if (target) {
      select(target.adapter.name);
    }
    await connect();
  };

  return {
    connection,
    address,
    connectWallet,
    disconnectWallet: disconnect,
    connected,
    connecting,
    wallets,
  };
}
