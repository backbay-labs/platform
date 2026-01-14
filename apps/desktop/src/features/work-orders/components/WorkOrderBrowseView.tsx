/**
 * WorkOrderBrowseView - Browse open work orders
 *
 * Displays a filterable grid of open work orders for workers to browse and bid on.
 */

import { useCallback } from "react";
import { useWorkOrders } from "../WorkOrderContext";
import { WorkOrderCard } from "./WorkOrderCard";
import type { WorkOrder, WorkOrderCategory, WorkOrderFilters } from "../types";
import { TRUST_TIER_LABELS, TRUST_TIER_ORDER } from "@/lib/trustPolicy";

interface WorkOrderBrowseViewProps {
  orders: WorkOrder[];
  loading: boolean;
}

const CATEGORIES: Array<{ value: WorkOrderCategory | "all"; label: string }> = [
  { value: "all", label: "All Categories" },
  { value: "3d_asset", label: "3D Assets" },
  { value: "world_building", label: "World Building" },
  { value: "code", label: "Code" },
  { value: "content", label: "Content" },
  { value: "research", label: "Research" },
  { value: "ai_training", label: "AI Training" },
  { value: "testing", label: "Testing" },
  { value: "other", label: "Other" },
];

const SORT_OPTIONS: Array<{ value: WorkOrderFilters["sortBy"]; label: string }> = [
  { value: "newest", label: "Newest First" },
  { value: "budget_high", label: "Budget: High to Low" },
  { value: "budget_low", label: "Budget: Low to High" },
  { value: "deadline", label: "Deadline: Soonest" },
];

const TRUST_TIER_OPTIONS = [
  { value: "all", label: "All Tiers" },
  ...TRUST_TIER_ORDER.map((tier) => ({
    value: tier,
    label: TRUST_TIER_LABELS[tier],
  })),
];

export function WorkOrderBrowseView({ orders, loading }: WorkOrderBrowseViewProps) {
  const { state, setFilters, selectOrder, loadBrowseOrders } = useWorkOrders();
  const { filters } = state.ui;

  const handleCategoryChange = useCallback(
    (category: WorkOrderCategory | "all") => {
      setFilters({ category: category === "all" ? undefined : category });
      setTimeout(() => loadBrowseOrders(), 0);
    },
    [setFilters, loadBrowseOrders]
  );

  const handleSortChange = useCallback(
    (sortBy: WorkOrderFilters["sortBy"]) => {
      setFilters({ sortBy });
      setTimeout(() => loadBrowseOrders(), 0);
    },
    [setFilters, loadBrowseOrders]
  );

  const handleTierChange = useCallback(
    (tier: string) => {
      setFilters({ trustTier: tier === "all" ? undefined : (tier as WorkOrderFilters["trustTier"]) });
      setTimeout(() => loadBrowseOrders(), 0);
    },
    [setFilters, loadBrowseOrders]
  );

  const handleOrderClick = useCallback(
    (orderId: string) => {
      selectOrder(orderId);
    },
    [selectOrder]
  );

  if (loading) {
    return (
      <div className="browse-loading">
        <div className="spinner"></div>
        <p>Loading work orders...</p>
      </div>
    );
  }

  return (
    <div className="browse-view">
      {/* Filters */}
      <div className="browse-filters">
        <div className="filter-group">
          <label>Category</label>
          <select
            value={filters.category ?? "all"}
            onChange={(e) => handleCategoryChange(e.target.value as WorkOrderCategory | "all")}
          >
            {CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Sort By</label>
          <select
            value={filters.sortBy}
            onChange={(e) => handleSortChange(e.target.value as WorkOrderFilters["sortBy"])}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Trust Tier</label>
          <select
            value={filters.trustTier ?? "all"}
            onChange={(e) => handleTierChange(e.target.value)}
          >
            {TRUST_TIER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-stats">
          <span>{orders.length} open orders</span>
        </div>
      </div>

      {/* Order grid */}
      {orders.length === 0 ? (
        <div className="browse-empty">
          <div className="empty-icon">W</div>
          <h3>No Open Orders</h3>
          <p>There are no work orders matching your filters right now.</p>
        </div>
      ) : (
        <div className="orders-grid">
          {orders.map((order) => (
            <WorkOrderCard
              key={order.id}
              order={order}
              onClick={() => handleOrderClick(order.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
