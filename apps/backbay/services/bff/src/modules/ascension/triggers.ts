/**
 * Ascension Triggers - Evaluate conditions that unlock sigil ascension.
 *
 * Triggers:
 * - Viral: 10K+ views
 * - Mythic Rarity: Sigil has mythic rarity
 * - Ritual Completion: Created via collective ritual
 * - User Initiated: Manual trigger by creator
 */

import { sigilsRepository } from "../sigils/sigils.repository";
import { ritualsRepository } from "../rituals/rituals.repository";
import type { AscensionTrigger, AscensionTriggerType } from "./ascension.types";

const VIRAL_THRESHOLD = 10000;

export interface TriggerEvaluation {
  triggered: boolean;
  type: AscensionTriggerType;
  threshold?: number;
  currentValue?: number;
}

/**
 * Check if sigil has reached viral threshold (10K views).
 */
export async function checkViralTrigger(sigilId: string): Promise<TriggerEvaluation> {
  const metrics = await sigilsRepository.getExposureMetrics(sigilId);

  if (!metrics) {
    return {
      triggered: false,
      type: "viral",
      threshold: VIRAL_THRESHOLD,
      currentValue: 0,
    };
  }

  return {
    triggered: metrics.views >= VIRAL_THRESHOLD,
    type: "viral",
    threshold: VIRAL_THRESHOLD,
    currentValue: metrics.views,
  };
}

/**
 * Check if sigil has mythic rarity.
 */
export async function checkMythicTrigger(sigilId: string): Promise<TriggerEvaluation> {
  const sigil = await sigilsRepository.getById(sigilId);

  if (!sigil) {
    return {
      triggered: false,
      type: "mythic_rarity",
    };
  }

  return {
    triggered: sigil.rarity === "mythic",
    type: "mythic_rarity",
  };
}

/**
 * Check if a ritual completed with this sigil as result.
 */
export async function checkRitualTrigger(ritualId: string): Promise<TriggerEvaluation & { sigilId?: string }> {
  const ritual = await ritualsRepository.getById(ritualId);

  if (!ritual) {
    return {
      triggered: false,
      type: "ritual_completion",
    };
  }

  return {
    triggered: ritual.status === "completed" && ritual.resultSigilId !== null,
    type: "ritual_completion",
    sigilId: ritual.resultSigilId ?? undefined,
  };
}

/**
 * Validate user-initiated trigger (creator must own the sigil).
 */
export async function checkUserInitiatedTrigger(
  sigilId: string,
  initiatorPubkey: string
): Promise<TriggerEvaluation> {
  const sigil = await sigilsRepository.getById(sigilId);

  if (!sigil) {
    return {
      triggered: false,
      type: "user_initiated",
    };
  }

  // Only the creator can initiate ascension
  return {
    triggered: sigil.creatorPubkey === initiatorPubkey,
    type: "user_initiated",
  };
}

/**
 * Evaluate all automatic triggers for a sigil.
 * Returns the first triggered condition, or null if none apply.
 */
export async function evaluateTriggers(
  sigilId: string
): Promise<AscensionTrigger | null> {
  // Check viral trigger first (most common)
  const viralResult = await checkViralTrigger(sigilId);
  if (viralResult.triggered) {
    return {
      type: "viral",
      sigilId,
      threshold: VIRAL_THRESHOLD,
      triggerData: { views: viralResult.currentValue },
    };
  }

  // Check mythic rarity
  const mythicResult = await checkMythicTrigger(sigilId);
  if (mythicResult.triggered) {
    return {
      type: "mythic_rarity",
      sigilId,
    };
  }

  return null;
}

/**
 * Create a trigger object for manual/ritual triggers.
 */
export function createManualTrigger(
  sigilId: string,
  type: "user_initiated" | "ritual_completion",
  triggeredBy: string
): AscensionTrigger {
  return {
    type,
    sigilId,
    triggeredBy,
  };
}

/**
 * Get the viral threshold constant.
 */
export function getViralThreshold(): number {
  return VIRAL_THRESHOLD;
}
