/**
 * Work Orders Types - Bounty/commission system for Cyntra
 *
 * Work Orders allow users to commission AI-powered work:
 * - Define scope and milestones with verifiable deliverables
 * - Fund escrow that releases on milestone completion
 * - Workers (humans or AI agents) bid on and complete work
 * - Verifier gates validate deliverables automatically
 */

import type { PolicyEnvelope, TrustTier } from "@/types";

// ═══════════════════════════════════════════════════════════════
// CORE TYPES
// ═══════════════════════════════════════════════════════════════

export type WorkOrderStatus =
  | "draft" // Creator is still editing
  | "open" // Accepting bids from workers
  | "assigned" // Worker accepted, work in progress
  | "in_review" // Milestone submitted, awaiting verification
  | "completed" // All milestones verified and paid
  | "disputed" // Dispute opened
  | "cancelled"; // Cancelled by creator or system

export type MilestoneStatus =
  | "pending" // Not yet started
  | "in_progress" // Worker is working on it
  | "submitted" // Deliverables submitted
  | "verifying" // Running through verifier gates
  | "approved" // Passed verification, funds released
  | "rejected" // Failed verification
  | "disputed"; // Under dispute

export type WorkOrderCategory =
  | "3d_asset" // 3D models, textures, animations
  | "world_building" // Level design, environments
  | "code" // Features, fixes, integrations
  | "content" // Writing, documentation, media
  | "research" // Analysis, reports, data
  | "ai_training" // Dataset curation, fine-tuning
  | "testing" // QA, test suites, validation
  | "other";

export type PaymentMethod = "stripe" | "usdc";

export type LeaseType = "agent" | "factory" | "verifier" | "capacity" | "pipeline";

export type LeaseSettlement = "receipt" | "milestone" | "manual";

export type EscrowStatus =
  | "pending" // Awaiting funding
  | "funded" // Funds locked
  | "partially_released" // Some milestones paid
  | "released" // All funds released
  | "refunded" // Funds returned to creator
  | "disputed"; // Under dispute

// ═══════════════════════════════════════════════════════════════
// ENTITIES
// ═══════════════════════════════════════════════════════════════

/**
 * A verifiable deliverable requirement for a milestone
 */
export interface VerifierRequirement {
  id: string;
  type: "gate" | "manual" | "custom";
  gateName?: string; // e.g., "fab-gate-car-realism"
  gateConfig?: string; // Path to gate config YAML
  description: string;
  weight: number; // 0-1, importance for overall verification
}

/**
 * A milestone within a work order
 */
export interface Milestone {
  id: string;
  workOrderId: string;
  index: number; // Order in sequence (0-indexed)
  title: string;
  description: string;
  deliverables: string[]; // Description of expected outputs
  verifierRequirements: VerifierRequirement[];
  amountCents: number; // Payment for this milestone
  dueDate?: string; // ISO date, optional deadline
  status: MilestoneStatus;
  // Submission data
  submittedAt?: string;
  submissionNotes?: string;
  submissionArtifacts?: MilestoneArtifact[];
  // Verification data
  verificationStartedAt?: string;
  verificationCompletedAt?: string;
  verificationResult?: VerificationResult;
  // Payment data
  paidAt?: string;
  transactionId?: string;
}

/**
 * An artifact submitted as part of a milestone
 */
export interface MilestoneArtifact {
  id: string;
  name: string;
  type: "file" | "link" | "commit" | "asset";
  url: string;
  size?: number;
  checksum?: string;
  uploadedAt: string;
}

/**
 * Result of running verifier gates on a milestone
 */
export interface VerificationResult {
  passed: boolean;
  score: number; // 0-1 aggregate score
  gateResults: GateResult[];
  manualReviewRequired: boolean;
  notes?: string;
}

/**
 * Result from a single verification gate
 */
export interface GateResult {
  requirementId: string;
  gateName: string;
  passed: boolean;
  score: number;
  details: Record<string, unknown>;
  logs?: string[];
}

/**
 * User profile for work order participants
 */
export interface WorkOrderParticipant {
  id: string;
  type: "user" | "agent";
  username: string;
  displayName: string;
  avatarUrl?: string;
  verified: boolean;
  stats: {
    completedOrders: number;
    successRate: number;
    averageRating: number;
    totalEarned: number;
  };
}

/**
 * A bid from a worker on an open work order
 */
export interface WorkerBid {
  id: string;
  workOrderId: string;
  worker: WorkOrderParticipant;
  proposedAmountCents: number; // Can differ from order's budget
  proposedTimeline: string; // e.g., "5 days"
  coverLetter: string;
  relevantWork?: string[]; // Links to portfolio/previous work
  submittedAt: string;
  status: "pending" | "accepted" | "rejected" | "withdrawn";
}

/**
 * Escrow account for a work order
 */
export interface Escrow {
  id: string;
  workOrderId: string;
  status: EscrowStatus;
  totalAmountCents: number;
  fundedAmountCents: number;
  releasedAmountCents: number;
  paymentMethod: PaymentMethod;
  // Funding details
  fundedAt?: string;
  fundingTransactionId?: string;
  // For USDC payments
  escrowAddress?: string;
  // Release history
  releases: EscrowRelease[];
}

/**
 * A release of funds from escrow
 */
export interface EscrowRelease {
  id: string;
  milestoneId: string;
  amountCents: number;
  recipientId: string;
  releasedAt: string;
  transactionId?: string;
}

export interface LeaseContract {
  id: string;
  leaseType: LeaseType;
  scope: string;
  duration: string;
  settlement: LeaseSettlement;
  leaseHash: string;
  createdAt: string;
}

export interface ReceiptAnchor {
  receiptId: string;
  receiptHash: string;
  runId?: string;
  verdict?: "verified" | "quarantined" | "pending";
  anchoredAt: string;
}

/**
 * A dispute on a work order
 */
export interface Dispute {
  id: string;
  workOrderId: string;
  milestoneId?: string;
  initiatedBy: string; // User ID
  reason: string;
  description: string;
  evidence: DisputeEvidence[];
  status: "open" | "under_review" | "resolved" | "escalated";
  resolution?: DisputeResolution;
  createdAt: string;
  updatedAt: string;
}

/**
 * Evidence submitted for a dispute
 */
export interface DisputeEvidence {
  id: string;
  submittedBy: string;
  type: "text" | "file" | "link";
  content: string;
  submittedAt: string;
}

/**
 * Resolution of a dispute
 */
export interface DisputeResolution {
  outcome: "creator_favor" | "worker_favor" | "split" | "cancelled";
  refundAmountCents: number;
  releaseAmountCents: number;
  notes: string;
  resolvedBy: string;
  resolvedAt: string;
}

/**
 * Main Work Order entity
 */
export interface WorkOrder {
  id: string;
  title: string;
  description: string;
  category: WorkOrderCategory;
  tags: string[];
  trustTier?: TrustTier;
  policyEnvelope?: PolicyEnvelope;
  lease?: LeaseContract;
  receiptAnchor?: ReceiptAnchor;
  // Creator
  creator: WorkOrderParticipant;
  // Budget & Timeline
  budgetCents: number;
  estimatedDuration: string; // e.g., "2 weeks"
  deadline?: string; // ISO date
  // Milestones
  milestones: Milestone[];
  // Assignment
  status: WorkOrderStatus;
  assignedWorker?: WorkOrderParticipant;
  assignedAt?: string;
  bids: WorkerBid[];
  // Escrow
  escrow?: Escrow;
  // Disputes
  disputes: Dispute[];
  // Timestamps
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  completedAt?: string;
}

// ═══════════════════════════════════════════════════════════════
// FORM TYPES
// ═══════════════════════════════════════════════════════════════

/**
 * Form data for creating a milestone
 */
export interface MilestoneFormData {
  title: string;
  description: string;
  deliverables: string[];
  verifierRequirements: Array<{
    type: "gate" | "manual";
    gateName?: string;
    description: string;
  }>;
  amountCents: number;
  dueDate?: string;
}

/**
 * Form data for creating a work order
 */
export interface WorkOrderFormData {
  title: string;
  description: string;
  category: WorkOrderCategory;
  tags: string[];
  budgetCents: number;
  estimatedDuration: string;
  deadline?: string;
  milestones: MilestoneFormData[];
  paymentMethod: PaymentMethod;
  trustTier: TrustTier;
  lease?: {
    leaseType: LeaseType;
    scope: string;
    duration: string;
    settlement: LeaseSettlement;
  };
}

/**
 * Form data for submitting a bid
 */
export interface BidFormData {
  proposedAmountCents: number;
  proposedTimeline: string;
  coverLetter: string;
  relevantWork?: string[];
}

/**
 * Form data for submitting milestone deliverables
 */
export interface MilestoneSubmissionData {
  notes: string;
  artifacts: Array<{
    name: string;
    type: "file" | "link" | "commit" | "asset";
    url: string;
  }>;
}

// ═══════════════════════════════════════════════════════════════
// UI STATE TYPES
// ═══════════════════════════════════════════════════════════════

export type WorkOrderView =
  | "browse" // Browse open work orders
  | "my_orders" // Orders I created
  | "my_work" // Orders I'm working on
  | "create" // Create new work order
  | "detail"; // View single work order

export interface WorkOrderFilters {
  category?: WorkOrderCategory;
  trustTier?: TrustTier;
  minBudget?: number;
  maxBudget?: number;
  tags?: string[];
  sortBy: "newest" | "budget_high" | "budget_low" | "deadline";
  status?: WorkOrderStatus[];
}

export interface WorkOrderUIState {
  view: WorkOrderView;
  selectedOrderId?: string;
  filters: WorkOrderFilters;
  createFormData?: Partial<WorkOrderFormData>;
}
