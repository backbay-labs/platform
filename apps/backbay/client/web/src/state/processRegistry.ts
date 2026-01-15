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
  { ssr: false }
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
    defaultSize: { width: 420, height: 340 },
    minSize: { width: 360, height: 300 },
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
    title: 'Machine Spirit',
    icon: '▶',
    defaultSize: { width: 480, height: 560 },
    minSize: { width: 400, height: 480 },
    singleton: true,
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
}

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
  { id: 'play', processId: 'play', icon: '▶', label: 'Play' },
];
