import type { PanelType } from '../types';

export interface HyperactionStep {
  id: string;
  label: string;
  action: 'spawn_panel' | 'fetch_data' | 'compute' | 'display_insight';
  panelType?: PanelType;
  panelProps?: Record<string, unknown>;
  message?: string;
}

export interface HyperactionDefinition {
  id: string;
  name: string;
  command: string;
  description: string;
  icon: string;
  requiredParams: string[];
  optionalParams?: string[];
  steps: (params: Record<string, string>) => HyperactionStep[];
}

export const HYPERACTION_REGISTRY: HyperactionDefinition[] = [
  {
    id: 'hyperisk',
    name: 'HYPERISK',
    command: 'HYPERISK',
    description: 'Comprehensive risk analysis: Greeks, VaR, correlation, scenarios',
    icon: '\u26A1', // Lightning bolt
    requiredParams: ['symbol'],
    steps: (params) => [
      {
        id: 'fetch-positions',
        label: 'Fetching positions',
        action: 'fetch_data',
        message: `Analyzing risk exposure for ${params.symbol}...`,
      },
      {
        id: 'spawn-quote',
        label: 'Opening quote panel',
        action: 'spawn_panel',
        panelType: 'quote',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'compute-greeks',
        label: 'Computing Greeks',
        action: 'compute',
        message: 'Calculating delta, gamma, theta, vega...',
      },
      {
        id: 'spawn-correlation',
        label: 'Opening correlation matrix',
        action: 'spawn_panel',
        panelType: 'correlation',
        panelProps: { focusSymbol: params.symbol },
      },
      {
        id: 'spawn-signals',
        label: 'Opening signals panel',
        action: 'spawn_panel',
        panelType: 'signals',
        panelProps: { filter: params.symbol },
      },
      {
        id: 'insight',
        label: 'Generating insights',
        action: 'display_insight',
        message: `Risk analysis complete for ${params.symbol}. Review correlation anomalies and signal strength.`,
      },
    ],
  },
  {
    id: 'hyperscan',
    name: 'HYPERSCAN',
    command: 'HYPERSCAN',
    description: 'Market scanner: find opportunities matching criteria',
    icon: '\uD83D\uDD0D', // Magnifying glass
    requiredParams: ['criteria'],
    steps: (params) => [
      {
        id: 'scan-market',
        label: 'Scanning market',
        action: 'fetch_data',
        message: `Scanning for: ${params.criteria}...`,
      },
      {
        id: 'spawn-instruments',
        label: 'Opening instruments panel',
        action: 'spawn_panel',
        panelType: 'instruments',
        panelProps: { filter: params.criteria },
      },
      {
        id: 'analyze-results',
        label: 'Analyzing top matches',
        action: 'compute',
        message: 'Ranking by signal strength...',
      },
      {
        id: 'spawn-chart',
        label: 'Opening chart for top match',
        action: 'spawn_panel',
        panelType: 'chartlive',
        panelProps: { symbol: 'BTCUSDT' }, // Would be dynamic
      },
      {
        id: 'insight',
        label: 'Generating insights',
        action: 'display_insight',
        message: `Found matches for "${params.criteria}". Top symbols highlighted in instruments panel.`,
      },
    ],
  },
  {
    id: 'hyperflow',
    name: 'HYPERFLOW',
    command: 'HYPERFLOW',
    description: 'Strategy builder: backtest, signals, and staged orders',
    icon: '\uD83D\uDD04', // Counterclockwise arrows
    requiredParams: ['strategy'],
    steps: (params) => [
      {
        id: 'load-strategy',
        label: 'Loading strategy',
        action: 'fetch_data',
        message: `Loading strategy: ${params.strategy}...`,
      },
      {
        id: 'spawn-pipeline',
        label: 'Opening pipeline editor',
        action: 'spawn_panel',
        panelType: 'pipeline',
        panelProps: { strategy: params.strategy },
      },
      {
        id: 'run-backtest',
        label: 'Running backtest',
        action: 'compute',
        message: 'Simulating historical performance...',
      },
      {
        id: 'spawn-signals',
        label: 'Opening signals panel',
        action: 'spawn_panel',
        panelType: 'signals',
        panelProps: { strategy: params.strategy },
      },
      {
        id: 'spawn-orders',
        label: 'Opening staged orders',
        action: 'spawn_panel',
        panelType: 'orders',
        panelProps: {},
      },
      {
        id: 'insight',
        label: 'Strategy ready',
        action: 'display_insight',
        message: `Strategy "${params.strategy}" loaded. Review backtest results and staged orders.`,
      },
    ],
  },
  {
    id: 'hyperdrill',
    name: 'HYPERDRILL',
    command: 'HYPERDRILL',
    description: 'Deep dive: fundamentals, technicals, news, sentiment',
    icon: '\uD83D\uDD2C', // Microscope
    requiredParams: ['symbol'],
    steps: (params) => [
      {
        id: 'fetch-fundamentals',
        label: 'Fetching fundamentals',
        action: 'fetch_data',
        message: `Deep dive into ${params.symbol}...`,
      },
      {
        id: 'spawn-quote',
        label: 'Opening quote panel',
        action: 'spawn_panel',
        panelType: 'quotelive',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'spawn-chart',
        label: 'Opening chart',
        action: 'spawn_panel',
        panelType: 'chartlive',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'spawn-news',
        label: 'Opening news panel',
        action: 'spawn_panel',
        panelType: 'news',
        panelProps: { filter: params.symbol },
      },
      {
        id: 'spawn-depth',
        label: 'Opening depth panel',
        action: 'spawn_panel',
        panelType: 'depth',
        panelProps: { symbol: params.symbol },
      },
      {
        id: 'insight',
        label: 'Analysis complete',
        action: 'display_insight',
        message: `Deep dive complete for ${params.symbol}. All relevant panels now active.`,
      },
    ],
  },
];

export function getHyperactionById(id: string): HyperactionDefinition | undefined {
  return HYPERACTION_REGISTRY.find((h) => h.id === id);
}

export function getHyperactionByCommand(command: string): HyperactionDefinition | undefined {
  const upperCmd = command.toUpperCase();
  return HYPERACTION_REGISTRY.find((h) => h.command === upperCmd);
}
