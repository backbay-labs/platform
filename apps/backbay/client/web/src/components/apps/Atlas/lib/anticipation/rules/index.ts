/**
 * Anticipation Rules
 *
 * Core rules for the anticipation engine. Rules are organized by category:
 * - Empty State: Suggestions when no query or context
 * - Symbol Context: Follow-ups based on current symbol
 * - Query Continuation: Follow-ups based on query type
 * - Panel Context: Suggestions based on active panel
 * - Kernel-Specific: Domain-specific suggestions
 */

import { registerRule, createAnticipation } from '../engine';
import type { AnticipationContext, Anticipation } from '../types';

// =============================================================================
// Empty State Rules
// =============================================================================

registerRule({
  id: 'empty-state',
  name: 'Empty State Suggestions',
  priority: 100,
  match: (ctx) => !ctx.currentQuery && !ctx.currentSymbol,
  generate: () => [
    createAnticipation({
      label: "What's moving today?",
      query: "what's moving today",
      relevance: 90,
      category: 'explore',
    }),
    createAnticipation(
      {
        label: 'Portfolio risk check',
        query: 'portfolio risk summary',
        relevance: 85,
        category: 'calculate',
      },
      'monte-carlo'
    ),
    createAnticipation({
      label: 'BTCUSDT',
      query: 'BTCUSDT',
      relevance: 80,
      category: 'explore',
    }),
    createAnticipation({
      label: 'Market overview',
      query: 'market overview',
      relevance: 75,
      category: 'explore',
    }),
  ],
});

// =============================================================================
// Symbol Context Rules
// =============================================================================

registerRule({
  id: 'symbol-follow-up',
  name: 'Symbol Follow-up Suggestions',
  priority: 80,
  match: (ctx) => !!ctx.currentSymbol,
  generate: (ctx) => {
    const symbol = ctx.currentSymbol!;
    return [
      createAnticipation({
        label: `Options chain ${symbol}`,
        query: `options chain ${symbol}`,
        relevance: 85,
        category: 'explore',
      }),
      createAnticipation(
        {
          label: 'Vol surface',
          query: `show vol surface ${symbol}`,
          relevance: 80,
          category: 'visualize',
        },
        'bs-engine'
      ),
      createAnticipation(
        {
          label: 'Compare to SPY',
          query: `correlation ${symbol} SPY`,
          relevance: 75,
          category: 'calculate',
        },
        'correlation'
      ),
      createAnticipation({
        label: 'Recent news',
        query: `news ${symbol}`,
        relevance: 70,
        category: 'explore',
      }),
    ];
  },
});

// =============================================================================
// Query Continuation Rules
// =============================================================================

registerRule({
  id: 'options-follow-up',
  name: 'Options Query Follow-ups',
  priority: 70,
  match: (ctx) => /option|strike|expir|vol/i.test(ctx.currentQuery),
  generate: (ctx) => {
    const symbol = ctx.currentSymbol || 'AAPL';
    return [
      createAnticipation(
        {
          label: 'Greeks breakdown',
          query: `greeks ${symbol}`,
          relevance: 85,
          category: 'calculate',
        },
        'greeks'
      ),
      createAnticipation(
        {
          label: 'IV vs realized',
          query: `compare implied realized vol ${symbol}`,
          relevance: 80,
          category: 'calculate',
        },
        'stat-arb'
      ),
      createAnticipation(
        {
          label: 'Skew analysis',
          query: `vol skew ${symbol}`,
          relevance: 75,
          category: 'visualize',
        },
        'bs-engine'
      ),
    ];
  },
});

registerRule({
  id: 'calculation-follow-up',
  name: 'Calculation Follow-ups',
  priority: 70,
  match: (ctx) => /BS\(|greeks?|delta|gamma|theta|vega/i.test(ctx.currentQuery),
  generate: () => [
    createAnticipation(
      {
        label: 'Show the math',
        query: 'explain the calculation',
        relevance: 85,
        category: 'explain',
      },
      'bs-engine'
    ),
    createAnticipation(
      {
        label: 'Sensitivity analysis',
        query: 'sensitivity analysis',
        relevance: 80,
        category: 'visualize',
      },
      'greeks'
    ),
    createAnticipation(
      {
        label: 'Monte Carlo paths',
        query: 'monte carlo simulation',
        relevance: 75,
        category: 'visualize',
      },
      'monte-carlo'
    ),
  ],
});

registerRule({
  id: 'question-follow-up',
  name: 'Question Follow-ups',
  priority: 70,
  match: (ctx) => /\?$|^why|^what|^how|^explain/i.test(ctx.currentQuery),
  generate: () => [
    createAnticipation({
      label: 'Show me an example',
      query: 'show example',
      relevance: 85,
      category: 'visualize',
    }),
    createAnticipation({
      label: 'Go deeper',
      query: 'explain in more detail',
      relevance: 80,
      category: 'explain',
    }),
    createAnticipation({
      label: 'Try it myself',
      query: 'interactive calculator',
      relevance: 75,
      category: 'calculate',
    }),
  ],
});

// =============================================================================
// Panel Context Rules
// =============================================================================

registerRule({
  id: 'quote-panel-context',
  name: 'Quote Panel Suggestions',
  priority: 60,
  match: (ctx) => ctx.activePanel === 'quote',
  generate: (ctx) => {
    const symbol =
      (ctx.activePanelData?.symbol as string) || ctx.currentSymbol || 'AAPL';
    return [
      createAnticipation({
        label: 'Full chart',
        query: `chart ${symbol}`,
        relevance: 90,
        category: 'visualize',
      }),
      createAnticipation({
        label: 'Order book',
        query: `depth ${symbol}`,
        relevance: 85,
        category: 'explore',
      }),
      createAnticipation({
        label: 'Add to watchlist',
        query: `watch add ${symbol}`,
        relevance: 80,
        category: 'action',
      }),
    ];
  },
});

registerRule({
  id: 'chart-panel-context',
  name: 'Chart Panel Suggestions',
  priority: 60,
  match: (ctx) => ctx.activePanel === 'chart',
  generate: (ctx) => {
    const symbol =
      (ctx.activePanelData?.symbol as string) || ctx.currentSymbol || 'AAPL';
    return [
      createAnticipation({
        label: 'Add indicators',
        query: `indicators ${symbol}`,
        relevance: 85,
        category: 'visualize',
      }),
      createAnticipation(
        {
          label: 'Support/resistance',
          query: `levels ${symbol}`,
          relevance: 80,
          category: 'visualize',
        },
        'momentum'
      ),
      createAnticipation({
        label: 'Set alert',
        query: `alert if ${symbol} crosses`,
        relevance: 75,
        category: 'action',
      }),
    ];
  },
});

registerRule({
  id: 'watch-panel-context',
  name: 'Watch Panel Suggestions',
  priority: 60,
  match: (ctx) => ctx.activePanel === 'watch',
  generate: () => [
    createAnticipation({
      label: 'Add symbol',
      query: 'watch add',
      relevance: 90,
      category: 'action',
    }),
    createAnticipation(
      {
        label: 'Correlation heatmap',
        query: 'correlation matrix watchlist',
        relevance: 85,
        category: 'visualize',
      },
      'correlation'
    ),
    createAnticipation({
      label: 'Top movers',
      query: 'sort by change',
      relevance: 80,
      category: 'explore',
    }),
  ],
});

registerRule({
  id: 'depth-panel-context',
  name: 'Depth Panel Suggestions',
  priority: 60,
  match: (ctx) => ctx.activePanel === 'depth',
  generate: (ctx) => {
    const symbol =
      (ctx.activePanelData?.symbol as string) || ctx.currentSymbol || 'BTCUSDT';
    return [
      createAnticipation({
        label: 'Liquidity analysis',
        query: `liquidity ${symbol}`,
        relevance: 85,
        category: 'calculate',
      }),
      createAnticipation({
        label: 'Cross-venue depth',
        query: `depth aggregated ${symbol}`,
        relevance: 80,
        category: 'explore',
      }),
      createAnticipation({
        label: 'Set limit order',
        query: `stage order ${symbol}`,
        relevance: 75,
        category: 'action',
      }),
    ];
  },
});

// =============================================================================
// Kernel-Specific Rules
// =============================================================================

registerRule({
  id: 'derivatives-kernel',
  name: 'Derivatives Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'derivatives',
  generate: () => [
    createAnticipation(
      {
        label: 'Vol scanner',
        query: 'scan high IV stocks',
        relevance: 70,
        category: 'explore',
      },
      'bs-engine'
    ),
    createAnticipation({
      label: 'Unusual options',
      query: 'unusual options activity',
      relevance: 65,
      category: 'explore',
    }),
  ],
});

registerRule({
  id: 'macro-kernel',
  name: 'Macro Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'macro',
  generate: () => [
    createAnticipation(
      {
        label: 'Yield curve',
        query: 'yield curve',
        relevance: 70,
        category: 'visualize',
      },
      'term-structure'
    ),
    createAnticipation(
      {
        label: 'Cross-asset correlation',
        query: 'correlation matrix major assets',
        relevance: 65,
        category: 'visualize',
      },
      'correlation'
    ),
  ],
});

registerRule({
  id: 'crypto-kernel',
  name: 'Crypto Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'crypto',
  generate: () => [
    createAnticipation(
      {
        label: 'Whale activity',
        query: 'whale watching BTC',
        relevance: 70,
        category: 'explore',
      },
      'on-chain'
    ),
    createAnticipation({
      label: 'DeFi yields',
      query: 'defi yields overview',
      relevance: 65,
      category: 'explore',
    }),
  ],
});

registerRule({
  id: 'alpha-kernel',
  name: 'Alpha Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'alpha',
  generate: () => [
    createAnticipation(
      {
        label: 'Factor exposure',
        query: 'factor exposure analysis',
        relevance: 70,
        category: 'calculate',
      },
      'stat-arb'
    ),
    createAnticipation(
      {
        label: 'Momentum screen',
        query: 'momentum leaders',
        relevance: 65,
        category: 'explore',
      },
      'momentum'
    ),
  ],
});

// =============================================================================
// Recent Activity Rules
// =============================================================================

registerRule({
  id: 'recent-symbols',
  name: 'Recent Symbols Suggestions',
  priority: 40,
  match: (ctx) =>
    ctx.recentSymbols.length > 0 && !ctx.currentQuery && !ctx.currentSymbol,
  generate: (ctx) => {
    // Suggest returning to recent symbols (limit to 2)
    return ctx.recentSymbols.slice(0, 2).map((symbol, i) =>
      createAnticipation({
        label: `Back to ${symbol}`,
        query: `quote ${symbol}`,
        relevance: 60 - i * 5,
        category: 'explore',
      })
    );
  },
});

// =============================================================================
// Re-export generateAnticipations for convenience
// =============================================================================

export { generateAnticipations } from '../engine';
