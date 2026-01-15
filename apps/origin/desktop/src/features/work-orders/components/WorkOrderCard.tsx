/**
 * WorkOrderCard - Card display for a single work order
 */

import { useMemo } from "react";
import { useWorkOrders } from "../WorkOrderContext";
import type { WorkOrder, WorkOrderCategory } from "../types";
import { TRUST_TIER_LABELS } from "@/lib/trustPolicy";

interface WorkOrderCardProps {
  order: WorkOrder;
  onClick: () => void;
  showStatus?: boolean;
}

const CATEGORY_COLORS: Record<WorkOrderCategory, string> = {
  "3d_asset": "oklch(72% 0.16 145)", // Green
  world_building: "oklch(75% 0.12 200)", // Cyan
  code: "oklch(70% 0.18 280)", // Purple
  content: "oklch(78% 0.12 65)", // Gold
  research: "oklch(72% 0.14 240)", // Blue
  ai_training: "oklch(70% 0.16 310)", // Magenta
  testing: "oklch(75% 0.10 100)", // Yellow-green
  other: "oklch(65% 0.08 250)", // Slate blue
};

const CATEGORY_LABELS: Record<WorkOrderCategory, string> = {
  "3d_asset": "3D Asset",
  world_building: "World Building",
  code: "Code",
  content: "Content",
  research: "Research",
  ai_training: "AI Training",
  testing: "Testing",
  other: "Other",
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "oklch(65% 0.08 250)" },
  open: { label: "Open", color: "oklch(72% 0.16 145)" },
  assigned: { label: "In Progress", color: "oklch(70% 0.18 280)" },
  in_review: { label: "In Review", color: "oklch(78% 0.12 65)" },
  completed: { label: "Completed", color: "oklch(72% 0.16 145)" },
  disputed: { label: "Disputed", color: "oklch(65% 0.22 25)" },
  cancelled: { label: "Cancelled", color: "oklch(55% 0.08 250)" },
};

export function WorkOrderCard({ order, onClick, showStatus = false }: WorkOrderCardProps) {
  const { formatPrice } = useWorkOrders();

  const categoryColor = CATEGORY_COLORS[order.category];
  const categoryLabel = CATEGORY_LABELS[order.category];
  const statusInfo = STATUS_LABELS[order.status];

  const timeInfo = useMemo(() => {
    const created = new Date(order.createdAt);
    const now = new Date();
    const diffMs = now.getTime() - created.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    return `${Math.floor(diffDays / 30)} months ago`;
  }, [order.createdAt]);

  const deadlineInfo = useMemo(() => {
    if (!order.deadline) return null;
    const deadline = new Date(order.deadline);
    const now = new Date();
    const diffMs = deadline.getTime() - now.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { text: "Overdue", urgent: true };
    if (diffDays === 0) return { text: "Due today", urgent: true };
    if (diffDays === 1) return { text: "Due tomorrow", urgent: true };
    if (diffDays < 7) return { text: `${diffDays} days left`, urgent: false };
    return { text: `${Math.ceil(diffDays / 7)} weeks left`, urgent: false };
  }, [order.deadline]);

  const completedMilestones = order.milestones.filter(
    (m) => m.status === "approved"
  ).length;

  return (
    <article className="work-order-card" onClick={onClick}>
      {/* Category badge */}
      <div className="card-header">
        <span
          className="category-badge"
          style={{ backgroundColor: categoryColor }}
        >
          {categoryLabel}
        </span>
        <span className={`trust-tier-badge ${order.trustTier ?? "bronze"}`}>
          {TRUST_TIER_LABELS[order.trustTier ?? "bronze"]}
        </span>
        {showStatus && (
          <span
            className="status-badge"
            style={{ backgroundColor: statusInfo.color }}
          >
            {statusInfo.label}
          </span>
        )}
      </div>

      {/* Title & description */}
      <h3 className="card-title">{order.title}</h3>
      <p className="card-description">{order.description}</p>

      {/* Tags */}
      {order.tags.length > 0 && (
        <div className="card-tags">
          {order.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="tag">
              {tag}
            </span>
          ))}
          {order.tags.length > 3 && (
            <span className="tag more">+{order.tags.length - 3}</span>
          )}
        </div>
      )}

      {/* Creator & timeline */}
      <div className="card-meta">
        <div className="creator-info">
          <span className="creator-name">{order.creator.displayName}</span>
          {order.creator.verified && <span className="verified-badge">*</span>}
        </div>
        <span className="time-info">{timeInfo}</span>
      </div>

      {/* Footer with budget and milestones */}
      <div className="card-footer">
        <div className="budget-info">
          <span className="budget-label">Budget</span>
          <span className="budget-amount">{formatPrice(order.budgetCents)}</span>
        </div>

        <div className="milestones-info">
          <span className="milestones-label">Milestones</span>
          <span className="milestones-count">
            {completedMilestones}/{order.milestones.length}
          </span>
        </div>

        {deadlineInfo && (
          <div className={`deadline-info ${deadlineInfo.urgent ? "urgent" : ""}`}>
            <span className="deadline-label">Deadline</span>
            <span className="deadline-value">{deadlineInfo.text}</span>
          </div>
        )}

        {order.bids.length > 0 && (
          <div className="bids-info">
            <span className="bids-count">{order.bids.length} bids</span>
          </div>
        )}
      </div>
    </article>
  );
}
