/**
 * useMoneyMomentsIntegration - Master integration hook
 *
 * Combines all feature integrations (marketplace, work-orders, compute, studio)
 * with the Realm effect system. Use this hook in a component that has access
 * to all required providers.
 */

import { useEffect } from "react";
import { useMarketplaceIntegration } from "./useMarketplaceIntegration";
import { useWorkOrderIntegration } from "./useWorkOrderIntegration";
import { useComputeIntegration } from "./useComputeIntegration";
import { useStudioIntegration } from "./useStudioIntegration";
import { useRealmIntegration } from "./useRealmIntegration";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";

interface MoneyMomentsIntegrationStats {
  // Marketplace
  pendingMarketplaceEvents: number;
  totalPurchases: number;

  // Work Orders
  totalWorkOrdersCompleted: number;

  // Compute
  runningJobs: number;
  totalComputeJobs: number;

  // Studio
  currentTier: "solo" | "pro" | "studio" | "enterprise";
  teamSize: number;
  totalTeamInvites: number;

  // Realm Effects
  pendingMoments: number;
  activeEffects: number;
}

/**
 * Master integration hook - connects all monetization features to Realm effects.
 *
 * Prerequisites:
 * - Must be used within MoneyMomentsProvider
 * - Must be used within RealmProvider
 * - Must be used within MarketplaceProvider
 * - Must be used within WorkOrderProvider
 * - Must be used within ComputeProvider
 * - Must be used within StudioProvider
 *
 * This hook should be mounted once at a high level in the app where all
 * these providers are available.
 */
export function useMoneyMomentsIntegration(): MoneyMomentsIntegrationStats {
  // Individual feature integrations
  const marketplace = useMarketplaceIntegration();
  const workOrders = useWorkOrderIntegration();
  const compute = useComputeIntegration();
  const studio = useStudioIntegration();

  // Realm effect processing
  const realm = useRealmIntegration();

  return {
    // Marketplace stats
    pendingMarketplaceEvents: marketplace.pendingMarketplaceEvents,
    totalPurchases: marketplace.totalPurchases,

    // Work Orders stats
    totalWorkOrdersCompleted: workOrders.totalWorkOrdersCompleted,

    // Compute stats
    runningJobs: compute.runningJobs,
    totalComputeJobs: compute.totalComputeJobs,

    // Studio stats
    currentTier: studio.currentTier,
    teamSize: studio.teamSize,
    totalTeamInvites: studio.totalTeamInvites,

    // Realm effects
    pendingMoments: realm.pendingCount,
    activeEffects: realm.activeEffects.length,
  };
}

/**
 * Lightweight version for components that only need to trigger moments
 * without all the integrations. Useful for manual triggering.
 */
export function useMoneyMomentsTrigger() {
  const context = useMoneyMomentsSafe();

  // Return safe defaults when outside provider
  if (!context) {
    return {
      dispatchMoment: () => {},
      pendingMoments: 0,
      currentTier: "solo" as const,
      hasFirstSale: false,
      stats: {
        totalPurchases: 0,
        totalWorkOrdersCompleted: 0,
        totalComputeJobs: 0,
        totalTeamInvites: 0,
      },
      helpers: {
        createEmergenceEffect: () => ({ type: "emergence", config: {} }),
        createAtmosphereShift: () => ({ type: "atmosphere_shift", config: {} }),
        createEnergyStream: () => ({ type: "energy_stream", config: {} }),
        createSkyEvent: () => ({ type: "sky_event", config: {} }),
      },
    };
  }

  const {
    dispatchMoment,
    state,
    createEmergenceEffect,
    createAtmosphereShift,
    createEnergyStream,
    createSkyEvent,
  } = context;

  return {
    dispatchMoment,
    pendingMoments: state.pendingMoments.length,
    currentTier: state.currentTier,
    hasFirstSale: state.hasFirstSale,
    stats: state.stats,
    // Effect helpers for manual triggering
    helpers: {
      createEmergenceEffect,
      createAtmosphereShift,
      createEnergyStream,
      createSkyEvent,
    },
  };
}
