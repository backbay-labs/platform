'use client';

/**
 * Query Classifier for Atlas Command Bar
 *
 * Classifies user input into query modes and extracts entities.
 * Part of Atlas Phase 2 - Workstream B: Query Mode Router
 */

// Local type stubs until Workstream A types are available
export type QueryMode =
  | 'data'
  | 'calculation'
  | 'tutor'
  | 'visualization'
  | 'scenario'
  | 'action';

export interface ClassifiedQuery {
  raw: string;
  mode: QueryMode;
  intent: string;
  entities: string[];
  suggestedPack?: string;
}

// Pattern definitions for each mode
const MODE_PATTERNS: Record<QueryMode, RegExp[]> = {
  data: [
    /^[A-Z]{1,5}(USDT?|USD|EUR|GBP)?$/i, // Ticker symbols
    /^(quote|q)\s+/i,
    /^(watch|w)\s+/i,
    /^(depth|d)\s+/i,
    /^news\s+/i,
  ],
  calculation: [
    /^BS\s*\(/i, // Black-Scholes
    /^greeks?\s+/i,
    /^var\s+/i, // Value at Risk
    /^(calc|calculate)\s+/i,
    /\b(price|premium|iv|delta|gamma|theta|vega)\b.*=/i,
  ],
  tutor: [
    /^(why|what|how|explain|teach)\s+/i,
    /\?$/, // Questions
    /^(show me|help me understand)/i,
    /intuitively/i,
  ],
  visualization: [
    /^(show|plot|chart|graph|visualize)\s+/i,
    /\b(surface|matrix|distribution|paths?)\b/i,
    /^vol\s+surface/i,
    /^monte\s+carlo/i,
  ],
  scenario: [
    /^what\s+if\b/i,
    /^(stress|scenario)\s+test/i,
    /^replay\s+/i,
    /\b(if|when)\s+.*\b(drops?|rises?|spikes?|crashes?)\b/i,
  ],
  action: [
    /^alert\s+(if|when)/i,
    /^(stage|place|submit)\s+order/i,
    /^export\s+/i,
    /^save\s+/i,
    /^(buy|sell)\s+\d+/i,
  ],
};

// Symbol extraction pattern
const SYMBOL_PATTERN = /\b([A-Z]{2,5})(USDT?|USD|EUR|GBP|BTC|ETH)?\b/g;

// Number extraction pattern
const NUMBER_PATTERN = /\b(\d+\.?\d*)\b/g;

// Classification cache with LRU eviction
const classificationCache = new Map<string, ClassifiedQuery>();
const MAX_CACHE_SIZE = 100;

/**
 * Classify a query string into a mode with extracted entities
 * Results are cached to avoid re-computation on every keystroke
 */
export function classifyQuery(input: string): ClassifiedQuery {
  const trimmed = input.trim();

  // Check cache first
  const cached = classificationCache.get(trimmed);
  if (cached) {
    // Move to end for LRU behavior (delete and re-add)
    classificationCache.delete(trimmed);
    classificationCache.set(trimmed, cached);
    return cached;
  }

  // Extract entities
  const symbols = extractSymbols(trimmed);
  const numbers = extractNumbers(trimmed);

  // Determine mode
  let mode: QueryMode = 'data'; // Default
  let confidence = 0;

  for (const [m, patterns] of Object.entries(MODE_PATTERNS) as [
    QueryMode,
    RegExp[],
  ][]) {
    for (const pattern of patterns) {
      if (pattern.test(trimmed)) {
        // Higher confidence for more specific patterns
        const patternConfidence = pattern.source.length;
        if (patternConfidence > confidence) {
          mode = m;
          confidence = patternConfidence;
        }
      }
    }
  }

  // Special case: bare ticker symbol
  if (/^[A-Z]{2,5}(USDT?)?$/i.test(trimmed)) {
    mode = 'data';
  }

  const result: ClassifiedQuery = {
    raw: trimmed,
    mode,
    intent: extractIntent(trimmed, mode),
    entities: [...symbols, ...numbers.map(String)],
    suggestedPack: suggestPack(mode, trimmed),
  };

  // Store in cache with LRU eviction
  if (classificationCache.size >= MAX_CACHE_SIZE) {
    // Delete the oldest entry (first key in Map iteration order)
    const firstKey = classificationCache.keys().next().value;
    if (firstKey !== undefined) {
      classificationCache.delete(firstKey);
    }
  }
  classificationCache.set(trimmed, result);

  return result;
}

/**
 * Clear the classification cache (useful for testing)
 */
export function clearClassificationCache(): void {
  classificationCache.clear();
}

/**
 * Extract stock/crypto symbols from input
 */
function extractSymbols(input: string): string[] {
  const matches = input.match(SYMBOL_PATTERN) || [];
  return [...new Set(matches.map((m) => m.toUpperCase()))];
}

/**
 * Extract numeric values from input
 */
function extractNumbers(input: string): number[] {
  const matches = input.match(NUMBER_PATTERN) || [];
  return matches.map(Number).filter((n) => !isNaN(n));
}

/**
 * Extract the specific intent within a mode
 */
function extractIntent(input: string, mode: QueryMode): string {
  const lower = input.toLowerCase();

  switch (mode) {
    case 'data':
      if (lower.includes('quote')) return 'quote';
      if (lower.includes('depth')) return 'depth';
      if (lower.includes('watch')) return 'watchlist';
      if (lower.includes('news')) return 'news';
      return 'quote';
    case 'calculation':
      if (lower.includes('bs') || lower.includes('black')) return 'options-price';
      if (lower.includes('greek')) return 'greeks';
      if (lower.includes('var')) return 'risk';
      return 'calculate';
    case 'tutor':
      return 'explain';
    case 'visualization':
      if (lower.includes('surface')) return 'vol-surface';
      if (lower.includes('monte')) return 'monte-carlo';
      if (lower.includes('matrix')) return 'correlation-matrix';
      return 'chart';
    case 'scenario':
      if (lower.includes('stress')) return 'stress-test';
      if (lower.includes('replay')) return 'replay';
      return 'what-if';
    case 'action':
      if (lower.includes('alert')) return 'alert';
      if (lower.includes('order') || lower.includes('buy') || lower.includes('sell'))
        return 'order';
      if (lower.includes('export')) return 'export';
      return 'action';
    default:
      return 'unknown';
  }
}

/**
 * Suggest an intelligence pack based on the query
 */
function suggestPack(mode: QueryMode, input: string): string | undefined {
  const lower = input.toLowerCase();

  // Mode-based suggestions
  switch (mode) {
    case 'calculation':
      if (lower.includes('bs') || lower.includes('option')) return 'bs-engine';
      if (lower.includes('greek')) return 'greeks';
      if (lower.includes('monte') || lower.includes('var')) return 'monte-carlo';
      return 'bs-engine';
    case 'visualization':
      if (lower.includes('surface') || lower.includes('vol')) return 'bs-engine';
      if (lower.includes('correlation') || lower.includes('matrix')) return 'correlation';
      if (lower.includes('monte')) return 'monte-carlo';
      return undefined;
    case 'scenario':
      return 'monte-carlo';
    default:
      return undefined;
  }
}
