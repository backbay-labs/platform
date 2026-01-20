'use client';

import { ClusterHero as BBClusterHero, UiThemeProvider, type ClusterId } from '@backbay/bb-ui';

interface ClusterHeroAppProps {
  id: string;
  documentId?: string;
}

export function ClusterHero({ documentId = 'alexandria' }: ClusterHeroAppProps) {
  return (
    <UiThemeProvider>
      <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
        <BBClusterHero cluster={documentId as ClusterId} className="!min-h-full h-full" />
      </div>
    </UiThemeProvider>
  );
}
