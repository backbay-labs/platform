'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import styled from 'styled-components';
import { usePurseStore } from '@/state/purseStore';
import { useAuthStore } from '@/state/authStore';
import { setWalletSessionToken } from '@/lib/api/client';

const Container = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at top, rgba(212, 168, 75, 0.08), transparent 50%);
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
`;

function PurseCallbackContent() {
  const params = useSearchParams();
  const router = useRouter();
  const setConnection = usePurseStore((state) => state.setConnection);
  const connectWallet = useAuthStore((state) => state.connectWallet);
  const [message, setMessage] = useState('Syncing purse session...');

  useEffect(() => {
    const sessionId = params.get('session_id');
    const address = params.get('address');
    const error = params.get('error');

    if (error) {
      setMessage('Cartridge connection failed');
      setTimeout(() => router.replace('/'), 1400);
      return;
    }

    if (sessionId && address) {
      setConnection('starknet', {
        chain: 'starknet',
        address,
        connectedAt: Date.now(),
        sessionId,
        provider: 'Cartridge',
      });
      connectWallet(address);
      setWalletSessionToken(address, sessionId);
      setMessage('Cartridge session linked');
      setTimeout(() => router.replace('/'), 900);
      return;
    }

    setMessage('Missing session data');
    setTimeout(() => router.replace('/'), 1400);
  }, [params, router, setConnection, connectWallet]);

  return <Container>{message}</Container>;
}

export default function PurseCallbackPage() {
  return (
    <Suspense fallback={<Container>Syncing purse session...</Container>}>
      <PurseCallbackContent />
    </Suspense>
  );
}
