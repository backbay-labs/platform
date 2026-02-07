import { randomUUID } from "crypto";
import type { Identity } from "../../core/identity";
import { NotFoundError, ConflictError } from "../../core/errors";
import { liveService } from "../live/live.service";
import type {
  Attestation,
  Incident,
  Offer,
  Task,
  IncidentVerdict,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";
import { marketplaceRepository } from "./marketplace.repository";

function id(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export const marketplaceService = {
  async createOffer(
    identity: Identity,
    input: Omit<Offer, "offer_id" | "owner" | "status" | "created_at" | "updated_at">
  ): Promise<Offer> {
    const offer: Offer = {
      offer_id: id("OFF"),
      owner: identity.userId,
      offer_type: input.offer_type,
      capabilities_hash: input.capabilities_hash,
      price_model: input.price_model,
      price: input.price,
      min_stake: input.min_stake ?? 0,
      sla_latency_seconds: input.sla_latency_seconds,
      max_runtime_seconds: input.max_runtime_seconds ?? 3600,
      policy_hashes_allowed: input.policy_hashes_allowed ?? [],
      status: "active",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const created = await marketplaceRepository.createOffer({ offer });
    await liveService.ingest({
      event_id: `EVT-${created.offer_id}`,
      category: "MARKET",
      title: `OFFER CREATED: ${created.offer_id}.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "exchange", entity_type: "offer", entity_id: created.offer_id },
    });
    return created;
  },

  async listOffers(offerType?: Offer["offer_type"]): Promise<Offer[]> {
    return marketplaceRepository.listOffers({ offerType });
  },

  async getOffer(offerId: string): Promise<Offer> {
    const offer = await marketplaceRepository.getOffer(offerId);
    if (!offer) throw new NotFoundError("Offer", offerId);
    return offer;
  },

  async createTask(
    identity: Identity,
    input: Omit<Task, "task_id" | "requester" | "status" | "created_at" | "updated_at">
  ): Promise<Task> {
    const offer = await marketplaceRepository.getOffer(input.offer_id);
    if (!offer) throw new NotFoundError("Offer", input.offer_id);

    const task: Task = {
      task_id: id("TSK"),
      offer_id: input.offer_id,
      requester: identity.userId,
      manifest_hash: input.manifest_hash,
      policy_hash: input.policy_hash,
      bundle_requirements_hash: input.bundle_requirements_hash,
      deadline_ts: input.deadline_ts,
      escrow_amount: input.escrow_amount,
      verifier_quorum: input.verifier_quorum ?? 2,
      status: "open",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const created = await marketplaceRepository.createTask({ task });
    await liveService.ingest({
      event_id: `EVT-${created.task_id}`,
      category: "MARKET",
      title: `TASK CREATED: ${created.task_id}.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "ops", entity_type: "task", entity_id: created.task_id },
    });
    return created;
  },

  async getTask(taskId: string): Promise<Task> {
    const task = await marketplaceRepository.getTask(taskId);
    if (!task) throw new NotFoundError("Task", taskId);
    return task;
  },

  async claimTask(taskId: string, claimer: string): Promise<Task> {
    const task = await this.getTask(taskId);
    if (task.status !== "open") {
      throw new ConflictError(`Task ${taskId} is not claimable (status=${task.status})`);
    }

    const updated = await marketplaceRepository.updateTask(taskId, { status: "claimed", claimer });
    if (!updated) throw new NotFoundError("Task", taskId);

    await liveService.ingest({
      event_id: `EVT-${taskId}-claimed`,
      category: "MARKET",
      title: `TASK CLAIMED: ${taskId}.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "ops", entity_type: "task", entity_id: taskId },
    });

    return updated;
  },

  async completeTask(
    taskId: string,
    input: { receipt_hash: string; bundle_uri?: string }
  ): Promise<Task> {
    const task = await this.getTask(taskId);
    if (task.status !== "claimed" && task.status !== "running") {
      throw new ConflictError(`Task ${taskId} cannot be completed (status=${task.status})`);
    }

    const updated = await marketplaceRepository.updateTask(taskId, {
      status: "completed",
      receipt_hash: input.receipt_hash,
      bundle_uri: input.bundle_uri,
    });
    if (!updated) throw new NotFoundError("Task", taskId);

    await liveService.ingest({
      event_id: `EVT-${taskId}-completed`,
      category: "OPS",
      title: `TASK COMPLETED: ${taskId}.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "verify", entity_type: "receipt", entity_id: input.receipt_hash },
    });

    return updated;
  },

  async listVerifierTasks(status?: "open" | "claimed" | "completed"): Promise<Task[]> {
    const mapped =
      status === "open"
        ? "open"
        : status === "claimed"
          ? "claimed"
          : status === "completed"
            ? "completed"
            : undefined;
    return marketplaceRepository.listVerifierTasks({
      status: mapped as Task["status"] | undefined,
    });
  },

  async attestTask(
    taskId: string,
    input: { verdict: Attestation["verdict"]; signature: string; proof_pointer?: string },
    verifier: string
  ): Promise<Attestation> {
    const task = await this.getTask(taskId);
    if (task.status !== "completed" && task.status !== "verified") {
      throw new ConflictError(`Task ${taskId} is not attestable (status=${task.status})`);
    }
    if (!task.receipt_hash) {
      throw new ConflictError(`Task ${taskId} missing receipt_hash`);
    }

    const attestation: Attestation = {
      receipt_id: task.receipt_hash,
      verifier,
      verdict: input.verdict,
      proof_pointer: input.proof_pointer,
      timestamp: Math.floor(Date.now() / 1000),
    };

    const created = await marketplaceRepository.addAttestation({ taskId, attestation });

    const counts = await marketplaceRepository.countApprovals(taskId);
    const quorum = task.verifier_quorum ?? 2;
    if (counts.approve >= quorum && counts.reject === 0) {
      await marketplaceRepository.updateTask(taskId, { status: "verified" });
      await liveService.ingest({
        event_id: `EVT-${taskId}-verified`,
        category: "VERIFY",
        title: `TASK VERIFIED: ${taskId}.`,
        severity: "info",
        timestamp: new Date().toISOString(),
        ref: { app: "verify", entity_type: "receipt", entity_id: task.receipt_hash },
      });
    }

    return created;
  },

  async reportIncident(
    identity: Identity,
    input: Omit<Incident, "incident_id" | "reporter" | "status" | "created_at" | "updated_at">
  ): Promise<Incident> {
    const incident: Incident = {
      incident_id: id("INC"),
      reporter: identity.userId,
      severity: input.severity,
      category: input.category,
      policy_hash: input.policy_hash,
      bundle_hash: input.bundle_hash,
      bundle_uri: input.bundle_uri,
      bounty: input.bounty ?? 0,
      status: "reported",
      envelope: input.envelope,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const created = await marketplaceRepository.createIncident(incident);
    await liveService.ingest({
      event_id: `EVT-${created.incident_id}`,
      category: "SECURITY",
      title: `INCIDENT REPORTED: ${created.incident_id}.`,
      severity: created.severity === "critical" ? "critical" : "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "verify", entity_type: "incident", entity_id: created.incident_id },
    });
    return created;
  },

  async getIncident(incidentId: string): Promise<Incident> {
    const incident = await marketplaceRepository.getIncident(incidentId);
    if (!incident) throw new NotFoundError("Incident", incidentId);
    return incident;
  },

  async verifyIncident(
    incidentId: string,
    input: { verdict: IncidentVerdict; notes?: string },
    verifier?: string
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    await marketplaceRepository.addIncidentVerification({
      incidentId,
      verifier,
      verdict: input.verdict,
      notes: input.notes,
    });

    const nextStatus = input.verdict === "confirm" ? "verified" : "resolved";
    const updated = await marketplaceRepository.updateIncidentStatus(incidentId, nextStatus);
    return updated ?? incident;
  },

  async grantDecrypt(
    incidentId: string,
    input: { recipient: string; expires_at: number }
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    await marketplaceRepository.addDecryptGrant({
      incidentId,
      recipient: input.recipient,
      expiresAt: input.expires_at,
    });
    return incident;
  },
};

// =============================================================================
// Atlas Compute & Signal Marketplace Service
// =============================================================================

interface ComputeProvider {
  provider_id: string;
  name: string;
  description?: string;
  agent_types: string[];
  price_per_hour: number;
  quality_score: number;
  latency_ms: number;
  status: "available" | "busy" | "offline";
  capacity: { total: number; available: number };
  created_at: string;
}

interface SignalFeed {
  feed_id: string;
  name: string;
  description?: string;
  signal_type: "sentiment" | "technical" | "fundamental" | "composite";
  instruments: string[];
  price_per_month: number;
  publisher_id: string;
  publisher_name: string;
  subscribers: number;
  accuracy_30d?: number;
  created_at: string;
}

interface Subscription {
  subscription_id: string;
  user_id: string;
  feed_id: string;
  status: "active" | "paused" | "cancelled";
  started_at: string;
  expires_at?: string;
}

interface UsageRecord {
  record_id: string;
  user_id: string;
  resource_type: "compute" | "signal" | "data";
  resource_id: string;
  quantity: number;
  unit: string;
  cost: number;
  timestamp: string;
}

// Mock data for compute providers
const MOCK_COMPUTE_PROVIDERS: ComputeProvider[] = [
  {
    provider_id: "FAB-042",
    name: "Fab Alpha Cluster",
    description: "High-performance sentiment analysis agents",
    agent_types: ["AGT-SENT", "AGT-NEWS", "AGT-SOCIAL"],
    price_per_hour: 12,
    quality_score: 4.5,
    latency_ms: 45,
    status: "available",
    capacity: { total: 100, available: 67 },
    created_at: "2025-01-15T00:00:00Z",
  },
  {
    provider_id: "FAB-073",
    name: "Fab Beta Grid",
    description: "Technical analysis and pattern recognition",
    agent_types: ["AGT-TECH", "AGT-PATTERN", "AGT-MOMENTUM"],
    price_per_hour: 18,
    quality_score: 4.8,
    latency_ms: 32,
    status: "available",
    capacity: { total: 50, available: 23 },
    created_at: "2025-02-20T00:00:00Z",
  },
  {
    provider_id: "FAB-091",
    name: "Fab Gamma Core",
    description: "Fundamental analysis and valuation models",
    agent_types: ["AGT-FUND", "AGT-VALUE", "AGT-MACRO"],
    price_per_hour: 25,
    quality_score: 4.2,
    latency_ms: 120,
    status: "busy",
    capacity: { total: 30, available: 2 },
    created_at: "2025-03-10T00:00:00Z",
  },
];

// Mock data for signal feeds
const MOCK_SIGNAL_FEEDS: SignalFeed[] = [
  {
    feed_id: "SIG-SENT-001",
    name: "Crypto Sentiment Alpha",
    description: "Real-time sentiment signals for major cryptocurrencies",
    signal_type: "sentiment",
    instruments: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "AVAXUSDT"],
    price_per_month: 99,
    publisher_id: "PUB-001",
    publisher_name: "AlphaLabs",
    subscribers: 342,
    accuracy_30d: 67.3,
    created_at: "2024-11-01T00:00:00Z",
  },
  {
    feed_id: "SIG-TECH-001",
    name: "Multi-Timeframe Momentum",
    description: "Technical momentum signals across 4H/1D/1W timeframes",
    signal_type: "technical",
    instruments: ["BTCUSDT", "ETHUSDT", "BNBUSDT"],
    price_per_month: 149,
    publisher_id: "PUB-002",
    publisher_name: "QuantEdge",
    subscribers: 218,
    accuracy_30d: 71.8,
    created_at: "2024-12-15T00:00:00Z",
  },
  {
    feed_id: "SIG-COMP-001",
    name: "Composite Edge",
    description: "Combined sentiment + technical + on-chain signals",
    signal_type: "composite",
    instruments: ["BTCUSDT", "ETHUSDT"],
    price_per_month: 299,
    publisher_id: "PUB-003",
    publisher_name: "DeepSignal",
    subscribers: 89,
    accuracy_30d: 74.2,
    created_at: "2025-01-05T00:00:00Z",
  },
];

interface PublishedSignal {
  signal_id: string;
  feed_id: string;
  publisher_id: string;
  signal_type: SignalFeed["signal_type"];
  instrument: string;
  direction: "bullish" | "bearish" | "neutral";
  confidence: number;
  price_target?: number;
  stop_loss?: number;
  reasoning?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  expires_at?: string;
}

// In-memory stores
const subscriptions: Map<string, Subscription> = new Map();
const usageRecords: Map<string, UsageRecord[]> = new Map();
const publishedSignals: Map<string, PublishedSignal> = new Map();
const userSignalFeeds: Map<string, SignalFeed[]> = new Map();

export const atlasMarketplaceService = {
  // =========================================================================
  // Compute Providers
  // =========================================================================
  async listComputeProviders(query: {
    agent_type?: string;
    status?: ComputeProvider["status"];
    max_price?: number;
  }): Promise<ComputeProvider[]> {
    let providers = [...MOCK_COMPUTE_PROVIDERS];

    if (query.agent_type) {
      providers = providers.filter((p) => p.agent_types.includes(query.agent_type!));
    }
    if (query.status) {
      providers = providers.filter((p) => p.status === query.status);
    }
    if (query.max_price !== undefined) {
      providers = providers.filter((p) => p.price_per_hour <= query.max_price!);
    }

    return providers;
  },

  async getComputeProvider(providerId: string): Promise<ComputeProvider> {
    const provider = MOCK_COMPUTE_PROVIDERS.find((p) => p.provider_id === providerId);
    if (!provider) throw new NotFoundError("ComputeProvider", providerId);
    return provider;
  },

  // =========================================================================
  // Signal Feeds
  // =========================================================================
  async listSignalFeeds(query: {
    signal_type?: SignalFeed["signal_type"];
    instrument?: string;
    max_price?: number;
  }): Promise<SignalFeed[]> {
    let feeds = [...MOCK_SIGNAL_FEEDS];

    if (query.signal_type) {
      feeds = feeds.filter((f) => f.signal_type === query.signal_type);
    }
    if (query.instrument) {
      feeds = feeds.filter((f) => f.instruments.includes(query.instrument!));
    }
    if (query.max_price !== undefined) {
      feeds = feeds.filter((f) => f.price_per_month <= query.max_price!);
    }

    return feeds;
  },

  async getSignalFeed(feedId: string): Promise<SignalFeed> {
    const feed = MOCK_SIGNAL_FEEDS.find((f) => f.feed_id === feedId);
    if (!feed) throw new NotFoundError("SignalFeed", feedId);
    return feed;
  },

  async subscribeToFeed(
    identity: Identity,
    input: { feed_id: string; auto_renew?: boolean }
  ): Promise<Subscription> {
    const feed = await this.getSignalFeed(input.feed_id);

    const subscription: Subscription = {
      subscription_id: id("SUB"),
      user_id: identity.userId,
      feed_id: input.feed_id,
      status: "active",
      started_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };

    subscriptions.set(subscription.subscription_id, subscription);

    await liveService.ingest({
      event_id: `EVT-${subscription.subscription_id}`,
      category: "MARKET",
      title: `SUBSCRIBED: ${feed.name}`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "atlas", entity_type: "subscription", entity_id: subscription.subscription_id },
    });

    return subscription;
  },

  async listSubscriptions(identity: Identity): Promise<Subscription[]> {
    return Array.from(subscriptions.values()).filter(
      (s) => s.user_id === identity.userId && s.status !== "cancelled"
    );
  },

  async cancelSubscription(identity: Identity, subscriptionId: string): Promise<Subscription> {
    const subscription = subscriptions.get(subscriptionId);
    if (!subscription) throw new NotFoundError("Subscription", subscriptionId);
    if (subscription.user_id !== identity.userId) {
      throw new ConflictError("Cannot cancel subscription owned by another user");
    }

    subscription.status = "cancelled";
    subscriptions.set(subscriptionId, subscription);
    return subscription;
  },

  // =========================================================================
  // Billing
  // =========================================================================
  async getBillingBreakdown(
    identity: Identity,
    query: { period?: "hourly" | "daily" | "monthly"; start_date?: string; end_date?: string }
  ): Promise<{
    period: string;
    start_date: string;
    end_date: string;
    compute_cost: number;
    signal_cost: number;
    data_cost: number;
    total_cost: number;
    usage_records: UsageRecord[];
  }> {
    const userRecords = usageRecords.get(identity.userId) || [];

    // Calculate totals
    let computeCost = 0;
    let signalCost = 0;
    let dataCost = 0;

    for (const record of userRecords) {
      switch (record.resource_type) {
        case "compute":
          computeCost += record.cost;
          break;
        case "signal":
          signalCost += record.cost;
          break;
        case "data":
          dataCost += record.cost;
          break;
      }
    }

    const now = new Date();
    const startDate =
      query.start_date || new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const endDate = query.end_date || now.toISOString();

    return {
      period: query.period || "monthly",
      start_date: startDate,
      end_date: endDate,
      compute_cost: computeCost,
      signal_cost: signalCost,
      data_cost: dataCost,
      total_cost: computeCost + signalCost + dataCost,
      usage_records: userRecords,
    };
  },

  async recordUsage(
    identity: Identity,
    input: {
      resource_type: "compute" | "signal" | "data";
      resource_id: string;
      quantity: number;
      unit: string;
    }
  ): Promise<UsageRecord> {
    // Calculate cost based on resource type
    let cost = 0;
    if (input.resource_type === "compute") {
      const provider = MOCK_COMPUTE_PROVIDERS.find((p) => p.provider_id === input.resource_id);
      cost = provider ? provider.price_per_hour * input.quantity : input.quantity * 10;
    } else if (input.resource_type === "signal") {
      const feed = MOCK_SIGNAL_FEEDS.find((f) => f.feed_id === input.resource_id);
      cost = feed ? (feed.price_per_month / 720) * input.quantity : input.quantity * 0.1;
    } else {
      cost = input.quantity * 0.01;
    }

    const record: UsageRecord = {
      record_id: id("USG"),
      user_id: identity.userId,
      resource_type: input.resource_type,
      resource_id: input.resource_id,
      quantity: input.quantity,
      unit: input.unit,
      cost,
      timestamp: new Date().toISOString(),
    };

    const userRecords = usageRecords.get(identity.userId) || [];
    userRecords.push(record);
    usageRecords.set(identity.userId, userRecords);

    return record;
  },

  // =========================================================================
  // Signal Publication
  // =========================================================================
  async createSignalFeed(
    identity: Identity,
    input: {
      name: string;
      description?: string;
      signal_type: SignalFeed["signal_type"];
      instruments: string[];
      price_per_month: number;
    }
  ): Promise<SignalFeed> {
    const feed: SignalFeed = {
      feed_id: id("SIG"),
      name: input.name,
      description: input.description,
      signal_type: input.signal_type,
      instruments: input.instruments,
      price_per_month: input.price_per_month,
      publisher_id: identity.userId,
      publisher_name: `Publisher ${identity.userId.slice(0, 8)}`,
      subscribers: 0,
      created_at: new Date().toISOString(),
    };

    // Add to user's feeds
    const userFeeds = userSignalFeeds.get(identity.userId) || [];
    userFeeds.push(feed);
    userSignalFeeds.set(identity.userId, userFeeds);

    // Also add to global mock feeds so others can see it
    MOCK_SIGNAL_FEEDS.push(feed);

    await liveService.ingest({
      event_id: `EVT-${feed.feed_id}`,
      category: "MARKET",
      title: `SIGNAL FEED CREATED: ${feed.name}`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "atlas", entity_type: "signal_feed", entity_id: feed.feed_id },
    });

    return feed;
  },

  async publishSignal(
    identity: Identity,
    input: {
      feed_id: string;
      instrument: string;
      direction: "bullish" | "bearish" | "neutral";
      confidence: number;
      price_target?: number;
      stop_loss?: number;
      reasoning?: string;
      metadata?: Record<string, unknown>;
      expires_in_minutes?: number;
    }
  ): Promise<PublishedSignal> {
    // Verify user owns the feed
    const feed = MOCK_SIGNAL_FEEDS.find((f) => f.feed_id === input.feed_id);
    if (!feed) throw new NotFoundError("SignalFeed", input.feed_id);
    if (feed.publisher_id !== identity.userId) {
      throw new ConflictError("Cannot publish to a feed you don't own");
    }

    const now = new Date();
    const expiresAt = input.expires_in_minutes
      ? new Date(now.getTime() + input.expires_in_minutes * 60 * 1000).toISOString()
      : undefined;

    const signal: PublishedSignal = {
      signal_id: id("PSG"),
      feed_id: input.feed_id,
      publisher_id: identity.userId,
      signal_type: feed.signal_type,
      instrument: input.instrument,
      direction: input.direction,
      confidence: input.confidence,
      price_target: input.price_target,
      stop_loss: input.stop_loss,
      reasoning: input.reasoning,
      metadata: input.metadata,
      created_at: now.toISOString(),
      expires_at: expiresAt,
    };

    publishedSignals.set(signal.signal_id, signal);

    await liveService.ingest({
      event_id: `EVT-${signal.signal_id}`,
      category: "MARKET",
      title: `SIGNAL: ${input.direction.toUpperCase()} ${input.instrument} (${(input.confidence * 100).toFixed(0)}%)`,
      severity: input.confidence > 0.8 ? "info" : "debug",
      timestamp: now.toISOString(),
      ref: { app: "atlas", entity_type: "signal", entity_id: signal.signal_id },
    });

    return signal;
  },

  async listPublishedSignals(
    identity: Identity,
    query: {
      feed_id?: string;
      instrument?: string;
      direction?: "bullish" | "bearish" | "neutral";
      limit?: number;
    }
  ): Promise<PublishedSignal[]> {
    let signals = Array.from(publishedSignals.values());

    if (query.feed_id) {
      signals = signals.filter((s) => s.feed_id === query.feed_id);
    }
    if (query.instrument) {
      signals = signals.filter((s) => s.instrument === query.instrument);
    }
    if (query.direction) {
      signals = signals.filter((s) => s.direction === query.direction);
    }

    // Sort by created_at descending
    signals.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    // Apply limit
    const limit = query.limit || 50;
    return signals.slice(0, limit);
  },

  async getPublishedSignal(signalId: string): Promise<PublishedSignal> {
    const signal = publishedSignals.get(signalId);
    if (!signal) throw new NotFoundError("PublishedSignal", signalId);
    return signal;
  },
};
