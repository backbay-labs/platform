/**
 * useWorkOrderIntegration - Bridges Work Order events to Money Moments
 *
 * Since WorkOrderContext doesn't have an event queue, this hook watches
 * for state changes and detects when work orders are completed.
 */

import { useEffect, useRef, useCallback } from "react";
import { useWorkOrdersSafe } from "../work-orders/WorkOrderContext";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";
import type { WorkOrder, Milestone, Dispute } from "../work-orders/types";
import type { WorkOrderCompletedMoment, DisputeResolvedMoment } from "./types";

interface TrackedOrder {
  id: string;
  status: string;
  completedMilestones: string[];
  disputeResolved: boolean;
}

export function useWorkOrderIntegration() {
  const workOrderContext = useWorkOrdersSafe();
  const momentsContext = useMoneyMomentsSafe();

  // Safe accessors - return defaults when outside providers
  const workOrderState = workOrderContext?.state ?? null;
  const dispatchMoment = momentsContext?.dispatchMoment;
  const momentsState = momentsContext?.state ?? null;

  // Track previous state to detect changes
  const trackedOrdersRef = useRef<Map<string, TrackedOrder>>(new Map());
  const initializedRef = useRef(false);

  // Watch for order completions and milestone changes
  useEffect(() => {
    // Skip if contexts not available
    if (!workOrderState || !dispatchMoment) return;

    // Skip first render to avoid triggering on initial load
    if (!initializedRef.current) {
      // Initialize tracking state
      const allOrders = [
        ...workOrderState.myOrders,
        ...workOrderState.myWork,
        ...(workOrderState.selectedOrder ? [workOrderState.selectedOrder] : []),
      ];

      for (const order of allOrders) {
        // Get the most recent dispute if any
        const latestDispute = order.disputes?.[0];
        trackedOrdersRef.current.set(order.id, {
          id: order.id,
          status: order.status,
          completedMilestones: order.milestones
            .filter((m) => m.status === "approved")
            .map((m) => m.id),
          disputeResolved: latestDispute?.resolution != null,
        });
      }

      initializedRef.current = true;
      return;
    }

    // Check all orders for changes
    const allOrders = [
      ...workOrderState.myOrders,
      ...workOrderState.myWork,
      ...(workOrderState.selectedOrder ? [workOrderState.selectedOrder] : []),
    ];

    for (const order of allOrders) {
      const tracked = trackedOrdersRef.current.get(order.id);
      // Get the most recent dispute if any
      const latestDispute = order.disputes?.[0];

      if (!tracked) {
        // New order - just track it
        trackedOrdersRef.current.set(order.id, {
          id: order.id,
          status: order.status,
          completedMilestones: order.milestones
            .filter((m) => m.status === "approved")
            .map((m) => m.id),
          disputeResolved: latestDispute?.resolution != null,
        });
        continue;
      }

      // Check for order completion
      if (tracked.status !== "completed" && order.status === "completed") {
        dispatchMoment({
          type: "work_order_completed",
          orderId: order.id,
          title: order.title,
          payoutCents: order.escrow?.totalAmountCents || 0,
        } as WorkOrderCompletedMoment);
      }

      // Check for milestone completions (triggers smaller effects)
      const currentCompletedMilestones = order.milestones
        .filter((m) => m.status === "approved")
        .map((m) => m.id);

      const newlyCompletedMilestones = currentCompletedMilestones.filter(
        (id) => !tracked.completedMilestones.includes(id)
      );

      for (const milestoneId of newlyCompletedMilestones) {
        const milestone = order.milestones.find((m) => m.id === milestoneId);
        if (milestone) {
          // Milestone completion - smaller celebration
          // Could add a "milestone_completed" moment type if desired
          console.log(`Milestone completed: ${milestone.title}`);
        }
      }

      // Check for dispute resolution
      if (!tracked.disputeResolved && latestDispute?.resolution) {
        const resolution = latestDispute.resolution;
        dispatchMoment({
          type: "dispute_resolved",
          orderId: order.id,
          resolution:
            resolution.outcome === "creator_favor"
              ? "favor_creator"
              : resolution.outcome === "worker_favor"
              ? "favor_buyer"
              : "split",
          refundCents: resolution.refundAmountCents,
        } as DisputeResolvedMoment);
      }

      // Update tracked state
      trackedOrdersRef.current.set(order.id, {
        id: order.id,
        status: order.status,
        completedMilestones: currentCompletedMilestones,
        disputeResolved: latestDispute?.resolution != null,
      });
    }
  }, [workOrderState, dispatchMoment]);

  return {
    totalWorkOrdersCompleted: momentsState?.stats.totalWorkOrdersCompleted ?? 0,
  };
}
