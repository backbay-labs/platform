'use client';

import { Suspense, useMemo } from 'react';
import styled from 'styled-components';
import { useWindowStore } from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { processRegistry } from '@/state/processRegistry';
import { Window } from './Window';

const Container = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }
`;

const LoadingFallback = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
`;

export function WindowContainer() {
  // Get raw maps from stores
  const windowsMap = useWindowStore((state) => state.windows);
  const processesMap = useProcessStore((state) => state.processes);

  // Memoize the arrays to prevent unnecessary re-renders
  const windowIds = useMemo(() => Array.from(windowsMap.keys()), [windowsMap]);

  return (
    <Container>
      {windowIds.map((windowId) => {
        const w = windowsMap.get(windowId);
        if (!w) return null;

        // Find the process instance for this window
        const processInstance = Array.from(processesMap.values()).find(
          (p) => p.windowId === w.id
        );

        // Get the component from registry
        const definition = processRegistry[w.appId];
        if (!definition) {
          return null;
        }

        const AppComponent = definition.Component;

        return (
          <Window key={w.id} id={w.id}>
            <Suspense fallback={<LoadingFallback>INITIALIZING...</LoadingFallback>}>
              <AppComponent
                id={w.id}
                {...(processInstance?.args || {})}
              />
            </Suspense>
          </Window>
        );
      })}
    </Container>
  );
}
