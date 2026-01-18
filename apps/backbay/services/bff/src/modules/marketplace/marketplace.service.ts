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
} from "@backbay/contract";
import { marketplaceRepository } from "./marketplace.repository";

function id(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export const marketplaceService = {
  async createOffer(identity: Identity, input: Omit<Offer, "offer_id" | "owner" | "status" | "created_at" | "updated_at">): Promise<Offer> {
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

  async createTask(identity: Identity, input: Omit<Task, "task_id" | "requester" | "status" | "created_at" | "updated_at">): Promise<Task> {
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

  async completeTask(taskId: string, input: { receipt_hash: string; bundle_uri?: string }): Promise<Task> {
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
      status === "open" ? "open" : status === "claimed" ? "claimed" : status === "completed" ? "completed" : undefined;
    return marketplaceRepository.listVerifierTasks({ status: mapped as Task["status"] | undefined });
  },

  async attestTask(taskId: string, input: { verdict: Attestation["verdict"]; signature: string; proof_pointer?: string }, verifier: string): Promise<Attestation> {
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

  async reportIncident(identity: Identity, input: Omit<Incident, "incident_id" | "reporter" | "status" | "created_at" | "updated_at">): Promise<Incident> {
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

  async grantDecrypt(incidentId: string, input: { recipient: string; expires_at: number }): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    await marketplaceRepository.addDecryptGrant({
      incidentId,
      recipient: input.recipient,
      expiresAt: input.expires_at,
    });
    return incident;
  },
};
