'use client';

/**
 * Mode Handlers for Atlas Query Router
 *
 * Each mode handler takes a classified query and returns a panel configuration
 * or action to execute.
 * Part of Atlas Phase 2 - Workstream B: Query Mode Router
 */

import type { ClassifiedQuery, QueryMode } from './queryClassifier';

export interface ModeHandlerResult {
  type: 'panel' | 'action' | 'error';
  panelType?: string;
  panelProps?: Record<string, unknown>;
  action?: () => void | Promise<void>;
  message?: string;
}

export type ModeHandler = (query: ClassifiedQuery) => ModeHandlerResult;

const handlers: Record<QueryMode, ModeHandler> = {
  data: (query) => {
    const symbol = query.entities.find((e) => /^[A-Z]+$/.test(e));

    switch (query.intent) {
      case 'quote':
        return { type: 'panel', panelType: 'quote', panelProps: { symbol } };
      case 'depth':
        return { type: 'panel', panelType: 'depth', panelProps: { symbol } };
      case 'watchlist':
        return { type: 'panel', panelType: 'watch', panelProps: { addSymbol: symbol } };
      case 'news':
        return { type: 'panel', panelType: 'news', panelProps: { symbol } };
      default:
        return { type: 'panel', panelType: 'quote', panelProps: { symbol } };
    }
  },

  calculation: (query) => {
    const symbol = query.entities.find((e) => /^[A-Z]+$/.test(e));
    const numbers = query.entities.filter((e) => /^\d/.test(e)).map(Number);

    return {
      type: 'panel',
      panelType: 'calculation',
      panelProps: {
        symbol,
        expression: query.raw,
        values: numbers,
        pack: query.suggestedPack,
      },
    };
  },

  tutor: (query) => {
    return {
      type: 'panel',
      panelType: 'explanation',
      panelProps: {
        question: query.raw,
        pack: query.suggestedPack,
      },
    };
  },

  visualization: (query) => {
    const symbol = query.entities.find((e) => /^[A-Z]+$/.test(e));

    switch (query.intent) {
      case 'vol-surface':
        return { type: 'panel', panelType: 'volSurface', panelProps: { symbol } };
      case 'monte-carlo':
        return { type: 'panel', panelType: 'monteCarlo', panelProps: { symbol } };
      case 'correlation-matrix':
        return { type: 'panel', panelType: 'correlationMatrix', panelProps: {} };
      default:
        return { type: 'panel', panelType: 'chart', panelProps: { symbol } };
    }
  },

  scenario: (query) => {
    const symbol = query.entities.find((e) => /^[A-Z]+$/.test(e));
    const numbers = query.entities.filter((e) => /^\d/.test(e)).map(Number);

    return {
      type: 'panel',
      panelType: 'scenario',
      panelProps: {
        symbol,
        scenario: query.raw,
        values: numbers,
      },
    };
  },

  action: (query) => {
    switch (query.intent) {
      case 'alert':
        return {
          type: 'panel',
          panelType: 'alerts',
          panelProps: { newAlert: query.raw },
        };
      case 'order':
        return {
          type: 'panel',
          panelType: 'stagedOrders',
          panelProps: { newOrder: query.raw },
        };
      case 'export':
        return {
          type: 'action',
          message: 'Export initiated',
          action: async () => {
            // TODO: Implement export
            console.log('Export:', query.raw);
          },
        };
      default:
        return { type: 'error', message: 'Unknown action' };
    }
  },
};

/**
 * Handle a classified query by routing to the appropriate mode handler
 */
export function handleQuery(query: ClassifiedQuery): ModeHandlerResult {
  const handler = handlers[query.mode];
  return handler(query);
}
