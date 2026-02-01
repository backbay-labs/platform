'use client';

import { useMemo, type ReactNode } from 'react';
import { SpeakeasyProvider } from '@backbay/bb-ui/speakeasy';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from '@solana/wallet-adapter-wallets';

const DEFAULT_SOLANA_RPC =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';

export function WalletProviders({ children }: { children: ReactNode }) {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  return (
    <SpeakeasyProvider
      issuer="backbay-web:speakeasy"
      doormanConfig={{ panicAction: 'decoy' }}
    >
      <ConnectionProvider endpoint={DEFAULT_SOLANA_RPC}>
        <WalletProvider wallets={wallets} autoConnect={false}>
          {children}
        </WalletProvider>
      </ConnectionProvider>
    </SpeakeasyProvider>
  );
}
