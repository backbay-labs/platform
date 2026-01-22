'use client';

import { ClusterHero as BBClusterHero, UiThemeProvider, type ClusterId } from '@backbay/bb-ui';

interface ClusterHeroAppProps {
  id: string;
  documentId?: string;
}

export function ClusterHero({ documentId = 'alexandria' }: ClusterHeroAppProps) {
  return (
    <UiThemeProvider>
      <div style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
      }}>
        <BBClusterHero
          cluster={documentId as ClusterId}
          className="!min-h-0 !h-full w-full"
        />
      </div>
    </UiThemeProvider>
  );
}
