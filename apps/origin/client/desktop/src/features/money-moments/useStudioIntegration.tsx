/**
 * useStudioIntegration - Bridges Studio subscription events to Money Moments
 *
 * Watches for subscription tier changes and team member additions to trigger
 * Realm effects like island unlocks and bridge construction.
 */

import { useEffect, useRef } from "react";
import { useStudioSafe } from "../studio/StudioContext";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";
import type { Organization, TeamMember, Subscription } from "../studio/types";
import type {
  SubscriptionUpgradedMoment,
  SubscriptionTierChangedMoment,
  TeamInviteAcceptedMoment,
} from "./types";

interface TrackedStudioState {
  tier: string | null;
  memberIds: string[];
}

/** Map tier names to standard format */
function normalizeTier(tier: string): "solo" | "pro" | "studio" | "enterprise" {
  const normalized = tier.toLowerCase();
  if (normalized === "solo" || normalized === "free") return "solo";
  if (normalized === "pro") return "pro";
  if (normalized === "studio") return "studio";
  if (normalized === "enterprise") return "enterprise";
  return "solo";
}

/** Check if tier B is higher than tier A */
function isUpgrade(tierA: string, tierB: string): boolean {
  const tierOrder = ["solo", "pro", "studio", "enterprise"];
  const indexA = tierOrder.indexOf(normalizeTier(tierA));
  const indexB = tierOrder.indexOf(normalizeTier(tierB));
  return indexB > indexA;
}

export function useStudioIntegration() {
  const studioContext = useStudioSafe();
  const momentsContext = useMoneyMomentsSafe();

  // Safe accessors
  const studioState = studioContext?.state ?? null;
  const dispatchMoment = momentsContext?.dispatchMoment;
  const setTier = momentsContext?.setTier;
  const momentsState = momentsContext?.state ?? null;

  // Track previous state
  const trackedStateRef = useRef<TrackedStudioState>({
    tier: null,
    memberIds: [],
  });
  const initializedRef = useRef(false);

  // Watch for subscription and team changes
  useEffect(() => {
    // Skip if contexts not available
    if (!studioState || !dispatchMoment || !setTier) return;

    const org = studioState.organization;
    if (!org) return;

    const currentTier = org.plan;
    const currentMemberIds = org.members.map((m) => m.id);

    // Skip first render to avoid triggering on initial load
    if (!initializedRef.current) {
      trackedStateRef.current = {
        tier: currentTier,
        memberIds: currentMemberIds,
      };
      // Set initial tier in MoneyMoments
      setTier(normalizeTier(currentTier));
      initializedRef.current = true;
      return;
    }

    const tracked = trackedStateRef.current;

    // Check for subscription tier change
    if (tracked.tier && currentTier !== tracked.tier) {
      const normalizedNew = normalizeTier(currentTier);
      const normalizedOld = normalizeTier(tracked.tier);

      // Always update the tier in MoneyMoments
      setTier(normalizedNew);

      // Dispatch tier changed event
      dispatchMoment({
        type: "subscription_tier_changed",
        tier: normalizedNew,
      } as SubscriptionTierChangedMoment);

      // If it's an upgrade, dispatch the upgrade event with island unlock
      if (isUpgrade(tracked.tier, currentTier)) {
        dispatchMoment({
          type: "subscription_upgraded",
          previousTier: normalizedOld,
          newTier: normalizedNew,
          islandUnlockId: `island-${normalizedNew}-${Date.now()}`,
        } as SubscriptionUpgradedMoment);
      }
    }

    // Check for new team members (accepted invites)
    const newMemberIds = currentMemberIds.filter(
      (id) => !tracked.memberIds.includes(id)
    );

    for (const memberId of newMemberIds) {
      const member = org.members.find((m) => m.id === memberId);
      if (member) {
        dispatchMoment({
          type: "team_invite_accepted",
          memberId: member.id,
          memberName: member.displayName || member.email,
          memberRealmId: `realm-${member.userId}`,
        } as TeamInviteAcceptedMoment);
      }
    }

    // Update tracked state
    trackedStateRef.current = {
      tier: currentTier,
      memberIds: currentMemberIds,
    };
  }, [studioState, dispatchMoment, setTier]);

  return {
    currentTier: studioState?.organization?.plan
      ? normalizeTier(studioState.organization.plan)
      : "solo",
    teamSize: studioState?.organization?.members.length || 0,
    totalTeamInvites: momentsState?.stats.totalTeamInvites ?? 0,
  };
}
