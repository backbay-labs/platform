/**
 * Command Registry
 *
 * Central registry for all commands in the application.
 * Commands can be registered from anywhere and are available in the palette.
 */

import type { Command, CommandRegistration, CommandCategory } from './types';
import { CATEGORY_INFO } from './types';

// Command storage
const registrations = new Map<string, CommandRegistration>();
const listeners = new Set<() => void>();

/**
 * Register a command
 */
export function registerCommand(
  command: Command,
  options?: { priority?: number; source?: string }
): () => void {
  const registration: CommandRegistration = {
    id: command.id,
    priority: options?.priority ?? 0,
    source: options?.source ?? 'unknown',
    command,
  };

  registrations.set(command.id, registration);
  notifyListeners();

  // Return unregister function
  return () => {
    registrations.delete(command.id);
    notifyListeners();
  };
}

/**
 * Register multiple commands at once
 */
export function registerCommands(
  commands: Command[],
  options?: { priority?: number; source?: string }
): () => void {
  const unregisters = commands.map((cmd) => registerCommand(cmd, options));
  return () => unregisters.forEach((fn) => fn());
}

/**
 * Get all registered commands
 */
export function getAllCommands(): Command[] {
  return Array.from(registrations.values())
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    .map((r) => r.command)
    .filter((cmd) => cmd.enabled !== false);
}

/**
 * Get commands by category
 */
export function getCommandsByCategory(category: CommandCategory): Command[] {
  return getAllCommands().filter((cmd) => cmd.category === category);
}

/**
 * Search commands with fuzzy matching
 */
export function searchCommands(query: string): Command[] {
  if (!query.trim()) {
    return getAllCommands();
  }

  const normalizedQuery = query.toLowerCase().trim();
  const words = normalizedQuery.split(/\s+/);

  return getAllCommands()
    .map((cmd) => {
      const searchText = [
        cmd.label,
        cmd.description,
        ...(cmd.keywords || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      // Calculate match score
      let score = 0;

      // Exact match in label
      if (cmd.label.toLowerCase().includes(normalizedQuery)) {
        score += 100;
      }

      // Word matches
      for (const word of words) {
        if (searchText.includes(word)) {
          score += 10;
        }
        // Prefix match bonus
        if (cmd.label.toLowerCase().startsWith(word)) {
          score += 50;
        }
      }

      return { cmd, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.cmd);
}

/**
 * Get a specific command by ID
 */
export function getCommand(id: string): Command | undefined {
  return registrations.get(id)?.command;
}

/**
 * Execute a command by ID
 */
export async function executeCommand(id: string): Promise<boolean> {
  const command = getCommand(id);
  if (!command || command.enabled === false) {
    return false;
  }

  try {
    await command.execute();
    return true;
  } catch (error) {
    console.error(`Failed to execute command ${id}:`, error);
    return false;
  }
}

/**
 * Subscribe to registry changes
 */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

/**
 * Group commands by category
 */
export function groupCommandsByCategory(commands: Command[]): Map<CommandCategory, Command[]> {
  const groups = new Map<CommandCategory, Command[]>();

  // Initialize all categories
  for (const category of Object.keys(CATEGORY_INFO) as CommandCategory[]) {
    groups.set(category, []);
  }

  // Group commands
  for (const cmd of commands) {
    const list = groups.get(cmd.category) || [];
    list.push(cmd);
    groups.set(cmd.category, list);
  }

  return groups;
}

// Export as module
export const commandRegistry = {
  register: registerCommand,
  registerMany: registerCommands,
  getAll: getAllCommands,
  getByCategory: getCommandsByCategory,
  search: searchCommands,
  get: getCommand,
  execute: executeCommand,
  subscribe,
  groupByCategory: groupCommandsByCategory,
};
