/**
 * Anticipation Engine
 *
 * Rule-based engine that generates intelligent suggestions based on the current
 * terminal context. Rules are registered with priorities and matched against
 * the context to produce a ranked list of anticipations.
 */

import type { Anticipation, AnticipationContext, AnticipationRule } from './types';
import { PACK_DEFINITIONS } from '@/types/intelligence';

// =============================================================================
// Configuration
// =============================================================================

const MAX_ANTICIPATIONS = 4;

// =============================================================================
// Rule Registry
// =============================================================================

const rules: AnticipationRule[] = [];

/**
 * Register a rule with the anticipation engine.
 * Rules are sorted by priority (highest first) after registration.
 */
export function registerRule(rule: AnticipationRule): void {
  rules.push(rule);
  rules.sort((a, b) => b.priority - a.priority);
}

/**
 * Unregister a rule by ID.
 */
export function unregisterRule(ruleId: string): void {
  const index = rules.findIndex((r) => r.id === ruleId);
  if (index !== -1) {
    rules.splice(index, 1);
  }
}

/**
 * Get all registered rules (for debugging/testing).
 */
export function getRegisteredRules(): readonly AnticipationRule[] {
  return rules;
}

// =============================================================================
// Generation
// =============================================================================

/**
 * Generate anticipations based on the current context.
 * Matches all applicable rules and returns the top N by relevance.
 */
export function generateAnticipations(context: AnticipationContext): Anticipation[] {
  const results: Anticipation[] = [];

  for (const rule of rules) {
    if (rule.match(context)) {
      const anticipations = rule.generate(context);
      results.push(...anticipations);
    }
  }

  // Sort by relevance and take top N
  return results
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, MAX_ANTICIPATIONS);
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Create an anticipation with optional pack information.
 * Automatically generates a unique ID and looks up pack glyph if packId is provided.
 */
export function createAnticipation(
  base: Omit<Anticipation, 'id'>,
  packId?: string
): Anticipation {
  const pack = packId ? PACK_DEFINITIONS[packId] : undefined;

  return {
    ...base,
    id: `ant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    packGlyph: pack?.glyph ?? base.packGlyph,
    packId: pack?.id ?? base.packId,
  };
}

/**
 * Create a default context with minimal required fields.
 * Useful for testing or initializing the engine.
 */
export function createDefaultContext(
  overrides: Partial<AnticipationContext> = {}
): AnticipationContext {
  return {
    currentQuery: '',
    recentSymbols: [],
    recentQueries: [],
    kernelId: 'derivatives',
    availablePacks: [],
    ...overrides,
  };
}
