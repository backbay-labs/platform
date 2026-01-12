/**
 * useComboSystem - Detect and reward rapid sequential Money Moments
 *
 * Combos amplify celebration effects when users achieve multiple moments
 * in quick succession. Each combo has:
 * - Requirements: Which moment types and how many
 * - Time window: How quickly they must occur
 * - Reward: Effect scale multiplier, bonus XP, special effects
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { useMoneyMoments } from "./MoneyMomentsContext";
import type {
  MoneyMoment,
  MoneyMomentType,
  ComboDefinition,
  ComboRequirement,
  ActiveCombo,
  ComboState,
} from "./types";
import { COMBO_DEFINITIONS } from "./types";

// =============================================================================
// COMBO DETECTION LOGIC
// =============================================================================

interface TrackedMoment {
  id: string;
  moment: MoneyMoment;
  timestamp: number;
}

/**
 * Check if a combo's requirements are met by recent moments
 */
function checkComboRequirements(
  combo: ComboDefinition,
  recentMoments: TrackedMoment[]
): { matched: boolean; contributingMoments: string[] } {
  const now = Date.now();
  const windowStart = now - combo.timeWindowMs;

  // Filter to moments within time window
  const momentsInWindow = recentMoments.filter((m) => m.timestamp >= windowStart);

  // Track which moments contribute to the combo
  const contributingMoments: string[] = [];

  // Check each requirement
  for (const requirement of combo.requirements) {
    const matchingMoments = momentsInWindow.filter((m) => {
      if (requirement.momentType === "*") return true;
      return m.moment.type === requirement.momentType;
    });

    if (matchingMoments.length < requirement.count) {
      return { matched: false, contributingMoments: [] };
    }

    // For sequential requirements, check order
    if (requirement.order === "sequential") {
      // Simplified: just check we have enough, order checking is complex
      // In a full implementation, we'd track actual order
    }

    // Add contributing moments
    matchingMoments.slice(0, requirement.count).forEach((m) => {
      if (!contributingMoments.includes(m.id)) {
        contributingMoments.push(m.id);
      }
    });
  }

  return { matched: true, contributingMoments };
}

/**
 * Find the best combo that matches current moments
 * Prefers combos with higher effect scales
 */
function findBestMatchingCombo(
  recentMoments: TrackedMoment[],
  triggeredCombos: Set<string>
): { combo: ComboDefinition; contributingMoments: string[] } | null {
  let bestMatch: { combo: ComboDefinition; contributingMoments: string[] } | null = null;

  for (const combo of COMBO_DEFINITIONS) {
    // Skip if we've already triggered this combo recently
    if (triggeredCombos.has(combo.id)) continue;

    const { matched, contributingMoments } = checkComboRequirements(combo, recentMoments);

    if (matched) {
      // Prefer combos with higher effect scales
      if (!bestMatch || combo.reward.effectScale > bestMatch.combo.reward.effectScale) {
        bestMatch = { combo, contributingMoments };
      }
    }
  }

  return bestMatch;
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface ComboEvent {
  combo: ActiveCombo;
  isNew: boolean;
}

export interface UseComboSystemOptions {
  /** Enable combo detection (default: true) */
  enabled?: boolean;
  /** Callback when a combo is triggered */
  onComboTriggered?: (event: ComboEvent) => void;
  /** How long to display active combo (default: 5000ms) */
  comboDisplayDuration?: number;
  /** Cooldown between same combo triggers (default: 60000ms) */
  comboCooldown?: number;
}

export function useComboSystem(options: UseComboSystemOptions = {}) {
  const {
    enabled = true,
    onComboTriggered,
    comboDisplayDuration = 5000,
    comboCooldown = 60000,
  } = options;

  const { state: momentsState, dispatch } = useMoneyMoments();

  // Track recent moments for combo detection
  const recentMomentsRef = useRef<TrackedMoment[]>([]);
  // Track triggered combos to prevent repeat triggers
  const triggeredCombosRef = useRef<Map<string, number>>(new Map());
  // Track processed moments
  const processedMomentsRef = useRef<Set<string>>(new Set());
  // Counter for moment IDs
  const momentCounterRef = useRef(0);

  // Combo state
  const [comboState, setComboState] = useState<ComboState>({
    recentMoments: [],
    activeCombo: null,
    comboHistory: [],
    streakCount: 0,
  });

  /**
   * Clean up old moments outside all time windows
   */
  const cleanupOldMoments = useCallback(() => {
    const maxWindow = Math.max(...COMBO_DEFINITIONS.map((c) => c.timeWindowMs));
    const cutoff = Date.now() - maxWindow;

    recentMomentsRef.current = recentMomentsRef.current.filter((m) => m.timestamp >= cutoff);

    // Also clean up triggered combo cooldowns
    const now = Date.now();
    for (const [comboId, triggeredAt] of triggeredCombosRef.current.entries()) {
      if (now - triggeredAt > comboCooldown) {
        triggeredCombosRef.current.delete(comboId);
      }
    }
  }, [comboCooldown]);

  /**
   * Process a new moment for combo detection
   */
  const processMoment = useCallback(
    (moment: MoneyMoment) => {
      if (!enabled) return;

      const momentId = `combo-moment-${momentCounterRef.current++}`;
      const trackedMoment: TrackedMoment = {
        id: momentId,
        moment,
        timestamp: Date.now(),
      };

      // Add to recent moments
      recentMomentsRef.current.push(trackedMoment);

      // Clean up old moments
      cleanupOldMoments();

      // Update streak count
      setComboState((prev) => ({
        ...prev,
        streakCount: prev.streakCount + 1,
        recentMoments: recentMomentsRef.current.map((m) => ({
          moment: m.moment,
          timestamp: new Date(m.timestamp).toISOString(),
          id: m.id,
        })),
      }));

      // Check for combo matches
      const triggeredSet = new Set(triggeredCombosRef.current.keys());
      const match = findBestMatchingCombo(recentMomentsRef.current, triggeredSet);

      if (match) {
        const activeCombo: ActiveCombo = {
          definition: match.combo,
          triggeredAt: new Date().toISOString(),
          contributingMoments: match.contributingMoments,
        };

        // Record this combo as triggered
        triggeredCombosRef.current.set(match.combo.id, Date.now());

        // Update state
        setComboState((prev) => ({
          ...prev,
          activeCombo,
          comboHistory: [...prev.comboHistory.slice(-19), activeCombo], // Keep last 20
        }));

        // Dispatch to context
        dispatch({ type: "TRIGGER_COMBO", combo: activeCombo });

        // Notify callback
        onComboTriggered?.({ combo: activeCombo, isNew: true });

        // Clear active combo after display duration
        setTimeout(() => {
          setComboState((prev) => ({
            ...prev,
            activeCombo: prev.activeCombo?.definition.id === match.combo.id ? null : prev.activeCombo,
          }));
          dispatch({ type: "CLEAR_COMBO" });
        }, comboDisplayDuration);
      }
    },
    [enabled, cleanupOldMoments, onComboTriggered, comboDisplayDuration, dispatch]
  );

  // Watch for new moments
  useEffect(() => {
    if (!enabled) return;
    if (momentsState.pendingMoments.length === 0) return;

    const latestMoment = momentsState.pendingMoments[0];
    const momentKey = `${latestMoment.type}-${JSON.stringify(latestMoment)}-${Date.now()}`;

    if (!processedMomentsRef.current.has(momentKey)) {
      processedMomentsRef.current.add(momentKey);
      processMoment(latestMoment);

      // Clean up processed moments set
      if (processedMomentsRef.current.size > 100) {
        const keys = Array.from(processedMomentsRef.current);
        processedMomentsRef.current = new Set(keys.slice(-50));
      }
    }
  }, [enabled, momentsState.pendingMoments, processMoment]);

  // Decay streak count after inactivity
  useEffect(() => {
    const decayInterval = setInterval(() => {
      const lastMoment = recentMomentsRef.current[recentMomentsRef.current.length - 1];
      if (!lastMoment || Date.now() - lastMoment.timestamp > 60000) {
        setComboState((prev) => ({
          ...prev,
          streakCount: Math.max(0, prev.streakCount - 1),
        }));
      }
    }, 30000);

    return () => clearInterval(decayInterval);
  }, []);

  return {
    /** Current combo state */
    comboState,
    /** Currently active combo (if any) */
    activeCombo: comboState.activeCombo,
    /** Current streak count */
    streakCount: comboState.streakCount,
    /** Combo history */
    comboHistory: comboState.comboHistory,
    /** All available combo definitions */
    comboDefinitions: COMBO_DEFINITIONS,
    /** Manually check for combos (for testing) */
    checkCombos: () => {
      const triggeredSet = new Set(triggeredCombosRef.current.keys());
      return findBestMatchingCombo(recentMomentsRef.current, triggeredSet);
    },
  };
}

// =============================================================================
// COMBO DISPLAY COMPONENT HELPER
// =============================================================================

/**
 * Get combo display info for UI rendering
 */
export function getComboDisplayInfo(combo: ActiveCombo): {
  name: string;
  effectMultiplier: string;
  bonusXP: number;
  specialEffect: string | null;
} {
  return {
    name: combo.definition.displayName,
    effectMultiplier: `${combo.definition.reward.effectScale}x`,
    bonusXP: combo.definition.reward.bonusXP || 0,
    specialEffect: combo.definition.reward.specialEffect || null,
  };
}
