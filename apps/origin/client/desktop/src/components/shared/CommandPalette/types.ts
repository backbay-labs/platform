/**
 * Command Palette Types
 *
 * Types for the unified command palette system.
 */

export type CommandCategory =
  | 'navigation'
  | 'action'
  | 'integration'
  | 'file'
  | 'run'
  | 'recent'
  | 'settings';

export interface Command {
  id: string;
  label: string;
  description?: string;
  category: CommandCategory;
  icon?: string;
  /** Keyboard shortcut display */
  shortcut?: string;
  /** Keywords for fuzzy search */
  keywords?: string[];
  /** Whether command is currently available */
  enabled?: boolean;
  /** Execute the command */
  execute: () => void | Promise<void>;
  /** Get dynamic children (for nested commands) */
  getChildren?: () => Command[] | Promise<Command[]>;
}

export interface CommandGroup {
  id: string;
  label: string;
  commands: Command[];
}

export interface CommandPaletteState {
  isOpen: boolean;
  query: string;
  selectedIndex: number;
  mode: 'search' | 'nested';
  parentCommand?: Command;
  history: string[];
}

export interface CommandRegistration {
  id: string;
  /** Priority for ordering (higher = shown first) */
  priority?: number;
  /** Source that registered this command */
  source: string;
  command: Command;
}

export const CATEGORY_INFO: Record<CommandCategory, { label: string; icon: string; order: number }> = {
  recent: { label: 'Recent', icon: '🕐', order: 0 },
  action: { label: 'Actions', icon: '⚡', order: 1 },
  navigation: { label: 'Navigate', icon: '📍', order: 2 },
  integration: { label: 'Integrations', icon: '🔌', order: 3 },
  file: { label: 'Files', icon: '📁', order: 4 },
  run: { label: 'Runs', icon: '▶️', order: 5 },
  settings: { label: 'Settings', icon: '⚙️', order: 6 },
};
