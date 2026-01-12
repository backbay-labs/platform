/**
 * Command Palette Hooks
 *
 * React hooks for command palette integration.
 */

import { useEffect, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Command } from './types';
import { registerCommand, registerCommands } from './registry';

/**
 * Register a command for the lifetime of a component
 */
export function useCommand(command: Command, deps: unknown[] = []) {
  useEffect(() => {
    return registerCommand(command);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Register multiple commands for the lifetime of a component
 */
export function useCommands(commands: Command[], deps: unknown[] = []) {
  useEffect(() => {
    return registerCommands(commands);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Hook to manage command palette open/close state
 */
export function useCommandPaletteState() {
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((v) => !v), []);

  // Global keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd/Ctrl + K to toggle
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        toggle();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [toggle]);

  return { isOpen, open, close, toggle };
}

/**
 * Register default navigation commands
 */
export function useDefaultNavigationCommands() {
  const navigate = useNavigate();

  useEffect(() => {
    const commands: Command[] = [
      {
        id: 'nav:home',
        label: 'Go to Home',
        description: 'Open the home world builder',
        category: 'navigation',
        icon: '🏠',
        keywords: ['home', 'start', 'universe'],
        execute: () => navigate('/universe'),
      },
      {
        id: 'nav:kernel',
        label: 'Go to Kernel',
        description: 'View kernel status and workcells',
        category: 'navigation',
        icon: '⚙️',
        keywords: ['kernel', 'workcells', 'agents'],
        execute: () => navigate('/kernel'),
      },
      {
        id: 'nav:gallery',
        label: 'Go to Gallery',
        description: 'Browse generated assets',
        category: 'navigation',
        icon: '🖼️',
        keywords: ['gallery', 'assets', '3d', 'images'],
        execute: () => navigate('/gallery'),
      },
      {
        id: 'nav:evolution',
        label: 'Go to Evolution',
        description: 'View prompt evolution experiments',
        category: 'navigation',
        icon: '🧬',
        keywords: ['evolution', 'prompts', 'genome'],
        execute: () => navigate('/evolution'),
      },
      {
        id: 'nav:playtest',
        label: 'Go to Playtest',
        description: 'Monitor playtest loop',
        category: 'navigation',
        icon: '🎮',
        keywords: ['playtest', 'game', 'autonomous'],
        execute: () => navigate('/playtest'),
      },
      {
        id: 'nav:stage',
        label: 'Go to Stage',
        description: 'View 3D stage and assets',
        category: 'navigation',
        icon: '🎭',
        keywords: ['stage', '3d', 'scene'],
        execute: () => navigate('/stage'),
      },
      {
        id: 'nav:memory',
        label: 'Go to Memory',
        description: 'Explore memory vault',
        category: 'navigation',
        icon: '🧠',
        keywords: ['memory', 'vault', 'patterns'],
        execute: () => navigate('/memory'),
      },
      {
        id: 'nav:runs',
        label: 'Go to Runs',
        description: 'View agent run history',
        category: 'navigation',
        icon: '📜',
        keywords: ['runs', 'history', 'logs'],
        execute: () => navigate('/runs'),
      },
      {
        id: 'nav:terminals',
        label: 'Go to Terminals',
        description: 'Open terminal sessions',
        category: 'navigation',
        icon: '💻',
        keywords: ['terminal', 'shell', 'command'],
        execute: () => navigate('/terminals'),
      },
      {
        id: 'nav:integrations',
        label: 'Go to Integrations',
        description: 'Manage external connections',
        category: 'navigation',
        icon: '🔌',
        keywords: ['integrations', 'connect', 'api'],
        execute: () => navigate('/integrations'),
      },
      {
        id: 'nav:search',
        label: 'Go to Search',
        description: 'Search the codebase',
        category: 'navigation',
        icon: '🔍',
        keywords: ['search', 'find', 'code'],
        execute: () => navigate('/search'),
      },
      {
        id: 'nav:workflows',
        label: 'Go to Workflows',
        description: 'Visual workflow editor',
        category: 'navigation',
        icon: '🔄',
        keywords: ['workflows', 'automation', 'pipeline'],
        execute: () => navigate('/workflows'),
      },
    ];

    return registerCommands(commands, { source: 'navigation', priority: 100 });
  }, [navigate]);
}

/**
 * Register default action commands
 */
export function useDefaultActionCommands(callbacks: {
  onOpenQuickActions?: () => void;
  onNewProject?: () => void;
  onStartKernel?: () => void;
  onStopKernel?: () => void;
}) {
  useEffect(() => {
    const commands: Command[] = [
      {
        id: 'action:quick-actions',
        label: 'Open Quick Actions',
        description: 'Access integration quick actions',
        category: 'action',
        icon: '⚡',
        shortcut: '⌘⇧A',
        keywords: ['quick', 'actions', 'integrations'],
        execute: () => callbacks.onOpenQuickActions?.(),
      },
      {
        id: 'action:new-project',
        label: 'New Project',
        description: 'Create a new project',
        category: 'action',
        icon: '➕',
        shortcut: '⌘N',
        keywords: ['new', 'create', 'project'],
        execute: () => callbacks.onNewProject?.(),
      },
      {
        id: 'action:start-kernel',
        label: 'Start Kernel',
        description: 'Start the Cyntra kernel',
        category: 'action',
        icon: '▶️',
        keywords: ['start', 'kernel', 'run'],
        execute: () => callbacks.onStartKernel?.(),
      },
      {
        id: 'action:stop-kernel',
        label: 'Stop Kernel',
        description: 'Stop the Cyntra kernel',
        category: 'action',
        icon: '⏹️',
        keywords: ['stop', 'kernel', 'halt'],
        execute: () => callbacks.onStopKernel?.(),
      },
    ];

    return registerCommands(commands, { source: 'actions', priority: 90 });
  }, [callbacks]);
}
