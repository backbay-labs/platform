import type {
  Job,
  OpsStats,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";
import { randomUUID } from "crypto";
import { NotFoundError } from "../../core/errors";
import { canonicalize, sha256Hex } from "../../core/canonical";
import {
  isKernelConfigured,
  kernelCreateIssue,
  kernelDispatchIssue,
  kernelGetRunEvents,
  kernelGetRunReceipt,
  kernelGetRunStatus,
  type KernelDispatchRequest,
} from "../../core/kernel";
import { logger } from "../../core/logger";
import { liveService } from "../live/live.service";
import { verifyService } from "../verify/verify.service";
import { opsRepository } from "./ops.repository";

const stubJobs: Job[] = [
  {
    id: "JOB-4a2f",
    type: "render",
    status: "running",
    progress: 62,
    node_id: "FAB-FORGE-042",
    cost_estimate: 24,
    priority: "normal",
    created_at: new Date(Date.now() - 1000 * 60 * 38).toISOString(),
    steps: [
      { index: 1, name: "Initialize workspace", status: "completed", duration_ms: 12000 },
      { index: 2, name: "Load asset bundle", status: "completed", duration_ms: 45000 },
      { index: 3, name: "Configure render settings", status: "completed", duration_ms: 8000 },
      { index: 4, name: "Render frame batch 1/3", status: "running", duration_ms: 137000 },
      { index: 5, name: "Render frame batch 2/3", status: "pending" },
      { index: 6, name: "Render frame batch 3/3", status: "pending" },
      { index: 7, name: "Composite outputs", status: "pending" },
      { index: 8, name: "Generate proof bundle", status: "pending" },
    ],
    logs: ["[00:02:14] Rendering frame 12/36...", "[00:02:15] Rendering frame 13/36..."],
  },
];

const stubOpsStats: OpsStats = {
  throughput_per_day: 42,
  cost_24h: 847,
  pass_rate: 94.2,
  queue_count: 5,
  running_count: 2,
};

type JobKernelOptions = KernelDispatchRequest & {
  issue_title?: string;
  issue_description?: string;
  issue_priority?: string;
  issue_tags?: string[];
};

const activeKernelWatches = new Map<
  string,
  {
    interval: ReturnType<typeof setInterval>;
    runId: string;
    offset: number;
    lastStatus: string | null;
  }
>();

function mapKernelRunStatus(status: string): Job["status"] {
  switch (status) {
    case "pending":
      return "queued";
    case "running":
      return "running";
    case "success":
      return "completed";
    case "failed":
    case "timeout":
    case "partial":
      return "blocked";
    default:
      return "running";
  }
}

function computeProgress(current: number, eventsSeen: number): number {
  // Heuristic progress estimator: keep monotonic and cap until completion.
  const estimated = Math.min(95, 5 + Math.floor(eventsSeen / 3));
  return Math.max(current, estimated);
}

async function ingestKernelReceipt(
  jobId: string,
  runId: string
): Promise<{ receiptId: string } | null> {
  try {
    const receipt = await kernelGetRunReceipt(runId);
    const receiptHash = sha256Hex(canonicalize(receipt));

    const artifacts = (receipt.artifacts as Record<string, unknown> | undefined) ?? {};
    const provenance = (receipt.provenance as Record<string, unknown> | undefined) ?? {};
    const verdict = (receipt.verdict as Record<string, unknown> | undefined) ?? {};
    const passed = verdict.passed === true;

    const receiptId =
      typeof receipt.receipt_id === "string" && receipt.receipt_id ? receipt.receipt_id : runId;
    const createdAt = (() => {
      if (typeof receipt.run === "object" && receipt.run !== null) {
        const ts = (receipt.run as Record<string, unknown>).timestamp;
        if (typeof ts === "string") return ts;
      }
      return new Date().toISOString();
    })();

    const inputHash =
      typeof artifacts.manifest_hash === "string" ? artifacts.manifest_hash : receiptHash;
    const proofHash = typeof artifacts.proof_hash === "string" ? artifacts.proof_hash : receiptHash;
    const outputHash =
      (typeof artifacts.bundle_hash === "string" && artifacts.bundle_hash) ||
      (typeof artifacts.primary_asset_hash === "string" && artifacts.primary_asset_hash) ||
      receiptHash;

    const bundleUri = typeof artifacts.bundle_uri === "string" ? artifacts.bundle_uri : undefined;

    const policyHash =
      typeof provenance.policy_hash === "string" ? provenance.policy_hash : undefined;
    const gateId = typeof verdict.gate_id === "string" ? verdict.gate_id : undefined;

    await verifyService.ingestReceipt({
      id: receiptId,
      job_id: jobId,
      node_id: "cyntra-kernel",
      status: passed ? "passed" : "failed",
      created_at: createdAt,
      hashes: { input: inputHash, output: outputHash, proof: proofHash },
      policies: policyHash ? [{ policy_id: policyHash, verified: true }] : [],
      gates: [
        {
          gate_name: gateId ?? "verdict",
          result: passed ? "pass" : "fail",
          score: verdict.scores ? JSON.stringify(verdict.scores) : undefined,
          threshold: verdict.threshold ? String(verdict.threshold) : undefined,
        },
      ],
      anchors: bundleUri ? [{ provider: "ipfs", uri: bundleUri, anchored_at: createdAt }] : [],
      receipt_hash: receiptHash,
      bundle_uri: bundleUri,
      canonical: receipt,
    });

    return { receiptId };
  } catch (error) {
    logger.warn("Kernel receipt ingest failed", {
      jobId,
      runId,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

function startKernelWatch(jobId: string, runId: string): void {
  const existing = activeKernelWatches.get(jobId);
  if (existing) return;

  let offset = 0;
  let lastStatus: string | null = null;

  const interval = setInterval(async () => {
    try {
      const [eventsPage, status] = await Promise.all([
        kernelGetRunEvents(runId, { limit: 200, offset }),
        kernelGetRunStatus(runId),
      ]);

      if (eventsPage.events.length > 0) {
        offset += eventsPage.events.length;
        const lines = eventsPage.events.map((e) => ({ line: `[kernel] ${JSON.stringify(e)}` }));
        await opsRepository.appendLogs(jobId, lines);
      }

      if (status.status && status.status !== lastStatus) {
        lastStatus = status.status;
      }

      const mappedStatus = mapKernelRunStatus(status.status);
      const currentJob = await opsRepository.getJob(jobId);
      if (!currentJob) return;

      const progress =
        mappedStatus === "completed" || mappedStatus === "blocked"
          ? 100
          : computeProgress(currentJob.progress, offset);

      const gateStatus =
        mappedStatus === "completed"
          ? "pass"
          : mappedStatus === "blocked"
            ? "fail"
            : currentJob.gate_status;

      if (
        mappedStatus !== currentJob.status ||
        progress !== currentJob.progress ||
        gateStatus !== currentJob.gate_status
      ) {
        await opsService.updateJob(jobId, {
          status: mappedStatus,
          progress,
          gate_status: gateStatus,
        });
      }

      if (mappedStatus === "completed" || mappedStatus === "blocked") {
        clearInterval(interval);
        activeKernelWatches.delete(jobId);

        const receiptResult = await ingestKernelReceipt(jobId, runId);
        if (receiptResult) {
          await opsRepository.updateJob(jobId, { receipt_id: receiptResult.receiptId });
        }
      }
    } catch (error) {
      logger.warn("Kernel watch tick failed", {
        jobId,
        runId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }, 1_000);

  activeKernelWatches.set(jobId, { interval, runId, offset, lastStatus });
}

type CreateJobInput = Partial<Job> & Pick<Job, "type" | "cost_estimate"> & { id?: string };

export const opsService = {
  async listJobs(params: {
    status?: Job["status"];
    type?: Job["type"];
    limit?: number;
  }): Promise<Job[]> {
    const jobs = await opsRepository.listJobs({
      status: params.status,
      type: params.type,
      limit: params.limit ?? 50,
    });
    return jobs.length > 0 ? jobs : stubJobs;
  },

  async getJob(id: string): Promise<Job> {
    const job = await opsRepository.getJob(id);
    if (job) return job;
    const stub = stubJobs.find((j) => j.id === id);
    if (stub) return stub;
    throw new NotFoundError("Job", id);
  },

  async createJob(input: CreateJobInput): Promise<Job> {
    const job: Job = {
      id: input.id ?? `JOB-${randomUUID().slice(0, 4)}`,
      type: input.type,
      status: input.status ?? "queued",
      progress: input.progress ?? 0,
      node_id: input.node_id,
      cost_estimate: input.cost_estimate,
      priority: input.priority ?? "normal",
      created_at: input.created_at ?? new Date().toISOString(),
      steps: input.steps ?? [],
      gate_status: input.gate_status,
      receipt_id: input.receipt_id,
      logs: input.logs ?? [],
    };

    const created = await opsRepository.createJob(job);
    await liveService.ingest({
      event_id: `EVT-${created.id}`,
      category: "OPS",
      title: `JOB CREATED: ${created.id}.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "ops", entity_type: "job", entity_id: created.id },
    });
    return created;
  },

  async dispatchJob(jobId: string, kernel: JobKernelOptions = {}): Promise<Job> {
    const job = await opsRepository.getJob(jobId);
    if (!job) throw new NotFoundError("Job", jobId);

    if (!isKernelConfigured()) {
      await opsRepository.appendLogs(jobId, [
        { line: "[kernel] dispatch skipped (kernel not configured)" },
      ]);
      return job;
    }

    if (job.kernel_run_id) {
      await opsRepository.appendLogs(jobId, [
        { line: `[kernel] already dispatched: ${job.kernel_run_id}` },
      ]);
      return job;
    }

    const issueTitle = kernel.issue_title ?? `Backbay OPS ${job.type.toUpperCase()} (${job.id})`;
    const issueDescription =
      kernel.issue_description ??
      `Backbay job dispatch\n\njob=${JSON.stringify({ id: job.id, type: job.type, priority: job.priority })}`;

    const issue = await kernelCreateIssue({
      title: issueTitle,
      description: issueDescription,
      priority: kernel.issue_priority ?? "P2",
      tags: kernel.issue_tags ?? ["backbay", "ops", job.type],
      dk_tool_hint: kernel.toolchain ?? null,
    });

    const dispatch = await kernelDispatchIssue(issue.id, kernel);
    const updated = await opsRepository.updateJob(jobId, {
      status: dispatch.status === "dry_run" ? "queued" : "running",
      progress: dispatch.status === "dry_run" ? 0 : Math.max(job.progress, 5),
      kernel_issue_id: issue.id,
      kernel_run_id: dispatch.run_id,
      kernel_stream_url: dispatch.stream_url,
      kernel_ws_url: dispatch.ws_url,
    });

    await opsRepository.appendLogs(jobId, [
      { line: `[kernel] issue=${issue.id} run=${dispatch.run_id} status=${dispatch.status}` },
    ]);

    if (dispatch.status !== "dry_run") {
      startKernelWatch(jobId, dispatch.run_id);
    }

    return updated ?? job;
  },

  async updateJob(id: string, patch: Partial<Job> & { steps?: Job["steps"] }): Promise<Job> {
    const current = await opsRepository.getJob(id);
    if (!current) throw new NotFoundError("Job", id);

    if (patch.steps) {
      await opsRepository.upsertSteps(id, patch.steps);
    }

    const updated = await opsRepository.updateJob(id, patch);
    if (!updated) throw new NotFoundError("Job", id);

    if (patch.status && patch.status !== current.status) {
      await liveService.ingest({
        event_id: `EVT-${id}-${patch.status}`,
        category: "OPS",
        title: `JOB ${id}: status → ${patch.status}.`,
        severity: patch.status === "blocked" || patch.status === "quarantine" ? "warn" : "info",
        timestamp: new Date().toISOString(),
        ref: { app: "ops", entity_type: "job", entity_id: id },
      });
    }

    return updated;
  },

  async appendLogs(
    jobId: string,
    logs: Array<{ line: string; timestamp?: string; stream?: string }>
  ): Promise<void> {
    await opsRepository.appendLogs(jobId, logs);
  },

  async stats(): Promise<OpsStats> {
    const stats = await opsRepository.getStats();
    return stats.queue_count === 0 && stats.running_count === 0 ? stubOpsStats : stats;
  },
};
