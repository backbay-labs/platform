import { ForbiddenError, NotFoundError, ConflictError } from "../../core/errors";
import { sha256Hex, canonicalize } from "../../core/canonical";
import { liveService } from "../live/live.service";
import { projectsRepository } from "../projects/projects.repository";
import { workspacesRepository } from "../workspaces/workspaces.repository";
import { env } from "../../lib/env";
import { artifactsRepository, type Artifact } from "../artifacts/artifacts.repository";
import { artifactsService } from "../artifacts/artifacts.service";
import {
  runsRepository,
  type CreatorRun,
  type RunStatus,
  type RunReceipt,
  type CreateRunInput,
} from "./runs.repository";

// Stub data for development
const stubRuns: CreatorRun[] = [
  {
    id: "run-canon-001",
    project_id: "proj-canon-001",
    toolchain: "canon-draft",
    status: "completed",
    agent_id: "canon-draft-v1",
    agent_name: "Canon Draft Agent",
    prompt: "Write the opening scene for Episode 1. Include the protagonist's introduction.",
    parameters: { temperature: 0.7, max_tokens: 4000 },
    access_scope: "project",
    cost_usd: 0.45,
    receipt_hash: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    bundle_uri: "file://~/.cyntra/runs/run-canon-001/",
    verdict: { passed: true, gate_id: "canon-quality-v1", scores: { coherence: 0.92, style: 0.88 } },
    input_artifact_ids: [],
    output_artifact_ids: ["art-001"],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
  {
    id: "run-forge-001",
    project_id: "proj-forge-001",
    toolchain: "forge-scaffold",
    status: "completed",
    agent_id: "forge-scaffold-v1",
    agent_name: "Forge Scaffold Agent",
    prompt: "Create a Button component with primary, secondary, and ghost variants.",
    parameters: { framework: "react", typescript: true },
    access_scope: "project",
    cost_usd: 0.32,
    receipt_hash: "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
    bundle_uri: "file://~/.cyntra/runs/run-forge-001/",
    verdict: { passed: true, gate_id: "forge-lint-v1", scores: { lint: 1.0, types: 1.0 } },
    input_artifact_ids: [],
    output_artifact_ids: ["art-002"],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
  },
];

// In-memory event emitters for SSE streaming
const runEventEmitters = new Map<string, Set<(event: unknown) => void>>();

export interface RunOutput {
  run_id: string;
  artifacts: Artifact[];
  preview: string | null;
}

const PREVIEW_METADATA_KEYS = ["preview", "excerpt", "summary", "text", "content"];

function pickArtifactPreview(metadata: Record<string, unknown> | null): string | null {
  if (!metadata) return null;
  for (const key of PREVIEW_METADATA_KEYS) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }
  return null;
}

function truncatePreview(value: string, maxLength = 2000): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength).trimEnd()}...`;
}

function buildRunOutputPreview(artifacts: Artifact[]): string | null {
  if (artifacts.length === 0) return null;

  for (const artifact of artifacts) {
    const preview = pickArtifactPreview(artifact.metadata);
    if (preview) {
      return `# ${artifact.name}\n\n${truncatePreview(preview)}`;
    }
  }

  const summaries = artifacts.map((artifact) => `${artifact.name} (${artifact.type})`);
  const label = artifacts.length === 1 ? "artifact" : "artifacts";
  return `Generated ${artifacts.length} ${label}: ${summaries.join(", ")}`;
}

export const runsService = {
  // List all runs across all projects (for NPC.TV global feed)
  async listAllRuns(params: {
    user_id: string;
    status?: RunStatus;
    toolchain?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ runs: CreatorRun[]; total: number }> {
    // Get all runs the user has access to
    const runs = await runsRepository.listAllRuns({
      user_id: params.user_id,
      status: params.status,
      toolchain: params.toolchain,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });

    // If no runs and in dev mode, return stub data
    if (runs.length === 0 && env.NODE_ENV !== "production") {
      const filtered = params.status
        ? stubRuns.filter((r) => r.status === params.status)
        : stubRuns;
      return { runs: filtered, total: filtered.length };
    }

    return { runs, total: runs.length };
  },

  async listRuns(params: {
    project_id: string;
    user_id: string;
    status?: RunStatus;
    toolchain?: string;
    limit?: number;
    offset?: number;
  }): Promise<CreatorRun[]> {
    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(params.project_id);
    if (!workspaceId) {
      throw new NotFoundError("Project", params.project_id);
    }

    // Check workspace access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, params.user_id);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this project");
    }

    const runs = await runsRepository.listRuns({
      project_id: params.project_id,
      status: params.status,
      toolchain: params.toolchain,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });

    // Return stub data if empty
    if (runs.length === 0 && env.NODE_ENV !== "production") {
      return stubRuns.filter((r) => r.project_id === params.project_id);
    }

    return runs;
  },

  async getRun(id: string, userId: string): Promise<CreatorRun> {
    const run = await runsRepository.getRun(id);

    if (!run) {
      // Check stub data
      const stub = stubRuns.find((r) => r.id === id);
      if (stub) return stub;
      throw new NotFoundError("Run", id);
    }

    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(run.project_id);
    if (!workspaceId) {
      throw new NotFoundError("Project", run.project_id);
    }

    // Check workspace access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this run");
    }

    return run;
  },

  async createRun(params: {
    project_id: string;
    user_id: string;
    agent_id: string;
    agent_name: string;
    toolchain: string;
    prompt?: string;
    parameters?: Record<string, unknown>;
    access_scope?: "artifact" | "project" | "workspace";
    input_artifact_ids?: string[];
    cost_estimate_usd?: number;
  }): Promise<CreatorRun> {
    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(params.project_id);
    if (!workspaceId) {
      throw new NotFoundError("Project", params.project_id);
    }

    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, params.user_id, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this project");
    }

    // Check budget cap
    if (params.cost_estimate_usd) {
      const workspace = await workspacesRepository.getWorkspace(workspaceId);
      if (workspace?.spend_cap_usd !== null) {
        if ((workspace?.spend_current_usd ?? 0) + params.cost_estimate_usd > (workspace?.spend_cap_usd ?? 0)) {
          throw new ConflictError("Workspace spend cap exceeded");
        }
      }
    }

    const run = await runsRepository.createRun({
      project_id: params.project_id,
      toolchain: params.toolchain,
      agent_id: params.agent_id,
      agent_name: params.agent_name,
      prompt: params.prompt,
      parameters: params.parameters,
      access_scope: params.access_scope,
      input_artifact_ids: params.input_artifact_ids,
      cost_estimate_usd: params.cost_estimate_usd,
    });

    // Emit event
    await liveService.ingest({
      event_id: `EVT-run-${run.id}`,
      category: "OPS",
      title: `RUN STARTED: ${run.toolchain} (${run.agent_name})`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "run", entity_id: run.id },
    });

    return run;
  },

  async startRun(id: string, userId: string): Promise<CreatorRun> {
    const run = await this.getRun(id, userId);

    if (run.status !== "queued") {
      throw new ConflictError("Run is not in queued status");
    }

    // Update to running
    const updated = await runsRepository.updateRun(id, { status: "running" });
    if (!updated) {
      throw new NotFoundError("Run", id);
    }

    // Emit start event to SSE listeners
    this.emitRunEvent(id, { type: "status", status: "running" });

    return updated;
  },

  async completeRun(
    id: string,
    result: {
      receipt_hash: string;
      bundle_uri: string;
      verdict?: { passed: boolean; gate_id?: string; scores?: Record<string, unknown> };
      cost_usd: number;
      output_artifact_ids: string[];
    }
  ): Promise<CreatorRun> {
    const run = await runsRepository.getRun(id);
    if (!run) {
      throw new NotFoundError("Run", id);
    }

    if (run.status !== "running") {
      throw new ConflictError("Run is not in running status");
    }

    // Update run
    const updated = await runsRepository.updateRun(id, {
      status: "completed",
      receipt_hash: result.receipt_hash,
      bundle_uri: result.bundle_uri,
      verdict: result.verdict,
      cost_usd: result.cost_usd,
      output_artifact_ids: result.output_artifact_ids,
    });

    if (!updated) {
      throw new NotFoundError("Run", id);
    }

    // Record spend
    const workspaceId = await projectsRepository.getWorkspaceId(run.project_id);
    if (workspaceId) {
      await workspacesRepository.updateSpend(workspaceId, result.cost_usd);
    }

    // Emit completion event
    this.emitRunEvent(id, { type: "completed", run: updated });

    // Emit live event
    await liveService.ingest({
      event_id: `EVT-run-done-${id}`,
      category: "OPS",
      title: `RUN COMPLETED: ${run.toolchain} (${result.verdict?.passed ? "PASSED" : "FAILED"})`,
      severity: result.verdict?.passed ? "info" : "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "run", entity_id: id },
    });

    return updated;
  },

  async failRun(id: string, error: string): Promise<CreatorRun> {
    const run = await runsRepository.getRun(id);
    if (!run) {
      throw new NotFoundError("Run", id);
    }

    const updated = await runsRepository.updateRun(id, { status: "failed" });
    if (!updated) {
      throw new NotFoundError("Run", id);
    }

    // Emit failure event
    this.emitRunEvent(id, { type: "failed", error });

    // Emit live event
    await liveService.ingest({
      event_id: `EVT-run-fail-${id}`,
      category: "OPS",
      title: `RUN FAILED: ${run.toolchain} - ${error}`,
      severity: "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "run", entity_id: id },
    });

    return updated;
  },

  async cancelRun(id: string, userId: string): Promise<CreatorRun> {
    const run = await this.getRun(id, userId);

    if (run.status !== "queued" && run.status !== "running") {
      throw new ConflictError("Can only cancel queued or running runs");
    }

    const cancelled = await runsRepository.cancelRun(id);
    if (!cancelled) {
      throw new NotFoundError("Run", id);
    }

    const updated = await runsRepository.getRun(id);
    if (!updated) {
      throw new NotFoundError("Run", id);
    }

    // Emit cancellation event
    this.emitRunEvent(id, { type: "cancelled" });

    return updated;
  },

  async getReceipt(id: string, userId: string): Promise<RunReceipt> {
    const run = await this.getRun(id, userId);

    if (run.status !== "completed") {
      throw new ConflictError("Run is not completed");
    }

    // Get project and workspace for receipt context
    const project = await projectsRepository.getProject(run.project_id);
    if (!project) {
      throw new NotFoundError("Project", run.project_id);
    }

    const workspace = await workspacesRepository.getWorkspace(project.workspace_id);
    if (!workspace) {
      throw new NotFoundError("Workspace", project.workspace_id);
    }

    // Build receipt
    const receipt: RunReceipt = {
      version: "2.0.0",
      receipt_id: run.id,
      universe: {
        id: workspace.universe_id,
        name: workspace.name,
      },
      world: {
        id: project.world_id,
        name: project.name,
        version: project.world_version,
      },
      run: {
        id: run.id,
        timestamp: run.created_at,
        git_sha: "0000000000000000000000000000000000000000", // Placeholder
        toolchain: run.toolchain,
      },
      artifacts: {
        manifest_hash: run.receipt_hash ?? "0x0",
        proof_hash: run.receipt_hash ?? "0x0",
        primary_asset_hash:
          run.output_artifact_ids.length > 0 ? run.receipt_hash ?? undefined : undefined,
        bundle_uri: run.bundle_uri || undefined,
      },
      verdict: run.verdict ?? undefined,
      provenance: {
        kernel_version: "0.8.0",
        provider: "backbay-creator",
      },
    };

    return receipt;
  },

  async getRunOutput(id: string, userId: string): Promise<RunOutput> {
    const run = await this.getRun(id, userId);

    let artifacts = await artifactsRepository.listArtifactsByRun(run.id);
    if (artifacts.length === 0 && run.output_artifact_ids.length > 0) {
      artifacts = await Promise.all(
        run.output_artifact_ids.map((artifactId) => artifactsService.getArtifact(artifactId, userId))
      );
    }

    const preview = buildRunOutputPreview(artifacts);
    return { run_id: run.id, artifacts, preview };
  },

  // SSE event streaming
  subscribeToRun(runId: string, callback: (event: unknown) => void): () => void {
    let emitters = runEventEmitters.get(runId);
    if (!emitters) {
      emitters = new Set();
      runEventEmitters.set(runId, emitters);
    }
    emitters.add(callback);

    return () => {
      emitters?.delete(callback);
      if (emitters?.size === 0) {
        runEventEmitters.delete(runId);
      }
    };
  },

  emitRunEvent(runId: string, event: unknown): void {
    const emitters = runEventEmitters.get(runId);
    if (emitters) {
      for (const callback of emitters) {
        callback(event);
      }
    }
  },

  // Generate receipt hash from run data
  generateReceiptHash(run: CreatorRun, receipt: RunReceipt): string {
    const canonical = canonicalize(receipt);
    return sha256Hex(canonical);
  },
};
