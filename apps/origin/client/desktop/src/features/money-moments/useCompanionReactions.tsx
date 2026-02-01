/**
 * useCompanionReactions - Makes companions react to Money Moments
 *
 * Companions have financial archetypes that determine how they react:
 * - Cautious: Warns about spending, celebrates savings
 * - Optimistic: Always positive, focuses on growth
 * - Analytical: Data-driven observations
 * - Celebratory: Maximum enthusiasm for all moments
 * - Mentor: Teaching moments, milestones
 * - Guardian: Protective, alerts on anomalies
 */

import { useEffect, useRef, useCallback } from "react";
import { useMoneyMoments } from "./MoneyMomentsContext";
import { useRealm } from "../realm/RealmContext";
import type {
  MoneyMoment,
  MoneyMomentType,
  CompanionFinancialArchetype,
  CompanionReaction,
  CompanionReactionTrigger,
} from "./types";
import { ARCHETYPE_REACTIONS } from "./types";
import type { AgentCompanion } from "../realm/types";

// =============================================================================
// ARCHETYPE ASSIGNMENT
// =============================================================================

/**
 * Assign a financial archetype based on companion's agent type and personality
 */
function getCompanionArchetype(companion: AgentCompanion): CompanionFinancialArchetype {
  // Map agent types to archetypes
  const agentTypeMap: Record<string, CompanionFinancialArchetype> = {
    opus: "mentor",
    claude: "optimistic",
    codex: "analytical",
    opencode: "analytical",
    crush: "celebratory",
  };

  // Map personalities to archetypes (overrides agent type)
  const personalityMap: Record<string, CompanionFinancialArchetype> = {
    diligent: "analytical",
    curious: "optimistic",
    serene: "cautious",
    playful: "celebratory",
    guardian: "guardian",
  };

  // Personality takes precedence
  if (companion.personality && personalityMap[companion.personality]) {
    return personalityMap[companion.personality];
  }

  // Fall back to agent type
  if (companion.agentType && agentTypeMap[companion.agentType]) {
    return agentTypeMap[companion.agentType];
  }

  // Default
  return "optimistic";
}

/**
 * Get amount from moment for display in speech
 */
function getMomentAmountForDisplay(moment: MoneyMoment): number {
  switch (moment.type) {
    case "marketplace_purchase":
      return moment.priceCents;
    case "first_creator_sale":
      return moment.revenueCents;
    case "work_order_completed":
      return moment.payoutCents;
    case "compute_job_completed":
      return moment.costCents;
    case "dispute_resolved":
      return moment.refundCents || 0;
    default:
      return 0;
  }
}

/**
 * Format cents as dollars for speech
 */
function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * Interpolate speech template with moment data
 */
function interpolateSpeech(template: string, moment: MoneyMoment): string {
  const amount = getMomentAmountForDisplay(moment);
  return template
    .replace("${amount}", formatCents(amount))
    .replace("${efficiency}", String(Math.round(Math.random() * 30 + 70))); // Placeholder efficiency
}

// =============================================================================
// REACTION STATE
// =============================================================================

interface ReactionState {
  companionId: string;
  reaction: CompanionReaction;
  startedAt: number;
  momentId: string;
}

interface CooldownState {
  [triggerId: string]: number; // timestamp of last trigger
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface CompanionReactionEvent {
  companionId: string;
  reaction: CompanionReaction;
  interpolatedSpeech?: string;
}

export interface UseCompanionReactionsOptions {
  /** Enable reactions (default: true) */
  enabled?: boolean;
  /** Callback when a reaction starts */
  onReactionStart?: (event: CompanionReactionEvent) => void;
  /** Callback when a reaction ends */
  onReactionEnd?: (companionId: string) => void;
}

/**
 * Hook that manages companion reactions to Money Moments
 */
export function useCompanionReactions(options: UseCompanionReactionsOptions = {}) {
  const { enabled = true, onReactionStart, onReactionEnd } = options;

  const { state: momentsState } = useMoneyMoments();
  const { state: realmState } = useRealm();

  // Track active reactions
  const activeReactionsRef = useRef<Map<string, ReactionState>>(new Map());
  // Track cooldowns per trigger
  const cooldownsRef = useRef<CooldownState>({});
  // Track processed moments
  const processedMomentsRef = useRef<Set<string>>(new Set());
  // Generate moment IDs
  const momentCounterRef = useRef(0);

  /**
   * Check if a trigger is on cooldown
   */
  const isOnCooldown = useCallback(
    (companion: AgentCompanion, trigger: CompanionReactionTrigger): boolean => {
      const triggerId = `${companion.id}-${trigger.momentTypes.join(",")}-${trigger.reaction.animation}`;
      const lastTrigger = cooldownsRef.current[triggerId];
      if (!lastTrigger) return false;
      return Date.now() - lastTrigger < trigger.cooldownMs;
    },
    []
  );

  /**
   * Record that a trigger was used
   */
  const recordTrigger = useCallback(
    (companion: AgentCompanion, trigger: CompanionReactionTrigger): void => {
      const triggerId = `${companion.id}-${trigger.momentTypes.join(",")}-${trigger.reaction.animation}`;
      cooldownsRef.current[triggerId] = Date.now();
    },
    []
  );

  /**
   * Find the best reaction for a moment and companion
   */
  const findReaction = useCallback(
    (companion: AgentCompanion, moment: MoneyMoment): CompanionReactionTrigger | null => {
      const archetype = getCompanionArchetype(companion);
      const triggers = ARCHETYPE_REACTIONS[archetype];

      if (!triggers) return null;

      // Find first matching trigger that's not on cooldown
      for (const trigger of triggers) {
        if (trigger.momentTypes.includes(moment.type) && !isOnCooldown(companion, trigger)) {
          // Check minimum amount if specified
          if (trigger.minAmountCents) {
            const amount = getMomentAmountForDisplay(moment);
            if (amount < trigger.minAmountCents) continue;
          }
          return trigger;
        }
      }

      return null;
    },
    [isOnCooldown]
  );

  /**
   * Trigger a reaction for a companion
   */
  const triggerReaction = useCallback(
    (companion: AgentCompanion, trigger: CompanionReactionTrigger, moment: MoneyMoment, momentId: string) => {
      // Record cooldown
      recordTrigger(companion, trigger);

      // Create reaction with interpolated speech
      const reaction = { ...trigger.reaction };
      let interpolatedSpeech: string | undefined;

      if (reaction.speech) {
        interpolatedSpeech = interpolateSpeech(reaction.speech.text, moment);
        reaction.speech = { ...reaction.speech, text: interpolatedSpeech };
      }

      // Store active reaction
      const reactionState: ReactionState = {
        companionId: companion.id,
        reaction,
        startedAt: Date.now(),
        momentId,
      };
      activeReactionsRef.current.set(companion.id, reactionState);

      // Notify callback
      onReactionStart?.({
        companionId: companion.id,
        reaction,
        interpolatedSpeech,
      });

      // Schedule end
      setTimeout(() => {
        activeReactionsRef.current.delete(companion.id);
        onReactionEnd?.(companion.id);
      }, reaction.duration);
    },
    [recordTrigger, onReactionStart, onReactionEnd]
  );

  /**
   * Process a new moment
   */
  const processMoment = useCallback(
    (moment: MoneyMoment) => {
      if (!enabled) return;
      if (!realmState.realm) return;

      // Generate unique moment ID
      const momentId = `moment-${momentCounterRef.current++}`;

      // Check each companion for reactions
      for (const companion of realmState.realm.companions) {
        // Skip if companion already has active reaction
        if (activeReactionsRef.current.has(companion.id)) continue;

        // Find matching reaction
        const trigger = findReaction(companion, moment);
        if (trigger) {
          triggerReaction(companion, trigger, moment, momentId);
        }
      }
    },
    [enabled, realmState.realm, findReaction, triggerReaction]
  );

  // Watch for new moments in the queue
  useEffect(() => {
    if (!enabled) return;
    if (momentsState.pendingMoments.length === 0) return;

    // Process the most recent moment (head of queue)
    const latestMoment = momentsState.pendingMoments[0];
    const momentKey = `${latestMoment.type}-${Date.now()}`;

    if (!processedMomentsRef.current.has(momentKey)) {
      processedMomentsRef.current.add(momentKey);
      processMoment(latestMoment);

      // Clean up old processed moments (keep last 100)
      if (processedMomentsRef.current.size > 100) {
        const keys = Array.from(processedMomentsRef.current);
        processedMomentsRef.current = new Set(keys.slice(-50));
      }
    }
  }, [enabled, momentsState.pendingMoments, processMoment]);

  return {
    /** Currently active reactions by companion ID */
    activeReactions: activeReactionsRef.current,
    /** Manually trigger a test reaction */
    triggerTestReaction: (companionId: string, moment: MoneyMoment) => {
      const companion = realmState.realm?.companions.find((c) => c.id === companionId);
      if (!companion) return;
      const trigger = findReaction(companion, moment);
      if (trigger) {
        triggerReaction(companion, trigger, moment, `test-${Date.now()}`);
      }
    },
  };
}

// =============================================================================
// COMPANION REACTION OVERLAY COMPONENT
// =============================================================================

/**
 * Helper to get reaction info for a companion (for rendering in 3D)
 */
export function getActiveReactionForCompanion(
  companionId: string,
  activeReactions: Map<string, ReactionState>
): ReactionState | undefined {
  return activeReactions.get(companionId);
}
