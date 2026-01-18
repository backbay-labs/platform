'use client';

import { useState, useCallback, useMemo } from 'react';
import type { PanelType, AtlasCommand } from '../types';

interface CommandResult {
  success: boolean;
  action?: {
    type: 'open_panel' | 'add_watch' | 'save_layout' | 'load_layout' | 'help' | 'refresh' | 'clear';
    panelType?: PanelType;
    symbol?: string;
    layoutName?: string;
  };
  error?: string;
}

interface CommandHandlers {
  onOpenPanel: (type: PanelType, props?: Record<string, unknown>) => void;
  onAddToWatch: (symbol: string) => void;
  onSaveLayout: (name: string) => void;
  onLoadLayout: (name: string) => void;
  onHelp: () => void;
  onRefresh: () => void;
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

    // Panel commands
    if (['quote', 'chart', 'depth'].includes(cmd)) {
      const symbol = args[0];
      if (!symbol) {
        return { success: false, error: `${cmd.toUpperCase()} requires a symbol` };
      }
      return {
        success: true,
        action: { type: 'open_panel', panelType: cmd as PanelType, symbol },
      };
    }

    if (['watch', 'news', 'matrix'].includes(cmd)) {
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

    switch (action.type) {
      case 'open_panel':
        if (action.panelType) {
          const props = action.symbol ? { symbol: action.symbol } : {};
          handlers.onOpenPanel(action.panelType, props);
        }
        break;
      case 'add_watch':
        if (action.symbol) {
          handlers.onAddToWatch(action.symbol);
        }
        break;
      case 'save_layout':
        if (action.layoutName) {
          handlers.onSaveLayout(action.layoutName);
        }
        break;
      case 'load_layout':
        if (action.layoutName) {
          handlers.onLoadLayout(action.layoutName);
        }
        break;
      case 'help':
        handlers.onHelp();
        break;
      case 'refresh':
        handlers.onRefresh();
        break;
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
      const commands = ['QUOTE', 'WATCH', 'CHART', 'NEWS', 'DEPTH', 'MATRIX', 'ADD', 'LAYOUT', 'HELP', 'REFRESH'];
      return commands.filter((c) => c.startsWith(trimmed)).slice(0, 5);
    }

    // Symbol suggestions for commands that take symbols
    if (['quote', 'chart', 'depth', 'add', 'q', 'c', 'd'].includes(cmd)) {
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
    { cmd: 'ADD <symbol>', desc: 'Add symbol to watchlist' },
    { cmd: 'LAYOUT SAVE <name>', desc: 'Save current layout' },
    { cmd: 'LAYOUT LOAD <name>', desc: 'Load saved layout' },
    { cmd: 'HELP', desc: 'Show this help' },
    { cmd: 'REFRESH', desc: 'Refresh all panels' },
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
