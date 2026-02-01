/**
 * Anticipation Engine Types
 *
 * Defines the core type system for the intelligent suggestion engine that
 * suggests next-steps based on current context, query, and loaded kernel.
 */

// =============================================================================
// Core Anticipation Types
// =============================================================================

/**
 * An anticipation is a suggested next action the user might take.
 */
export interface Anticipation {
  id: string;
  label: string;
  description?: string;
  packGlyph?: string;
  packId?: string;
  query: string; // The query to execute when selected
  relevance: number; // 0-100 relevance score
  category: 'explore' | 'calculate' | 'visualize' | 'explain' | 'action';
}

/**
 * Context used to generate anticipations - captures the current state
 * of the terminal and user activity.
 */
export interface AnticipationContext {
  currentQuery: string;
  currentSymbol?: string;
  currentMode?: string;
  recentSymbols: string[];
  recentQueries: string[];
  kernelId: string;
  availablePacks: string[];
  activePanel?: string;
  activePanelData?: Record<string, unknown>;
}

/**
 * A rule that matches on context and generates anticipations.
 */
export interface AnticipationRule {
  id: string;
  name: string;
  match: (ctx: AnticipationContext) => boolean;
  generate: (ctx: AnticipationContext) => Anticipation[];
  priority: number; // Higher priority rules are checked first
}

// =============================================================================
// Helper Types
// =============================================================================

export type AnticipationCategory = Anticipation['category'];

export interface AnticipationResult {
  anticipations: Anticipation[];
  matchedRules: string[];
  generationTimeMs: number;
}
