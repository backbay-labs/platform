/**
 * useRealmIntegration - Connects Money Moments to Realm effects
 *
 * This hook:
 * 1. Consumes events from MoneyMomentsContext
 * 2. Dispatches corresponding effects to RealmContext
 * 3. Handles the full lifecycle of each "Money Moment"
 */

import { useEffect, useCallback, useRef } from "react";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";
import { useRealmSafe } from "../realm/RealmContext";
import type {
  MoneyMoment,
  EmergenceEffectConfig,
  AtmosphereShiftConfig,
  EnergyStreamConfig,
  SkyEventConfig,
} from "./types";
import type {
  Vec3,
  Color,
  Structure,
  StructureType,
  TimeOfDay,
  TerrainFeature,
  RealmPortal,
} from "../realm/types";

// =============================================================================
// POSITION GENERATION
// =============================================================================

/** Generate a position in a ring around the nexus */
function generateRingPosition(index: number, radius = 6): Vec3 {
  const angle = (index * Math.PI * 2) / 12 + Math.random() * 0.2;
  return {
    x: Math.cos(angle) * radius,
    y: 0,
    z: Math.sin(angle) * radius,
  };
}

/** Generate a random elevated position for sky effects */
function generateSkyPosition(): Vec3 {
  return {
    x: (Math.random() - 0.5) * 20,
    y: 10 + Math.random() * 10,
    z: (Math.random() - 0.5) * 20,
  };
}

// =============================================================================
// COLOR MAPPING
// =============================================================================

const ITEM_TYPE_COLORS: Record<string, Color> = {
  template: { h: 200, s: 0.7, l: 0.5 },    // Blue
  companion: { h: 45, s: 0.8, l: 0.5 },    // Gold
  verifier: { h: 160, s: 0.7, l: 0.5 },    // Teal
  asset: { h: 280, s: 0.7, l: 0.5 },       // Purple
  genome: { h: 120, s: 0.7, l: 0.5 },      // Green
};

const TIER_COLORS: Record<string, Color> = {
  solo: { h: 210, s: 0.6, l: 0.5 },        // Blue
  pro: { h: 280, s: 0.7, l: 0.5 },         // Purple
  studio: { h: 45, s: 0.8, l: 0.5 },       // Gold
  enterprise: { h: 160, s: 0.9, l: 0.5 },  // Emerald
};

const RARITY_COLORS: Record<string, Color> = {
  common: { h: 200, s: 0.5, l: 0.5 },
  rare: { h: 280, s: 0.7, l: 0.5 },
  epic: { h: 45, s: 0.8, l: 0.5 },
  legendary: { h: 30, s: 0.9, l: 0.55 },
};

// =============================================================================
// STRUCTURE GENERATION
// =============================================================================

/** Create a structure from a money moment */
function createStructureFromMoment(
  moment: MoneyMoment,
  position: Vec3
): Structure | null {
  const now = new Date().toISOString();
  const id = `struct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  switch (moment.type) {
    case "marketplace_purchase":
      return {
        id,
        type: getStructureTypeForItemType(moment.itemType),
        name: moment.itemName,
        description: `Purchased from marketplace`,
        source: { type: "artifact", id: moment.itemId, createdAt: now },
        semantics: {
          tags: ["purchase", moment.itemType],
          mood: "light",
          complexity: 0.6,
          quality: 0.8,
        },
        visual: {
          variant: { index: 0, name: "Default", meshType: "procedural" },
          scale: 0.8,
          glowIntensity: 0.7,
          color: ITEM_TYPE_COLORS[moment.itemType] || { h: 200, s: 0.7, l: 0.5 },
          emissiveColor: { h: 200, s: 0.8, l: 0.6 },
        },
        position,
        rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
        state: "emerging",
        emergenceProgress: 0,
        addedAt: now,
      };

    case "work_order_completed":
      return {
        id,
        type: "monument",
        name: moment.title,
        description: `Work order completed`,
        source: { type: "achievement", id: moment.orderId, createdAt: now },
        semantics: {
          tags: ["work", "completed"],
          mood: "technical",
          complexity: 0.7,
          quality: 0.9,
        },
        visual: {
          variant: { index: 1, name: "Achievement Pillar", meshType: "procedural" },
          scale: 1.0,
          glowIntensity: 0.8,
          color: { h: 45, s: 0.8, l: 0.5 },
          emissiveColor: { h: 50, s: 0.9, l: 0.6 },
        },
        position,
        rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
        state: "emerging",
        emergenceProgress: 0,
        addedAt: now,
      };

    case "first_creator_sale":
      return {
        id,
        type: "nexus",
        name: "Creator Nexus",
        description: `First sale: ${moment.itemName} to ${moment.buyerName}`,
        source: { type: "achievement", id: moment.itemId, createdAt: now },
        semantics: {
          tags: ["creator", "first-sale", "milestone"],
          mood: "mystical",
          complexity: 0.9,
          quality: 1.0,
        },
        visual: {
          variant: { index: 2, name: "Creator Core", meshType: "procedural" },
          scale: 1.2,
          glowIntensity: 1.0,
          color: { h: 30, s: 0.9, l: 0.55 },
          emissiveColor: { h: 45, s: 1, l: 0.65 },
        },
        position,
        rotation: { x: 0, y: 0, z: 0 },
        state: "emerging",
        emergenceProgress: 0,
        addedAt: now,
      };

    case "verifier_installed":
      return {
        id,
        type: "beacon",
        name: moment.verifierName,
        description: `Verifier module installed`,
        source: { type: "deployment", id: moment.verifierId, createdAt: now },
        semantics: {
          tags: ["verifier", "quality"],
          mood: "technical",
          complexity: 0.6,
          quality: 0.95,
        },
        visual: {
          variant: { index: 0, name: "Signal Beacon", meshType: "procedural" },
          scale: 0.9,
          glowIntensity: 0.9,
          color: TIER_COLORS.studio,
          emissiveColor: { h: 160, s: 0.9, l: 0.6 },
        },
        position,
        rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
        state: "emerging",
        emergenceProgress: 0,
        addedAt: now,
      };

    case "milestone_reached":
      return {
        id,
        type: "monument",
        name: moment.milestoneName,
        description: `Milestone: ${moment.value}`,
        source: { type: "achievement", id: moment.milestoneId, createdAt: now },
        semantics: {
          tags: ["milestone", "progress"],
          mood: "mystical",
          complexity: 0.8,
          quality: 0.95,
        },
        visual: {
          variant: { index: 2, name: "Milestone Obelisk", meshType: "procedural" },
          scale: 1.1,
          glowIntensity: 0.85,
          color: { h: 280, s: 0.7, l: 0.5 },
          emissiveColor: { h: 290, s: 0.8, l: 0.6 },
        },
        position,
        rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
        state: "emerging",
        emergenceProgress: 0,
        addedAt: now,
      };

    default:
      return null;
  }
}

function getStructureTypeForItemType(itemType: string): StructureType {
  const mapping: Record<string, StructureType> = {
    template: "spire",
    companion: "garden",
    verifier: "beacon",
    asset: "crystal",
    genome: "garden",
  };
  return mapping[itemType] || "crystal";
}

// =============================================================================
// HOOK
// =============================================================================

export function useRealmIntegration() {
  const momentsContext = useMoneyMomentsSafe();
  const realmContext = useRealmSafe();

  // Safe accessors
  const momentsState = momentsContext?.state ?? null;
  const consumeMoment = momentsContext?.consumeMoment;
  const addEffect = momentsContext?.addEffect;
  const realmState = realmContext?.state ?? null;
  const addStructure = realmContext?.addStructure;
  const setTimeOfDay = realmContext?.setTimeOfDay;
  const setStructureState = realmContext?.setStructureState;

  const structureCountRef = useRef(0);
  const processingRef = useRef(false);

  // Process pending moments
  useEffect(() => {
    // Skip if contexts not available
    if (!momentsState || !consumeMoment || !addEffect) return;
    if (processingRef.current) return;
    if (momentsState.pendingMoments.length === 0) return;

    processingRef.current = true;

    const processMoment = async () => {
      const moment = consumeMoment();
      if (!moment) {
        processingRef.current = false;
        return;
      }

      await handleMoment(moment);
      processingRef.current = false;
    };

    processMoment();
  }, [momentsState, consumeMoment, addEffect]);

  // Handle individual moments
  const handleMoment = useCallback(
    async (moment: MoneyMoment) => {
      // Guard against undefined functions
      if (!addEffect || !addStructure || !setTimeOfDay || !setStructureState) return;

      switch (moment.type) {
        // =====================================================================
        // MARKETPLACE PURCHASE - EmergenceEffect + Crystal/Spire
        // =====================================================================
        case "marketplace_purchase": {
          const position = moment.position || generateRingPosition(structureCountRef.current++);
          const color = moment.color || ITEM_TYPE_COLORS[moment.itemType] || { h: 200, s: 0.7, l: 0.5 };

          // Add emergence effect
          addEffect({
            type: "emergence",
            config: {
              position,
              color,
              duration: 3000,
              scale: 1,
              structureType: getStructureTypeForItemType(moment.itemType),
            },
          });

          // Add structure after delay
          setTimeout(() => {
            const structure = createStructureFromMoment(moment, position);
            if (structure) {
              addStructure(structure);
              // Transition to active after emergence
              setTimeout(() => {
                setStructureState(structure.id, "active");
              }, 3000);
            }
          }, 500);
          break;
        }

        // =====================================================================
        // FIRST CREATOR SALE - Nexus Activation
        // =====================================================================
        case "first_creator_sale": {
          // Activate the core nexus with special effect
          const nexusPosition = { x: 0, y: 0, z: 0 };

          addEffect({
            type: "emergence",
            config: {
              position: nexusPosition,
              color: { h: 30, s: 0.9, l: 0.55 },
              duration: 5000,
              scale: 1.5,
              structureType: "nexus",
            },
          });

          // Trigger sky event
          addEffect({
            type: "sky_event",
            config: {
              type: "aurora",
              intensity: 1.0,
              duration: 10000,
              color: { h: 45, s: 0.9, l: 0.6 },
            },
          });

          // Add creator nexus structure
          setTimeout(() => {
            const structure = createStructureFromMoment(moment, nexusPosition);
            if (structure) {
              addStructure(structure);
            }
          }, 1000);
          break;
        }

        // =====================================================================
        // WORK ORDER COMPLETED - Monument Spawn
        // =====================================================================
        case "work_order_completed": {
          const position = moment.position || generateRingPosition(structureCountRef.current++, 8);

          addEffect({
            type: "emergence",
            config: {
              position,
              color: { h: 45, s: 0.8, l: 0.5 },
              duration: 4000,
              scale: 1.2,
              structureType: "monument",
            },
          });

          setTimeout(() => {
            const structure = createStructureFromMoment(moment, position);
            if (structure) {
              addStructure(structure);
              setTimeout(() => setStructureState(structure.id, "active"), 4000);
            }
          }, 800);
          break;
        }

        // =====================================================================
        // DISPUTE RESOLVED - Atmosphere Shift
        // =====================================================================
        case "dispute_resolved": {
          const timeOfDay: TimeOfDay =
            moment.resolution === "favor_creator" ? "dawn" : "dusk";
          const color =
            moment.resolution === "favor_creator"
              ? { h: 45, s: 0.7, l: 0.6 }
              : { h: 280, s: 0.6, l: 0.5 };

          addEffect({
            type: "atmosphere_shift",
            config: {
              timeOfDay,
              primaryColor: color,
              auroraEnabled: true,
              duration: 8000,
            },
          });

          setTimeOfDay(timeOfDay);
          break;
        }

        // =====================================================================
        // COMPUTE JOB STARTED - Energy Streams
        // =====================================================================
        case "compute_job_started": {
          const origin = { x: 0, y: 5, z: 0 };
          const targets = [
            { x: 4, y: 2, z: 0 },
            { x: -2, y: 2, z: 3 },
            { x: -2, y: 2, z: -3 },
          ];

          targets.forEach((target, i) => {
            setTimeout(() => {
              addEffect({
                type: "energy_stream",
                config: {
                  origin,
                  target,
                  color: { h: 180 + i * 30, s: 0.8, l: 0.6 },
                  intensity: 0.7,
                  duration: moment.estimatedMinutes * 60 * 1000,
                },
              });
            }, i * 200);
          });
          break;
        }

        // =====================================================================
        // COMPUTE JOB COMPLETED - Particle Burst
        // =====================================================================
        case "compute_job_completed": {
          addEffect({
            type: "sky_event",
            config: {
              type: "nebula_bloom",
              intensity: 0.8,
              duration: 5000,
              color: { h: 180, s: 0.7, l: 0.5 },
            },
          });
          break;
        }

        // =====================================================================
        // SUBSCRIPTION UPGRADED - Island Unlock
        // =====================================================================
        case "subscription_upgraded": {
          const tierColors = TIER_COLORS[moment.newTier] || TIER_COLORS.pro;

          // Sky celebration
          addEffect({
            type: "sky_event",
            config: {
              type: "constellation",
              intensity: 1.0,
              duration: 8000,
              color: tierColors,
            },
          });

          // Atmosphere shift
          addEffect({
            type: "atmosphere_shift",
            config: {
              timeOfDay: moment.newTier === "enterprise" ? "ethereal" : "dusk",
              primaryColor: tierColors,
              auroraEnabled: true,
              duration: 10000,
            },
          });

          // Island unlock effect
          if (moment.islandUnlockId) {
            const islandPosition = generateRingPosition(structureCountRef.current++, 15);
            addEffect({
              type: "island_unlock",
              config: {
                position: islandPosition,
                style: moment.newTier === "enterprise" ? "ancient" : "crystalline",
                scale: 1.5,
                seed: Date.now(),
              },
            });
          }
          break;
        }

        // =====================================================================
        // SUBSCRIPTION TIER CHANGED - Atmosphere Color Shift
        // =====================================================================
        case "subscription_tier_changed": {
          const tierColor = TIER_COLORS[moment.tier] || TIER_COLORS.solo;
          const timeOfDay: TimeOfDay =
            moment.tier === "enterprise" || moment.tier === "studio"
              ? "ethereal"
              : moment.tier === "pro"
              ? "dusk"
              : "day";

          addEffect({
            type: "atmosphere_shift",
            config: {
              timeOfDay,
              primaryColor: tierColor,
              auroraEnabled: moment.tier !== "solo",
              duration: 5000,
            },
          });

          setTimeOfDay(timeOfDay);
          break;
        }

        // =====================================================================
        // TEAM INVITE ACCEPTED - Bridge Construction
        // =====================================================================
        case "team_invite_accepted": {
          const bridgeStart = { x: 0, y: 0, z: 10 };

          addEffect({
            type: "bridge_construction",
            config: {
              fromPosition: bridgeStart,
              toRealmId: moment.memberRealmId || `realm-${moment.memberId}`,
              toRealmName: moment.memberName,
              style: "energy",
            },
          });

          // Also emergence effect at bridge start
          addEffect({
            type: "emergence",
            config: {
              position: bridgeStart,
              color: { h: 200, s: 0.7, l: 0.6 },
              duration: 4000,
              scale: 1.0,
              structureType: "portal",
            },
          });
          break;
        }

        // =====================================================================
        // COMPANION PURCHASED - Bonding Ceremony
        // =====================================================================
        case "companion_purchased": {
          const position = generateRingPosition(structureCountRef.current++, 4);

          // Emergence for companion
          addEffect({
            type: "emergence",
            config: {
              position,
              color: { h: 45, s: 0.9, l: 0.55 },
              duration: 4000,
              scale: 0.8,
            },
          });

          // Sky event for ceremony
          addEffect({
            type: "sky_event",
            config: {
              type: "aurora",
              intensity: 0.7,
              duration: 6000,
              color: { h: 45, s: 0.8, l: 0.5 },
            },
          });
          break;
        }

        // =====================================================================
        // VERIFIER INSTALLED - Beacon Enhancement
        // =====================================================================
        case "verifier_installed": {
          const position = generateRingPosition(structureCountRef.current++, 7);

          addEffect({
            type: "emergence",
            config: {
              position,
              color: TIER_COLORS.studio,
              duration: 3500,
              scale: 0.9,
              structureType: "beacon",
            },
          });

          if (moment.beaconId) {
            addEffect({
              type: "beacon_enhancement",
              config: {
                beaconId: moment.beaconId,
                glowIntensity: 1.0,
                pulseEnabled: true,
                newColor: { h: 160, s: 0.9, l: 0.6 },
              },
            });
          }

          setTimeout(() => {
            const structure = createStructureFromMoment(moment, position);
            if (structure) {
              addStructure(structure);
              setTimeout(() => setStructureState(structure.id, "active"), 3500);
            }
          }, 500);
          break;
        }

        // =====================================================================
        // ACHIEVEMENT UNLOCKED - Sky Event
        // =====================================================================
        case "achievement_unlocked": {
          const rarityEvents: Record<string, SkyEventConfig["type"]> = {
            common: "nebula_bloom",
            rare: "aurora",
            epic: "meteor_shower",
            legendary: "constellation",
          };

          addEffect({
            type: "sky_event",
            config: {
              type: rarityEvents[moment.rarity] || "aurora",
              intensity: moment.rarity === "legendary" ? 1.0 : 0.7,
              duration: moment.rarity === "legendary" ? 12000 : 8000,
              color: RARITY_COLORS[moment.rarity],
            },
          });
          break;
        }

        // =====================================================================
        // MILESTONE REACHED - Monument Evolution
        // =====================================================================
        case "milestone_reached": {
          const position = moment.monumentId
            ? realmState?.realm?.structures.find((s) => s.id === moment.monumentId)?.position
            : generateRingPosition(structureCountRef.current++, 9);

          if (position) {
            addEffect({
              type: "emergence",
              config: {
                position,
                color: { h: 280, s: 0.7, l: 0.5 },
                duration: 4500,
                scale: 1.3,
                structureType: "monument",
              },
            });

            setTimeout(() => {
              const structure = createStructureFromMoment(moment, position);
              if (structure) {
                addStructure(structure);
                setTimeout(() => setStructureState(structure.id, "active"), 4500);
              }
            }, 800);
          }
          break;
        }

        default:
          console.warn("Unknown money moment type:", (moment as MoneyMoment).type);
      }
    },
    [addEffect, addStructure, setTimeOfDay, setStructureState, realmState]
  );

  return {
    pendingCount: momentsState?.pendingMoments.length ?? 0,
    activeEffects: momentsState?.activeEffects ?? [],
  };
}
