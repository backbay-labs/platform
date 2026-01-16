import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

export interface ProcessDefinition {
  Component: ComponentType<{ id: string }>;
  title: string;
  icon: string;
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  singleton?: boolean; // Only one instance allowed
  backgroundColor?: string;
}

// Dynamic imports for code splitting (ssr: false since these use browser APIs)
const Terminal = dynamic(
  () => import('@/components/apps/Terminal').then((mod) => mod.Terminal),
  { ssr: false }
);

const Dossier = dynamic(
  () => import('@/components/apps/Dossier').then((mod) => mod.Dossier),
  { ssr: false, loading: () => null }
);

const Musicae = dynamic(
  () => import('@/components/apps/Musicae').then((mod) => mod.Musicae),
  { ssr: false }
);

const Baia = dynamic(
  () => import('@/components/apps/Baia').then((mod) => mod.Baia),
  { ssr: false }
);

const Play = dynamic(
  () => import('@/components/apps/Play').then((mod) => mod.Play),
  { ssr: false }
);

const Brief = dynamic(
  () => import('@/components/apps/Brief').then((mod) => mod.Brief),
  { ssr: false }
);

const Exchange = dynamic(
  () => import('@/components/apps/Exchange').then((mod) => mod.Exchange),
  { ssr: false }
);

// Economy Apps
const Portfolio = dynamic(
  () => import('@/components/apps/Portfolio').then((mod) => mod.Portfolio),
  { ssr: false }
);

const Vault = dynamic(
  () => import('@/components/apps/Vault').then((mod) => mod.Vault),
  { ssr: false }
);

// Operations Apps
const Ops = dynamic(
  () => import('@/components/apps/Ops').then((mod) => mod.Ops),
  { ssr: false }
);

const Verify = dynamic(
  () => import('@/components/apps/Verify').then((mod) => mod.Verify),
  { ssr: false }
);

const Nodes = dynamic(
  () => import('@/components/apps/Nodes').then((mod) => mod.Nodes),
  { ssr: false }
);

// World Apps
const Live = dynamic(
  () => import('@/components/apps/Live').then((mod) => mod.Live),
  { ssr: false }
);

const Atlas = dynamic(
  () => import('@/components/apps/Atlas').then((mod) => mod.Atlas),
  { ssr: false }
);

export const processRegistry: Record<string, ProcessDefinition> = {
  terminal: {
    Component: Terminal,
    title: 'Terminal',
    icon: '☠',
    defaultSize: { width: 720, height: 480 },
    minSize: { width: 400, height: 300 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  dossier: {
    Component: Dossier,
    title: 'Dossier',
    icon: '📋',
    defaultSize: { width: 700, height: 520 },
    minSize: { width: 500, height: 400 },
  },
  musicae: {
    Component: Musicae,
    title: 'Musicae',
    icon: '♫',
    defaultSize: { width: 380, height: 420 },
    minSize: { width: 340, height: 360 },
    singleton: true,
  },
  baia: {
    Component: Baia,
    title: 'Baia',
    icon: '◈',
    defaultSize: { width: 600, height: 500 },
    minSize: { width: 500, height: 400 },
  },
  play: {
    Component: Play,
    title: 'Play',
    icon: '▣',
    defaultSize: { width: 680, height: 560 },
    minSize: { width: 560, height: 460 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  brief: {
    Component: Brief,
    title: 'Brief',
    icon: '◫',
    defaultSize: { width: 420, height: 340 },
    minSize: { width: 320, height: 280 },
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  exchange: {
    Component: Exchange,
    title: 'Exchange',
    icon: '⬡',
    defaultSize: { width: 720, height: 560 },
    minSize: { width: 600, height: 480 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  // Economy Apps
  portfolio: {
    Component: Portfolio,
    title: 'Portfolio',
    icon: '◈',
    defaultSize: { width: 720, height: 520 },
    minSize: { width: 600, height: 420 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  vault: {
    Component: Vault,
    title: 'Vault',
    icon: '⬡',
    defaultSize: { width: 680, height: 540 },
    minSize: { width: 560, height: 440 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  // Operations Apps
  ops: {
    Component: Ops,
    title: 'Ops',
    icon: '⚙',
    defaultSize: { width: 760, height: 560 },
    minSize: { width: 640, height: 480 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  verify: {
    Component: Verify,
    title: 'Verify',
    icon: '✓',
    defaultSize: { width: 720, height: 540 },
    minSize: { width: 600, height: 440 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  nodes: {
    Component: Nodes,
    title: 'Nodes',
    icon: '⬢',
    defaultSize: { width: 740, height: 560 },
    minSize: { width: 620, height: 460 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  // World Apps
  live: {
    Component: Live,
    title: 'Live',
    icon: '◉',
    defaultSize: { width: 680, height: 520 },
    minSize: { width: 560, height: 420 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
  atlas: {
    Component: Atlas,
    title: 'Atlas',
    icon: '◬',
    defaultSize: { width: 720, height: 560 },
    minSize: { width: 600, height: 460 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
  },
};

// Desktop icon configurations with process mappings
export interface DesktopIconConfig {
  id: string;
  processId: string;
  icon: string;
  label: string;
  // For dossier viewer, which document to open
  documentId?: string;
  // Optional classification and status for icon display
  classification?: 'CORE' | 'CIV' | 'NET' | 'SYS';
  status?: 'ACTIVE' | 'STANDBY' | 'PENDING' | 'LOCKED';
}

// Icon group structure for desktop grid layout
export interface IconGroup {
  id: string;
  label?: string;
  icons: DesktopIconConfig[];
}

// Desktop icons - venues/platforms and nodes (original layout)
export const desktopIcons: DesktopIconConfig[] = [
  // Premier Platforms (open dossier with specific doc)
  { id: 'origin', processId: 'dossier', icon: '◉', label: 'Origin', documentId: 'origin' },
  { id: 'medica', processId: 'dossier', icon: '⚕', label: 'Medica', documentId: 'medica' },
  { id: 'imperium', processId: 'dossier', icon: '⚔', label: 'Imperium', documentId: 'imperium' },
  // Open Source
  { id: 'cod3x', processId: 'dossier', icon: '⟁', label: 'Cod3x', documentId: 'cod3x' },
  { id: 'glia', processId: 'dossier', icon: '◇', label: 'Glia', documentId: 'glia' },
  { id: 'aegis', processId: 'dossier', icon: '⛊', label: 'Aegis Net', documentId: 'aegis' },
  // System & Apps
  { id: 'terminal', processId: 'terminal', icon: '☠', label: 'Terminal' },
  { id: 'musicae', processId: 'musicae', icon: '♫', label: 'Musicae' },
  { id: 'baia', processId: 'baia', icon: '◈', label: 'Baia' },
  { id: 'play', processId: 'play', icon: '▣', label: 'Play' },
];

// Grouped icon layout for desktop grid (platforms/network only - system apps are in taskbar)
export const iconGroups: IconGroup[] = [
  {
    id: 'platforms',
    label: 'Platforms',
    icons: [
      { id: 'origin', processId: 'dossier', icon: '◉', label: 'Origin', documentId: 'origin', classification: 'CORE', status: 'ACTIVE' },
      { id: 'medica', processId: 'dossier', icon: '⚕', label: 'Medica', documentId: 'medica', classification: 'CORE', status: 'ACTIVE' },
      { id: 'imperium', processId: 'dossier', icon: '⚔', label: 'Imperium', documentId: 'imperium', classification: 'CORE', status: 'STANDBY' },
    ],
  },
  {
    id: 'network',
    label: 'Network',
    icons: [
      { id: 'cod3x', processId: 'dossier', icon: '⟁', label: 'Cod3x', documentId: 'cod3x', classification: 'NET', status: 'ACTIVE' },
      { id: 'glia', processId: 'dossier', icon: '◇', label: 'Glia', documentId: 'glia', classification: 'NET', status: 'ACTIVE' },
      { id: 'aegis', processId: 'dossier', icon: '⛊', label: 'Aegis', documentId: 'aegis', classification: 'NET', status: 'PENDING' },
    ],
  },
];

// All apps accessible from start menu (includes new economy/ops apps)
export const allApps: DesktopIconConfig[] = [
  ...desktopIcons,
  // Economy Apps
  { id: 'exchange', processId: 'exchange', icon: '⬡', label: 'Exchange' },
  { id: 'portfolio', processId: 'portfolio', icon: '◈', label: 'Portfolio' },
  { id: 'vault', processId: 'vault', icon: '⬡', label: 'Vault' },
  // Operations Apps
  { id: 'ops', processId: 'ops', icon: '⚙', label: 'Ops' },
  { id: 'verify', processId: 'verify', icon: '✓', label: 'Verify' },
  { id: 'nodes', processId: 'nodes', icon: '⬢', label: 'Nodes' },
  // World Apps
  { id: 'live', processId: 'live', icon: '◉', label: 'Live' },
  { id: 'atlas', processId: 'atlas', icon: '◬', label: 'Atlas' },
];

// Taskbar pinned apps - system utilities shown in taskbar
export const taskbarApps: DesktopIconConfig[] = [
  { id: 'terminal', processId: 'terminal', icon: '☠', label: 'Terminal', classification: 'SYS', status: 'ACTIVE' },
  { id: 'musicae', processId: 'musicae', icon: '♫', label: 'Musicae', classification: 'CIV', status: 'ACTIVE' },
  { id: 'baia', processId: 'baia', icon: '◈', label: 'Baia', classification: 'CIV', status: 'ACTIVE' },
  { id: 'play', processId: 'play', icon: '▣', label: 'Play', classification: 'CIV', status: 'ACTIVE' },
];

// Default sidebar apps for StartMenu quick access (core apps)
export const defaultSidebarApps: DesktopIconConfig[] = [
  { id: 'exchange', processId: 'exchange', icon: '⬡', label: 'Exchange', classification: 'CORE', status: 'ACTIVE' },
  { id: 'portfolio', processId: 'portfolio', icon: '◈', label: 'Portfolio', classification: 'CORE', status: 'ACTIVE' },
  { id: 'atlas', processId: 'atlas', icon: '◬', label: 'Atlas', classification: 'CORE', status: 'ACTIVE' },
  { id: 'ops', processId: 'ops', icon: '⚙', label: 'Ops', classification: 'CORE', status: 'ACTIVE' },
];

// Legacy alias for backwards compatibility
export const pinnedApps = taskbarApps;
