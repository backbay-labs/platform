/**
 * Process definitions for Workcell OS desktop apps.
 *
 * Each process defines an app that can be launched in a window.
 */

import React from 'react';
import {
  Terminal as TerminalIcon,
  FolderOpen,
  MessageSquare,
  FileCode,
  GitBranch,
  CheckCircle,
  LayoutDashboard,
  Clock,
  Grid3X3,
  Rows3,
} from 'lucide-react';
import type { ProcessDefinition } from '@backbay/bb-ui/desktop';

import { Terminal } from './apps/Terminal';
import { FileExplorer } from './apps/FileExplorer';
import { AgentChat } from './apps/AgentChat';

// ═══════════════════════════════════════════════════════════════════════════
// Icon wrapper for consistent styling
// ═══════════════════════════════════════════════════════════════════════════

const iconSize = 18;

// ═══════════════════════════════════════════════════════════════════════════
// Placeholder apps (to be implemented)
// ═══════════════════════════════════════════════════════════════════════════

function PlaceholderApp({ name }: { name: string }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0c0c0c',
        color: '#666',
        fontFamily: "'Rajdhani', sans-serif",
        gap: '12px',
      }}
    >
      <div
        style={{
          width: '64px',
          height: '64px',
          borderRadius: '12px',
          background: 'rgba(212, 168, 75, 0.1)',
          border: '1px dashed rgba(212, 168, 75, 0.3)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span style={{ fontSize: '24px' }}>{ }</span>
      </div>
      <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px' }}>{name}</div>
      <div style={{ fontSize: '12px' }}>Coming soon</div>
    </div>
  );
}

// Placeholder components for apps not yet implemented
function EditorApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Editor" />;
}
function DiffApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Diff Viewer" />;
}
function ProofApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Proof Viewer" />;
}
function DashboardApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Dashboard" />;
}
function TimelineApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Timeline" />;
}
function ArtifactsApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Artifacts" />;
}
function ConsoleApp({ windowId }: { windowId: string }) {
  return <PlaceholderApp name="Console" />;
}

// ═══════════════════════════════════════════════════════════════════════════
// Process Definitions
// ═══════════════════════════════════════════════════════════════════════════

export const processes: ProcessDefinition[] = [
  // Dev Environment Apps
  {
    id: 'terminal',
    name: 'Terminal',
    icon: <TerminalIcon size={iconSize} />,
    component: Terminal,
    defaultSize: { width: 800, height: 500 },
    minSize: { width: 400, height: 300 },
    singleton: false,
  },
  {
    id: 'editor',
    name: 'Editor',
    icon: <FileCode size={iconSize} />,
    component: EditorApp,
    defaultSize: { width: 900, height: 600 },
    minSize: { width: 500, height: 400 },
    singleton: false,
  },
  {
    id: 'files',
    name: 'Files',
    icon: <FolderOpen size={iconSize} />,
    component: FileExplorer,
    defaultSize: { width: 700, height: 500 },
    minSize: { width: 400, height: 300 },
    singleton: true,
  },
  {
    id: 'diff',
    name: 'Diff',
    icon: <GitBranch size={iconSize} />,
    component: DiffApp,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 500, height: 400 },
    singleton: true,
  },
  {
    id: 'chat',
    name: 'Chat',
    icon: <MessageSquare size={iconSize} />,
    component: AgentChat,
    defaultSize: { width: 420, height: 600 },
    minSize: { width: 320, height: 400 },
    singleton: true,
  },
  {
    id: 'proof',
    name: 'Proof',
    icon: <CheckCircle size={iconSize} />,
    component: ProofApp,
    defaultSize: { width: 700, height: 500 },
    minSize: { width: 400, height: 300 },
    singleton: true,
  },

  // Mission Control Apps
  {
    id: 'dashboard',
    name: 'Dashboard',
    icon: <LayoutDashboard size={iconSize} />,
    component: DashboardApp,
    defaultSize: { width: 600, height: 400 },
    minSize: { width: 400, height: 300 },
    singleton: true,
  },
  {
    id: 'timeline',
    name: 'Timeline',
    icon: <Clock size={iconSize} />,
    component: TimelineApp,
    defaultSize: { width: 900, height: 400 },
    minSize: { width: 600, height: 250 },
    singleton: true,
  },
  {
    id: 'artifacts',
    name: 'Artifacts',
    icon: <Grid3X3 size={iconSize} />,
    component: ArtifactsApp,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 500, height: 400 },
    singleton: true,
  },
  {
    id: 'console',
    name: 'Console',
    icon: <Rows3 size={iconSize} />,
    component: ConsoleApp,
    defaultSize: { width: 800, height: 500 },
    minSize: { width: 400, height: 300 },
    singleton: true,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// Desktop Icons (shortcuts)
// ═══════════════════════════════════════════════════════════════════════════

export const desktopIcons = [
  { id: 'terminal', icon: <TerminalIcon size={32} color="#d4a84b" />, label: 'Terminal', position: { col: 0, row: 0 } },
  { id: 'files', icon: <FolderOpen size={32} color="#d4a84b" />, label: 'Files', position: { col: 0, row: 1 } },
  { id: 'chat', icon: <MessageSquare size={32} color="#d4a84b" />, label: 'Chat', position: { col: 0, row: 2 } },
  { id: 'dashboard', icon: <LayoutDashboard size={32} color="#d4a84b" />, label: 'Dashboard', position: { col: 0, row: 3 } },
];

// ═══════════════════════════════════════════════════════════════════════════
// Initial Windows and Pinned Apps
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Initial windows to open on startup (based on workcell state).
 */
export function getInitialWindows(status: string) {
  if (status === 'running') {
    // Running state: monitoring focus
    return ['terminal', 'dashboard'];
  } else if (status === 'completed') {
    // Completed state: inspection focus
    return ['files', 'diff', 'proof'];
  } else {
    // Default: interactive focus
    return ['terminal', 'chat'];
  }
}

/**
 * Pinned apps for the taskbar.
 */
export const pinnedApps = ['terminal', 'files', 'chat', 'dashboard'];
