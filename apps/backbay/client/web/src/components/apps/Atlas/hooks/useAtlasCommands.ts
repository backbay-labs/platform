'use client';

import { useState, useCallback, useMemo } from 'react';
import type { PanelType, AtlasCommand, KernelId, KernelDefinition } from '../types';
import { KERNEL_DEFINITIONS } from '../types';
import { classifyQuery, type ClassifiedQuery } from '../lib/queryClassifier';
import { handleQuery, type ModeHandlerResult } from '../lib/modeHandlers';

export type AtlasModeType = 'canvas' | 'execute' | 'watchlist' | 'settings';

interface CommandResult {
  success: boolean;
  action?: {
    type: 'open_panel' | 'add_watch' | 'save_layout' | 'load_layout' | 'help' | 'refresh' | 'clear' | 'switch_kernel' | 'list_kernels' | 'switch_mode';
    panelType?: PanelType | string;
    symbol?: string;
    layoutName?: string;
    kernelId?: KernelId;
    kernels?: KernelDefinition[];
    panelProps?: Record<string, unknown>;
    mode?: AtlasModeType;
  };
  message?: string;
  error?: string;
  classified?: ClassifiedQuery;
}

export interface TrailNode {
  id: string;
  label: string;
  type: 'query' | 'symbol' | 'panel' | 'action';
}

interface CommandHandlers {
  onOpenPanel: (type: PanelType, props?: Record<string, unknown>) => void;
  onAddToWatch: (symbol: string) => void;
  onSaveLayout: (name: string) => void;
  onLoadLayout: (name: string) => void;
  onHelp: () => void;
  onRefresh: () => void;
  onSwitchKernel?: (kernelId: KernelId) => void;
  onListKernels?: () => void;
  onTrailUpdate?: (node: TrailNode) => void;
  onSwitchMode?: (mode: AtlasModeType) => void;
}

const COMMAND_ALIASES: Record<string, string> = {
  q: 'quote',
  w: 'watch',
  c: 'chart',
  n: 'news',
  d: 'depth',
  m: 'matrix',
  '?': 'help',
  h: 'help',
  // Phase 2+ aliases
  i: 'instruments',
  inst: 'instruments',
  sig: 'signals',
  s: 'signals',
  corr: 'correlation',
  ql: 'quotelive',
  cl: 'chartlive',
  pipe: 'pipeline',
  p: 'pipeline',
  ord: 'orders',
  o: 'orders',
  al: 'alerts',
  a: 'alerts',
  // Kernel aliases
  k: 'kernel',
};

const AVAILABLE_SYMBOLS = [
  'CITADEL_WALLS', 'FORGE_HAMMERS', 'VESSEL_HULLS', 'DUNGEON_GATES', 'TOWER_SPIRES', 'GUARD_ARMOR',
  'CITADEL_PRIME', 'FORGE_DEPTHS', 'VESSEL_HARBOR',
  'GOTHIC_IDX', 'BRUTALIST_IDX', 'ORGANIC_IDX',
  'CITADEL_EX', 'FORGE_MKT', 'REALM_NEXUS', 'VESSEL_DOCK', 'DEPTHS_BAZAAR',
];

export function useAtlasCommands(handlers: CommandHandlers) {
  const [history, setHistory] = useState<AtlasCommand[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const parseCommand = useCallback((input: string): CommandResult => {
    const trimmed = input.trim().toUpperCase();
    if (!trimmed) {
      return { success: false, error: 'Empty command' };
    }

    // Remove <GO> suffix if present
    const cleaned = trimmed.replace(/<GO>$/i, '').trim();
    const parts = cleaned.split(/\s+/);
    const cmd = COMMAND_ALIASES[parts[0].toLowerCase()] || parts[0].toLowerCase();
    const args = parts.slice(1);

    // Panel commands that require a symbol
    if (['quote', 'chart', 'depth', 'quotelive', 'chartlive'].includes(cmd)) {
      const symbol = args[0];
      if (!symbol) {
        return { success: false, error: `${cmd.toUpperCase()} requires a symbol` };
      }
      return {
        success: true,
        action: { type: 'open_panel', panelType: cmd as PanelType, symbol },
      };
    }

    // Panel commands that don't require a symbol
    if (['watch', 'news', 'matrix', 'instruments', 'signals', 'correlation', 'pipeline', 'orders', 'alerts'].includes(cmd)) {
      return {
        success: true,
        action: { type: 'open_panel', panelType: cmd as PanelType },
      };
    }

    // Add to watchlist
    if (cmd === 'add') {
      const symbol = args[0];
      if (!symbol) {
        return { success: false, error: 'ADD requires a symbol' };
      }
      return {
        success: true,
        action: { type: 'add_watch', symbol },
      };
    }

    // Layout commands
    if (cmd === 'layout') {
      const subCmd = args[0]?.toLowerCase();
      const layoutName = args.slice(1).join(' ');

      if (subCmd === 'save') {
        if (!layoutName) {
          return { success: false, error: 'LAYOUT SAVE requires a name' };
        }
        return {
          success: true,
          action: { type: 'save_layout', layoutName },
        };
      }

      if (subCmd === 'load') {
        if (!layoutName) {
          return { success: false, error: 'LAYOUT LOAD requires a name' };
        }
        return {
          success: true,
          action: { type: 'load_layout', layoutName },
        };
      }

      return { success: false, error: 'Unknown LAYOUT command. Use SAVE or LOAD.' };
    }

    // Utility commands
    if (cmd === 'help') {
      return { success: true, action: { type: 'help' } };
    }

    if (cmd === 'refresh' || cmd === 'ref') {
      return { success: true, action: { type: 'refresh' } };
    }

    if (cmd === 'clear' || cmd === 'cls') {
      return { success: true, action: { type: 'clear' } };
    }

    // Kernel commands
    if (cmd === 'kernel') {
      const kernelArg = args[0]?.toLowerCase();

      // List available kernels
      if (!kernelArg || kernelArg === 'list') {
        const kernels = Object.values(KERNEL_DEFINITIONS);
        return {
          success: true,
          action: { type: 'list_kernels', kernels },
          message: `Available kernels: ${kernels.map((k) => k.name).join(', ')}`,
        };
      }

      // Switch to a specific kernel
      const kernelId = kernelArg as KernelId;
      if (KERNEL_DEFINITIONS[kernelId]) {
        const kernel = KERNEL_DEFINITIONS[kernelId];
        return {
          success: true,
          action: { type: 'switch_kernel', kernelId },
          message: `Switched to ${kernel.name}: ${kernel.description}`,
        };
      }

      // Unknown kernel
      const validKernels = Object.keys(KERNEL_DEFINITIONS).join(', ');
      return {
        success: false,
        error: `Unknown kernel: ${kernelArg}. Try: ${validKernels}`,
      };
    }

    // Mode commands
    if (cmd === 'mode') {
      const modeArg = args[0]?.toLowerCase();
      const validModes: AtlasModeType[] = ['canvas', 'execute', 'watchlist', 'settings'];
      if (modeArg && validModes.includes(modeArg as AtlasModeType)) {
        return {
          success: true,
          action: { type: 'switch_mode', mode: modeArg as AtlasModeType },
          message: `Switched to ${modeArg} mode`,
        };
      }
      return { success: false, error: 'Usage: MODE <canvas|execute|watchlist|settings>' };
    }

    // Fallback: intelligent query routing
    // Classify and route the input using the query classifier
    const classified = classifyQuery(input);
    const handlerResult = handleQuery(classified);

    if (handlerResult.type === 'panel' && handlerResult.panelType) {
      return {
        success: true,
        action: {
          type: 'open_panel',
          panelType: handlerResult.panelType,
          panelProps: handlerResult.panelProps,
          symbol: handlerResult.panelProps?.symbol as string | undefined,
        },
        classified,
      };
    }

    if (handlerResult.type === 'action') {
      // Execute the action and return success
      if (handlerResult.action) {
        handlerResult.action();
      }
      return {
        success: true,
        message: handlerResult.message,
        classified,
      };
    }

    if (handlerResult.type === 'error') {
      return {
        success: false,
        error: handlerResult.message || 'Unknown command',
        classified,
      };
    }

    return { success: false, error: `Unknown command: ${cmd}` };
  }, []);

  const executeCommand = useCallback((input: string): CommandResult => {
    const result = parseCommand(input);

    // Add to history
    const command: AtlasCommand = {
      raw: input,
      command: input.split(/\s+/)[0] || '',
      args: input.split(/\s+/).slice(1),
      timestamp: Date.now(),
    };
    setHistory((prev) => [...prev.slice(-50), command]);
    setHistoryIndex(-1);

    if (!result.success || !result.action) {
      return result;
    }

    const { action } = result;

    // Helper to add trail node
    const addTrailNode = (node: TrailNode) => {
      if (handlers.onTrailUpdate) {
        handlers.onTrailUpdate(node);
      }
    };

    switch (action.type) {
      case 'open_panel':
        if (action.panelType) {
          // Merge panelProps from intelligent routing with symbol
          const props = {
            ...(action.panelProps || {}),
            ...(action.symbol ? { symbol: action.symbol } : {}),
          };
          handlers.onOpenPanel(action.panelType as PanelType, props);

          // Add to research trail based on whether it's a symbol query or panel
          if (action.symbol) {
            // Symbol-based command like "QUOTE AAPL" or "CHART BTCUSDT"
            addTrailNode({
              id: `symbol-${Date.now()}`,
              label: action.symbol,
              type: 'symbol',
            });
          } else {
            // Panel-only command like "WATCH" or "NEWS"
            addTrailNode({
              id: `panel-${Date.now()}`,
              label: (action.panelType as string).toUpperCase(),
              type: 'panel',
            });
          }
        }
        break;
      case 'add_watch':
        if (action.symbol) {
          handlers.onAddToWatch(action.symbol);
          addTrailNode({
            id: `watch-${Date.now()}`,
            label: `+${action.symbol}`,
            type: 'action',
          });
        }
        break;
      case 'save_layout':
        if (action.layoutName) {
          handlers.onSaveLayout(action.layoutName);
          addTrailNode({
            id: `layout-${Date.now()}`,
            label: `SAVE: ${action.layoutName}`,
            type: 'action',
          });
        }
        break;
      case 'load_layout':
        if (action.layoutName) {
          handlers.onLoadLayout(action.layoutName);
          addTrailNode({
            id: `layout-${Date.now()}`,
            label: `LOAD: ${action.layoutName}`,
            type: 'action',
          });
        }
        break;
      case 'help':
        handlers.onHelp();
        // Don't add help to trail - it's not part of the research journey
        break;
      case 'refresh':
        handlers.onRefresh();
        // Don't add refresh to trail - it's a utility action
        break;
      case 'switch_kernel':
        if (action.kernelId && handlers.onSwitchKernel) {
          handlers.onSwitchKernel(action.kernelId);
          // Kernel switches are handled separately in Atlas.tsx with color info
        }
        break;
      case 'list_kernels':
        if (handlers.onListKernels) {
          handlers.onListKernels();
        }
        break;
      case 'switch_mode':
        if (action.mode && handlers.onSwitchMode) {
          handlers.onSwitchMode(action.mode);
        }
        break;
    }

    // If this was a classified query through intelligent routing (tutor mode = questions),
    // add it to trail. This handles natural language questions like "what is delta?"
    if (result.classified && result.classified.mode === 'tutor') {
      const queryLabel = result.classified.raw.length > 30
        ? `${result.classified.raw.slice(0, 27)}...`
        : result.classified.raw;
      addTrailNode({
        id: `query-${Date.now()}`,
        label: queryLabel,
        type: 'query',
      });
    }

    return result;
  }, [parseCommand, handlers]);

  const getHistoryPrev = useCallback((): string | null => {
    if (history.length === 0) return null;
    const newIndex = historyIndex < history.length - 1 ? historyIndex + 1 : historyIndex;
    setHistoryIndex(newIndex);
    return history[history.length - 1 - newIndex]?.raw || null;
  }, [history, historyIndex]);

  const getHistoryNext = useCallback((): string | null => {
    if (historyIndex <= 0) {
      setHistoryIndex(-1);
      return '';
    }
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    return history[history.length - 1 - newIndex]?.raw || null;
  }, [history, historyIndex]);

  const getSuggestions = useCallback((input: string): string[] => {
    const trimmed = input.trim().toUpperCase();
    if (!trimmed) return [];

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();

    // Command suggestions
    if (parts.length === 1) {
      const commands = [
        'QUOTE', 'WATCH', 'CHART', 'NEWS', 'DEPTH', 'MATRIX',
        'INSTRUMENTS', 'SIGNALS', 'CORRELATION', 'QUOTELIVE', 'CHARTLIVE',
        'PIPELINE', 'ORDERS', 'ALERTS',
        'ADD', 'LAYOUT', 'HELP', 'REFRESH', 'KERNEL', 'MODE',
      ];
      return commands.filter((c) => c.startsWith(trimmed)).slice(0, 5);
    }

    // Mode suggestions
    if (cmd === 'mode' && parts.length === 2) {
      const partial = parts[1] || '';
      const modeNames = ['CANVAS', 'EXECUTE', 'WATCHLIST', 'SETTINGS'];
      return modeNames.filter((m) => m.startsWith(partial)).slice(0, 5);
    }

    // Kernel suggestions
    if (['kernel', 'k'].includes(cmd) && parts.length === 2) {
      const partial = parts[1] || '';
      const kernelNames = ['DERIVATIVES', 'MACRO', 'ALPHA', 'CRYPTO', 'LIST'];
      return kernelNames.filter((k) => k.startsWith(partial)).slice(0, 5);
    }

    // Symbol suggestions for commands that take symbols
    if (['quote', 'chart', 'depth', 'quotelive', 'chartlive', 'add', 'q', 'c', 'd', 'ql', 'cl'].includes(cmd)) {
      const partial = parts[1] || '';
      return AVAILABLE_SYMBOLS.filter((s) => s.startsWith(partial)).slice(0, 5);
    }

    // Layout subcommand suggestions
    if (cmd === 'layout' && parts.length === 2) {
      return ['SAVE', 'LOAD'].filter((s) => s.startsWith(parts[1]));
    }

    return [];
  }, []);

  const commandHelp = useMemo(() => [
    { cmd: 'QUOTE <symbol>', desc: 'Open quote panel for asset/venue' },
    { cmd: 'WATCH', desc: 'Open watchlist panel' },
    { cmd: 'CHART <symbol>', desc: 'Open chart panel' },
    { cmd: 'NEWS', desc: 'Open news/signals feed' },
    { cmd: 'DEPTH <venue>', desc: 'Open order depth panel' },
    { cmd: 'MATRIX', desc: 'Open comparison matrix' },
    // Phase 2+ commands
    { cmd: 'INSTRUMENTS (I)', desc: 'Open instruments panel (live data)' },
    { cmd: 'SIGNALS (S)', desc: 'Open signals panel' },
    { cmd: 'CORRELATION (CORR)', desc: 'Open correlation matrix (live)' },
    { cmd: 'QUOTELIVE <sym> (QL)', desc: 'Open live quote panel' },
    { cmd: 'CHARTLIVE <sym> (CL)', desc: 'Open chart with Lightweight Charts' },
    { cmd: 'PIPELINE (P)', desc: 'Open pipeline composer' },
    { cmd: 'ORDERS (O)', desc: 'Open staged orders panel' },
    { cmd: 'ALERTS (A)', desc: 'Open alerts panel' },
    // Utility commands
    { cmd: 'ADD <symbol>', desc: 'Add symbol to watchlist' },
    { cmd: 'LAYOUT SAVE <name>', desc: 'Save current layout' },
    { cmd: 'LAYOUT LOAD <name>', desc: 'Load saved layout' },
    { cmd: 'HELP', desc: 'Show this help' },
    { cmd: 'REFRESH', desc: 'Refresh all panels' },
    // Kernel commands
    { cmd: 'KERNEL <name> (K)', desc: 'Switch intelligence kernel' },
    { cmd: 'KERNEL LIST', desc: 'List available kernels' },
    // Mode commands
    { cmd: 'MODE <mode>', desc: 'Switch mode (canvas/execute/watchlist/settings)' },
  ], []);

  return {
    executeCommand,
    getHistoryPrev,
    getHistoryNext,
    getSuggestions,
    commandHelp,
    history,
  };
}
