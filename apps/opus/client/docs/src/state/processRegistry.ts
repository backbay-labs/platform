import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Process definition for Opus docs desktop OS
 * Healthcare cluster: diagnostic engines, care protocols, compliance
 */
export interface ProcessDefinition {
  id: string;
  name: string;
  icon: string;
  component: ComponentType<{ windowId: string }>;
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  singleton?: boolean;
}

// Dynamic imports for code splitting
const DocsReader = dynamic(
  () => import('@/components/apps/DocsReader').then((mod) => mod.DocsReader),
  { ssr: false }
);

const ApiReference = dynamic(
  () => import('@/components/apps/ApiReference').then((mod) => mod.ApiReference),
  { ssr: false }
);

const Tutorials = dynamic(
  () => import('@/components/apps/Tutorials').then((mod) => mod.Tutorials),
  { ssr: false }
);

const About = dynamic(
  () => import('@/components/apps/About').then((mod) => mod.About),
  { ssr: false }
);

/**
 * Process registry for Opus healthcare documentation apps
 */
export const processDefinitions: ProcessDefinition[] = [
  {
    id: 'docs',
    name: 'Clinical Documentation',
    icon: '📋',
    component: DocsReader,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 600, height: 400 },
    singleton: false,
  },
  {
    id: 'api',
    name: 'API Reference',
    icon: '⬢',
    component: ApiReference,
    defaultSize: { width: 900, height: 650 },
    minSize: { width: 700, height: 500 },
    singleton: true,
  },
  {
    id: 'tutorials',
    name: 'Diagnostic Tutorials',
    icon: '🔬',
    component: Tutorials,
    defaultSize: { width: 750, height: 550 },
    minSize: { width: 550, height: 400 },
    singleton: false,
  },
  {
    id: 'about',
    name: 'About Opus',
    icon: '⚕',
    component: About,
    defaultSize: { width: 500, height: 420 },
    minSize: { width: 400, height: 320 },
    singleton: true,
  },
];

/**
 * Desktop icon configuration
 */
export interface DesktopIconConfig {
  id: string;
  processId: string;
  label: string;
  icon: string;
}

export const desktopIcons: DesktopIconConfig[] = [
  { id: 'getting-started', processId: 'docs', label: 'Getting Started', icon: '📋' },
  { id: 'care-protocols', processId: 'docs', label: 'Care Protocols', icon: '🏥' },
  { id: 'api-reference', processId: 'api', label: 'API Reference', icon: '⬢' },
  { id: 'tutorials', processId: 'tutorials', label: 'Tutorials', icon: '🔬' },
  { id: 'about', processId: 'about', label: 'About', icon: '⚕' },
];

/**
 * Taskbar pinned apps
 */
export const pinnedApps: DesktopIconConfig[] = [
  { id: 'docs-pinned', processId: 'docs', label: 'Docs', icon: '📋' },
  { id: 'api-pinned', processId: 'api', label: 'API', icon: '⬢' },
];
