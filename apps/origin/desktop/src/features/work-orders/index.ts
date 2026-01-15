/**
 * Work Orders Feature - Bounty/commission system for Cyntra
 *
 * Enables users to commission AI-powered work with:
 * - Milestone-based delivery
 * - Escrow payments
 * - Verifier gate integration
 * - Worker bidding system
 */

// Context & Provider
export { WorkOrderProvider, useWorkOrders } from "./WorkOrderContext";

// Components
export { WorkOrdersView } from "./components/WorkOrdersView";
export { WorkOrderBrowseView } from "./components/WorkOrderBrowseView";
export { WorkOrderDetailView } from "./components/WorkOrderDetailView";
export { WorkOrderCreationForm } from "./components/WorkOrderCreationForm";
export { WorkOrderCard } from "./components/WorkOrderCard";
export { MyOrdersView } from "./components/MyOrdersView";
export { MilestoneTracker } from "./components/MilestoneTracker";
export { BidsList } from "./components/BidsList";

// Service
export { workOrderService } from "./workOrderService";

// Types
export type {
  WorkOrder,
  WorkOrderStatus,
  WorkOrderCategory,
  WorkOrderFormData,
  Milestone,
  MilestoneStatus,
  MilestoneFormData,
  MilestoneSubmissionData,
  MilestoneArtifact,
  VerifierRequirement,
  VerificationResult,
  GateResult,
  WorkerBid,
  BidFormData,
  WorkOrderParticipant,
  Escrow,
  EscrowStatus,
  EscrowRelease,
  LeaseContract,
  LeaseType,
  LeaseSettlement,
  ReceiptAnchor,
  Dispute,
  DisputeEvidence,
  DisputeResolution,
  WorkOrderView,
  WorkOrderFilters,
  WorkOrderUIState,
  PaymentMethod,
} from "./types";
