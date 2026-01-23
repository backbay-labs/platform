import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Process definition for Providence docs desktop OS
 */
export interface ProcessDefinition {
  id: string;
  name: string;
  icon: string;
  component: ComponentType<{ windowId: string }>;
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  singleton?: boolean;
  kernel?: KernelProcessMapping;
}

export interface KernelProcessMapping {
  concept: string;
  dataSources: string[];
  eventTypes?: string[];
  notes?: string;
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
 * Process registry for Providence documentation apps
 */
export const processDefinitions: ProcessDefinition[] = [
  {
    id: 'docs',
    name: 'Oracle Scrolls',
    icon: '◎',
    component: DocsReader,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 600, height: 400 },
    singleton: false,
  },
  {
    id: 'api',
    name: 'API Codex',
    icon: '⬡',
    component: ApiReference,
    defaultSize: { width: 900, height: 650 },
    minSize: { width: 700, height: 500 },
    singleton: true,
  },
  {
    id: 'tutorials',
    name: 'Vision Guides',
    icon: '◈',
    component: Tutorials,
    defaultSize: { width: 750, height: 550 },
    minSize: { width: 550, height: 400 },
    singleton: false,
  },
  {
    id: 'about',
    name: 'About Providence',
    icon: '⊛',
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
  { id: 'getting-started', processId: 'docs', label: 'Getting Started', icon: '◎' },
  { id: 'core-concepts', processId: 'docs', label: 'Core Concepts', icon: '◈' },
  { id: 'api-reference', processId: 'api', label: 'API Codex', icon: '⬡' },
  { id: 'tutorials', processId: 'tutorials', label: 'Vision Guides', icon: '⊛' },
  { id: 'about', processId: 'about', label: 'About', icon: '⊙' },
];

/**
 * Taskbar pinned apps
 */
export const pinnedApps: DesktopIconConfig[] = [
  { id: 'docs-pinned', processId: 'docs', label: 'Scrolls', icon: '◎' },
  { id: 'api-pinned', processId: 'api', label: 'API', icon: '⬡' },
];
