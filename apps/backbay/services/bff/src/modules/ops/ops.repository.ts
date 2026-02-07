import { db } from "../../core/db";
import type {
  Job,
  OpsStats,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";

function toIso(value: Date): string {
  return value.toISOString();
}

const memoryJobs = new Map<string, Job>();

export const opsRepository = {
  async listJobs(params: {
    status?: Job["status"];
    type?: Job["type"];
    limit: number;
  }): Promise<Job[]> {
    if (!db) {
      const jobs = Array.from(memoryJobs.values())
        .filter((job) => (params.status ? job.status === params.status : true))
        .filter((job) => (params.type ? job.type === params.type : true))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, params.limit);

      // For list endpoints, keep payload smaller.
      return jobs.map((j) => ({ ...j, logs: [] }));
    }

    const rows = await db.opsJob.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.type ? { type: params.type } : {}),
      },
      include: { steps: true },
      orderBy: { createdAt: "desc" },
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      progress: row.progress,
      node_id: row.nodeId ?? undefined,
      cost_estimate: row.costEstimate,
      priority: row.priority,
      created_at: toIso(row.createdAt),
      steps: row.steps
        .sort((a, b) => a.index - b.index)
        .map((s) => ({
          index: s.index,
          name: s.name,
          status: s.status,
          duration_ms: s.durationMs ?? undefined,
        })),
      gate_status: row.gateStatus ?? undefined,
      receipt_id: row.receiptId ?? undefined,
      kernel_issue_id: row.kernelIssueId ?? undefined,
      kernel_run_id: row.kernelRunId ?? undefined,
      kernel_stream_url: row.kernelStreamUrl ?? undefined,
      kernel_ws_url: row.kernelWsUrl ?? undefined,
      logs: [],
    }));
  },

  async getJob(id: string): Promise<Job | null> {
    if (!db) return memoryJobs.get(id) ?? null;

    const row = await db.opsJob.findUnique({
      where: { id },
      include: {
        steps: true,
        logs: { orderBy: { timestamp: "asc" }, take: 500 },
      },
    });
    if (!row) return null;

    return {
      id: row.id,
      type: row.type,
      status: row.status,
      progress: row.progress,
      node_id: row.nodeId ?? undefined,
      cost_estimate: row.costEstimate,
      priority: row.priority,
      created_at: toIso(row.createdAt),
      steps: row.steps
        .sort((a, b) => a.index - b.index)
        .map((s) => ({
          index: s.index,
          name: s.name,
          status: s.status,
          duration_ms: s.durationMs ?? undefined,
        })),
      gate_status: row.gateStatus ?? undefined,
      receipt_id: row.receiptId ?? undefined,
      kernel_issue_id: row.kernelIssueId ?? undefined,
      kernel_run_id: row.kernelRunId ?? undefined,
      kernel_stream_url: row.kernelStreamUrl ?? undefined,
      kernel_ws_url: row.kernelWsUrl ?? undefined,
      logs: row.logs.map((l) => l.line),
    };
  },

  async createJob(job: Job): Promise<Job> {
    if (!db) {
      memoryJobs.set(job.id, job);
      return job;
    }

    await db.opsJob.create({
      data: {
        id: job.id,
        type: job.type,
        status: job.status,
        progress: job.progress,
        nodeId: job.node_id ?? null,
        costEstimate: job.cost_estimate,
        priority: job.priority,
        gateStatus: job.gate_status ?? null,
        receiptId: job.receipt_id ?? null,
        kernelIssueId: job.kernel_issue_id ?? null,
        kernelRunId: job.kernel_run_id ?? null,
        kernelStreamUrl: job.kernel_stream_url ?? null,
        kernelWsUrl: job.kernel_ws_url ?? null,
        createdAt: new Date(job.created_at),
        steps: {
          create: job.steps.map((s) => ({
            index: s.index,
            name: s.name,
            status: s.status,
            durationMs: s.duration_ms ?? null,
          })),
        },
      },
    });

    return (await this.getJob(job.id)) ?? job;
  },

  async updateJob(id: string, patch: Partial<Job>): Promise<Job | null> {
    if (!db) {
      const current = memoryJobs.get(id);
      if (!current) return null;
      const next: Job = {
        ...current,
        ...patch,
        steps: patch.steps ?? current.steps,
        logs: patch.logs ?? current.logs,
      };
      memoryJobs.set(id, next);
      return next;
    }

    await db.opsJob.update({
      where: { id },
      data: {
        status: patch.status,
        progress: patch.progress,
        nodeId: patch.node_id ?? undefined,
        costEstimate: patch.cost_estimate,
        priority: patch.priority,
        gateStatus: patch.gate_status ?? undefined,
        receiptId: patch.receipt_id ?? undefined,
        kernelIssueId: patch.kernel_issue_id ?? undefined,
        kernelRunId: patch.kernel_run_id ?? undefined,
        kernelStreamUrl: patch.kernel_stream_url ?? undefined,
        kernelWsUrl: patch.kernel_ws_url ?? undefined,
      },
    });

    return this.getJob(id);
  },

  async appendLogs(
    jobId: string,
    logs: Array<{ line: string; timestamp?: string; stream?: string }>
  ): Promise<void> {
    if (!db) {
      const job = memoryJobs.get(jobId);
      if (!job) return;
      memoryJobs.set(jobId, { ...job, logs: [...job.logs, ...logs.map((l) => l.line)] });
      return;
    }

    await db.opsJobLog.createMany({
      data: logs.map((l) => ({
        jobId,
        line: l.line,
        stream: l.stream ?? null,
        timestamp: l.timestamp ? new Date(l.timestamp) : new Date(),
      })),
    });
  },

  async upsertSteps(jobId: string, steps: Job["steps"]): Promise<void> {
    if (!db) {
      const job = memoryJobs.get(jobId);
      if (!job) return;

      const existing = new Map(job.steps.map((s) => [s.index, s]));
      for (const s of steps) {
        existing.set(s.index, s);
      }
      const next = Array.from(existing.values()).sort((a, b) => a.index - b.index);
      memoryJobs.set(jobId, { ...job, steps: next });
      return;
    }

    for (const s of steps) {
      await db.opsJobStep.upsert({
        where: { jobId_index: { jobId, index: s.index } },
        create: {
          jobId,
          index: s.index,
          name: s.name,
          status: s.status,
          durationMs: s.duration_ms ?? null,
        },
        update: {
          name: s.name,
          status: s.status,
          durationMs: s.duration_ms ?? null,
        },
      });
    }
  },

  async getStats(): Promise<OpsStats> {
    if (!db) {
      const jobs = Array.from(memoryJobs.values());
      const queueCount = jobs.filter((j) => j.status === "queued").length;
      const runningCount = jobs.filter((j) => j.status === "running").length;
      return {
        throughput_per_day: 0,
        cost_24h: 0,
        pass_rate: 0,
        queue_count: queueCount,
        running_count: runningCount,
      };
    }

    const [queueCount, runningCount] = await Promise.all([
      db.opsJob.count({ where: { status: "queued" } }),
      db.opsJob.count({ where: { status: "running" } }),
    ]);

    return {
      throughput_per_day: 0,
      cost_24h: 0,
      pass_rate: 0,
      queue_count: queueCount,
      running_count: runningCount,
    };
  },
};
