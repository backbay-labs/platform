import type {
  Dispute,
  Receipt,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";
import { randomUUID } from "crypto";
import path from "node:path";
import { env } from "../../lib/env";
import { resolveCyntraRunsDir } from "../../lib/paths";
import { ConflictError, NotFoundError } from "../../core/errors";
import { liveService } from "../live/live.service";
import { verifyRepository } from "./verify.repository";

const stubReceipts: Receipt[] = [
  {
    id: "RCP-8a3f",
    job_id: "JOB-4a2f",
    node_id: "FAB-FORGE-042",
    status: "passed",
    created_at: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    hashes: {
      input: "sha256:a3f8c2e1d4b5a6c7e8f9...",
      output: "sha256:7b4d9e2f1a3c5b8d6e...",
      proof: "sha256:1c5a8b3e2d4f7a9c0b...",
    },
    policies: [
      { policy_id: "POL-CLEANROOM-v2", verified: true },
      { policy_id: "POL-DETERMINISTIC-v1", verified: true },
    ],
    gates: [
      { gate_name: "pytest", result: "pass", score: "42/42", threshold: "100%" },
      { gate_name: "mypy", result: "pass", score: "0 errors", threshold: "0" },
      { gate_name: "realism-critic", result: "pass", score: 0.847, threshold: 0.75 },
    ],
    anchors: [
      {
        provider: "ipfs",
        uri: "ipfs://Qm...8a3f",
        anchored_at: new Date(Date.now() - 1000 * 60 * 1).toISOString(),
      },
    ],
  },
  {
    id: "RCP-7b2e",
    job_id: "JOB-7c1e",
    node_id: "VER-ANCHOR-007",
    status: "failed",
    created_at: new Date(Date.now() - 1000 * 60 * 4).toISOString(),
    hashes: {
      input: "sha256:b4c9d3e2f5a6b7c8d9...",
      output: "sha256:8c5e0f3a2b4d6c8e1a...",
      proof: "sha256:2d6b9c4e3f5a7b0c1d...",
    },
    policies: [
      { policy_id: "POL-CLEANROOM-v2", verified: true },
      { policy_id: "POL-DETERMINISTIC-v1", verified: false },
    ],
    gates: [
      { gate_name: "pytest", result: "pass", score: "38/42", threshold: "100%" },
      { gate_name: "mypy", result: "fail", score: "3 errors", threshold: "0" },
      { gate_name: "realism-critic", result: "pass", score: 0.812, threshold: 0.75 },
    ],
    anchors: [],
  },
];

const stubDisputes: Dispute[] = [
  {
    id: "DSP-042",
    receipt_id: "RCP-7b2e",
    status: "pending",
    opened_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    reason: "Gate failure contested - mypy errors appear to be false positives",
  },
];

export const verifyService = {
  async listReceipts(params: {
    status?: Receipt["status"];
    node_id?: string;
    job_id?: string;
    limit?: number;
  }): Promise<Receipt[]> {
    const limit = params.limit ?? 100;
    const receipts = await verifyRepository.listReceipts({
      status: params.status,
      nodeId: params.node_id,
      jobId: params.job_id,
      limit,
    });
    return receipts.length > 0 ? receipts : stubReceipts;
  },

  async getReceipt(id: string): Promise<Receipt | null> {
    const receipt = await verifyRepository.getReceipt(id);
    if (receipt) return receipt;
    return stubReceipts.find((r) => r.id === id) ?? null;
  },

  async ingestReceipt(
    input: Receipt & {
      receipt_hash?: string;
      bundle_uri?: string;
      ipfs_cid?: string;
      eas_uid?: string;
      canonical?: unknown;
    }
  ): Promise<Receipt> {
    const receipt = await verifyRepository.upsertReceipt(input);
    await liveService.ingest({
      event_id: `EVT-${receipt.id}`,
      category: "VERIFY",
      title: `RECEIPT PUBLISHED: ${receipt.id}.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "verify", entity_type: "receipt", entity_id: receipt.id },
    });
    return receipt;
  },

  async publishReceipt(receiptId: string): Promise<{
    cid: string;
    attestationUid: string;
    explorerUrl?: string;
    ipfsGatewayUrl?: string;
  }> {
    const record = await verifyRepository.getReceiptRecord(receiptId);
    if (!record) throw new NotFoundError("Receipt", receiptId);

    const canonical = record.canonical;
    if (!canonical || typeof canonical !== "object") {
      throw new ConflictError("Receipt is missing canonical payload (cannot publish)");
    }

    const run =
      (canonical as Record<string, unknown>).run &&
      typeof (canonical as Record<string, unknown>).run === "object"
        ? ((canonical as Record<string, unknown>).run as Record<string, unknown>)
        : null;
    const runId = run && typeof run.id === "string" ? run.id : record.id;
    if (!runId) throw new ConflictError("Unable to resolve run id for receipt publish");

    const runDir = path.join(resolveCyntraRunsDir(), runId);

    const response = await fetch(`${env.MEMBRANE_URL}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ runDir }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new ConflictError("Membrane publish failed", { status: response.status, body: text });
    }

    const payload = (await response.json()) as {
      cid: string;
      attestationUid: string;
      explorerUrl?: string;
      ipfsGatewayUrl?: string;
    };

    const anchoredAt = new Date().toISOString();
    const anchors = [
      ...record.anchors,
      { provider: "ipfs" as const, uri: `ipfs://${payload.cid}`, anchored_at: anchoredAt },
    ];

    await verifyRepository.updateReceiptMeta(receiptId, {
      ipfs_cid: payload.cid,
      eas_uid: payload.attestationUid,
      anchors,
    });

    await liveService.ingest(
      {
        event_id: `EVT-${receiptId}-anchored`,
        category: "VERIFY",
        title: `RECEIPT ANCHORED: ${receiptId}.`,
        severity: "info",
        timestamp: anchoredAt,
        ref: { app: "verify", entity_type: "receipt", entity_id: receiptId },
      },
      { ipfs_cid: payload.cid, eas_uid: payload.attestationUid }
    );

    return payload;
  },

  async attestReceipt(
    receiptId: string,
    cid?: string
  ): Promise<{ attestationUid: string; signature: string; explorerUrl?: string }> {
    const record = await verifyRepository.getReceiptRecord(receiptId);
    if (!record) throw new NotFoundError("Receipt", receiptId);
    const canonical = record.canonical;
    if (!canonical || typeof canonical !== "object") {
      throw new ConflictError("Receipt is missing canonical payload (cannot attest)");
    }

    const resolvedCid = cid ?? record.ipfs_cid;
    if (!resolvedCid) {
      throw new ConflictError("Missing CID (provide cid or publish first)");
    }

    const response = await fetch(`${env.MEMBRANE_URL}/attest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receipt: canonical, cid: resolvedCid }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new ConflictError("Membrane attest failed", { status: response.status, body: text });
    }

    const payload = (await response.json()) as {
      attestationUid: string;
      signature: string;
      explorerUrl?: string;
    };

    await verifyRepository.updateReceiptMeta(receiptId, {
      ipfs_cid: record.ipfs_cid ?? resolvedCid,
      eas_uid: payload.attestationUid,
    });

    await liveService.ingest(
      {
        event_id: `EVT-${receiptId}-attested`,
        category: "VERIFY",
        title: `RECEIPT ATTESTED: ${receiptId}.`,
        severity: "info",
        timestamp: new Date().toISOString(),
        ref: { app: "verify", entity_type: "receipt", entity_id: receiptId },
      },
      { eas_uid: payload.attestationUid }
    );

    return payload;
  },

  async listDisputes(limit = 100): Promise<Dispute[]> {
    const disputes = await verifyRepository.listDisputes(limit);
    return disputes.length > 0 ? disputes : stubDisputes;
  },

  async createDispute(params: {
    receipt_id: string;
    reason: string;
    id?: string;
  }): Promise<Dispute> {
    const id = params.id ?? `DSP-${randomUUID().slice(0, 6)}`;
    const dispute = await verifyRepository.createDispute({
      id,
      receiptId: params.receipt_id,
      reason: params.reason,
    });
    await liveService.ingest({
      event_id: `EVT-${dispute.id}`,
      category: "VERIFY",
      title: `DISPUTE OPENED: ${dispute.id}.`,
      severity: "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "verify", entity_type: "dispute", entity_id: dispute.id },
    });
    return dispute;
  },
};
