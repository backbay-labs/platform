/**
 * Process definitions for Workcell OS desktop apps.
 *
 * Each process defines an app that can be launched in a window.
 * Apps are lazy-loaded for optimized bundle splitting.
 */

import React, { Suspense } from 'react';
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
  Shield,
} from 'lucide-react';
import type { ProcessDefinition } from '@backbay/bb-ui/desktop';

// ═══════════════════════════════════════════════════════════════════════════
// Lazy-loaded app imports for code splitting
// ═══════════════════════════════════════════════════════════════════════════

const Terminal = React.lazy(() => import('./apps/Terminal'));
const FileExplorer = React.lazy(() => import('./apps/FileExplorer'));
const AgentChat = React.lazy(() => import('./apps/AgentChat'));
const Editor = React.lazy(() => import('./apps/Editor'));
const DiffViewer = React.lazy(() => import('./apps/DiffViewer'));
const ProofViewer = React.lazy(() => import('./apps/ProofViewer'));
const ArtifactsBrowser = React.lazy(() => import('./apps/ArtifactsBrowser'));
const Dashboard = React.lazy(() => import('./apps/Dashboard'));
const Timeline = React.lazy(() => import('./apps/Timeline'));
const Console = React.lazy(() => import('./apps/Console'));
const TransparencyLog = React.lazy(() => import('./apps/TransparencyLog'));

// ═══════════════════════════════════════════════════════════════════════════
// Suspense wrapper and loading fallback
// ═══════════════════════════════════════════════════════════════════════════

function AppLoading() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        background: '#0c0c0c',
        color: '#666',
        fontFamily: "'Rajdhani', sans-serif",
      }}
    >
      Loading...
    </div>
  );
}

function withSuspense<P extends object>(
  Component: React.LazyExoticComponent<React.ComponentType<P>>
) {
  return function SuspenseWrapper(props: P) {
    return (
      <Suspense fallback={<AppLoading />}>
        <Component {...props} />
      </Suspense>
    );
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Wrapped components with Suspense
// ═══════════════════════════════════════════════════════════════════════════

const TerminalApp = withSuspense(Terminal);
const FileExplorerApp = withSuspense(FileExplorer);
const AgentChatApp = withSuspense(AgentChat);
const EditorApp = withSuspense(Editor);
const DiffViewerApp = withSuspense(DiffViewer);
const ProofViewerApp = withSuspense(ProofViewer);
const ArtifactsBrowserApp = withSuspense(ArtifactsBrowser);
const DashboardApp = withSuspense(Dashboard);
const TimelineApp = withSuspense(Timeline);
const ConsoleApp = withSuspense(Console);
const TransparencyLogApp = withSuspense(TransparencyLog);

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

// All apps are now real implementations imported above

// ═══════════════════════════════════════════════════════════════════════════
// Process Definitions
// ═══════════════════════════════════════════════════════════════════════════

export const processes: ProcessDefinition[] = [
  // Dev Environment Apps
  {
    id: 'terminal',
    name: 'Terminal',
    icon: <TerminalIcon size={iconSize} />,
    component: TerminalApp,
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
    component: FileExplorerApp,
    defaultSize: { width: 700, height: 500 },
    minSize: { width: 400, height: 300 },
    singleton: true,
  },
  {
    id: 'diff',
    name: 'Diff',
    icon: <GitBranch size={iconSize} />,
    component: DiffViewerApp,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 500, height: 400 },
    singleton: true,
  },
  {
    id: 'chat',
    name: 'Chat',
    icon: <MessageSquare size={iconSize} />,
    component: AgentChatApp,
    defaultSize: { width: 420, height: 600 },
    minSize: { width: 320, height: 400 },
    singleton: true,
  },
  {
    id: 'proof',
    name: 'Proof',
    icon: <CheckCircle size={iconSize} />,
    component: ProofViewerApp,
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
    defaultSize: { width: 700, height: 520 },
    minSize: { width: 500, height: 400 },
    singleton: true,
  },
  {
    id: 'timeline',
    name: 'Timeline',
    icon: <Clock size={iconSize} />,
    component: TimelineApp,
    defaultSize: { width: 900, height: 500 },
    minSize: { width: 600, height: 350 },
    singleton: true,
  },
  {
    id: 'artifacts',
    name: 'Artifacts',
    icon: <Grid3X3 size={iconSize} />,
    component: ArtifactsBrowserApp,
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
  {
    id: 'transparency-log',
    name: 'Security',
    icon: <Shield size={iconSize} />,
    component: TransparencyLogApp,
    defaultSize: { width: 900, height: 600 },
    minSize: { width: 600, height: 400 },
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
