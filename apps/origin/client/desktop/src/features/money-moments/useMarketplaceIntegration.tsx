/**
 * useMarketplaceIntegration - Bridges Marketplace events to Money Moments
 *
 * Listens for marketplace events and dispatches corresponding Money Moments
 * to trigger Realm effects.
 */

import { useEffect, useRef, useCallback } from "react";
import { useMarketplaceSafe } from "../marketplace/MarketplaceContext";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";
import type { MarketplacePurchaseMoment, ItemInstalledMoment } from "./types";

export function useMarketplaceIntegration() {
  const marketplaceContext = useMarketplaceSafe();
  const momentsContext = useMoneyMomentsSafe();
  const processingRef = useRef(false);
  const processedEventsRef = useRef(new Set<string>());

  // Safe accessors - return defaults when outside providers
  const marketplaceState = marketplaceContext?.state ?? null;
  const consumeEvent = marketplaceContext?.consumeEvent;
  const dispatchMoment = momentsContext?.dispatchMoment;
  const momentsState = momentsContext?.state ?? null;

  // Check for first creator sale
  const checkFirstCreatorSale = useCallback(
    (purchase: { itemId: string; itemName?: string }) => {
      // TODO: Check if this user is the creator and it's their first sale
      // This would require checking against user ID and sales history
      // For now, we'll just log and return false
      return false;
    },
    []
  );

  // Process marketplace events
  useEffect(() => {
    if (processingRef.current) return;
    if (!marketplaceState || !consumeEvent || !dispatchMoment) return;
    if (marketplaceState.eventQueue.length === 0) return;

    processingRef.current = true;

    const processEvents = async () => {
      const event = consumeEvent();
      if (!event) {
        processingRef.current = false;
        return;
      }

      // Generate unique event ID to prevent duplicates
      const eventId = `${event.type}-${Date.now()}`;
      if (processedEventsRef.current.has(eventId)) {
        processingRef.current = false;
        return;
      }
      processedEventsRef.current.add(eventId);

      // Clean up old event IDs (keep last 100)
      if (processedEventsRef.current.size > 100) {
        const ids = Array.from(processedEventsRef.current);
        processedEventsRef.current = new Set(ids.slice(-50));
      }

      switch (event.type) {
        case "item_purchased": {
          const purchase = event.purchase;

          // Dispatch marketplace purchase moment
          dispatchMoment({
            type: "marketplace_purchase",
            itemId: purchase.itemId,
            itemName: purchase.item?.name || "Unknown Item",
            itemType: purchase.item?.type || "asset",
            priceCents: purchase.pricePaidCents,
          } as MarketplacePurchaseMoment);

          // Check for first creator sale (if user is creator)
          if (checkFirstCreatorSale(purchase)) {
            dispatchMoment({
              type: "first_creator_sale",
              itemId: purchase.itemId,
              itemName: purchase.item?.name || "Unknown Item",
              buyerName: "Anonymous", // Would come from purchase data
              revenueCents: Math.floor(purchase.pricePaidCents * 0.8), // 80% to creator
            });
          }
          break;
        }

        case "item_installed": {
          dispatchMoment({
            type: "item_installed",
            itemId: event.itemId,
            structureId: event.structureId,
            structureType: "crystal", // Default, would be determined by item type
            position: { x: 0, y: 0, z: 0 }, // Would be provided or generated
          } as ItemInstalledMoment);
          break;
        }

        case "checkout_completed": {
          // Could trigger additional celebration effects
          // For now, individual purchases handle their own effects
          break;
        }

        default:
          // Other events like checkout_started, checkout_failed don't need realm effects
          break;
      }

      processingRef.current = false;
    };

    processEvents();
  }, [marketplaceState, consumeEvent, dispatchMoment, checkFirstCreatorSale]);

  return {
    pendingMarketplaceEvents: marketplaceState?.eventQueue.length ?? 0,
    totalPurchases: momentsState?.stats.totalPurchases ?? 0,
  };
}
