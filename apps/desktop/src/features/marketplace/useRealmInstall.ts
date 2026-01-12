/**
 * useRealmInstall - Bridge hook for installing marketplace items into Realm
 *
 * Converts marketplace item manifest into Realm structure and triggers
 * the EmergenceEffect animation.
 */

import { useCallback } from "react";
import { useRealm } from "../realm/RealmContext";
import type { Structure } from "../realm/types";
import type { Purchase, RealmInstallManifest } from "./types";

interface UseRealmInstallReturn {
  installPurchase: (purchase: Purchase) => string;
  isRealmReady: boolean;
}

/**
 * Hook for installing marketplace purchases into the user's Realm
 */
export function useRealmInstall(): UseRealmInstallReturn {
  const { state, addStructure } = useRealm();

  const isRealmReady = state.realm !== null && !state.loading;

  const installPurchase = useCallback(
    (purchase: Purchase): string => {
      if (!state.realm) {
        throw new Error("Realm not loaded");
      }

      const manifest = purchase.item.realmManifest;
      const structureId = `structure-${purchase.id}-${Date.now()}`;

      // Calculate position - spiral outward from nexus based on existing structures
      const existingCount = state.realm.structures.length;
      const angle = existingCount * 0.8; // Golden angle approximation
      const radius = 4 + existingCount * 0.5;
      const position = {
        x: Math.cos(angle) * radius + manifest.positionOffset.x,
        y: manifest.positionOffset.y,
        z: Math.sin(angle) * radius + manifest.positionOffset.z,
      };

      // Create structure from manifest
      const structure: Structure = {
        id: structureId,
        type: manifest.structureType,
        name: purchase.item.name,
        description: purchase.item.shortDescription,
        source: {
          type: "artifact", // Marketplace purchases are stored as artifacts
          id: purchase.id,
          createdAt: new Date().toISOString(),
        },
        semantics: {
          tags: purchase.item.tags,
          mood: getMoodFromType(purchase.item.type),
          complexity: 0.7,
          quality: purchase.item.stats.rating / 5,
        },
        visual: {
          variant: {
            index: 0,
            name: purchase.item.name,
            meshType: "procedural",
          },
          scale: manifest.visual.scale,
          glowIntensity: manifest.visual.glowIntensity,
          color: manifest.visual.color,
          emissiveColor: manifest.visual.emissiveColor,
        },
        position,
        rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
        state: "emerging", // Start with emerging state for animation
        emergenceProgress: 0, // Will animate to 1
        addedAt: new Date().toISOString(),
      };

      // Add to realm - this triggers the structure_emerging event
      addStructure(structure);

      return structureId;
    },
    [state.realm, addStructure]
  );

  return {
    installPurchase,
    isRealmReady,
  };
}

/**
 * Map item type to structure mood
 */
function getMoodFromType(
  itemType: string
): "mystical" | "technical" | "organic" | "dark" | "light" {
  switch (itemType) {
    case "template":
      return "technical";
    case "companion":
      return "organic";
    case "verifier":
      return "technical";
    case "asset":
      return "mystical";
    case "genome":
      return "organic";
    default:
      return "mystical";
  }
}
