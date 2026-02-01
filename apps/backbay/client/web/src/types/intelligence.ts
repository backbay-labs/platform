/**
 * Atlas Intelligence Type System
 *
 * Defines Packs (individual analytical capabilities) and Kernels (bundles of packs)
 * for the superintelligent trading terminal.
 */

// =============================================================================
// Core Types
// =============================================================================

/**
 * Pack: individual analytical capability with a unique glyph identifier
 */
export interface Pack {
  id: string;
  glyph: string; // Ω, Σ, ∆, ∫, ψ, ρ, τ, ξ, μ, φ
  name: string; // "Black-Scholes Engine"
  shortName: string; // "BS-Engine"
  capabilities: string[];
}

/**
 * Kernel: bundle of packs forming a cohesive analytical domain
 */
export interface Kernel {
  id: string;
  name: string; // "DERIVATIVES"
  description: string;
  packs: Pack[];
  defaultPack?: string;
}

/**
 * Query modes for classifying user intent
 */
export type QueryMode =
  | 'data' // Ticker symbols, quotes
  | 'calculation' // Formulas, pricing
  | 'tutor' // Educational explanations
  | 'visualization' // Charts, surfaces
  | 'scenario' // What-if analysis
  | 'action'; // Alerts, orders

/**
 * Query with classification metadata
 */
export interface ClassifiedQuery {
  raw: string;
  mode: QueryMode;
  intent: string;
  entities: string[]; // Extracted symbols, values
  suggestedPack?: string;
}

// =============================================================================
// Pack Definitions
// =============================================================================

export const PACK_DEFINITIONS: Record<string, Pack> = {
  'bs-engine': {
    id: 'bs-engine',
    glyph: 'Ω',
    name: 'Black-Scholes Engine',
    shortName: 'BS-Engine',
    capabilities: ['options-pricing', 'implied-vol', 'put-call-parity'],
  },
  'stat-arb': {
    id: 'stat-arb',
    glyph: 'Σ',
    name: 'Statistical Arbitrage',
    shortName: 'StatArb',
    capabilities: ['correlation', 'cointegration', 'mean-reversion'],
  },
  greeks: {
    id: 'greeks',
    glyph: '∆',
    name: 'Greeks Calculator',
    shortName: 'Greeks',
    capabilities: [
      'delta',
      'gamma',
      'theta',
      'vega',
      'rho',
      'charm',
      'vanna',
      'volga',
    ],
  },
  'monte-carlo': {
    id: 'monte-carlo',
    glyph: '∫',
    name: 'Monte Carlo',
    shortName: 'MC',
    capabilities: ['path-simulation', 'var', 'cvar', 'scenario-analysis'],
  },
  sentiment: {
    id: 'sentiment',
    glyph: 'ψ',
    name: 'Sentiment Oracle',
    shortName: 'Sentiment',
    capabilities: ['news-nlp', 'social-analysis', 'earnings-calls'],
  },
  correlation: {
    id: 'correlation',
    glyph: 'ρ',
    name: 'Correlation Matrix',
    shortName: 'Corr',
    capabilities: ['cross-asset', 'regime-analysis', 'factor-exposure'],
  },
  'term-structure': {
    id: 'term-structure',
    glyph: 'τ',
    name: 'Term Structure',
    shortName: 'Term',
    capabilities: ['yield-curves', 'forward-rates', 'carry-analysis'],
  },
  regime: {
    id: 'regime',
    glyph: 'ξ',
    name: 'Regime Detection',
    shortName: 'Regime',
    capabilities: ['hmm', 'vol-regimes', 'market-state'],
  },
  momentum: {
    id: 'momentum',
    glyph: 'μ',
    name: 'Momentum',
    shortName: 'Mom',
    capabilities: ['trend-following', 'breakout', 'rsi', 'macd'],
  },
  'on-chain': {
    id: 'on-chain',
    glyph: 'φ',
    name: 'On-Chain Analytics',
    shortName: 'OnChain',
    capabilities: ['whale-watching', 'flow-analysis', 'blockchain'],
  },
};

// =============================================================================
// Kernel Definitions
// =============================================================================

export const KERNEL_DEFINITIONS: Record<string, Kernel> = {
  derivatives: {
    id: 'derivatives',
    name: 'DERIVATIVES',
    description: 'Options trading, volatility analysis',
    packs: [
      PACK_DEFINITIONS['bs-engine'],
      PACK_DEFINITIONS['greeks'],
      PACK_DEFINITIONS['monte-carlo'],
      PACK_DEFINITIONS['stat-arb'],
    ],
    defaultPack: 'bs-engine',
  },
  macro: {
    id: 'macro',
    name: 'MACRO',
    description: 'Cross-asset, rates, macro analysis',
    packs: [
      PACK_DEFINITIONS['correlation'],
      PACK_DEFINITIONS['term-structure'],
      PACK_DEFINITIONS['regime'],
    ],
    defaultPack: 'correlation',
  },
  alpha: {
    id: 'alpha',
    name: 'ALPHA',
    description: 'Signal generation, alpha research',
    packs: [
      PACK_DEFINITIONS['stat-arb'],
      PACK_DEFINITIONS['sentiment'],
      PACK_DEFINITIONS['momentum'],
      PACK_DEFINITIONS['greeks'],
    ],
    defaultPack: 'stat-arb',
  },
  crypto: {
    id: 'crypto',
    name: 'CRYPTO',
    description: 'Digital assets analysis',
    packs: [
      PACK_DEFINITIONS['bs-engine'],
      PACK_DEFINITIONS['monte-carlo'],
      PACK_DEFINITIONS['sentiment'],
      PACK_DEFINITIONS['on-chain'],
    ],
    defaultPack: 'on-chain',
  },
};

export const DEFAULT_KERNEL = 'derivatives';

// =============================================================================
// Helper Types
// =============================================================================

export type PackId = keyof typeof PACK_DEFINITIONS;
export type KernelId = keyof typeof KERNEL_DEFINITIONS;

/**
 * Get all available pack glyphs
 */
export const PACK_GLYPHS = Object.values(PACK_DEFINITIONS).map((p) => p.glyph);

/**
 * Get all available kernel names
 */
export const KERNEL_NAMES = Object.values(KERNEL_DEFINITIONS).map(
  (k) => k.name
);
