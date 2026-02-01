import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { AppIconName } from '@/types/iconography';

// Window types for Hyprland-style sizing behavior
// cluster = near full-screen immersive (Alexandria, Alpha, Opus, Baia)
// node = standard windows (KDoT, Aegis, and utility apps)
export type WindowType = 'cluster' | 'node';

export interface ProcessDefinition {
  Component: ComponentType<{ id: string }>;
  title: string;
  icon: AppIconName;
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  singleton?: boolean; // Only one instance allowed
  backgroundColor?: string;
  // Hyprland-style window behavior
  windowType?: WindowType; // cluster = near-fullscreen, node = standard, utility = compact
  // App provides its own chrome (control strip) instead of window titlebar
  hideWindowTitlebar?: boolean;
}

// Dynamic imports for code splitting (ssr: false since these use browser APIs)
const Terminal = dynamic(
  () => import('@/components/apps/Terminal').then((mod) => mod.Terminal),
  { ssr: false }
);

const ClusterHero = dynamic(
  () => import('@/components/apps/ClusterHero').then((mod) => mod.ClusterHero),
  { ssr: false, loading: () => null }
);

const Musicae = dynamic(
  () => import('@/components/apps/Musicae').then((mod) => mod.Musicae),
  { ssr: false }
);

const NpcTv = dynamic(
  () => import('@/components/apps/NpcTv').then((mod) => mod.NpcTv),
  { ssr: false }
);

const Baia = dynamic(
  () => import('@/components/apps/Baia').then((mod) => mod.Baia),
  { ssr: false }
);

const SigilForge = dynamic(
  () => import('@/components/apps/Baia').then((mod) => mod.Baia),
  { ssr: false }
);

const BayChat = dynamic(
  () => import('@/components/apps/BayChat').then((mod) => mod.BayChat),
  { ssr: false }
);

const SpeakeasyDirectory = dynamic(
  () => import('@/components/apps/SpeakeasyDirectory').then((mod) => mod.SpeakeasyDirectory),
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

// Creator Suite Apps
const Canon = dynamic(
  () => import('@/components/apps/Canon').then((mod) => mod.Canon),
  { ssr: false }
);

const Forge = dynamic(
  () => import('@/components/apps/Forge').then((mod) => mod.Forge),
  { ssr: false }
);

const CathedralConsole = dynamic(
  () => import('@/components/apps/CathedralConsole').then((mod) => mod.CathedralConsole),
  { ssr: false }
);

const GraphLensCathedral = dynamic(
  () => import('@/components/apps/GraphLensCathedral').then((mod) => mod.GraphLensCathedral),
  { ssr: false }
);

const Console = dynamic(
  () => import('@/components/apps/Console').then((mod) => mod.Console),
  { ssr: false }
);

// Security Apps
const Providence = dynamic(
  () => import('@/components/apps/Providence').then((mod) => mod.Providence),
  { ssr: false }
);

export const processRegistry: Record<string, ProcessDefinition> = {
  // ═══════════════════════════════════════════════════════════════════════════
  // CLUSTERS - Near full-screen immersive experiences
  // Alexandria, Alpha, Opus, Baia - the flagship industry marketplaces
  // ═══════════════════════════════════════════════════════════════════════════
  clusterhero: {
    Component: ClusterHero,
    title: 'Cluster',
    icon: 'dossier',
    defaultSize: { width: 900, height: 700 },
    minSize: { width: 800, height: 600 },
    windowType: 'cluster',
  },
  baia: {
    Component: ClusterHero,
    title: 'Baia',
    icon: 'baia',
    defaultSize: { width: 900, height: 700 },
    minSize: { width: 800, height: 600 },
    windowType: 'cluster', // Generative art cluster hero
  },
  sigilforge: {
    Component: SigilForge,
    title: 'Consecrate',
    icon: 'baia',
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 600, height: 480 },
    windowType: 'node', // Generative culture & art consecrator
  },
  baychat: {
    Component: BayChat,
    title: 'BayChat',
    icon: 'cathedral',
    defaultSize: { width: 720, height: 560 },
    minSize: { width: 560, height: 440 },
    singleton: true,
    backgroundColor: 'rgba(8, 8, 12, 0.95)',
    windowType: 'node',
  },
  speakeasydirectory: {
    Component: SpeakeasyDirectory,
    title: 'Speakeasies',
    icon: 'cathedral',
    defaultSize: { width: 560, height: 640 },
    minSize: { width: 440, height: 480 },
    singleton: true,
    backgroundColor: 'rgba(8, 8, 12, 0.95)',
    windowType: 'node',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // NODES - Standard windows for infrastructure (KDoT, Aegis) and utility apps
  // ═══════════════════════════════════════════════════════════════════════════
  terminal: {
    Component: Terminal,
    title: 'Terminal',
    icon: 'terminal',
    defaultSize: { width: 720, height: 480 },
    minSize: { width: 400, height: 300 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
    hideWindowTitlebar: true,
  },
  musicae: {
    Component: Musicae,
    title: 'Musicae',
    icon: 'musicae',
    defaultSize: { width: 380, height: 420 },
    minSize: { width: 340, height: 360 },
    singleton: true,
    windowType: 'node',
  },
  npctv: {
    Component: NpcTv,
    title: 'npc.tv',
    icon: 'npctv',
    defaultSize: { width: 600, height: 500 },
    minSize: { width: 500, height: 400 },
    singleton: true,
    backgroundColor: 'rgba(1, 1, 0, 0.98)',
    windowType: 'node',
  },
  brief: {
    Component: Brief,
    title: 'Brief',
    icon: 'brief',
    defaultSize: { width: 420, height: 340 },
    minSize: { width: 320, height: 280 },
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  exchange: {
    Component: Exchange,
    title: 'Exchange',
    icon: 'exchange',
    defaultSize: { width: 720, height: 560 },
    minSize: { width: 600, height: 480 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  portfolio: {
    Component: Portfolio,
    title: 'Portfolio',
    icon: 'portfolio',
    defaultSize: { width: 720, height: 520 },
    minSize: { width: 600, height: 420 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  vault: {
    Component: Vault,
    title: 'Vault',
    icon: 'vault',
    defaultSize: { width: 680, height: 540 },
    minSize: { width: 560, height: 440 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  atlas: {
    Component: Atlas,
    title: 'Atlas',
    icon: 'atlas',
    defaultSize: { width: 720, height: 560 },
    minSize: { width: 600, height: 460 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'cluster',
    hideWindowTitlebar: true,
  },
  live: {
    Component: Live,
    title: 'Live',
    icon: 'live',
    defaultSize: { width: 680, height: 520 },
    minSize: { width: 560, height: 420 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  play: {
    Component: Play,
    title: 'Play',
    icon: 'play',
    defaultSize: { width: 680, height: 560 },
    minSize: { width: 560, height: 460 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  canon: {
    Component: Canon,
    title: 'Canon',
    icon: 'canon',
    defaultSize: { width: 900, height: 650 },
    minSize: { width: 700, height: 500 },
    singleton: false,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  forge: {
    Component: Forge,
    title: 'Forge',
    icon: 'forge',
    defaultSize: { width: 960, height: 680 },
    minSize: { width: 780, height: 540 },
    singleton: false,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  cathedral: {
    Component: CathedralConsole,
    title: 'Cathedral Console',
    icon: 'cathedral',
    defaultSize: { width: 840, height: 620 },
    minSize: { width: 640, height: 480 },
    singleton: true,
    backgroundColor: 'rgba(7, 6, 9, 0.95)',
    windowType: 'cluster',
  },
  graphlens: {
    Component: GraphLensCathedral,
    title: 'Graph Lens',
    icon: 'graphlens',
    defaultSize: { width: 900, height: 680 },
    minSize: { width: 700, height: 520 },
    singleton: true,
    backgroundColor: 'rgba(7, 6, 9, 0.95)',
    windowType: 'cluster',
    hideWindowTitlebar: true,
  },
  console: {
    Component: Console,
    title: 'Nexus',
    icon: 'console',
    defaultSize: { width: 960, height: 720 },
    minSize: { width: 720, height: 540 },
    singleton: true,
    backgroundColor: 'rgba(3, 3, 8, 0.98)',
    windowType: 'cluster',
    hideWindowTitlebar: true,
  },
  ops: {
    Component: Ops,
    title: 'Ops',
    icon: 'ops',
    defaultSize: { width: 760, height: 560 },
    minSize: { width: 640, height: 480 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  verify: {
    Component: Verify,
    title: 'Verify',
    icon: 'verify',
    defaultSize: { width: 720, height: 540 },
    minSize: { width: 600, height: 440 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  nodes: {
    Component: Nodes,
    title: 'Nodes',
    icon: 'nodes',
    defaultSize: { width: 740, height: 560 },
    minSize: { width: 620, height: 460 },
    singleton: true,
    backgroundColor: 'rgba(10, 10, 10, 0.95)',
    windowType: 'node',
  },
  providence: {
    Component: Providence,
    title: 'Providence',
    icon: 'providence',
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 680, height: 500 },
    singleton: true,
    backgroundColor: '#0A1628', // Providence navy
    windowType: 'node',
  },
};

// Desktop icon configurations with process mappings
export interface DesktopIconConfig {
  id: string;
  processId: string;
  icon: AppIconName;
  label: string;
  // For dossier viewer, which document to open
  documentId?: string;
  // Optional classification and status for icon display
  classification?: 'CORE' | 'CIV' | 'NET' | 'SYS' | 'CLUSTER';
  status?: 'ACTIVE' | 'STANDBY' | 'PENDING' | 'LOCKED';
  // Economy metrics for clusters (displayed instead of status)
  economy?: {
    volume24h?: string; // e.g., "2.4M"
    listings?: number;
    trend?: 'up' | 'down' | 'stable';
  };
  // SVG icon path (replaces unicode icon)
  svgIcon?: string;
}

// Icon group structure for desktop grid layout
export interface IconGroup {
  id: string;
  label?: string;
  icons: DesktopIconConfig[];
}

// Desktop icons - clusters and nodes (original layout)
export const desktopIcons: DesktopIconConfig[] = [
  // Clusters (decentralized industry marketplaces)
  { id: 'alexandria', processId: 'clusterhero', icon: 'dossier', label: 'Alexandria', documentId: 'alexandria', svgIcon: '/alexandria.svg' },
  { id: 'alpha', processId: 'clusterhero', icon: 'dossier', label: 'Alpha', documentId: 'alpha', svgIcon: '/alpha.svg' },
  { id: 'opus', processId: 'clusterhero', icon: 'dossier', label: 'Opus', documentId: 'opus', svgIcon: '/opus.svg' },
  { id: 'baia', processId: 'baia', icon: 'baia', label: 'Baia', documentId: 'baia', svgIcon: '/baia.svg' },
  // Nodes (infrastructure)
  { id: 'kdot', processId: 'clusterhero', icon: 'dossier', label: 'KDoT', documentId: 'kdot', svgIcon: '/kdot.svg' },
  { id: 'aegis', processId: 'clusterhero', icon: 'dossier', label: 'Aegis', documentId: 'aegis', svgIcon: '/aegis.svg' },
  // System & Apps
  { id: 'terminal', processId: 'terminal', icon: 'terminal', label: 'Terminal' },
  { id: 'musicae', processId: 'musicae', icon: 'musicae', label: 'Musicae' },
  { id: 'play', processId: 'play', icon: 'play', label: 'Play' },
];

// Grouped icon layout for desktop grid (clusters/nodes only - system apps are in taskbar)
export const iconGroups: IconGroup[] = [
  {
    id: 'clusters',
    label: 'Clusters',
    icons: [
      {
        id: 'alexandria',
        processId: 'clusterhero',
        icon: 'dossier',
        label: 'Alexandria',
        documentId: 'alexandria',
        classification: 'CLUSTER',
        status: 'ACTIVE',
        svgIcon: '/alexandria.svg',
        economy: { volume24h: '1.2M', listings: 847, trend: 'up' },
      },
      {
        id: 'alpha',
        processId: 'clusterhero',
        icon: 'dossier',
        label: 'Alpha',
        documentId: 'alpha',
        classification: 'CLUSTER',
        status: 'ACTIVE',
        svgIcon: '/alpha.svg',
        economy: { volume24h: '4.8M', listings: 234, trend: 'up' },
      },
      {
        id: 'opus',
        processId: 'clusterhero',
        icon: 'dossier',
        label: 'Opus',
        documentId: 'opus',
        classification: 'CLUSTER',
        status: 'PENDING',
        svgIcon: '/opus.svg',
        economy: { volume24h: '0', listings: 0, trend: 'stable' },
      },
      {
        id: 'baia',
        processId: 'baia',
        icon: 'baia',
        label: 'Baia',
        documentId: 'baia',
        classification: 'CLUSTER',
        status: 'ACTIVE',
        svgIcon: '/baia.svg',
        economy: { volume24h: '892K', listings: 1243, trend: 'up' },
      },
    ],
  },
  {
    id: 'nodes',
    label: 'Nodes',
    icons: [
      {
        id: 'kdot',
        processId: 'clusterhero',
        icon: 'dossier',
        label: 'KDoT',
        documentId: 'kdot',
        classification: 'NET',
        status: 'ACTIVE',
        svgIcon: '/kdot.svg',
      },
      {
        id: 'aegis',
        processId: 'clusterhero',
        icon: 'dossier',
        label: 'Aegis',
        documentId: 'aegis',
        classification: 'NET',
        status: 'ACTIVE',
        svgIcon: '/aegis.svg',
      },
    ],
  },
];

// All apps accessible from start menu (includes new economy/ops apps)
export const allApps: DesktopIconConfig[] = [
  ...desktopIcons,
  // Economy Apps
  { id: 'exchange', processId: 'exchange', icon: 'exchange', label: 'Exchange' },
  { id: 'portfolio', processId: 'portfolio', icon: 'portfolio', label: 'Portfolio' },
  { id: 'vault', processId: 'vault', icon: 'vault', label: 'Vault' },
  // Operations Apps
  { id: 'ops', processId: 'ops', icon: 'ops', label: 'Ops' },
  { id: 'verify', processId: 'verify', icon: 'verify', label: 'Verify' },
  { id: 'nodes', processId: 'nodes', icon: 'nodes', label: 'Nodes' },
  // World Apps
  { id: 'live', processId: 'live', icon: 'live', label: 'Live' },
  { id: 'atlas', processId: 'atlas', icon: 'atlas', label: 'Atlas' },
  // Creator Suite Apps
  { id: 'canon', processId: 'canon', icon: 'canon', label: 'Canon' },
  { id: 'forge', processId: 'forge', icon: 'forge', label: 'Forge' },
  { id: 'cathedral', processId: 'cathedral', icon: 'cathedral', label: 'Cathedral' },
  { id: 'graphlens', processId: 'graphlens', icon: 'graphlens', label: 'Graph Lens' },
  // Security Apps
  { id: 'providence', processId: 'providence', icon: 'providence', label: 'Providence' },
];

// Taskbar pinned apps - system utilities shown in taskbar
export const taskbarApps: DesktopIconConfig[] = [
  { id: 'terminal', processId: 'terminal', icon: 'terminal', label: 'Terminal', classification: 'SYS', status: 'ACTIVE' },
  { id: 'npctv', processId: 'npctv', icon: 'npctv', label: 'npc.tv', classification: 'CIV', status: 'ACTIVE' },
  { id: 'sigilforge', processId: 'sigilforge', icon: 'baia', label: 'Sigil Forge', classification: 'CIV', status: 'ACTIVE' },
  { id: 'play', processId: 'play', icon: 'play', label: 'Play', classification: 'CIV', status: 'ACTIVE' },
];

// Default sidebar apps for StartMenu quick access (core apps)
export const defaultSidebarApps: DesktopIconConfig[] = [
  { id: 'exchange', processId: 'exchange', icon: 'exchange', label: 'Exchange', classification: 'CORE', status: 'ACTIVE' },
  { id: 'portfolio', processId: 'portfolio', icon: 'portfolio', label: 'Portfolio', classification: 'CORE', status: 'ACTIVE' },
  { id: 'atlas', processId: 'atlas', icon: 'atlas', label: 'Atlas', classification: 'CORE', status: 'ACTIVE' },
  { id: 'ops', processId: 'ops', icon: 'ops', label: 'Ops', classification: 'CORE', status: 'ACTIVE' },
];

// Legacy alias for backwards compatibility
export const pinnedApps = taskbarApps;
