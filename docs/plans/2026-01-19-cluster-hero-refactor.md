# Cluster Hero Refactor

Replace the Dossier component with ClusterHero for all cluster and node landing pages in Backbay.

## Overview

Currently, clusters (Alexandria, Alpha, Opus) and nodes (KDoT, Aegis) open a text-based Dossier component. This refactor replaces that with the new ClusterHero component from bb-ui, which provides an immersive fullscreen video hero experience with atmospheric effects.

## Changes

### 1. bb-ui: Extend ClusterId Type

**File:** `packages/bb-ui/src/components/ClusterHero/types.ts`

```typescript
// Before
export type ClusterId = 'alexandria' | 'alpha' | 'opus' | 'baia';

// After
export type ClusterId = 'alexandria' | 'alpha' | 'opus' | 'baia' | 'kdot' | 'aegis';
```

### 2. bb-ui: Add KDoT and Aegis Configs

**File:** `packages/bb-ui/src/components/ClusterHero/config.ts`

Add two new entries to `CLUSTER_CONFIGS`:

```typescript
kdot: {
  id: 'kdot',
  name: 'KDoT',
  tagline: 'The mesh that connects',
  videoSrc: '/videos/clusters/kdot.mp4',
  videoPoster: '/videos/clusters/kdot-poster.jpg',
  accentColor: '#00D4AA',
  accentColorRGB: '0, 212, 170',
  atmosphere: {
    fog: {
      type: 'mist',
      color: '#00D4AA',
      intensity: 0.4,
    },
  },
  buttons: [
    { label: 'Launch', href: '/clusters/kdot', variant: 'primary' },
    { label: 'Docs', href: '/docs/kdot', variant: 'secondary' },
    { label: 'Status', href: '/status/kdot', variant: 'ghost' },
  ],
},

aegis: {
  id: 'aegis',
  name: 'Aegis',
  tagline: 'Shield of the realm',
  videoSrc: '/videos/clusters/aegis.mp4',
  videoPoster: '/videos/clusters/aegis-poster.jpg',
  accentColor: '#4A7BF7',
  accentColorRGB: '74, 123, 247',
  atmosphere: {
    light: {
      type: 'bloom',
      color: '#4A7BF7',
      intensity: 0.5,
    },
  },
  buttons: [
    { label: 'Launch', href: '/clusters/aegis', variant: 'primary' },
    { label: 'Docs', href: '/docs/aegis', variant: 'secondary' },
    { label: 'Audit', href: '/audit/aegis', variant: 'ghost' },
  ],
},
```

### 3. Backbay: Create ClusterHero App Component

**New directory:** `apps/backbay/client/web/src/components/apps/ClusterHero/`

**File:** `ClusterHero.tsx`
```typescript
'use client';

import { ClusterHero as BBClusterHero, type ClusterId } from '@backbay/bb-ui';

interface ClusterHeroAppProps {
  id: string;
  documentId?: string;
}

export function ClusterHero({ documentId = 'alexandria' }: ClusterHeroAppProps) {
  return (
    <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
      <BBClusterHero cluster={documentId as ClusterId} />
    </div>
  );
}
```

**File:** `index.ts`
```typescript
export { ClusterHero } from './ClusterHero';
```

### 4. Backbay: Update Process Registry

**File:** `apps/backbay/client/web/src/state/processRegistry.ts`

Replace Dossier import:
```typescript
// Remove
const Dossier = dynamic(
  () => import('@/components/apps/Dossier').then((mod) => mod.Dossier),
  { ssr: false, loading: () => null }
);

// Add
const ClusterHero = dynamic(
  () => import('@/components/apps/ClusterHero').then((mod) => mod.ClusterHero),
  { ssr: false, loading: () => null }
);
```

Replace dossier process definition:
```typescript
// Remove 'dossier' entry, add 'clusterhero'
clusterhero: {
  Component: ClusterHero,
  title: 'Cluster',
  icon: 'dossier',
  defaultSize: { width: 900, height: 700 },
  minSize: { width: 800, height: 600 },
  windowType: 'cluster',
},
```

Update all icon configs that reference `processId: 'dossier'` to use `processId: 'clusterhero'`:
- Alexandria, Alpha, Opus (clusters group)
- KDoT, Aegis (nodes group)
- desktopIcons array entries

### 5. Backbay: Remove Dossier Component

**Delete directory:** `apps/backbay/client/web/src/components/apps/Dossier/`

Files to delete:
- `Dossier.tsx`
- `DossierSidebar.tsx`
- `dossierData.ts`
- `index.ts`

## Video Assets

Placeholder video paths are used for now:
- `/videos/clusters/kdot.mp4` + poster
- `/videos/clusters/aegis.mp4` + poster

These will be created later alongside the existing cluster videos.

## Testing

After implementation:
1. Click each cluster icon (Alexandria, Alpha, Opus, Baia) - should open ClusterHero
2. Click each node icon (KDoT, Aegis) - should open ClusterHero with correct config
3. Verify window sizing behaves correctly (900x700 default, cluster window type)
4. Verify atmospheric effects render (dust motes, fog, godrays depending on config)
