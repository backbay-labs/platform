// Command Routing for Global Search & Command Palette

export interface CommandRoute {
  pattern: RegExp;
  app: string;
  action?: string;
  params?: Record<string, string>;
}

const routes: CommandRoute[] = [
  // Direct app opens
  { pattern: /^open\s+portfolio$/i, app: 'portfolio' },
  { pattern: /^open\s+vault$/i, app: 'vault' },
  { pattern: /^open\s+nodes$/i, app: 'nodes' },
  { pattern: /^open\s+live$/i, app: 'live' },
  { pattern: /^open\s+play$/i, app: 'play' },
  { pattern: /^open\s+atlas$/i, app: 'atlas' },
  { pattern: /^open\s+ops$/i, app: 'ops' },
  { pattern: /^open\s+verify$/i, app: 'verify' },
  { pattern: /^open\s+exchange$/i, app: 'exchange' },

  // Action shortcuts
  { pattern: /^sell$/i, app: 'exchange', action: 'create-listing' },
  { pattern: /^lease$/i, app: 'exchange', action: 'create-lease' },
  { pattern: /^run\s+fab$/i, app: 'ops', action: 'create-job' },
  { pattern: /^verify\s+latest$/i, app: 'verify', params: { filter: 'recent' } },

  // Search intents - keywords map to apps
  { pattern: /\b(listing|sell|lease|venue)\b/i, app: 'exchange' },
  { pattern: /\b(collateral|credits|stake|staking)\b/i, app: 'vault' },
  { pattern: /\b(pnl|positions|exposure|holdings)\b/i, app: 'portfolio' },
  { pattern: /\b(job|queue|run)\b/i, app: 'ops' },
  { pattern: /\b(receipt|proof|attestation|dispute)\b/i, app: 'verify' },
  { pattern: /\b(node|operator|fab|verifier)\b/i, app: 'nodes' },
  { pattern: /\b(realm|mission|contract)\b/i, app: 'play' },
  { pattern: /\b(discover|trending|atlas|routes)\b/i, app: 'atlas' },
  { pattern: /\b(live|alerts|feed)\b/i, app: 'live' },
];

/**
 * Route a command or search query to the appropriate app
 */
export function routeCommand(query: string): CommandRoute | null {
  for (const route of routes) {
    if (route.pattern.test(query)) {
      return route;
    }
  }
  return null;
}

/**
 * Get command suggestions for autocomplete
 */
export function getCommandSuggestions(query: string): string[] {
  const commands = [
    'open portfolio',
    'open vault',
    'open nodes',
    'open live',
    'open play',
    'open atlas',
    'open ops',
    'open verify',
    'open exchange',
    'sell',
    'lease',
    'run fab',
    'verify latest',
  ];

  if (!query) return commands.slice(0, 6);

  const lower = query.toLowerCase();
  return commands.filter(cmd => cmd.toLowerCase().includes(lower));
}

/**
 * Extract app intent from natural language query
 */
export function inferAppFromQuery(query: string): string | null {
  const route = routeCommand(query);
  return route?.app ?? null;
}

// Quick-access command definitions for the command palette
export interface QuickCommand {
  id: string;
  label: string;
  description: string;
  app: string;
  action?: string;
  icon: string;
}

export const quickCommands: QuickCommand[] = [
  { id: 'portfolio', label: 'PORTFOLIO', description: 'View holdings and PnL', app: 'portfolio', icon: '◈' },
  { id: 'vault', label: 'VAULT', description: 'Manage collateral and credits', app: 'vault', icon: '⬡' },
  { id: 'nodes', label: 'NODES', description: 'Browse operator mesh', app: 'nodes', icon: '⬢' },
  { id: 'live', label: 'LIVE', description: 'Real-time event feed', app: 'live', icon: '◉' },
  { id: 'play', label: 'PLAY', description: 'Realms and contracts', app: 'play', icon: '▣' },
  { id: 'atlas', label: 'ATLAS', description: 'Discover and explore', app: 'atlas', icon: '◬' },
  { id: 'ops', label: 'OPS', description: 'Job queue and execution', app: 'ops', icon: '⚙' },
  { id: 'verify', label: 'VERIFY', description: 'Receipts and proofs', app: 'verify', icon: '✓' },
  { id: 'exchange', label: 'EXCHANGE', description: 'Trade and lease', app: 'exchange', icon: '⬡' },
  { id: 'sell', label: 'Create Listing', description: 'List an asset for sale', app: 'exchange', action: 'create-listing', icon: '+' },
  { id: 'run-fab', label: 'Run Fab', description: 'Start a new production job', app: 'ops', action: 'create-job', icon: '▶' },
];
