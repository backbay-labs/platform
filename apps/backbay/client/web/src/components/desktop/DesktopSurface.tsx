'use client';

import { useEffect } from 'react';
import styled from 'styled-components';
import { IconGrid } from './IconGrid';
import { PurseSurface } from '@/components/purse/PurseSurface';
import {
  usePurseStore,
  type ChainBalance,
  type ChainConnection,
  type PurseChain,
} from '@/state/purseStore';

const Surface = styled.div<{ $purseOpen: boolean }>`
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: ${({ $purseOpen }) => ($purseOpen ? '240px minmax(0, 1fr)' : '1fr')};
  gap: ${({ $purseOpen }) => ($purseOpen ? '24px' : '0')};
  align-items: start;
`;

const PurseSlot = styled.div`
  position: relative;
  min-height: 100%;
`;

export function DesktopSurface() {
  const isPurseOpen = usePurseStore((state) => state.isOpen);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'backbay-purse') return;
      if (!event.newValue) {
        usePurseStore.setState({ isOpen: false, connections: {}, balances: {} });
        return;
      }
      try {
        const payload = JSON.parse(event.newValue) as {
          state?: {
            isOpen?: boolean;
            connections?: Partial<Record<PurseChain, ChainConnection>>;
            balances?: Partial<Record<PurseChain, ChainBalance>>;
          };
        };
        if (!payload.state) return;
        usePurseStore.setState({
          isOpen: payload.state.isOpen ?? usePurseStore.getState().isOpen,
          connections: payload.state.connections ?? {},
          balances: payload.state.balances ?? {},
        });
      } catch {
        return;
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <Surface $purseOpen={isPurseOpen}>
      <IconGrid variant={isPurseOpen ? 'purse' : 'full'} />
      {isPurseOpen && (
        <PurseSlot>
          <PurseSurface />
        </PurseSlot>
      )}
    </Surface>
  );
}
