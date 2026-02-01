/**
 * AI Creativity Levels / Personas
 *
 * Each level represents a different trading philosophy and risk tolerance
 * that influences how the AI approaches analysis and suggestions.
 */

export type CreativityLevel =
  | 'boomer'    // Conservative, buy-and-hold, blue chips
  | 'burry'     // Contrarian, deep value, short thesis
  | 'classical' // Traditional technical/fundamental analysis
  | 'modern'    // Quant, algo, factor-based
  | 'degen'     // High risk, momentum, leverage
  | 'schizo';   // Experimental, pattern-seeking, tinfoil

export interface CreativityConfig {
  id: CreativityLevel;
  name: string;
  icon: string;
  tagline: string;
  color: string;
  riskTolerance: 'low' | 'medium' | 'high' | 'extreme';
  traits: string[];
  promptModifier: string;
}

export const CREATIVITY_LEVELS: CreativityConfig[] = [
  {
    id: 'boomer',
    name: 'Boomer',
    icon: '🏦',
    tagline: 'Steady as she goes',
    color: '#4a90a4',
    riskTolerance: 'low',
    traits: ['Blue chips', 'Dividends', 'Long-term', 'Index funds'],
    promptModifier: 'Conservative approach. Focus on established companies with strong fundamentals, dividend history, and low volatility. Avoid speculation.',
  },
  {
    id: 'burry',
    name: 'Burry',
    icon: '🔮',
    tagline: 'Contrarian deep value',
    color: '#8b5cf6',
    riskTolerance: 'medium',
    traits: ['Contrarian', 'Deep value', 'Short thesis', 'Macro'],
    promptModifier: 'Contrarian analysis. Look for overlooked value, potential shorts, market inefficiencies. Question consensus. Find asymmetric bets.',
  },
  {
    id: 'classical',
    name: 'Classical',
    icon: '📊',
    tagline: 'Time-tested methods',
    color: '#6b7280',
    riskTolerance: 'medium',
    traits: ['Technical analysis', 'Fundamentals', 'Chart patterns', 'P/E ratios'],
    promptModifier: 'Traditional analysis. Use established technical patterns, fundamental ratios, and proven methodologies. Balance risk and reward.',
  },
  {
    id: 'modern',
    name: 'Modern',
    icon: '🤖',
    tagline: 'Quant-driven alpha',
    color: '#3b82f6',
    riskTolerance: 'medium',
    traits: ['Factor models', 'Statistical arb', 'ML signals', 'Backtested'],
    promptModifier: 'Quantitative approach. Focus on factor exposures, statistical relationships, mean reversion, and systematic strategies with historical edge.',
  },
  {
    id: 'degen',
    name: 'Degen',
    icon: '🎰',
    tagline: 'Send it',
    color: '#f59e0b',
    riskTolerance: 'high',
    traits: ['Momentum', 'Leverage', 'Options', 'Memecoins'],
    promptModifier: 'Aggressive approach. Hunt for momentum plays, leverage opportunities, high-beta assets. Accept higher risk for higher potential returns.',
  },
  {
    id: 'schizo',
    name: 'Schizo',
    icon: '👁️',
    tagline: 'The patterns are real',
    color: '#ef4444',
    riskTolerance: 'extreme',
    traits: ['On-chain', 'Whale watching', 'Conspiracy', 'Esoteric'],
    promptModifier: 'Experimental analysis. Track whale wallets, find hidden patterns, explore unconventional signals. High conviction, asymmetric bets.',
  },
];

export function getCreativityById(id: CreativityLevel): CreativityConfig {
  return CREATIVITY_LEVELS.find((c) => c.id === id) || CREATIVITY_LEVELS[2]; // Default to classical
}

export function getCreativityColor(id: CreativityLevel): string {
  return getCreativityById(id).color;
}
