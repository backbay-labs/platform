/**
 * WorkOrderDetailView - Full detail view for a single work order
 *
 * Shows all order details, milestones, bids, and action buttons
 * based on the viewer's role (creator vs worker).
 */

import { useCallback, useState } from "react";
import { useWorkOrders } from "../WorkOrderContext";
import { MilestoneTracker } from "./MilestoneTracker";
import { BidsList } from "./BidsList";
import type { WorkOrderCategory, PaymentMethod } from "../types";
import { TRUST_TIER_DESCRIPTIONS, TRUST_TIER_LABELS } from "@/lib/trustPolicy";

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

const STATUS_INFO: Record<string, { label: string; color: string; description: string }> = {
  draft: {
    label: "Draft",
    color: "oklch(65% 0.08 250)",
    description: "Order is being prepared",
  },
  open: {
    label: "Open for Bids",
    color: "oklch(72% 0.16 145)",
    description: "Workers can submit bids",
  },
  assigned: {
    label: "In Progress",
    color: "oklch(70% 0.18 280)",
    description: "Worker is completing milestones",
  },
  in_review: {
    label: "In Review",
    color: "oklch(78% 0.12 65)",
    description: "Milestone submitted for verification",
  },
  completed: {
    label: "Completed",
    color: "oklch(72% 0.16 145)",
    description: "All milestones verified and paid",
  },
  disputed: {
    label: "Disputed",
    color: "oklch(65% 0.22 25)",
    description: "A dispute has been opened",
  },
  cancelled: {
    label: "Cancelled",
    color: "oklch(55% 0.08 250)",
    description: "Order was cancelled",
  },
};

export function WorkOrderDetailView() {
  const {
    state,
    selectOrder,
    setView,
    formatPrice,
    publishOrder,
    fundEscrow,
    acceptBid,
    verifyMilestone,
    anchorReceipt,
  } = useWorkOrders();

  const { selectedOrder: order, currentUser, loading } = state;
  const [publishPaymentMethod, setPublishPaymentMethod] = useState<PaymentMethod>("stripe");

  const isCreator = currentUser?.id === order?.creator.id;
  const isWorker = currentUser?.id === order?.assignedWorker?.id;

  const handleBack = useCallback(() => {
    selectOrder(null);
    setView("browse");
  }, [selectOrder, setView]);

  const handlePublish = useCallback(async () => {
    if (!order) return;
    try {
      await publishOrder(order.id, publishPaymentMethod);
    } catch (err) {
      console.error("Failed to publish:", err);
    }
  }, [order, publishOrder, publishPaymentMethod]);

  const handleFundEscrow = useCallback(async () => {
    if (!order) return;
    try {
      await fundEscrow(order.id);
    } catch (err) {
      console.error("Failed to fund escrow:", err);
    }
  }, [order, fundEscrow]);

  const handleAcceptBid = useCallback(
    async (bidId: string) => {
      if (!order) return;
      try {
        await acceptBid(order.id, bidId);
      } catch (err) {
        console.error("Failed to accept bid:", err);
      }
    },
    [order, acceptBid]
  );

  const handleVerifyMilestone = useCallback(
    async (milestoneId: string) => {
      if (!order) return;
      try {
        await verifyMilestone(order.id, milestoneId);
      } catch (err) {
        console.error("Failed to verify milestone:", err);
      }
    },
    [order, verifyMilestone]
  );

  const handleAnchorReceipt = useCallback(async () => {
    if (!order) return;
    try {
      await anchorReceipt(order.id);
    } catch (err) {
      console.error("Failed to anchor receipt:", err);
    }
  }, [anchorReceipt, order]);

  if (!order) {
    return (
      <div className="detail-loading">
        <div className="spinner"></div>
        <p>Loading order...</p>
      </div>
    );
  }

  const statusInfo = STATUS_INFO[order.status];
  const currentMilestone = order.milestones.find(
    (m) => m.status === "in_progress" || m.status === "submitted" || m.status === "verifying"
  );

  return (
    <div className="work-order-detail">
      {/* Header */}
      <header className="detail-header">
        <button className="back-btn" onClick={handleBack}>
          ← Back
        </button>

        <div className="header-content">
          <div className="header-top">
            <span className="category-label">{CATEGORY_LABELS[order.category]}</span>
            <span
              className="status-badge"
              style={{ backgroundColor: statusInfo.color }}
            >
              {statusInfo.label}
            </span>
          </div>
          <h1 className="order-title">{order.title}</h1>
          <p className="status-description">{statusInfo.description}</p>
        </div>
      </header>

      {/* Main content */}
      <div className="detail-content">
        {/* Left column - details */}
        <div className="detail-main">
          {/* Description */}
          <section className="detail-section">
            <h2>Description</h2>
            <p className="order-description">{order.description}</p>
          </section>

          {/* Tags */}
          {order.tags.length > 0 && (
            <section className="detail-section">
              <h2>Tags</h2>
              <div className="tags-list">
                {order.tags.map((tag) => (
                  <span key={tag} className="tag">
                    {tag}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="detail-section">
            <h2>Venue Policy</h2>
            <div className="venue-policy-card">
              <div className="venue-policy-header">
                <span className={`trust-tier-badge ${order.trustTier ?? "bronze"}`}>
                  {TRUST_TIER_LABELS[order.trustTier ?? "bronze"]}
                </span>
                <span className="venue-policy-desc">
                  {TRUST_TIER_DESCRIPTIONS[order.trustTier ?? "bronze"]}
                </span>
              </div>
              <div className="venue-policy-grid">
                <div>
                  <span>Egress</span>
                  <strong>
                    {order.policyEnvelope?.egressMode
                      ? order.policyEnvelope.egressMode.replace("_", " ")
                      : "—"}
                  </strong>
                </div>
                <div>
                  <span>Domains</span>
                  <strong>
                    {order.policyEnvelope?.allowedDomains.length
                      ? order.policyEnvelope.allowedDomains.join(", ")
                      : "Open"}
                  </strong>
                </div>
                <div>
                  <span>Guards</span>
                  <strong>{order.policyEnvelope?.requiredGuards.length ?? 0}</strong>
                </div>
                <div>
                  <span>Secrets</span>
                  <strong>{order.policyEnvelope?.maxSecrets ?? 0}</strong>
                </div>
              </div>
            </div>
          </section>

          {/* Milestones */}
          <section className="detail-section">
            <h2>Milestones</h2>
            <MilestoneTracker
              milestones={order.milestones}
              currentMilestoneId={currentMilestone?.id}
              isCreator={isCreator}
              isWorker={isWorker}
              onVerify={handleVerifyMilestone}
            />
          </section>

          {order.lease && (
            <section className="detail-section">
              <h2>Lease Contract</h2>
              <div className="lease-contract-card">
                <div className="lease-row">
                  <span>Type</span>
                  <strong>{order.lease.leaseType}</strong>
                </div>
                <div className="lease-row">
                  <span>Duration</span>
                  <strong>{order.lease.duration}</strong>
                </div>
                <div className="lease-row">
                  <span>Settlement</span>
                  <strong>{order.lease.settlement}</strong>
                </div>
                <div className="lease-row">
                  <span>Lease Hash</span>
                  <code>{order.lease.leaseHash}</code>
                </div>
                <div className="lease-scope">
                  <span>Scope</span>
                  <p>{order.lease.scope}</p>
                </div>
              </div>
            </section>
          )}

          {/* Bids (only show for open orders and creators) */}
          {order.status === "open" && (
            <section className="detail-section">
              <h2>Bids ({order.bids.length})</h2>
              {order.bids.length === 0 ? (
                <p className="no-bids">No bids yet. Be the first to submit a bid!</p>
              ) : (
                <BidsList
                  bids={order.bids}
                  isCreator={isCreator}
                  onAccept={handleAcceptBid}
                  formatPrice={formatPrice}
                />
              )}
            </section>
          )}

          {/* Assigned Worker */}
          {order.assignedWorker && (
            <section className="detail-section">
              <h2>Assigned Worker</h2>
              <div className="assigned-worker">
                <div className="worker-info">
                  <span className="worker-name">{order.assignedWorker.displayName}</span>
                  {order.assignedWorker.verified && (
                    <span className="verified-badge">Verified</span>
                  )}
                  <span className="worker-type">
                    {order.assignedWorker.type === "agent" ? "AI Agent" : "Human"}
                  </span>
                </div>
                <div className="worker-stats">
                  <span>{order.assignedWorker.stats.completedOrders} completed</span>
                  <span>
                    {Math.round(order.assignedWorker.stats.successRate * 100)}% success
                  </span>
                  <span>{order.assignedWorker.stats.averageRating.toFixed(1)} rating</span>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right column - sidebar */}
        <aside className="detail-sidebar">
          {/* Budget card */}
          <div className="sidebar-card budget-card">
            <h3>Budget</h3>
            <div className="budget-amount">{formatPrice(order.budgetCents)}</div>
            <div className="budget-breakdown">
              {order.milestones.map((m, idx) => (
                <div key={m.id} className="milestone-amount">
                  <span>Milestone {idx + 1}</span>
                  <span>{formatPrice(m.amountCents)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Escrow card */}
          {order.escrow && (
            <div className="sidebar-card escrow-card">
              <h3>Escrow</h3>
              <div className={`escrow-status ${order.escrow.status}`}>
                {order.escrow.status === "pending" && "Awaiting Funding"}
                {order.escrow.status === "funded" && "Funded & Locked"}
                {order.escrow.status === "partially_released" && "Partially Released"}
                {order.escrow.status === "released" && "Fully Released"}
                {order.escrow.status === "refunded" && "Refunded"}
              </div>
              <div className="escrow-amounts">
                <div className="amount-row">
                  <span>Funded</span>
                  <span>{formatPrice(order.escrow.fundedAmountCents)}</span>
                </div>
                <div className="amount-row">
                  <span>Released</span>
                  <span>{formatPrice(order.escrow.releasedAmountCents)}</span>
                </div>
                <div className="amount-row">
                  <span>Remaining</span>
                  <span>
                    {formatPrice(
                      order.escrow.fundedAmountCents - order.escrow.releasedAmountCents
                    )}
                  </span>
                </div>
              </div>
              {order.escrow.paymentMethod === "usdc" && order.escrow.escrowAddress && (
                <div className="escrow-address">
                  <span className="label">Escrow Address</span>
                  <code>{order.escrow.escrowAddress}</code>
                </div>
              )}
            </div>
          )}

          {order.lease && (
            <div className="sidebar-card receipt-card">
              <h3>Receipt Anchor</h3>
              {order.receiptAnchor ? (
                <div className="receipt-details">
                  <div className="receipt-row">
                    <span>Receipt ID</span>
                    <code>{order.receiptAnchor.receiptId}</code>
                  </div>
                  <div className="receipt-row">
                    <span>Receipt Hash</span>
                    <code>{order.receiptAnchor.receiptHash}</code>
                  </div>
                  <div className="receipt-row">
                    <span>Verdict</span>
                    <strong>{order.receiptAnchor.verdict ?? "pending"}</strong>
                  </div>
                </div>
              ) : (
                <div className="receipt-empty">
                  <p>No receipt anchored yet. Anchor once the lease deliverable is ready.</p>
                  <button
                    className="action-btn"
                    onClick={handleAnchorReceipt}
                    disabled={loading.action}
                  >
                    {loading.action ? "Anchoring..." : "Anchor Receipt"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Creator info */}
          <div className="sidebar-card creator-card">
            <h3>Created By</h3>
            <div className="creator-profile">
              <span className="creator-name">{order.creator.displayName}</span>
              {order.creator.verified && <span className="verified-badge">*</span>}
            </div>
            <div className="creator-stats">
              <span>{order.creator.stats.completedOrders} orders created</span>
            </div>
          </div>

          {/* Actions */}
          <div className="sidebar-actions">
            {/* Draft order - show publish button */}
            {order.status === "draft" && isCreator && (
              <>
                <div className="payment-select">
                  <label>Payment Method</label>
                  <select
                    value={publishPaymentMethod}
                    onChange={(e) => setPublishPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="stripe">Card (USD)</option>
                    <option value="usdc">USDC</option>
                  </select>
                </div>
                <button
                  className="action-btn primary"
                  onClick={handlePublish}
                  disabled={loading.action}
                >
                  {loading.action ? "Publishing..." : "Publish Order"}
                </button>
              </>
            )}

            {/* Open order with pending escrow - show fund button */}
            {order.status === "open" &&
              isCreator &&
              order.escrow?.status === "pending" && (
                <button
                  className="action-btn primary"
                  onClick={handleFundEscrow}
                  disabled={loading.action}
                >
                  {loading.action ? "Funding..." : `Fund Escrow (${formatPrice(order.budgetCents)})`}
                </button>
              )}

            {/* Open order - show bid button for non-creators */}
            {order.status === "open" && !isCreator && (
              <button className="action-btn primary">
                Submit Bid
              </button>
            )}

            {/* Milestone verification for creator */}
            {order.status === "in_review" &&
              isCreator &&
              currentMilestone?.status === "submitted" && (
                <button
                  className="action-btn primary"
                  onClick={() => handleVerifyMilestone(currentMilestone.id)}
                  disabled={loading.action}
                >
                  {loading.action ? "Verifying..." : "Run Verification"}
                </button>
              )}
          </div>
        </aside>
      </div>
    </div>
  );
}
