import type { PanelType } from '../types';

export interface WidgetDefinition {
  id: string;
  type: PanelType;
  label: string;
  icon: string;
  category: 'ai' | 'market' | 'trading' | 'analysis';
  description: string;
  defaultProps?: Record<string, unknown>;
}

export const WIDGET_REGISTRY: WidgetDefinition[] = [
  // AI Zones - Note: these panel types don't exist yet, cast for future expansion
  {
    id: 'ai-orb',
    type: 'quote' as PanelType, // Placeholder until ai-orb type is added
    label: 'AI Orb',
    icon: '\u25C9', // Fisheye
    category: 'ai',
    description: 'Floating AI assistant',
  },
  {
    id: 'ai-zone',
    type: 'quote' as PanelType, // Placeholder until ai-zone type is added
    label: 'AI Region',
    icon: '\u25A3', // White square with small black square
    category: 'ai',
    description: 'Drag to claim canvas region for AI',
  },
  // Market
  {
    id: 'quote',
    type: 'quote',
    label: 'Quote',
    icon: '\u25C8', // Diamond with dot
    category: 'market',
    description: 'Single asset quote panel',
  },
  {
    id: 'chart',
    type: 'chart',
    label: 'Chart',
    icon: '\u2197', // Up right arrow
    category: 'market',
    description: 'Price chart with indicators',
  },
  {
    id: 'depth',
    type: 'depth',
    label: 'Depth',
    icon: '\u25A5', // Square with horizontal lines
    category: 'market',
    description: 'Order book depth visualization',
  },
  {
    id: 'news',
    type: 'news',
    label: 'News',
    icon: '\u2139', // Info
    category: 'market',
    description: 'Market news and signals',
  },
  {
    id: 'watch',
    type: 'watch',
    label: 'Watchlist',
    icon: '\u2605', // Star
    category: 'market',
    description: 'Asset watchlist',
  },
  // Trading
  {
    id: 'orders',
    type: 'orders',
    label: 'Staged Orders',
    icon: '\u2630', // Trigram
    category: 'trading',
    description: 'Order staging and execution',
  },
  {
    id: 'alerts',
    type: 'alerts',
    label: 'Alerts',
    icon: '\u26A0', // Warning
    category: 'trading',
    description: 'Price and event alerts',
  },
  // Analysis
  {
    id: 'correlation',
    type: 'correlation',
    label: 'Correlation',
    icon: '\u21C4', // Bidirectional arrows
    category: 'analysis',
    description: 'Correlation matrix',
  },
  {
    id: 'signals',
    type: 'signals',
    label: 'Signals',
    icon: '\u2299', // Circled dot
    category: 'analysis',
    description: 'Trading signals feed',
  },
  {
    id: 'pipeline',
    type: 'pipeline',
    label: 'Pipeline',
    icon: '\u2699', // Gear
    category: 'analysis',
    description: 'Visual pipeline composer',
  },
  {
    id: 'instruments',
    type: 'instruments',
    label: 'Instruments',
    icon: '\u25A6', // Square with orthogonal lines
    category: 'analysis',
    description: 'Instrument explorer',
  },
  {
    id: 'matrix',
    type: 'matrix',
    label: 'Matrix',
    icon: '\u25A4', // Square with upper left fill
    category: 'analysis',
    description: 'Multi-asset matrix view',
  },
];

export const WIDGET_CATEGORIES = [
  { id: 'ai', label: 'AI Zones', icon: '\u25C6' }, // Diamond
  { id: 'market', label: 'Market', icon: '\u25B2' }, // Triangle
  { id: 'trading', label: 'Trading', icon: '\u25B6' }, // Right triangle
  { id: 'analysis', label: 'Analysis', icon: '\u25C9' }, // Fisheye
] as const;

export function getWidgetsByCategory(category: string): WidgetDefinition[] {
  return WIDGET_REGISTRY.filter((w) => w.category === category);
}
