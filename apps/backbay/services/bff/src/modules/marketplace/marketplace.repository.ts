import { db } from "../../core/db";
import type {
  Attestation,
  Incident,
  IncidentStatus,
  IncidentVerdict,
  Offer,
  Task,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";

function toIso(value: Date): string {
  return value.toISOString();
}

function bigintToNumber(value: bigint): number {
  return Number(value);
}

const memoryOffers = new Map<string, Offer>();
const memoryTasks = new Map<string, Task>();
const memoryAttestations = new Map<string, Attestation[]>();
const memoryIncidents = new Map<string, Incident>();

export const marketplaceRepository = {
  async createOffer(params: { offer: Offer }): Promise<Offer> {
    if (!db) {
      memoryOffers.set(params.offer.offer_id, params.offer);
      return params.offer;
    }

    const created = await db.marketOffer.create({
      data: {
        offerId: params.offer.offer_id,
        owner: params.offer.owner,
        offerType: params.offer.offer_type,
        capabilitiesHash: params.offer.capabilities_hash ?? null,
        priceModel: params.offer.price_model,
        price: BigInt(params.offer.price),
        minStake: BigInt(params.offer.min_stake ?? 0),
        slaLatencySeconds: params.offer.sla_latency_seconds,
        maxRuntimeSeconds: params.offer.max_runtime_seconds ?? 3600,
        policyHashesAllowed: params.offer.policy_hashes_allowed ?? [],
        status: params.offer.status ?? "active",
      },
    });

    return {
      offer_id: created.offerId,
      owner: created.owner,
      offer_type: created.offerType,
      capabilities_hash: created.capabilitiesHash ?? undefined,
      price_model: created.priceModel,
      price: bigintToNumber(created.price),
      min_stake: bigintToNumber(created.minStake),
      sla_latency_seconds: created.slaLatencySeconds,
      max_runtime_seconds: created.maxRuntimeSeconds,
      policy_hashes_allowed: created.policyHashesAllowed,
      status: created.status,
      created_at: toIso(created.createdAt),
      updated_at: toIso(created.updatedAt),
    };
  },

  async listOffers(params: { offerType?: Offer["offer_type"] }): Promise<Offer[]> {
    if (!db) {
      return Array.from(memoryOffers.values())
        .filter((o) => (params.offerType ? o.offer_type === params.offerType : true))
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    }

    const rows = await db.marketOffer.findMany({
      where: { ...(params.offerType ? { offerType: params.offerType } : {}) },
      orderBy: { createdAt: "desc" },
    });

    return rows.map((row) => ({
      offer_id: row.offerId,
      owner: row.owner,
      offer_type: row.offerType,
      capabilities_hash: row.capabilitiesHash ?? undefined,
      price_model: row.priceModel,
      price: bigintToNumber(row.price),
      min_stake: bigintToNumber(row.minStake),
      sla_latency_seconds: row.slaLatencySeconds,
      max_runtime_seconds: row.maxRuntimeSeconds,
      policy_hashes_allowed: row.policyHashesAllowed,
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  async getOffer(offerId: string): Promise<Offer | null> {
    if (!db) return memoryOffers.get(offerId) ?? null;

    const row = await db.marketOffer.findUnique({ where: { offerId } });
    if (!row) return null;

    return {
      offer_id: row.offerId,
      owner: row.owner,
      offer_type: row.offerType,
      capabilities_hash: row.capabilitiesHash ?? undefined,
      price_model: row.priceModel,
      price: bigintToNumber(row.price),
      min_stake: bigintToNumber(row.minStake),
      sla_latency_seconds: row.slaLatencySeconds,
      max_runtime_seconds: row.maxRuntimeSeconds,
      policy_hashes_allowed: row.policyHashesAllowed,
      status: row.status,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async createTask(params: { task: Task }): Promise<Task> {
    if (!db) {
      memoryTasks.set(params.task.task_id, params.task);
      return params.task;
    }

    const created = await db.marketTask.create({
      data: {
        taskId: params.task.task_id,
        offerId: params.task.offer_id,
        requester: params.task.requester,
        manifestHash: params.task.manifest_hash,
        policyHash: params.task.policy_hash,
        bundleRequirementsHash: params.task.bundle_requirements_hash ?? null,
        deadlineTs: BigInt(params.task.deadline_ts),
        escrowAmount: BigInt(params.task.escrow_amount),
        verifierQuorum: params.task.verifier_quorum ?? 2,
        status: params.task.status ?? "open",
      },
    });

    return {
      task_id: created.taskId,
      offer_id: created.offerId,
      requester: created.requester,
      manifest_hash: created.manifestHash,
      policy_hash: created.policyHash,
      bundle_requirements_hash: created.bundleRequirementsHash ?? undefined,
      deadline_ts: bigintToNumber(created.deadlineTs),
      escrow_amount: bigintToNumber(created.escrowAmount),
      verifier_quorum: created.verifierQuorum,
      status: created.status,
      receipt_hash: created.receiptHash ?? undefined,
      bundle_uri: created.bundleUri ?? undefined,
      claimer: created.claimer ?? undefined,
      created_at: toIso(created.createdAt),
      updated_at: toIso(created.updatedAt),
    };
  },

  async getTask(taskId: string): Promise<Task | null> {
    if (!db) return memoryTasks.get(taskId) ?? null;

    const row = await db.marketTask.findUnique({ where: { taskId } });
    if (!row) return null;

    return {
      task_id: row.taskId,
      offer_id: row.offerId,
      requester: row.requester,
      manifest_hash: row.manifestHash,
      policy_hash: row.policyHash,
      bundle_requirements_hash: row.bundleRequirementsHash ?? undefined,
      deadline_ts: bigintToNumber(row.deadlineTs),
      escrow_amount: bigintToNumber(row.escrowAmount),
      verifier_quorum: row.verifierQuorum,
      status: row.status,
      receipt_hash: row.receiptHash ?? undefined,
      bundle_uri: row.bundleUri ?? undefined,
      claimer: row.claimer ?? undefined,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async updateTask(taskId: string, patch: Partial<Task>): Promise<Task | null> {
    if (!db) {
      const current = memoryTasks.get(taskId);
      if (!current) return null;
      const next: Task = {
        ...current,
        ...patch,
        task_id: current.task_id,
        offer_id: current.offer_id,
        requester: current.requester,
        manifest_hash: current.manifest_hash,
        policy_hash: current.policy_hash,
        updated_at: new Date().toISOString(),
      };
      memoryTasks.set(taskId, next);
      return next;
    }

    const updated = await db.marketTask.update({
      where: { taskId },
      data: {
        status: patch.status,
        claimer: patch.claimer ?? undefined,
        receiptHash: patch.receipt_hash ?? undefined,
        bundleUri: patch.bundle_uri ?? undefined,
      },
    });

    return {
      task_id: updated.taskId,
      offer_id: updated.offerId,
      requester: updated.requester,
      manifest_hash: updated.manifestHash,
      policy_hash: updated.policyHash,
      bundle_requirements_hash: updated.bundleRequirementsHash ?? undefined,
      deadline_ts: bigintToNumber(updated.deadlineTs),
      escrow_amount: bigintToNumber(updated.escrowAmount),
      verifier_quorum: updated.verifierQuorum,
      status: updated.status,
      receipt_hash: updated.receiptHash ?? undefined,
      bundle_uri: updated.bundleUri ?? undefined,
      claimer: updated.claimer ?? undefined,
      created_at: toIso(updated.createdAt),
      updated_at: toIso(updated.updatedAt),
    };
  },

  async listVerifierTasks(params: { status?: Task["status"] }): Promise<Task[]> {
    if (!db) {
      return Array.from(memoryTasks.values())
        .filter((t) => (params.status ? t.status === params.status : true))
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    }

    const rows = await db.marketTask.findMany({
      where: { ...(params.status ? { status: params.status } : {}) },
      orderBy: { createdAt: "desc" },
    });

    return rows.map((row) => ({
      task_id: row.taskId,
      offer_id: row.offerId,
      requester: row.requester,
      manifest_hash: row.manifestHash,
      policy_hash: row.policyHash,
      bundle_requirements_hash: row.bundleRequirementsHash ?? undefined,
      deadline_ts: bigintToNumber(row.deadlineTs),
      escrow_amount: bigintToNumber(row.escrowAmount),
      verifier_quorum: row.verifierQuorum,
      status: row.status,
      receipt_hash: row.receiptHash ?? undefined,
      bundle_uri: row.bundleUri ?? undefined,
      claimer: row.claimer ?? undefined,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  async addAttestation(params: { taskId: string; attestation: Attestation }): Promise<Attestation> {
    if (!db) {
      const list = memoryAttestations.get(params.taskId) ?? [];
      const without = list.filter(
        (a) =>
          a.receipt_id !== params.attestation.receipt_id ||
          a.verifier !== params.attestation.verifier
      );
      memoryAttestations.set(params.taskId, [...without, params.attestation]);
      return params.attestation;
    }

    const created = await db.marketAttestation.create({
      data: {
        taskId: params.taskId,
        receiptHash: params.attestation.receipt_id,
        verifier: params.attestation.verifier,
        verdict: params.attestation.verdict,
        proofPointer: params.attestation.proof_pointer ?? null,
        timestamp: new Date(params.attestation.timestamp * 1000),
      },
    });

    return {
      receipt_id: created.receiptHash,
      verifier: created.verifier,
      verdict: created.verdict,
      proof_pointer: created.proofPointer ?? undefined,
      timestamp: Math.floor(created.timestamp.getTime() / 1000),
    };
  },

  async countApprovals(taskId: string): Promise<{ approve: number; reject: number }> {
    if (!db) {
      const list = memoryAttestations.get(taskId) ?? [];
      const approve = list.filter((a) => a.verdict === "approve").length;
      const reject = list.filter((a) => a.verdict === "reject").length;
      return { approve, reject };
    }

    const rows = await db.marketAttestation.groupBy({
      by: ["verdict"],
      where: { taskId },
      _count: { _all: true },
    });

    const approve = rows.find((r) => r.verdict === "approve")?._count._all ?? 0;
    const reject = rows.find((r) => r.verdict === "reject")?._count._all ?? 0;
    return { approve, reject };
  },

  async createIncident(incident: Incident): Promise<Incident> {
    if (!db) {
      memoryIncidents.set(incident.incident_id, incident);
      return incident;
    }

    const created = await db.marketIncident.create({
      data: {
        incidentId: incident.incident_id,
        reporter: incident.reporter,
        severity: incident.severity,
        category: incident.category,
        policyHash: incident.policy_hash ?? null,
        bundleHash: incident.bundle_hash,
        bundleUri: incident.bundle_uri,
        bounty: BigInt(incident.bounty ?? 0),
        status: incident.status ?? "reported",
        envelope: incident.envelope as never,
      },
    });

    return {
      incident_id: created.incidentId,
      reporter: created.reporter,
      severity: created.severity,
      category: created.category,
      policy_hash: created.policyHash ?? undefined,
      bundle_hash: created.bundleHash,
      bundle_uri: created.bundleUri,
      bounty: bigintToNumber(created.bounty),
      status: created.status,
      envelope: created.envelope as never,
      created_at: toIso(created.createdAt),
      updated_at: toIso(created.updatedAt),
    };
  },

  async getIncident(incidentId: string): Promise<Incident | null> {
    if (!db) return memoryIncidents.get(incidentId) ?? null;

    const row = await db.marketIncident.findUnique({ where: { incidentId } });
    if (!row) return null;

    return {
      incident_id: row.incidentId,
      reporter: row.reporter,
      severity: row.severity,
      category: row.category,
      policy_hash: row.policyHash ?? undefined,
      bundle_hash: row.bundleHash,
      bundle_uri: row.bundleUri,
      bounty: bigintToNumber(row.bounty),
      status: row.status,
      envelope: row.envelope as never,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async addIncidentVerification(params: {
    incidentId: string;
    verifier?: string;
    verdict: IncidentVerdict;
    notes?: string;
  }): Promise<void> {
    if (!db) return;

    await db.marketIncidentVerification.create({
      data: {
        incidentId: params.incidentId,
        verifier: params.verifier ?? null,
        verdict: params.verdict,
        notes: params.notes ?? null,
      },
    });
  },

  async updateIncidentStatus(incidentId: string, status: IncidentStatus): Promise<Incident | null> {
    if (!db) {
      const incident = memoryIncidents.get(incidentId);
      if (!incident) return null;
      const updated: Incident = { ...incident, status, updated_at: new Date().toISOString() };
      memoryIncidents.set(incidentId, updated);
      return updated;
    }

    const updated = await db.marketIncident.update({ where: { incidentId }, data: { status } });
    return {
      incident_id: updated.incidentId,
      reporter: updated.reporter,
      severity: updated.severity,
      category: updated.category,
      policy_hash: updated.policyHash ?? undefined,
      bundle_hash: updated.bundleHash,
      bundle_uri: updated.bundleUri,
      bounty: bigintToNumber(updated.bounty),
      status: updated.status,
      envelope: updated.envelope as never,
      created_at: toIso(updated.createdAt),
      updated_at: toIso(updated.updatedAt),
    };
  },

  async addDecryptGrant(params: {
    incidentId: string;
    recipient: string;
    expiresAt: number;
  }): Promise<void> {
    if (!db) return;
    await db.marketDecryptGrant.create({
      data: {
        incidentId: params.incidentId,
        recipient: params.recipient,
        expiresAt: BigInt(params.expiresAt),
      },
    });
  },
};
