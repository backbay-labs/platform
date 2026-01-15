/**
 * Command Palette Module
 *
 * Unified command interface for the application.
 */

// Types
export type { Command, CommandCategory, CommandGroup, CommandPaletteState, CommandRegistration } from './types';
export { CATEGORY_INFO } from './types';

// Registry
export {
  registerCommand,
  registerCommands,
  getAllCommands,
  getCommandsByCategory,
  searchCommands,
  getCommand,
  executeCommand,
  subscribe,
  groupCommandsByCategory,
  commandRegistry,
} from './registry';

// Component
export { CommandPalette } from './CommandPalette';

// Hooks
export {
  useCommand,
  useCommands,
  useCommandPaletteState,
  useDefaultNavigationCommands,
  useDefaultActionCommands,
} from './useCommandPalette';
