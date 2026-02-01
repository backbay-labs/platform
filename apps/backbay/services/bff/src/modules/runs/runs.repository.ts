import { db } from "../../core/db";
import { randomUUID } from "crypto";
import { Prisma } from "../../generated/prisma/client";

export type RunStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type AccessScope = "artifact" | "project" | "workspace";

function toNullableJson(value: Record<string, unknown> | null | undefined): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  return value as Prisma.InputJsonValue;
}

export interface CreatorRun {
  id: string;
  project_id: string;
  toolchain: string;
  status: RunStatus;
  agent_id: string;
  agent_name: string;
  prompt: string | null;
  parameters: Record<string, unknown> | null;
  access_scope: AccessScope;
  cost_usd: number;
  receipt_hash: string | null;
  bundle_uri: string | null;
  verdict: RunVerdict | null;
  input_artifact_ids: string[];
  output_artifact_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface RunVerdict {
  passed: boolean;
  gate_id?: string;
  scores?: Record<string, unknown>;
  threshold?: number;
}

export interface RunReceipt {
  version: string;
  receipt_id: string;
  universe: {
    id: string;
    name: string;
  };
  world: {
    id: string;
    name: string;
    version: string;
  };
  run: {
    id: string;
    timestamp: string;
    git_sha: string;
    toolchain: string;
  };
  artifacts: {
    manifest_hash: string;
    proof_hash: string;
    primary_asset_hash?: string;
    bundle_uri?: string;
  };
  verdict?: RunVerdict;
  provenance: {
    kernel_version: string;
    provider: string;
    policy_hash?: string;
  };
}

export interface CreateRunInput {
  project_id: string;
  toolchain: string;
  agent_id: string;
  agent_name: string;
  prompt?: string;
  parameters?: Record<string, unknown>;
  access_scope?: AccessScope;
  input_artifact_ids?: string[];
  cost_estimate_usd?: number;
}

export interface UpdateRunInput {
  status?: RunStatus;
  cost_usd?: number;
  receipt_hash?: string;
  bundle_uri?: string;
  verdict?: RunVerdict;
  output_artifact_ids?: string[];
}

function toIso(date: Date): string {
  return date.toISOString();
}

const memoryRuns = new Map<string, CreatorRun>();
const memoryRunInputs = new Map<string, string[]>(); // runId -> artifactIds

export const runsRepository = {
  async listRuns(params: {
    project_id: string;
    status?: RunStatus;
    toolchain?: string;
    limit: number;
    offset: number;
  }): Promise<CreatorRun[]> {
    if (!db) {
      return Array.from(memoryRuns.values())
        .filter((r) => r.project_id === params.project_id)
        .filter((r) => (params.status ? r.status === params.status : true))
        .filter((r) => (params.toolchain ? r.toolchain === params.toolchain : true))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(params.offset, params.offset + params.limit);
    }

    const rows = await db.creatorRun.findMany({
      where: {
        projectId: params.project_id,
        ...(params.status ? { status: params.status } : {}),
        ...(params.toolchain ? { toolchain: params.toolchain } : {}),
      },
      include: {
        inputArtifacts: true,
        artifacts: { select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      project_id: row.projectId,
      toolchain: row.toolchain,
      status: row.status,
      agent_id: row.agentId,
      agent_name: row.agentName,
      prompt: row.prompt,
      parameters: row.parameters as Record<string, unknown> | null,
      access_scope: row.accessScope as AccessScope,
      cost_usd: row.costUsd,
      receipt_hash: row.receiptHash,
      bundle_uri: row.bundleUri,
      verdict: row.verdict as RunVerdict | null,
      input_artifact_ids: row.inputArtifacts.map((i) => i.artifactId),
      output_artifact_ids: row.artifacts.map((a) => a.id),
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  // List all runs globally (for NPC.TV)
  async listAllRuns(params: {
    user_id: string;
    status?: RunStatus;
    toolchain?: string;
    limit: number;
    offset: number;
  }): Promise<CreatorRun[]> {
    if (!db) {
      return Array.from(memoryRuns.values())
        .filter((r) => (params.status ? r.status === params.status : true))
        .filter((r) => (params.toolchain ? r.toolchain === params.toolchain : true))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(params.offset, params.offset + params.limit);
    }

    // Get all runs user has access to through workspaces
    const rows = await db.creatorRun.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.toolchain ? { toolchain: params.toolchain } : {}),
        project: {
          workspace: {
            members: {
              some: { userId: params.user_id },
            },
          },
        },
      },
      include: {
        inputArtifacts: true,
        artifacts: { select: { id: true } },
        project: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      project_id: row.projectId,
      toolchain: row.toolchain,
      status: row.status,
      agent_id: row.agentId,
      agent_name: row.agentName,
      prompt: row.prompt,
      parameters: row.parameters as Record<string, unknown> | null,
      access_scope: row.accessScope as AccessScope,
      cost_usd: row.costUsd,
      receipt_hash: row.receiptHash,
      bundle_uri: row.bundleUri,
      verdict: row.verdict as RunVerdict | null,
      input_artifact_ids: row.inputArtifacts.map((i) => i.artifactId),
      output_artifact_ids: row.artifacts.map((a) => a.id),
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    }));
  },

  async getRun(id: string): Promise<CreatorRun | null> {
    if (!db) {
      return memoryRuns.get(id) ?? null;
    }

    const row = await db.creatorRun.findUnique({
      where: { id },
      include: {
        inputArtifacts: true,
        artifacts: { select: { id: true } },
      },
    });

    if (!row) return null;

    return {
      id: row.id,
      project_id: row.projectId,
      toolchain: row.toolchain,
      status: row.status,
      agent_id: row.agentId,
      agent_name: row.agentName,
      prompt: row.prompt,
      parameters: row.parameters as Record<string, unknown> | null,
      access_scope: row.accessScope as AccessScope,
      cost_usd: row.costUsd,
      receipt_hash: row.receiptHash,
      bundle_uri: row.bundleUri,
      verdict: row.verdict as RunVerdict | null,
      input_artifact_ids: row.inputArtifacts.map((i) => i.artifactId),
      output_artifact_ids: row.artifacts.map((a) => a.id),
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async createRun(input: CreateRunInput): Promise<CreatorRun> {
    const id = `run-${randomUUID().slice(0, 8)}`;
    const now = new Date();

    if (!db) {
      const run: CreatorRun = {
        id,
        project_id: input.project_id,
        toolchain: input.toolchain,
        status: "queued",
        agent_id: input.agent_id,
        agent_name: input.agent_name,
        prompt: input.prompt ?? null,
        parameters: input.parameters ?? null,
        access_scope: input.access_scope ?? "project",
        cost_usd: input.cost_estimate_usd ?? 0,
        receipt_hash: null,
        bundle_uri: null,
        verdict: null,
        input_artifact_ids: input.input_artifact_ids ?? [],
        output_artifact_ids: [],
        created_at: toIso(now),
        updated_at: toIso(now),
      };
      memoryRuns.set(id, run);
      memoryRunInputs.set(id, input.input_artifact_ids ?? []);
      return run;
    }

    const row = await db.creatorRun.create({
      data: {
        id,
        projectId: input.project_id,
        toolchain: input.toolchain,
        status: "queued",
        agentId: input.agent_id,
        agentName: input.agent_name,
        prompt: input.prompt ?? null,
        parameters: toNullableJson(input.parameters ?? null),
        accessScope: input.access_scope ?? "project",
        costUsd: input.cost_estimate_usd ?? 0,
        inputArtifacts: {
          create: (input.input_artifact_ids ?? []).map((artifactId) => ({ artifactId })),
        },
      },
      include: {
        inputArtifacts: true,
        artifacts: { select: { id: true } },
      },
    });

    const inputArtifacts =
      (row as typeof row & { inputArtifacts: { artifactId: string }[] }).inputArtifacts ?? [];
    const artifacts = (row as typeof row & { artifacts: { id: string }[] }).artifacts ?? [];
    return {
      id: row.id,
      project_id: row.projectId,
      toolchain: row.toolchain,
      status: row.status,
      agent_id: row.agentId,
      agent_name: row.agentName,
      prompt: row.prompt,
      parameters: row.parameters as Record<string, unknown> | null,
      access_scope: row.accessScope as AccessScope,
      cost_usd: row.costUsd,
      receipt_hash: row.receiptHash,
      bundle_uri: row.bundleUri,
      verdict: row.verdict as RunVerdict | null,
      input_artifact_ids: inputArtifacts.map((i) => i.artifactId),
      output_artifact_ids: artifacts.map((a) => a.id),
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async updateRun(id: string, input: UpdateRunInput): Promise<CreatorRun | null> {
    if (!db) {
      const current = memoryRuns.get(id);
      if (!current) return null;

      const updated: CreatorRun = {
        ...current,
        status: input.status ?? current.status,
        cost_usd: input.cost_usd ?? current.cost_usd,
        receipt_hash: input.receipt_hash ?? current.receipt_hash,
        bundle_uri: input.bundle_uri ?? current.bundle_uri,
        verdict: input.verdict ?? current.verdict,
        output_artifact_ids: input.output_artifact_ids ?? current.output_artifact_ids,
        updated_at: toIso(new Date()),
      };
      memoryRuns.set(id, updated);
      return updated;
    }

    const row = await db.creatorRun.update({
      where: { id },
      data: {
        status: input.status,
        costUsd: input.cost_usd,
        receiptHash: input.receipt_hash,
        bundleUri: input.bundle_uri,
        verdict: toJsonValue(input.verdict),
      },
      include: {
        inputArtifacts: true,
        artifacts: { select: { id: true } },
      },
    });

    const inputArtifacts =
      (row as typeof row & { inputArtifacts: { artifactId: string }[] }).inputArtifacts ?? [];
    const artifacts = (row as typeof row & { artifacts: { id: string }[] }).artifacts ?? [];
    return {
      id: row.id,
      project_id: row.projectId,
      toolchain: row.toolchain,
      status: row.status,
      agent_id: row.agentId,
      agent_name: row.agentName,
      prompt: row.prompt,
      parameters: row.parameters as Record<string, unknown> | null,
      access_scope: row.accessScope as AccessScope,
      cost_usd: row.costUsd,
      receipt_hash: row.receiptHash,
      bundle_uri: row.bundleUri,
      verdict: row.verdict as RunVerdict | null,
      input_artifact_ids: inputArtifacts.map((i) => i.artifactId),
      output_artifact_ids: artifacts.map((a) => a.id),
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
    };
  },

  async cancelRun(id: string): Promise<boolean> {
    const run = await this.getRun(id);
    if (!run) return false;

    if (run.status !== "queued" && run.status !== "running") {
      return false; // Can only cancel queued or running runs
    }

    await this.updateRun(id, { status: "cancelled" });
    return true;
  },

  async getProjectId(runId: string): Promise<string | null> {
    if (!db) {
      const run = memoryRuns.get(runId);
      return run?.project_id ?? null;
    }

    const row = await db.creatorRun.findUnique({
      where: { id: runId },
      select: { projectId: true },
    });

    return row?.projectId ?? null;
  },
};
