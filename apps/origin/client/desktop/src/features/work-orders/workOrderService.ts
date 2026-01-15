/**
 * Work Order Service - Mock backend for work order operations
 *
 * In production, this would connect to a real backend API.
 * For MVP, it simulates operations with localStorage persistence.
 */

import type {
  WorkOrder,
  WorkOrderFormData,
  WorkerBid,
  BidFormData,
  Milestone,
  MilestoneSubmissionData,
  VerificationResult,
  Escrow,
  WorkOrderParticipant,
  WorkOrderFilters,
  PaymentMethod,
  ReceiptAnchor,
} from "./types";
import type { TrustTier } from "@/types";
import { getPolicyEnvelope } from "@/lib/trustPolicy";

// ═══════════════════════════════════════════════════════════════
// MOCK DATA
// ═══════════════════════════════════════════════════════════════

const MOCK_USER: WorkOrderParticipant = {
  id: "user-001",
  type: "user",
  username: "cyntra_creator",
  displayName: "Cyntra Creator",
  verified: true,
  stats: {
    completedOrders: 12,
    successRate: 0.92,
    averageRating: 4.8,
    totalEarned: 0, // Creator doesn't earn
  },
};

const MOCK_WORKERS: WorkOrderParticipant[] = [
  {
    id: "worker-001",
    type: "user",
    username: "asset_wizard",
    displayName: "Asset Wizard",
    verified: true,
    stats: {
      completedOrders: 47,
      successRate: 0.96,
      averageRating: 4.9,
      totalEarned: 245000,
    },
  },
  {
    id: "worker-002",
    type: "agent",
    username: "cyntra_agent_alpha",
    displayName: "Cyntra Agent Alpha",
    verified: true,
    stats: {
      completedOrders: 128,
      successRate: 0.89,
      averageRating: 4.5,
      totalEarned: 89000,
    },
  },
  {
    id: "worker-003",
    type: "user",
    username: "code_craftsman",
    displayName: "Code Craftsman",
    verified: false,
    stats: {
      completedOrders: 23,
      successRate: 0.87,
      averageRating: 4.3,
      totalEarned: 67000,
    },
  },
];

const MOCK_OPEN_ORDERS: WorkOrder[] = [
  {
    id: "wo-001",
    title: "Low-poly Medieval Castle Asset",
    description:
      "Need a stylized low-poly medieval castle for a strategy game. Should include main keep, walls, towers, and gate. Must pass our geometry and UV mapping quality gates.",
    category: "3d_asset",
    tags: ["3d", "low-poly", "medieval", "game-asset"],
    trustTier: "silver",
    policyEnvelope: getPolicyEnvelope("silver"),
    creator: MOCK_USER,
    budgetCents: 15000,
    estimatedDuration: "1 week",
    deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    milestones: [
      {
        id: "ms-001-1",
        workOrderId: "wo-001",
        index: 0,
        title: "Blockout & Base Mesh",
        description: "Create blockout and base mesh for castle components",
        deliverables: ["Base mesh GLB file", "Reference sheet showing all angles"],
        verifierRequirements: [
          {
            id: "vr-001",
            type: "gate",
            gateName: "geometry-check",
            description: "Mesh must be manifold with < 5k triangles",
            weight: 1.0,
          },
        ],
        amountCents: 5000,
        status: "pending",
      },
      {
        id: "ms-001-2",
        workOrderId: "wo-001",
        index: 1,
        title: "Final Asset with Materials",
        description: "Complete asset with textures, materials, and LODs",
        deliverables: ["Final GLB with 3 LOD levels", "Texture atlas (1024x1024)", "Material setup documentation"],
        verifierRequirements: [
          {
            id: "vr-002",
            type: "gate",
            gateName: "asset-quality-gate",
            description: "Must pass full quality gate suite",
            weight: 0.8,
          },
          {
            id: "vr-003",
            type: "manual",
            description: "Visual style matches reference",
            weight: 0.2,
          },
        ],
        amountCents: 10000,
        status: "pending",
      },
    ],
    status: "open",
    bids: [],
    disputes: [],
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "wo-002",
    title: "Procedural Terrain Generator Script",
    description:
      "Create a Godot 4 GDScript for procedural terrain generation. Must support multiple biomes, erosion simulation, and export to heightmap.",
    category: "code",
    tags: ["godot", "procedural", "terrain", "gdscript"],
    trustTier: "gold",
    policyEnvelope: getPolicyEnvelope("gold"),
    creator: MOCK_USER,
    budgetCents: 25000,
    estimatedDuration: "2 weeks",
    milestones: [
      {
        id: "ms-002-1",
        workOrderId: "wo-002",
        index: 0,
        title: "Core Generation Algorithm",
        description: "Implement noise-based terrain generation with basic biomes",
        deliverables: ["GDScript file", "Test scene demonstrating generation"],
        verifierRequirements: [
          {
            id: "vr-004",
            type: "gate",
            gateName: "gdscript-lint",
            description: "Code must pass GDScript linting",
            weight: 0.5,
          },
          {
            id: "vr-005",
            type: "gate",
            gateName: "unit-tests",
            description: "Must include and pass unit tests",
            weight: 0.5,
          },
        ],
        amountCents: 12000,
        status: "pending",
      },
      {
        id: "ms-002-2",
        workOrderId: "wo-002",
        index: 1,
        title: "Erosion & Export",
        description: "Add hydraulic erosion and heightmap export",
        deliverables: ["Updated script with erosion", "Export functionality", "Documentation"],
        verifierRequirements: [
          {
            id: "vr-006",
            type: "gate",
            gateName: "integration-tests",
            description: "Integration tests for full pipeline",
            weight: 0.7,
          },
          {
            id: "vr-007",
            type: "manual",
            description: "Documentation review",
            weight: 0.3,
          },
        ],
        amountCents: 13000,
        status: "pending",
      },
    ],
    status: "open",
    bids: [],
    disputes: [],
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    publishedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "wo-003",
    title: "AI Character Dialogue System",
    description:
      "Build a dialogue system that uses LLM to generate contextual NPC responses based on game state. Must integrate with existing quest system.",
    category: "ai_training",
    tags: ["ai", "dialogue", "npc", "llm"],
    trustTier: "bronze",
    policyEnvelope: getPolicyEnvelope("bronze"),
    creator: MOCK_USER,
    budgetCents: 50000,
    estimatedDuration: "3 weeks",
    milestones: [
      {
        id: "ms-003-1",
        workOrderId: "wo-003",
        index: 0,
        title: "Prompt Engineering & Architecture",
        description: "Design prompt templates and system architecture",
        deliverables: ["Architecture document", "Prompt template library", "Integration spec"],
        verifierRequirements: [
          {
            id: "vr-008",
            type: "manual",
            description: "Architecture review by team",
            weight: 1.0,
          },
        ],
        amountCents: 15000,
        status: "pending",
      },
      {
        id: "ms-003-2",
        workOrderId: "wo-003",
        index: 1,
        title: "Core Implementation",
        description: "Implement dialogue generation and game state integration",
        deliverables: ["Dialogue manager class", "Game state adapter", "Unit tests"],
        verifierRequirements: [
          {
            id: "vr-009",
            type: "gate",
            gateName: "unit-tests",
            description: "All unit tests pass",
            weight: 0.6,
          },
          {
            id: "vr-010",
            type: "gate",
            gateName: "code-review",
            description: "Automated code quality checks",
            weight: 0.4,
          },
        ],
        amountCents: 20000,
        status: "pending",
      },
      {
        id: "ms-003-3",
        workOrderId: "wo-003",
        index: 2,
        title: "Polish & Documentation",
        description: "Optimize, document, and deliver final system",
        deliverables: ["Optimized code", "Full documentation", "Example conversations"],
        verifierRequirements: [
          {
            id: "vr-011",
            type: "manual",
            description: "Final review and acceptance",
            weight: 1.0,
          },
        ],
        amountCents: 15000,
        status: "pending",
      },
    ],
    status: "open",
    bids: [],
    disputes: [],
    createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    publishedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

// ═══════════════════════════════════════════════════════════════
// STORAGE KEYS
// ═══════════════════════════════════════════════════════════════

const STORAGE_KEYS = {
  WORK_ORDERS: "cyntra_work_orders",
  MY_BIDS: "cyntra_my_bids",
  USER_PROFILE: "cyntra_user_profile",
};

// ═══════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function simulateLatency(ms = 500): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function buildLeaseHash(order: WorkOrder, trustTier: TrustTier): string {
  const lease = order.lease;
  if (!lease) return "";
  const payload = JSON.stringify({
    leaseType: lease.leaseType,
    scope: lease.scope,
    duration: lease.duration,
    settlement: lease.settlement,
    policyId: order.policyEnvelope?.id ?? trustTier,
    trustTier,
  });
  return `lease_${hashString(payload)}`;
}

function normalizeOrder(order: WorkOrder): WorkOrder {
  const trustTier = order.trustTier ?? "bronze";
  const policyEnvelope = order.policyEnvelope ?? getPolicyEnvelope(trustTier);
  let lease = order.lease;
  if (lease && !lease.leaseHash) {
    lease = { ...lease, leaseHash: buildLeaseHash({ ...order, lease }, trustTier) };
  }
  return {
    ...order,
    trustTier,
    policyEnvelope,
    lease,
  };
}

function normalizeOrders(orders: WorkOrder[]): WorkOrder[] {
  return orders.map((order) => normalizeOrder(order));
}

function createReceiptAnchor(order: WorkOrder): ReceiptAnchor {
  const receiptId = generateId("receipt");
  const receiptHash = `rcpt_${hashString(`${order.id}:${receiptId}:${Date.now()}`)}`;
  return {
    receiptId,
    receiptHash,
    runId: generateId("run"),
    verdict: "verified",
    anchoredAt: new Date().toISOString(),
  };
}

function getStoredOrders(): WorkOrder[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.WORK_ORDERS);
    if (stored) {
      return normalizeOrders(JSON.parse(stored));
    }
  } catch {
    // Fall through to mock data
  }
  // Initialize with mock data
  const seeded = normalizeOrders(MOCK_OPEN_ORDERS);
  localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(seeded));
  return seeded;
}

function saveOrders(orders: WorkOrder[]): void {
  localStorage.setItem(STORAGE_KEYS.WORK_ORDERS, JSON.stringify(normalizeOrders(orders)));
}

// ═══════════════════════════════════════════════════════════════
// SERVICE API
// ═══════════════════════════════════════════════════════════════

export const workOrderService = {
  /**
   * Get current user profile
   */
  async getCurrentUser(): Promise<WorkOrderParticipant> {
    await simulateLatency(200);
    return MOCK_USER;
  },

  /**
   * Browse open work orders with optional filters
   */
  async browseOrders(filters?: WorkOrderFilters): Promise<WorkOrder[]> {
    await simulateLatency(400);
    let orders = getStoredOrders().filter((o) => o.status === "open");

    if (filters) {
      if (filters.category) {
        orders = orders.filter((o) => o.category === filters.category);
      }
      if (filters.trustTier) {
        orders = orders.filter(
          (o) => (o.trustTier ?? "bronze") === filters.trustTier
        );
      }
      if (filters.minBudget !== undefined) {
        orders = orders.filter((o) => o.budgetCents >= filters.minBudget!);
      }
      if (filters.maxBudget !== undefined) {
        orders = orders.filter((o) => o.budgetCents <= filters.maxBudget!);
      }
      if (filters.tags?.length) {
        orders = orders.filter((o) => filters.tags!.some((t) => o.tags.includes(t)));
      }

      // Sort
      switch (filters.sortBy) {
        case "budget_high":
          orders.sort((a, b) => b.budgetCents - a.budgetCents);
          break;
        case "budget_low":
          orders.sort((a, b) => a.budgetCents - b.budgetCents);
          break;
        case "deadline":
          orders.sort((a, b) => {
            if (!a.deadline) return 1;
            if (!b.deadline) return -1;
            return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
          });
          break;
        case "newest":
        default:
          orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
    }

    return orders;
  },

  /**
   * Get orders created by current user
   */
  async getMyOrders(): Promise<WorkOrder[]> {
    await simulateLatency(400);
    return getStoredOrders().filter((o) => o.creator.id === MOCK_USER.id);
  },

  /**
   * Get orders assigned to current user (as worker)
   */
  async getMyWork(): Promise<WorkOrder[]> {
    await simulateLatency(400);
    return getStoredOrders().filter((o) => o.assignedWorker?.id === MOCK_USER.id);
  },

  /**
   * Get single work order by ID
   */
  async getOrder(orderId: string): Promise<WorkOrder | null> {
    await simulateLatency(300);
    return getStoredOrders().find((o) => o.id === orderId) ?? null;
  },

  /**
   * Create a new work order (draft)
   */
  async createOrder(formData: WorkOrderFormData): Promise<WorkOrder> {
    await simulateLatency(600);

    const orderId = generateId("wo");
    const now = new Date().toISOString();

    const milestones: Milestone[] = formData.milestones.map((m, index) => ({
      id: generateId("ms"),
      workOrderId: orderId,
      index,
      title: m.title,
      description: m.description,
      deliverables: m.deliverables,
      verifierRequirements: m.verifierRequirements.map((vr) => ({
        id: generateId("vr"),
        type: vr.type,
        gateName: vr.gateName,
        description: vr.description,
        weight: 1.0 / m.verifierRequirements.length,
      })),
      amountCents: m.amountCents,
      dueDate: m.dueDate,
      status: "pending",
    }));

    const trustTier = formData.trustTier ?? "bronze";
    const policyEnvelope = getPolicyEnvelope(trustTier);
    const lease =
      formData.lease && formData.lease.scope.trim()
        ? {
            id: generateId("lease"),
            leaseType: formData.lease.leaseType,
            scope: formData.lease.scope,
            duration: formData.lease.duration,
            settlement: formData.lease.settlement,
            leaseHash: "",
            createdAt: now,
          }
        : undefined;

    const order: WorkOrder = {
      id: orderId,
      title: formData.title,
      description: formData.description,
      category: formData.category,
      tags: formData.tags,
      trustTier,
      policyEnvelope,
      lease,
      creator: MOCK_USER,
      budgetCents: formData.budgetCents,
      estimatedDuration: formData.estimatedDuration,
      deadline: formData.deadline,
      milestones,
      status: "draft",
      bids: [],
      disputes: [],
      createdAt: now,
      updatedAt: now,
    };

    if (order.lease) {
      order.lease.leaseHash = buildLeaseHash(order, trustTier);
    }

    const orders = getStoredOrders();
    orders.push(order);
    saveOrders(orders);

    return order;
  },

  /**
   * Publish a draft order (makes it open for bids)
   */
  async publishOrder(orderId: string, paymentMethod: PaymentMethod): Promise<WorkOrder> {
    await simulateLatency(800);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "draft") throw new Error("Only draft orders can be published");

    const now = new Date().toISOString();

    // Create escrow
    const escrow: Escrow = {
      id: generateId("esc"),
      workOrderId: orderId,
      status: "pending",
      totalAmountCents: order.budgetCents,
      fundedAmountCents: 0,
      releasedAmountCents: 0,
      paymentMethod,
      releases: [],
    };

    if (paymentMethod === "usdc") {
      escrow.escrowAddress = `0x${Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`;
    }

    order.escrow = escrow;
    order.status = "open";
    order.publishedAt = now;
    order.updatedAt = now;

    saveOrders(orders);
    return order;
  },

  /**
   * Fund the escrow for a work order
   */
  async fundEscrow(orderId: string, transactionId?: string): Promise<Escrow> {
    await simulateLatency(1200);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (!order.escrow) throw new Error("No escrow found");
    if (order.escrow.status !== "pending") throw new Error("Escrow already funded");

    const now = new Date().toISOString();
    order.escrow.status = "funded";
    order.escrow.fundedAmountCents = order.escrow.totalAmountCents;
    order.escrow.fundedAt = now;
    order.escrow.fundingTransactionId = transactionId ?? generateId("tx");
    order.updatedAt = now;

    saveOrders(orders);
    return order.escrow;
  },

  /**
   * Submit a bid on a work order
   */
  async submitBid(orderId: string, bidData: BidFormData): Promise<WorkerBid> {
    await simulateLatency(500);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "open") throw new Error("Order is not accepting bids");

    const bid: WorkerBid = {
      id: generateId("bid"),
      workOrderId: orderId,
      worker: MOCK_USER, // Current user is bidding
      proposedAmountCents: bidData.proposedAmountCents,
      proposedTimeline: bidData.proposedTimeline,
      coverLetter: bidData.coverLetter,
      relevantWork: bidData.relevantWork,
      submittedAt: new Date().toISOString(),
      status: "pending",
    };

    order.bids.push(bid);
    order.updatedAt = new Date().toISOString();
    saveOrders(orders);

    return bid;
  },

  /**
   * Accept a bid and assign the worker
   */
  async acceptBid(orderId: string, bidId: string): Promise<WorkOrder> {
    await simulateLatency(600);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "open") throw new Error("Order is not open");

    const bid = order.bids.find((b) => b.id === bidId);
    if (!bid) throw new Error("Bid not found");

    const now = new Date().toISOString();

    // Accept this bid, reject others
    order.bids.forEach((b) => {
      b.status = b.id === bidId ? "accepted" : "rejected";
    });

    // Assign worker
    order.assignedWorker = bid.worker;
    order.assignedAt = now;
    order.status = "assigned";
    order.updatedAt = now;

    // Start first milestone
    if (order.milestones.length > 0) {
      order.milestones[0].status = "in_progress";
    }

    saveOrders(orders);
    return order;
  },

  /**
   * Submit milestone deliverables
   */
  async submitMilestone(
    orderId: string,
    milestoneId: string,
    submission: MilestoneSubmissionData
  ): Promise<Milestone> {
    await simulateLatency(800);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");

    const milestone = order.milestones.find((m) => m.id === milestoneId);
    if (!milestone) throw new Error("Milestone not found");
    if (milestone.status !== "in_progress") throw new Error("Milestone not in progress");

    const now = new Date().toISOString();
    milestone.status = "submitted";
    milestone.submittedAt = now;
    milestone.submissionNotes = submission.notes;
    milestone.submissionArtifacts = submission.artifacts.map((a) => ({
      id: generateId("art"),
      name: a.name,
      type: a.type,
      url: a.url,
      uploadedAt: now,
    }));

    order.status = "in_review";
    order.updatedAt = now;

    saveOrders(orders);
    return milestone;
  },

  /**
   * Run verification gates on a submitted milestone
   */
  async verifyMilestone(orderId: string, milestoneId: string): Promise<VerificationResult> {
    await simulateLatency(2000); // Verification takes time

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");

    const milestone = order.milestones.find((m) => m.id === milestoneId);
    if (!milestone) throw new Error("Milestone not found");
    if (milestone.status !== "submitted") throw new Error("Milestone not submitted");

    const now = new Date().toISOString();
    milestone.status = "verifying";
    milestone.verificationStartedAt = now;

    // Simulate gate verification
    const gateResults = milestone.verifierRequirements.map((req) => ({
      requirementId: req.id,
      gateName: req.gateName ?? "manual",
      passed: Math.random() > 0.2, // 80% pass rate for demo
      score: 0.7 + Math.random() * 0.3,
      details: {},
    }));

    const allPassed = gateResults.every((r) => r.passed);
    const avgScore = gateResults.reduce((sum, r) => sum + r.score, 0) / gateResults.length;

    const result: VerificationResult = {
      passed: allPassed,
      score: avgScore,
      gateResults,
      manualReviewRequired: milestone.verifierRequirements.some((r) => r.type === "manual"),
    };

    milestone.verificationCompletedAt = new Date().toISOString();
    milestone.verificationResult = result;
    milestone.status = allPassed ? "approved" : "rejected";

    if (allPassed) {
      // Release funds
      if (order.escrow && order.escrow.status === "funded") {
        const release = {
          id: generateId("rel"),
          milestoneId,
          amountCents: milestone.amountCents,
          recipientId: order.assignedWorker?.id ?? "",
          releasedAt: new Date().toISOString(),
          transactionId: generateId("tx"),
        };
        order.escrow.releases.push(release);
        order.escrow.releasedAmountCents += milestone.amountCents;

        if (order.escrow.releasedAmountCents >= order.escrow.totalAmountCents) {
          order.escrow.status = "released";
        } else {
          order.escrow.status = "partially_released";
        }

        milestone.paidAt = release.releasedAt;
        milestone.transactionId = release.transactionId;
      }

      if (order.lease && !order.receiptAnchor) {
        order.receiptAnchor = createReceiptAnchor(order);
      }

      // Start next milestone or complete order
      const nextMilestone = order.milestones.find((m) => m.status === "pending");
      if (nextMilestone) {
        nextMilestone.status = "in_progress";
        order.status = "assigned";
      } else {
        order.status = "completed";
        order.completedAt = new Date().toISOString();
      }
    } else {
      // Milestone rejected - back to in_progress for retry
      milestone.status = "rejected";
      order.status = "assigned";
    }

    order.updatedAt = new Date().toISOString();
    saveOrders(orders);

    return result;
  },

  /**
   * Anchor a receipt hash for leasing provenance.
   */
  async anchorReceipt(orderId: string): Promise<ReceiptAnchor> {
    await simulateLatency(600);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");

    const anchor = order.receiptAnchor ?? createReceiptAnchor(order);
    order.receiptAnchor = anchor;
    order.updatedAt = new Date().toISOString();

    saveOrders(orders);
    return anchor;
  },

  /**
   * Cancel a work order (only drafts or open orders)
   */
  async cancelOrder(orderId: string): Promise<void> {
    await simulateLatency(500);

    const orders = getStoredOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (!["draft", "open"].includes(order.status)) {
      throw new Error("Cannot cancel order in current status");
    }

    order.status = "cancelled";
    order.updatedAt = new Date().toISOString();

    // Refund escrow if funded
    if (order.escrow && order.escrow.status === "funded") {
      order.escrow.status = "refunded";
    }

    saveOrders(orders);
  },

  /**
   * Get available workers for an order (for AI matching)
   */
  async getAvailableWorkers(): Promise<WorkOrderParticipant[]> {
    await simulateLatency(300);
    return MOCK_WORKERS;
  },

  /**
   * Format cents to display price
   */
  formatPrice(cents: number): string {
    return `$${(cents / 100).toFixed(2)}`;
  },
};
