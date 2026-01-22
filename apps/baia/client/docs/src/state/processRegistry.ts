import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Process definition for Baia docs desktop OS
 * "ARS EX MACHINA" - Where imagination renders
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
 * Process registry for Baia documentation apps
 * Creative studio applications for generative art documentation
 */
export const processDefinitions: ProcessDefinition[] = [
  {
    id: 'docs',
    name: 'Studio Guide',
    icon: '✦',
    component: DocsReader,
    defaultSize: { width: 820, height: 620 },
    minSize: { width: 600, height: 400 },
    singleton: false,
  },
  {
    id: 'api',
    name: 'API Reference',
    icon: '◈',
    component: ApiReference,
    defaultSize: { width: 920, height: 680 },
    minSize: { width: 700, height: 500 },
    singleton: true,
  },
  {
    id: 'tutorials',
    name: 'Tutorials',
    icon: '❖',
    component: Tutorials,
    defaultSize: { width: 780, height: 580 },
    minSize: { width: 550, height: 400 },
    singleton: false,
  },
  {
    id: 'about',
    name: 'About Baia',
    icon: '✦',
    component: About,
    defaultSize: { width: 520, height: 440 },
    minSize: { width: 400, height: 340 },
    singleton: true,
  },
];

/**
 * Desktop icon configuration
 * Creative studio workspace icons
 */
export interface DesktopIconConfig {
  id: string;
  processId: string;
  label: string;
  icon: string;
}

export const desktopIcons: DesktopIconConfig[] = [
  { id: 'getting-started', processId: 'docs', label: 'Getting Started', icon: '✦' },
  { id: 'neural-canvas', processId: 'docs', label: 'Neural Canvas', icon: '◐' },
  { id: 'api-reference', processId: 'api', label: 'API Reference', icon: '◈' },
  { id: 'tutorials', processId: 'tutorials', label: 'Tutorials', icon: '❖' },
  { id: 'about', processId: 'about', label: 'About', icon: '◇' },
];

/**
 * Taskbar pinned apps
 */
export const pinnedApps: DesktopIconConfig[] = [
  { id: 'docs-pinned', processId: 'docs', label: 'Studio', icon: '✦' },
  { id: 'api-pinned', processId: 'api', label: 'API', icon: '◈' },
];
