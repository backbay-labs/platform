'use client';

import { useMemo } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';

export function useSolanaWallet() {
  const { connection } = useConnection();
  const {
    publicKey,
    wallet,
    wallets,
    select,
    connect,
    disconnect,
    connected,
    connecting,
    sendTransaction,
  } = useWallet();

  const address = useMemo(() => publicKey?.toBase58() ?? null, [publicKey]);
  const availableWallets = useMemo(
    () =>
      wallets.filter(
        (adapter) =>
          adapter.readyState === WalletReadyState.Installed ||
          adapter.readyState === WalletReadyState.Loadable
      ),
    [wallets]
  );
  const selectedWalletName = wallet?.adapter.name ?? null;

  const connectWallet = async (walletName?: string) => {
    if (connected) return;
    if (!availableWallets.length) {
      throw new Error('No Solana wallet adapters available');
    }
    const targetName = walletName ?? selectedWalletName;
    if (!targetName) {
      throw new Error('Select a Solana wallet');
    }
    select(targetName);
    await connect();
  };

  return {
    connection,
    address,
    publicKey,
    connectWallet,
    disconnectWallet: disconnect,
    sendTransaction,
    connected,
    connecting,
    wallets: availableWallets,
    selectedWalletName,
    selectWallet: select,
  };
}
