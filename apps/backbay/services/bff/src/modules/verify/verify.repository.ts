import { db } from "../../core/db";
import type {
  Dispute,
  Receipt,
  ReceiptStatus,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";

function iso(value: Date): string {
  return value.toISOString();
}

type ReceiptRecord = Receipt & {
  receipt_hash?: string;
  bundle_uri?: string;
  ipfs_cid?: string;
  eas_uid?: string;
  canonical?: unknown;
};

const memoryReceipts = new Map<string, ReceiptRecord>();
const memoryDisputes = new Map<string, Dispute>();

export const verifyRepository = {
  async listReceipts(params: {
    status?: ReceiptStatus;
    nodeId?: string;
    jobId?: string;
    limit: number;
  }): Promise<Receipt[]> {
    if (!db) {
      return Array.from(memoryReceipts.values())
        .filter((r) => (params.status ? r.status === params.status : true))
        .filter((r) => (params.nodeId ? r.node_id === params.nodeId : true))
        .filter((r) => (params.jobId ? r.job_id === params.jobId : true))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, params.limit)
        .map(({ receipt_hash, bundle_uri, ipfs_cid, eas_uid, canonical, ...rest }) => rest);
    }

    const rows = await db.receipt.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.nodeId ? { nodeId: params.nodeId } : {}),
        ...(params.jobId ? { jobId: params.jobId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: params.limit,
    });

    return rows.map((r) => ({
      id: r.id,
      job_id: r.jobId,
      node_id: r.nodeId,
      status: r.status,
      created_at: iso(r.createdAt),
      hashes: r.hashes as unknown as Receipt["hashes"],
      policies: r.policies as unknown as Receipt["policies"],
      gates: r.gates as unknown as Receipt["gates"],
      anchors: r.anchors as unknown as Receipt["anchors"],
    }));
  },

  async getReceipt(id: string): Promise<Receipt | null> {
    if (!db) {
      const record = memoryReceipts.get(id);
      if (!record) return null;
      const { receipt_hash, bundle_uri, ipfs_cid, eas_uid, canonical, ...rest } = record;
      return rest;
    }

    const r = await db.receipt.findUnique({ where: { id } });
    if (!r) return null;

    return {
      id: r.id,
      job_id: r.jobId,
      node_id: r.nodeId,
      status: r.status,
      created_at: iso(r.createdAt),
      hashes: r.hashes as unknown as Receipt["hashes"],
      policies: r.policies as unknown as Receipt["policies"],
      gates: r.gates as unknown as Receipt["gates"],
      anchors: r.anchors as unknown as Receipt["anchors"],
    };
  },

  async getReceiptRecord(id: string): Promise<ReceiptRecord | null> {
    if (!db) return memoryReceipts.get(id) ?? null;

    const r = await db.receipt.findUnique({ where: { id } });
    if (!r) return null;

    return {
      id: r.id,
      job_id: r.jobId,
      node_id: r.nodeId,
      status: r.status,
      created_at: iso(r.createdAt),
      hashes: r.hashes as unknown as Receipt["hashes"],
      policies: r.policies as unknown as Receipt["policies"],
      gates: r.gates as unknown as Receipt["gates"],
      anchors: r.anchors as unknown as Receipt["anchors"],
      receipt_hash: r.receiptHash ?? undefined,
      bundle_uri: r.bundleUri ?? undefined,
      ipfs_cid: r.ipfsCid ?? undefined,
      eas_uid: r.easUid ?? undefined,
      canonical: r.canonical as unknown,
    };
  },

  async upsertReceipt(receipt: ReceiptRecord): Promise<Receipt> {
    if (!db) {
      memoryReceipts.set(receipt.id, receipt);
      const { receipt_hash, bundle_uri, ipfs_cid, eas_uid, canonical, ...rest } = receipt;
      return rest;
    }

    await db.receipt.upsert({
      where: { id: receipt.id },
      create: {
        id: receipt.id,
        jobId: receipt.job_id,
        nodeId: receipt.node_id,
        status: receipt.status,
        createdAt: new Date(receipt.created_at),
        hashes: receipt.hashes as never,
        policies: receipt.policies as never,
        gates: receipt.gates as never,
        anchors: receipt.anchors as never,
        receiptHash: receipt.receipt_hash ?? null,
        bundleUri: receipt.bundle_uri ?? null,
        ipfsCid: receipt.ipfs_cid ?? null,
        easUid: receipt.eas_uid ?? null,
        canonical: receipt.canonical as never,
      },
      update: {
        jobId: receipt.job_id,
        nodeId: receipt.node_id,
        status: receipt.status,
        createdAt: new Date(receipt.created_at),
        hashes: receipt.hashes as never,
        policies: receipt.policies as never,
        gates: receipt.gates as never,
        anchors: receipt.anchors as never,
        receiptHash: receipt.receipt_hash ?? null,
        bundleUri: receipt.bundle_uri ?? null,
        ipfsCid: receipt.ipfs_cid ?? null,
        easUid: receipt.eas_uid ?? null,
        canonical: receipt.canonical as never,
      },
    });

    const updated = await this.getReceipt(receipt.id);
    return updated ?? receipt;
  },

  async updateReceiptMeta(
    id: string,
    patch: Partial<
      Pick<
        ReceiptRecord,
        "anchors" | "receipt_hash" | "bundle_uri" | "ipfs_cid" | "eas_uid" | "canonical"
      >
    >
  ): Promise<ReceiptRecord | null> {
    if (!db) {
      const current = memoryReceipts.get(id);
      if (!current) return null;
      const next: ReceiptRecord = { ...current, ...patch };
      memoryReceipts.set(id, next);
      return next;
    }

    await db.receipt.update({
      where: { id },
      data: {
        anchors: patch.anchors as never,
        receiptHash: patch.receipt_hash ?? undefined,
        bundleUri: patch.bundle_uri ?? undefined,
        ipfsCid: patch.ipfs_cid ?? undefined,
        easUid: patch.eas_uid ?? undefined,
        canonical: patch.canonical as never,
      },
    });

    return this.getReceiptRecord(id);
  },

  async listDisputes(limit: number): Promise<Dispute[]> {
    if (!db) {
      return Array.from(memoryDisputes.values())
        .sort((a, b) => new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime())
        .slice(0, limit);
    }

    const rows = await db.dispute.findMany({
      orderBy: { openedAt: "desc" },
      take: limit,
    });

    return rows.map((d) => ({
      id: d.id,
      receipt_id: d.receiptId,
      status: d.status,
      opened_at: d.openedAt.toISOString(),
      reason: d.reason,
    }));
  },

  async createDispute(params: { id: string; receiptId: string; reason: string }): Promise<Dispute> {
    if (!db) {
      const created: Dispute = {
        id: params.id,
        receipt_id: params.receiptId,
        status: "pending",
        opened_at: new Date().toISOString(),
        reason: params.reason,
      };
      memoryDisputes.set(created.id, created);
      return created;
    }

    const created = await db.dispute.create({
      data: {
        id: params.id,
        receiptId: params.receiptId,
        status: "pending",
        openedAt: new Date(),
        reason: params.reason,
      },
    });

    return {
      id: created.id,
      receipt_id: created.receiptId,
      status: created.status,
      opened_at: created.openedAt.toISOString(),
      reason: created.reason,
    };
  },
};
